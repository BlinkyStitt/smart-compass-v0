"""Rebuild the Rev A fit and verified ZIP against the current baseline CAD."""

import argparse
import os
from pathlib import Path
import subprocess
import tempfile

from print_inputs import CARRIER, ROOT
from print_package import build, write_archive


def rebuild(resources, archive, scratch):
    python = resources / "bin/python"
    library = resources / "lib"
    if not python.is_file() or not library.is_dir():
        raise FileNotFoundError("Use a FreeCAD Resources directory with bin/python and lib")
    if not archive.parent.is_dir():
        raise FileNotFoundError(f"Archive directory does not exist: {archive.parent}")
    scratch.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="carrier-prints-", dir=scratch) as temporary:
        directory = Path(temporary)
        fit = directory / "fit"
        fit.mkdir()
        env = dict(os.environ, PYTHONPATH=os.pathsep.join((str(library), str(CARRIER))))
        # Use FreeCAD's interpreter, as in native CI. It exits on fit failures
        # and needs no GUI console or manual application shutdown.
        subprocess.run([
            str(python), "-u", "-c",
            "from pathlib import Path; import sys; "
            "from routed_fit import check; check(Path(sys.argv[1]))",
            str(fit / "routed-fit.json"),
        ], cwd=ROOT, env=env, check=True)
        package = directory / "package"
        build(fit, package)
        write_archive(package, archive)
    print(f"REV A VERIFIED ARCHIVE PASS: {archive}", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--freecad-resources", type=Path,
                        default=Path("/Applications/FreeCAD.app/Contents/Resources"))
    parser.add_argument("--archive", type=Path, default=ROOT / "site/assets/rev-a-print.zip")
    parser.add_argument("--scratch", type=Path, default=ROOT / ".build")
    args = parser.parse_args()
    rebuild(args.freecad_resources.resolve(), args.archive.resolve(), args.scratch.resolve())
