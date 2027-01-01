"""Build the two resolutions from pinned upstream archives and the shipped grouping manifests."""
import hashlib,json,os,pathlib,subprocess,shutil,tempfile,urllib.request,zipfile
from prepare import generate
P=pathlib.Path
base=P(__file__).resolve().parent
source=P(os.environ.get('SOURCE_MODELS',base/'../../dist/models')).resolve()
target=P(os.environ.get('MODELS',base/'out')).resolve()
target.mkdir(exist_ok=True)
if source==target:
    raise ValueError('Use a separate output directory and verify results before replacing existing meshes.')
for file in ['CREDITS.txt','sources.json','groups.json']:
    shutil.copyfile(source/file,target/file)
m=json.loads((source/'sources.json').read_text())
parts=[dict(id=e['id'],name=e['name'],layer=e['layer'],files=m[e['id']]) for e in json.loads((source/'index.json').read_text())]
keys=set(k for p in parts for k in p['files'])
assert len(parts)==1531 and len(keys)==2180
assets=[
 ('20130619/isa_BP3D_4.0_obj_99.zip','ac7d9ab0b3d75b4c75445f0f39e3782f309bbb321d2191f449773107ae504793'),
 ('20110915/BodyParts3D_3.0_obj_99.zip','5ca7f9c4e1663174dfedc8d5a4e8f7efdc7779fd3df307c2c85a4f768ccc5edc')]
with tempfile.TemporaryDirectory() as temp:
    os.chdir(temp)
    g=P('isa_BP3D_4.0_obj_99')
    g.mkdir()
    P('raw').mkdir()
    for path,checksum in assets:
        arch=base/P(path).name
        if not arch.exists():
            urllib.request.urlretrieve('https://dbarchive.biosciencedbc.jp/data/bodyparts3d/'+path,arch)
        with arch.open('rb') as raw:
            if hashlib.file_digest(raw,'sha256').hexdigest()!=checksum:
                raise ValueError('Source archive changed. Review upstream data before regenerating models.')
        with zipfile.ZipFile(arch) as z:
            for name in z.namelist():
                key=P(name).stem
                if name.endswith('.obj') and key in keys:
                    (g/P(name).name).write_bytes(z.read(name))
                    keys.remove(key)
    assert not keys
    layers=[]
    for layer in ('skeleton','organs','arteries','veins','muscles','nerves','skin'):
        for variant in ([''] if layer=='skin' else ['','-lite']):
            generate(layer,parts,variant)
            layers.append(layer+variant)
    os.environ['MODELS']=str(target)
    subprocess.run(['node',str(base/'export.mjs'),*layers],check=True)
    subprocess.run(['node',str(base/'verify.mjs')],check=True)
    for f in [target/'index.json',*sorted(target.glob('*.glb'))]:
        print(f.name, 'identical' if f.read_bytes()==(source/f.name).read_bytes() else 'review differences')
