"""Exercise the real validation recipes across a regenerated CAD/ZIP boundary."""

import os
from pathlib import Path
import shlex
import shutil
import subprocess
import sys
import tempfile
import unittest


class ValidationPipelineTests(unittest.TestCase):
    def test_site_receives_the_rebuilt_baseline_and_matching_print_archive(self):
        just = shutil.which("just")
        self.assertIsNotNone(just, "Install just to test the validation recipes")
        source = Path(__file__).resolve().parents[2]
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            for name in ("justfile", "validation.just"):
                shutil.copyfile(source / name, root / name)
            (root / "baseline-version").write_text("original")
            (root / "zip-version").write_text("original")
            helper = root / "native-fixture.py"
            helper.write_text('''from pathlib import Path
import sys

baseline = Path("baseline-version")
archive = Path("zip-version")
if sys.argv[1:3] == ["hardware/enclosure/cad.py", "build"]:
    baseline.write_text("regenerated")
elif sys.argv[1:2] == ["designs/carrier/rebuild_prints.py"]:
    archive.write_text(baseline.read_text())
elif sys.argv[1:2] == ["site/build.py"]:
    assert baseline.read_text() == "regenerated", "CAD was not rebuilt"
    assert archive.read_text() == baseline.read_text(), "Rev A ZIP is stale"
    Path("site-built").write_text("verified")
''')
            bin_dir = root / "bin"
            bin_dir.mkdir()
            for name in ("python3", "node"):
                executable = bin_dir / name
                executable.write_text(
                    f'#!/bin/sh\nexec {shlex.quote(sys.executable)} '
                    f'{shlex.quote(str(helper))} "$@"\n'
                )
                executable.chmod(0o755)
            result = subprocess.run(
                [just, "validate"], cwd=root,
                env=dict(os.environ, PATH=str(bin_dir) + os.pathsep + os.environ["PATH"]),
                text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            )
            self.assertEqual(result.returncode, 0, result.stdout)
            self.assertEqual((root / "site-built").read_text(), "verified")


if __name__ == "__main__":
    unittest.main()
