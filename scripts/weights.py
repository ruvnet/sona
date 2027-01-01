"""Stage verified InstantHMR commercial fit2 weights for lazy local inference."""
from pathlib import Path
import hashlib,sys
out=Path('dist/mirror/weights')
out.mkdir(exist_ok=True,parents=True)
for index,(name,expected) in enumerate([
 ('instanthmr-medium-commercial-fit2.onnx','b57bfb83201f6c1a1607abd5a4f747bad5de104d7c9fcfe5c99a9266e9878459'),
 ('mhr-body.onnx','eca2224d724f91b9e4f4bd7c86f6eafc74ab59ff0494bfb462e375cd04dac0fb')
]):
 data=(Path(sys.argv[1])/name).read_bytes()
 if hashlib.sha256(data).hexdigest()!=expected: raise ValueError(name)
 chunk=12000000
 for i in range(0,len(data),chunk):
  (out/f'{index}.{i//chunk}.bin').write_bytes(data[i:i+chunk])
 print(name,len(data))
(out/'NOTICE.txt').write_text('InstantHMR by Naturalpad studio. Original ONNX files split into 12 MB blocks without model changes. Distributed under the SAM License (../instant/SAM.txt). https://huggingface.co/momolesang/InstantHMR\n')
