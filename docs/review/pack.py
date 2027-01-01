"""Package only the exact synthetic test files produced by docs/interop/generate.py."""
from pathlib import Path
import hashlib,struct
folder=Path('/tmp/soma-ct')
out=Path('dist/mri/phantom.bin')
payload=b''
for f in sorted((folder/'valid').glob('*.dcm')):
    b=f.read_bytes()
    payload+=struct.pack('<I',len(b))+b
if hashlib.sha256(payload).hexdigest() != '1fe96331bd845a94bbdef818406bc36d6b1b1d4480aecc7e5e17e7d993ccc05d':
    raise ValueError('Unexpected synthetic inputs. Do not ship other files.')
out.write_bytes(payload)
