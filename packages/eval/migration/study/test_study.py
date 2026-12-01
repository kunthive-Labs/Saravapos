"""Offline rehearsal with synthetic sign-offs and responses in a temporary folder."""
import csv
import io
import json
import tempfile
import unittest
from collections import Counter
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

import fidelity
import author
import study


class StudyRehearsal(unittest.TestCase):
    def test_author_time_excludes_machine_checks_and_pauses(self):
        def finish():
            if not calls:
                calls.append(True)
                raise ValueError("repair required")
        calls = []
        with patch("builtins.input", side_effect=["", "p", "", "done", "done"]), \
             patch.object(author.time, "monotonic", side_effect=[0, 5, 24, 30, 100, 105]), \
             redirect_stdout(io.StringIO()):
            self.assertEqual(author.timed("review", finish), (16, 19))

    def test_full_block(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "session"
            study.setup(root, 21)
            assignments = study.read(root / "facilitator.json")["assignments"]
            roster = list(csv.DictReader(io.StringIO((root / "roster.csv").read_text())))
            with self.assertRaisesRegex(ValueError, "enroll the author"):
                author.run(root / "authors" / "A01" / "A01-01", "initial")
            for entry in roster:
                entry["status"] = "enrolled"
            study.csv_write(root / "roster.csv", roster[0].keys(), roster)
            with self.assertRaises(FileNotFoundError):
                study.readers(root)
            for entry in roster:
                tasks = [a for a in assignments if a["participant"] == entry["participant"]]
                self.assertEqual(len({a["note"] for a in tasks}), 6)
                self.assertEqual(sorted(Counter(a["method"] for a in tasks).values()), [2, 2, 2])
            authors = [a for a in assignments if a["kind"] == "authors"]
            first = next(a for a in authors if a["method"] == "workflow")
            for a in authors:
                directory = root / "authors" / a["participant"] / a["task"]
                if a == first:
                    for phase in ("initial", "update"):
                        folder = directory / phase
                        def simulate(prompt, finish):
                            (folder / "marks.md").write_text("synthetic marks")
                            (folder / "final.md").write_text("\n".join(
                                f["excerpt"] for f in study.read(folder / "facts.json")["facts"]))
                            finish()
                            return 60, 10
                        with patch.object(author, "timed", simulate), redirect_stdout(io.StringIO()):
                            author.run(directory, phase)
                        self.assertTrue(study.read(folder / "check.json")["ok"])
                else:
                    folder = directory / "initial"
                    final = folder / "final.md"
                    final.write_text((folder / "candidate.md").read_text())
                    study.save(folder / "signoff.json", dict(sha256=study.digest(final),
                               activeSeconds=dict.fromkeys(study.PHASES[:3], 60)))
            with patch.object(fidelity, "save", side_effect=OSError("write failed")), self.assertRaises(OSError):
                fidelity.packet(root, "update")
            self.assertFalse((root / "fidelity-update").exists())
            fidelity.packet(root, "update")
            blinded = root / "fidelity-update"
            for reviewer in ("first", "second"):
                path = next((blinded / reviewer).glob("*.json"))
                response = study.read(path)
                self.assertEqual(set(response), {"form", "source", "draft", "audience", "complete", "findings"})
                response["complete"] = True
                study.save(path, response)
            self.assertEqual(fidelity.compare(root, "update"), [dict(code="D001", first=[], second=[])])
            first_path = blinded / "first" / "D001.json"
            second_path = blinded / "second" / "D001.json"
            independent = study.read(second_path)
            study.save(second_path, study.read(first_path))
            with self.assertRaisesRegex(ValueError, "another assignment"):
                fidelity.compare(root, "update")
            quote = independent["source"].splitlines()[-1]
            finding = dict(category="exception", critical=True, source=quote,
                           passage="", reason="Synthetic omission for form validation.")
            independent["findings"] = [finding]
            study.save(second_path, independent)
            self.assertEqual(fidelity.compare(root, "update")[0]["second"], [finding])
            finding["passage"] = "fabricated quote"
            study.save(second_path, independent)
            with self.assertRaisesRegex(ValueError, "Invalid finding"):
                fidelity.compare(root, "update")
            independent["findings"] = []
            study.save(second_path, independent)
            with self.assertRaises(FileExistsError):
                fidelity.packet(root, "update")
            roster_entry = next(r for r in roster if r["participant"] == first["participant"])
            roster_entry["status"] = "withdrawn"
            study.csv_write(root / "roster.csv", roster[0].keys(), roster)
            self.assertEqual(fidelity.compare(root, "update"), [])
            roster_entry["status"] = "enrolled"
            study.csv_write(root / "roster.csv", roster[0].keys(), roster)
            study.readers(root)
            readers = [a for a in assignments if a["kind"] == "readers"]
            for a in readers:
                path = root / "readers" / a["participant"] / (a["task"] + ".csv")
                entries = list(csv.DictReader(io.StringIO(path.read_text())))
                entries[0]["choice"] = a["questions"][0]["key"]
                study.csv_write(path, entries[0].keys(), entries)
            out = io.StringIO()
            with redirect_stdout(out):
                study.summarize(root)
            groups = json.loads(out.getvalue())["groups"]
            self.assertEqual(len(groups), 9)
            for g in groups:
                self.assertEqual((g["correct"], g["answered"], g["assigned"]), (6, 6, 18))
                self.assertEqual(g["medianInitialMinutes"], 3)
            self.assertEqual(sum(g["completedUpdates"] for g in groups), 1)
            # A withdrawn participant's existing responses require explicit retention consent.
            person = next(r for r in roster if r["participant"].startswith("R"))
            for status, expected in [("withdrawn", 48), ("withdrawn-retain", 54)]:
                person["status"] = status
                study.csv_write(root / "roster.csv", roster[0].keys(), roster)
                out = io.StringIO()
                with redirect_stdout(out):
                    study.summarize(root)
                self.assertEqual(sum(g["answered"] for g in json.loads(out.getvalue())["groups"]), expected)
            task = root / "authors" / first["participant"] / first["task"]
            (task / "initial" / "final.md").write_text("edited after signoff")
            with self.assertRaises(ValueError):
                study.signed(task, "initial")


if __name__ == "__main__":
    unittest.main()
