"""Build a deterministic download containing the offline entry points and examples."""
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
from pathlib import Path
import hashlib
paths=['docs/ADR-SOMA.md','dist/mirror/records.js','dist/mirror/fit.js',
 'dist/models/CREDITS.txt','dist/photo/example.webp','dist/mri/credit.txt',
 'dist/mri/t1.bin','dist/mri/TotalSegmentator-LICENSE.txt','dist/mri/classes.js']
for name in ['instant','sam','fascia','depth','segment']:
 paths.extend(str(p) for p in Path('scripts',name).glob('*') if p.suffix in ['.py','.mjs'] and p.name not in ['example.mjs','structures.mjs'])
 paths.extend(str(p) for p in Path('docs',name).glob('*') if p.suffix in ['.md','.txt','.sha256','.py'])
for pattern in ['dist/mirror/instant/*','dist/mirror/depth/*','dist/mri/segment*.bin']:
 paths.extend(str(p) for p in Path('.').glob(pattern) if p.is_file())
extra={'README.md':'docs/mirror/START.md','examples/synthetic.nii.gz':'dist/mri/segment-study.bin',
 'examples/predictions.nii.gz':'dist/mri/segment-model.bin'}
with ZipFile('dist/SOMA-Adapters.zip','w') as z:
 checks=[]
 def add(path,data):
  info=ZipInfo(path,(2026,12,13,0,0,0))
  info.external_attr=0o100644<<16
  z.writestr(info,data,compress_type=ZIP_DEFLATED)
  checks.append(hashlib.sha256(data).hexdigest()+'  '+path+'\n')
 for path in sorted(set(paths)|set(extra)):
  add(path,Path(extra.get(path,path)).read_bytes())
 add('MANIFEST.sha256',''.join(checks).encode('ascii'))
