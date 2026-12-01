"""Time one author's assigned migration review. Run on the facilitator's checkout."""
import argparse
import json
import shutil
import subprocess
import time
from pathlib import Path

from study import DATA, PHASES, digest, enrollment, policy, read, save, signed

CLI = Path(__file__).resolve().parents[3] / "cli" / "dist" / "cli.js"


def workflow(task, directory, phase, action, *extra):
    folder = directory / phase
    note = next(n for n in read(DATA / "cases-02.json") if n["id"] == task["note"])
    source, facts = policy(note, task["role"], phase == "update")
    ledger = read(folder / "facts.json")
    # Only human-verified variants may be added during this experiment.
    for fact in ledger["facts"]:
        fact.pop("variants", None)
    if (folder / "source.md").read_text() != source or ledger != facts:
        raise ValueError("Restore the frozen source and policy before checking.")
    args = ["node", str(CLI), "workflow", action, "--source", str(folder / "source.md"),
            "--facts", str(folder / "facts.json"), "--audience", task["role"],
            "--draft", str(folder / "final.md")]
    if action in ("approve", "check"):
        args.extend(["--history", str(directory / "history")])
    call = subprocess.run(args + list(extra), capture_output=True, text=True)
    if call.returncode not in (0, 1):
        raise RuntimeError(call.stderr or call.stdout)
    result = json.loads(call.stdout)
    save(folder / (action + ".json"), result)
    return result


def timed(prompt, finish):
    print(prompt)
    print("Press Enter to start. While working, enter p to pause, then Enter to resume.")
    input()
    elapsed = 0.0
    paused = 0.0
    start = time.monotonic()
    while True:
        command = input("Type done when finished, or p to pause: ").strip().lower()
        if command == "p":
            now = time.monotonic()
            elapsed += now - start
            input("Paused. Press Enter to resume.")
            start = time.monotonic()
            paused += start - now
        elif command == "done":
            elapsed += time.monotonic() - start
            try:
                finish()
            except (ValueError, RuntimeError, OSError) as exc:
                print(exc)
                start = time.monotonic()
                continue
            return elapsed, paused


def run(directory, phase):
    task = read(directory / "task.json")
    root = directory.parents[2]
    assignments = read(root / "facilitator.json")["assignments"]
    _, status = enrollment(root, assignments)
    participant = directory.parent.name
    if status.get(participant) != "enrolled":
        raise ValueError("Confirm consent and enroll the author before starting a timed session.")
    folder = directory / phase
    record = folder / "signoff.json"
    if record.exists():
        raise ValueError("Already signed. Preserve the original observation.")
    if phase == "update":
        prior = signed(directory, "initial")
    final = folder / "final.md"
    clock = folder / "timing.json"
    timings = read(clock) if clock.exists() else {"activeSeconds": {}, "pausedSeconds": {}}
    names = PHASES[:3] if phase == "initial" else PHASES[3:]
    prompts = {
        "source_setup": "Read initial/source.md and reader-profile.json. Mark the required facts in initial/marks.md. Then compare them with initial/facts.json.",
        "review_and_repair": "Review the assigned candidate. Edit initial/final.md for the intended audience. Check scope, timing, exceptions, uncertainty and unsupported claims.",
        "signoff": "Read the exact final draft. Inspect supporting evidence before signing off.",
        "update_review": "Read the updated source and facts. Check the previously approved draft against the change, then revise update/final.md.",
        "reapproval": "Review the updated wording and sign off on update/final.md.",
    }
    for name in names:
        if name in timings["activeSeconds"]:
            continue
        if name in ("review_and_repair", "update_review") and not final.exists():
            shutil.copyfile(folder / "candidate.md" if phase == "initial" else prior, final)
        use_workflow = task["method"] == "workflow"
        if use_workflow and name in ("review_and_repair", "update_review"):
            workflow(task, directory, phase, "review" if phase == "initial" else "check")
            print("Consult the JSON evidence report in", folder)

        def finish():
            if name == "source_setup":
                if not (folder / "marks.md").read_text().strip():
                    raise ValueError("Record the marked facts before continuing.")
                return
            if not final.read_text().strip():
                raise ValueError("The final draft is empty.")
            if use_workflow:
                review = workflow(task, directory, phase, "review")
                if not review["ok"]:
                    raise ValueError("Inspect review.json, repair the text or confirm a supported variant, and retry.")
                if name in ("signoff", "reapproval"):
                    workflow(task, directory, phase, "approve", "--reviewer", task["task"],
                             "--review-id", review["reviewId"])
                    if not workflow(task, directory, phase, "check")["ok"]:
                        raise ValueError("Release check requires review.")

        seconds, paused = timed(prompts[name], finish)
        timings["activeSeconds"][name] = round(seconds, 3)
        timings["pausedSeconds"][name] = round(paused, 3)
        if name == names[-1]:
            save(record, {**timings, "sha256": digest(final), "task": task["task"]})
        save(clock, timings)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("task_directory", type=Path)
    parser.add_argument("phase", choices=("initial", "update"))
    args = parser.parse_args()
    run(args.task_directory, args.phase)
