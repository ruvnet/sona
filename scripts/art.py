"""Generate the README figures from the shipped atlas and MNI152 volume."""
import base64, gzip, io
from pathlib import Path
from PIL import Image
import numpy as np
def embed(im,x,y,w,h,cls=''):
    data=io.BytesIO()
    im.save(data,'PNG',optimize=True)
    b=base64.b64encode(data.getvalue()).decode()
    return f'<image class="{cls}" x="{x}" y="{y}" width="{w}" height="{h}" xlink:href="data:image/png;base64,{b}"/>'
def svg(name,title,h,body):
    Path('docs/art/'+name+'.svg').write_text(f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1120" height="{h}" viewBox="0 0 1120 {h}" role="img" aria-labelledby="title">
<title id="title">{title}</title>
<defs>
<radialGradient id="halo"><stop stop-color="#15515d"/><stop offset="1" stop-color="#06111f"/></radialGradient>
<pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M0 32V0H32" fill="none" stroke="#244459" stroke-width=".85"/></pattern>
<style>
text{{font-family:DejaVu Sans, sans-serif;fill:#f1f9ff}}.mono{{font-family:DejaVu Sans Mono,monospace;fill:#76e6db;font-size:16px;letter-spacing:2px}}
@keyframes glide{{0%,100%{{transform:translateY(0)}}50%{{transform:translateY(328px)}}}}
@keyframes fade{{0%,15%,100%{{opacity:0}}48%,67%{{opacity:1}}}}
@keyframes trace{{to{{stroke-dashoffset:-60}}}}
.scan{{animation:glide 8s ease-in-out infinite}}.alt{{opacity:0;animation:fade 8s ease-in-out infinite}}.flow{{stroke-dasharray:8 7;animation:trace 4s linear infinite}}
@media (prefers-reduced-motion:reduce){{.scan,.alt,.flow{{animation:none}}}}
</style></defs>
<rect width="1120" height="{h}" fill="#06111f" rx="24"/>{body}</svg>''')
def upper(layer):
    im=Image.open('dist/photo/layers/'+layer+'.webp').convert('RGBA')
    return im.crop((0,0,1080,1044)).resize((540,522),Image.Resampling.LANCZOS)
svg('atlas','SOMA. Anatomical atlas with an animated change from the composite view to the skeleton.',440,f'''
<ellipse cx="783" cy="230" rx="330" ry="300" fill="url(#halo)"/>
<rect x="485" width="635" height="440" fill="url(#grid)" opacity=".65"/>
<g stroke="#416577" fill="none"><circle cx="780" cy="239" r="190"/><circle cx="780" cy="239" r="208" stroke-dasharray="2 9"/></g>
{embed(upper('atlas'),510,4,540,522)}
{embed(upper('skeleton'),510,4,540,522,'alt')}
<g class="scan"><path d="M544 65H1016" stroke="#73f9e2" stroke-width="10" opacity=".12"/><path d="M544 65H1016" stroke="#73f9e2" stroke-width="1.5"/></g>
<path d="M816 73L906 44H946M836 286L934 326H956" stroke="#ffa469" fill="none"/>
<g fill="#ffaf76"><circle cx="816" cy="73" r="4"/><circle cx="836" cy="286" r="4"/></g>
<g font-size="18"><text x="954" y="50">Cranium</text><text x="963" y="332">Ribs</text></g>
<text class="mono" x="53" y="77">rUv  /  BODY EXPLORER</text>
<text x="44" y="207" font-size="125" font-weight="bold" letter-spacing="-6">SOMA</text>
<text x="54" y="263" font-size="28">Anatomy · Imaging · Signals</text>
<path d="M54 316H434" stroke="#2d5868"/>
<text class="mono" x="54" y="360">01   ATLAS    /    07 SYSTEMS</text>
<text class="mono" x="54" y="393">02   STUDIO   /    LOCAL WASM</text>''')
v=np.frombuffer(gzip.open('dist/mri/t1.bin').read(),dtype='u1',offset=352).reshape(189,233,197)
out='<text x="36" y="44" class="mono">MNI152   /   T1 REFERENCE</text>'
for j,(label,a) in enumerate([('Axial',v[94,::-1,:]),('Coronal',v[::-1,116,:]),('Sagittal',v[::-1,:,98])]):
    x=195+j*365
    out+=f'<rect x="{x-165}" y="70" width="330" height="292" fill="#02060d" rx="12" stroke="#284654"/>'
    out+=embed(Image.fromarray(a),x-146,70,292,292)
    out+=f'<path class="flow" d="M{x-155} 216h310M{x} 80v272" stroke="#59ebda" opacity=".8"/><circle cx="{x}" cy="216" r="7" fill="none" stroke="#ffb468" stroke-width="2"/><text x="{x}" text-anchor="middle" y="401" font-size="22">{label}</text>'
svg('planes','Three orthogonal views through the same MNI152 reference voxel. Moving dashes highlight fixed crosshairs.',430,out)
