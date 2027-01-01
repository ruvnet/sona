"""Restore the exact local ONNX runtime already distributed with the adapters."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile
root = Path(__file__).resolve().parents[1]
name = 'dist/mirror/instant/ort-wasm-simd-threaded.wasm'
target = root / name
expected = next(line.split()[0] for line in (root/'docs/instant/checksums.sha256').read_text().splitlines() if line.endswith(name))
if target.exists():
    data = target.read_bytes()
else:
    with ZipFile(root/'dist/SOMA-Adapters.zip') as archive:
        if archive.getinfo(name).file_size != 14848852:
            raise ValueError('Wrong runtime length')
        data = archive.read(name)
if sha256(data).hexdigest() != expected:
    raise ValueError('Runtime checksum mismatch. Check the archive and any local runtime.')
if not target.exists():
    with target.open('xb') as output:
        output.write(data)
print('ONNX runtime verified', expected)
