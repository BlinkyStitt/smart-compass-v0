"""Keep a failed native rebuild from replacing the last verified print ZIP."""

from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from rebuild_prints import rebuild


class RebuildPrintTests(unittest.TestCase):
    def test_native_failure_or_missing_report_preserves_archive(self):
        for failure in (subprocess.CalledProcessError(1, "FreeCAD"), None):
            with self.subTest(failure=failure), tempfile.TemporaryDirectory() as temporary:
                root = Path(temporary)
                resources = root / "Resources"
                (resources / "bin").mkdir(parents=True)
                (resources / "bin/python").touch()
                (resources / "lib").mkdir()
                archive = root / "rev-a-print.zip"
                archive.write_bytes(b"previous verified archive")
                scratch = root / "scratch"
                # A report from an older attempt must never satisfy a new run.
                scratch.mkdir()
                (scratch / "routed-fit.json").write_text("{}")
                with patch("rebuild_prints.subprocess.run", side_effect=failure):
                    with self.assertRaises((subprocess.CalledProcessError, FileNotFoundError)):
                        rebuild(resources, archive, scratch)
                self.assertEqual(archive.read_bytes(), b"previous verified archive")


if __name__ == "__main__":
    unittest.main()
