"""Download only pinned public model files for later offline use. Python 3.11+."""
import hashlib
from pathlib import Path
import sys
import tempfile
import urllib.request

ROOT = "https://huggingface.co/momolesang/InstantHMR/resolve/fcde80ffe1181c946ef99251484c80083e8faede/"
FILES = [
    ("LICENSE", 8204, "b3a5a0e2d973ab80e6610ccf1cffc40756050d0ace3cd4fec879b3ec290b2e9b"),
    ("instanthmr-medium-commercial-fit2.onnx", 83250873,
     "b57bfb83201f6c1a1607abd5a4f747bad5de104d7c9fcfe5c99a9266e9878459"),
    ("mhr-body.onnx", 12676712, "eca2224d724f91b9e4f4bd7c86f6eafc74ab59ff0494bfb462e375cd04dac0fb"),
]


def download(directory):
    directory.mkdir(mode=0o700, exist_ok=True, parents=True)
    for name, size, sha in FILES:
        path = directory / name
        if path.exists():
            with path.open("rb") as src:
                if hashlib.file_digest(src, "sha256").hexdigest() != sha:
                    raise ValueError("Unexpected local file. Choose a different directory.")
        else:
            with tempfile.TemporaryDirectory(dir=directory) as scratch:
                temp = Path(scratch) / name
                with urllib.request.urlopen(ROOT + name, timeout=120) as response, temp.open("xb") as dest:
                    if not response.geturl().startswith("https://"):
                        raise ValueError("Model download requires HTTPS")
                    digest = hashlib.sha256()
                    while chunk := response.read(1024 * 1024):
                        if dest.tell() + len(chunk) > size:
                            raise ValueError("Unexpected download length")
                        dest.write(chunk)
                        digest.update(chunk)
                if digest.hexdigest() != sha:
                    raise ValueError("Unexpected model checksum for " + name)
                temp.rename(path)
        print(name, "verified", flush=True)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 scripts/instant/models.py weights_directory")
    download(Path(sys.argv[1]))
