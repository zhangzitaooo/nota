"""Stage the x64 embeddable interpreter and its pinned PDF wheel for electron-builder."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent.parent
VERSION = "3.13.12"
URL = f"https://www.python.org/ftp/python/{VERSION}/python-{VERSION}-embed-amd64.zip"
SHA256 = "76f238f606250c87c6beac75dccd35ee99070a13490555936abb6cb64ecce3d0"


def stage():
    if sys.platform != "win32" or sys.maxsize < 2**32:
        raise SystemExit("Windows x64 is required. Use the Windows preview workflow on other hosts.")
    with urlopen(URL, timeout=90) as response:
        archive = response.read()
    if sha256(archive).hexdigest() != SHA256:
        raise RuntimeError("Embedded interpreter checksum mismatch")
    target = ROOT / ".windows-runtime" / "python"
    target.parent.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=target.parent) as tmp:
        stage_dir = Path(tmp) / "python"
        with ZipFile(BytesIO(archive)) as package:
            package.extractall(stage_dir)
        subprocess.run([sys.executable, "-m", "pip", "install", "--only-binary=:all:",
                        "--no-compile", "--platform", "win_amd64", "--python-version", "3.13",
                        "--target", str(stage_dir), "-r", str(ROOT / "server/requirements.txt")], check=True)
        subprocess.run([str(stage_dir / "python.exe"), "-B", "-X", "utf8", "-c",
                        "import pymupdf,sys; print('Embedded PDF runtime',sys.version,pymupdf.__version__)"], check=True)
        if target.exists():
            shutil.rmtree(target)
        stage_dir.rename(target)


if __name__ == "__main__":
    stage()
