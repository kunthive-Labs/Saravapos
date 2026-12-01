"""Prepare and compare independent fidelity reviews of signed pilot drafts."""
import argparse
import json
import secrets
import tempfile
from pathlib import Path

from study import DATA, digest, enrollment, policy, read, save, signed

CATEGORIES = ("date_or_quantity", "scope", "exception", "certainty", "unsupported_claim")


def packet(root, phase):
    assignments = read(root / "facilitator.json")["assignments"]
    _, status = enrollment(root, assignments)
    notes = {n["id"]: n for n in read(DATA / "cases-02.json")}
    documents = []
    for a in assignments:
        if a["kind"] != "authors" or status[a["participant"]] not in ("enrolled", "withdrawn-retain"):
            continue
        directory = root / "authors" / a["participant"] / a["task"]
        if not (directory / phase / "signoff.json").exists():
            continue
        draft = signed(directory, phase)
        source, _ = policy(notes[a["note"]], a["role"], phase == "update")
        documents.append((a, digest(draft), source, draft.read_text()))
    if not documents:
        raise ValueError("No eligible signed drafts in this phase.")
    secrets.SystemRandom().shuffle(documents)
    destination = root / ("fidelity-" + phase)
    if destination.exists():
        raise FileExistsError(destination)
    # Publish both reviewer folders and the key together, even if a write fails.
    with tempfile.TemporaryDirectory(dir=root) as temporary:
        staged = Path(temporary) / "packet"
        staged.mkdir(mode=0o700)
        key = {}
        for reviewer in ("first", "second"):
            (staged / reviewer).mkdir()
        for index, (a, fingerprint, source, draft) in enumerate(documents, 1):
            code = f"D{index:03}"
            key[code] = dict(task=a["task"], sha256=fingerprint, forms={})
            for reviewer in ("first", "second"):
                token = secrets.token_hex(16)
                key[code]["forms"][reviewer] = token
                save(staged / reviewer / (code + ".json"), dict(
                    form=token, audience=a["role"], source=source, draft=draft,
                    complete=False, findings=[]))
        save(staged / "key.json", key)
        staged.rename(destination)


def compare(root, phase):
    directory = root / ("fidelity-" + phase)
    assignments = read(root / "facilitator.json")["assignments"]
    _, status = enrollment(root, assignments)
    authors = {a["task"]: a for a in assignments if a["kind"] == "authors"}
    notes = {n["id"]: n for n in read(DATA / "cases-02.json")}
    results = []
    for code, entry in read(directory / "key.json").items():
        a = authors[entry["task"]]
        if status[a["participant"]] not in ("enrolled", "withdrawn-retain"):
            continue
        original = signed(root / "authors" / a["participant"] / a["task"], phase)
        if digest(original) != entry["sha256"]:
            raise ValueError("Signed draft changed since packet creation: " + code)
        source, _ = policy(notes[a["note"]], a["role"], phase == "update")
        findings = []
        for reviewer in ("first", "second"):
            row = read(directory / reviewer / (code + ".json"))
            if row.get("form") != entry["forms"][reviewer]:
                raise ValueError("Review form belongs to another assignment: " + reviewer + "/" + code)
            if row["complete"] is not True or not isinstance(row["findings"], list):
                raise ValueError("Incomplete review: " + reviewer + "/" + code)
            if (row["source"], row["draft"], row["audience"]) != (source, original.read_text(), a["role"]):
                raise ValueError("Review material changed: " + code)
            for f in row["findings"]:
                if (not isinstance(f, dict) or not {"category","critical","reason","source","passage"} <= f.keys()
                        or f["category"] not in CATEGORIES or type(f["critical"]) is not bool
                        or not isinstance(f["reason"], str) or not f["reason"].strip()
                        or not isinstance(f["source"], str) or not f["source"].strip()
                        or f["source"] not in source or not isinstance(f["passage"], str)
                        or (f["passage"] and not f["passage"].strip()) or f["passage"] not in row["draft"]):
                    raise ValueError("Invalid finding: " + reviewer + "/" + code)
            findings.append(row["findings"])
        results.append(dict(code=code, first=findings[0], second=findings[1]))
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("packet", "compare"))
    parser.add_argument("root", type=Path)
    parser.add_argument("phase", choices=("initial", "update"))
    args = parser.parse_args()
    if args.action == "packet":
        packet(args.root, args.phase)
    else:
        print(json.dumps(compare(args.root, args.phase), indent=2))
