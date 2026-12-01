"""Facilitator tools for the local migration reader and author pilot (Python 3.9+)."""
import argparse
import csv
import hashlib
import json
import random
import secrets
import statistics
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = HERE.parent
ROLES = ("engineering", "support", "customers")
METHODS = ("translator", "direct", "workflow")
PHASES = ("source_setup", "review_and_repair", "signoff", "update_review", "reapproval")
LETTERS = "ABC"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def save(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def csv_write(path, fields, rows):
    with path.open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def policy(note, audience, update=False):
    facts = []
    for fid, heading, excerpt in note["facts"]:
        if update and fid == note["update"][0]:
            excerpt = note["update"][1]
        facts.append(dict(id=fid, anchor="## " + heading, excerpt=excerpt,
                          meaning=excerpt, audiences=[audience]))
    source = "# " + note["title"] + "\n\n" + "\n\n".join(
        fact["anchor"] + "\n\n" + fact["excerpt"] for fact in facts) + "\n"
    return source, dict(version=1, audiences=[audience], facts=facts)


def setup(root, seed):
    notes = read(DATA / "cases-02.json")
    rng = random.Random(seed)
    root.mkdir(mode=0o700)  # Preserve an existing session.
    assignments = []
    for role in ROLES:
        for kind in ("authors", "readers"):
            number_order = list(range(3))
            rng.shuffle(number_order)
            note_order = notes.copy()
            rng.shuffle(note_order)
            for group, number in enumerate(number_order):
                participant = kind[0].upper() + str(ROLES.index(role) * 3 + number + 1).zfill(2)
                tasks = [(note, METHODS[(idx + group) % 3]) for idx, note in enumerate(note_order)]
                rng.shuffle(tasks)
                for seq, (note, method) in enumerate(tasks, 1):
                    task = f"{participant}-{seq:02}"
                    assignment = dict(task=task, participant=participant, role=role,
                                      kind=kind, note=note["id"], method=method)
                    assignments.append(assignment)
                    if kind == "authors":
                        directory = root / kind / participant / task
                        directory.mkdir(parents=True)
                        row = read(DATA / "run-02" / f"{note['id']}.{role}.{method}.json")
                        target = row["request"]["messages"][1]["content"]
                        if method == "translator":
                            target = target.split("<source_text>\n", 1)[1].rsplit("\n</source_text>", 1)[0]
                        save(directory / "reader-profile.json", json.loads(target)["profile"])
                        for phase in ("initial", "update"):
                            folder = directory / phase
                            folder.mkdir()
                            source, facts = policy(note, role, phase == "update")
                            (folder / "source.md").write_text(source)
                            save(folder / "facts.json", facts)
                        (directory / "initial" / "candidate.md").write_text(row["draft"])
                        save(directory / "task.json", dict(task=task, role=role, method=method, note=note["id"]))
                    else:
                        questions = []
                        for question, correct, *distractors in note["decisions"]:
                            options = [correct, *distractors]
                            rng.shuffle(options)
                            questions.append(dict(question=question, options=options,
                                                  key=LETTERS[options.index(correct)]))
                        assignment["questions"] = questions
    roster = {a["participant"]: dict(participant=a["participant"], role=a["role"], status="unassigned") for a in assignments}
    csv_write(root / "roster.csv", ["participant","role","status"], roster.values())
    save(root / "facilitator.json", dict(seed=seed, assignments=assignments))


def signed(directory, phase):
    record = read(directory / phase / "signoff.json")
    final = directory / phase / "final.md"
    if record["sha256"] != digest(final):
        raise ValueError(f"Signed text changed in {directory}/{phase}")
    return final


def enrollment(root, assignments):
    with (root / "roster.csv").open(newline="", encoding="utf-8") as stream:
        roster = list(csv.DictReader(stream))
    expected = {(a["participant"],a["role"]) for a in assignments}
    if len(roster) != len(expected) or {(r["participant"],r["role"]) for r in roster} != expected:
        raise ValueError("Roster does not match the assignment block")
    status = {r["participant"]:r["status"] for r in roster}
    if any(s not in ("unassigned","enrolled","withdrawn","withdrawn-retain") for s in status.values()):
        raise ValueError("Unknown enrollment status")
    return roster, status


def readers(root):
    assignments = read(root / "facilitator.json")["assignments"]
    _, status = enrollment(root, assignments)
    by_cell = {(a["role"], a["method"], a["note"]): a for a in assignments if a["kind"] == "authors"}
    packets = []
    for a in assignments:
        if a["kind"] != "readers":
            continue
        author = by_cell[a["role"], a["method"], a["note"]]
        if status[author["participant"]] not in ("enrolled", "withdrawn-retain"):
            raise ValueError("Author session lacks consent to use the signed text: " + author["participant"])
        directory = root / "authors" / author["participant"] / author["task"]
        final = signed(directory, "initial")
        content = [final.read_text(), "## Decisions"]
        responses = []
        for index, q in enumerate(a["questions"], 1):
            content.append(f"{index}. {q['question']}")
            content.extend(f"   {letter}. {text}" for letter, text in zip(LETTERS, q["options"]))
            responses.append(dict(task=a["task"], question=index, choice=""))
        packets.append((a, "\n\n".join(content), responses))
    # Only create packets after all 54 source drafts have a valid sign-off.
    destination = root / "readers"
    destination.mkdir()
    for a, content, responses in packets:
        folder = destination / a["participant"]
        folder.mkdir(exist_ok=True)
        (folder / (a["task"] + ".md")).write_text(content)
        csv_write(folder / (a["task"] + ".csv"), ["task", "question", "choice"], responses)


def summarize(root):
    assignments = read(root / "facilitator.json")["assignments"]
    roster, status = enrollment(root, assignments)
    cells = defaultdict(lambda: dict(correct=0, answered=0, assigned=0, initial=[], update=[]))
    observations = []
    for a in assignments:
        if status[a["participant"]] in ("unassigned", "withdrawn"):
            continue
        cell = cells[a["role"], a["method"]]
        folder = root / a["kind"] / a["participant"]
        row = {k: a[k] for k in ("kind", "task", "participant", "note", "role", "method")}
        row["enrollment"] = status[a["participant"]]
        if a["kind"] == "authors":
            for phase, names in (("initial", PHASES[:3]), ("update", PHASES[3:])):
                if (folder / a["task"] / phase / "signoff.json").exists():
                    signed(folder / a["task"], phase)
                    record = read(folder / a["task"] / phase / "signoff.json")
                    seconds = [record["activeSeconds"][name] for name in names]
                    if not all(isinstance(s, (float, int)) and 0 <= s < float("inf") for s in seconds):
                        raise ValueError(f"Invalid times in {a['task']}")
                    row[phase + "Minutes"] = sum(seconds) / 60
                    cell[phase].append(row[phase + "Minutes"])
        else:
            keys = {str(i): q["key"] for i, q in enumerate(a["questions"], 1)}
            answered = correct = 0
            file = folder / (a["task"] + ".csv")
            if file.exists():
                with file.open(newline="", encoding="utf-8") as f:
                    entries = list(csv.DictReader(f))
                if sorted(e["question"] for e in entries) != sorted(keys):
                    raise ValueError(f"Missing or duplicate question in {file}")
                for entry in entries:
                    choice = entry["choice"].strip().upper()
                    if entry["task"] != a["task"] or choice not in ("", "A", "B", "C"):
                        raise ValueError(f"Invalid response in {file}")
                    answered += bool(choice)
                    correct += choice == keys[entry["question"]]
            row.update(correct=correct, answered=answered, assigned=len(keys))
            for field in ("correct", "answered", "assigned"):
                cell[field] += row[field]
        observations.append(row)
    print(json.dumps(dict(roster=roster, observations=observations, groups=[
        dict(role=role, method=method, correct=c["correct"], answered=c["answered"], assigned=c["assigned"],
             accuracyAssigned=c["correct"]/c["assigned"] if c["assigned"] else None,
             accuracyAnswered=c["correct"]/c["answered"] if c["answered"] else None,
             unanswered=c["assigned"]-c["answered"], completedInitial=len(c["initial"]), completedUpdates=len(c["update"]),
             medianInitialMinutes=statistics.median(c["initial"]) if c["initial"] else None,
             medianUpdateMinutes=statistics.median(c["update"]) if c["update"] else None)
        for (role, method), c in sorted(cells.items())]), indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("setup", "readers", "summarize"))
    parser.add_argument("directory", type=Path)
    parser.add_argument("--seed", type=int, default=None)
    args = parser.parse_args()
    if args.command == "setup":
        setup(args.directory, args.seed if args.seed is not None else secrets.randbits(64))
    elif args.command == "readers":
        readers(args.directory)
    else:
        summarize(args.directory)
