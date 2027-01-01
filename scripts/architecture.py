from pathlib import Path
import html,re
src = Path('docs/ADR-SOMA.md').read_text()
page = '''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SOMA | Architecture</title><link rel="icon" href="mark.svg"><style>
@font-face{font-family:Body;src:url(fonts/body.woff2)}@font-face{font-family:Display;src:url(fonts/display.woff2)}
body{margin:auto;max-width:770px;padding:40px 6% 90px;background:#07121e;color:#c2d3e2;font:16px/1.7 Body,sans-serif}a{color:#55e5ff;text-underline-offset:4px}header{display:flex;align-items:center;gap:14px;font:600 16px Display}h1,h2{font:600 42px/1.2 Display;color:white}h2{font-size:24px;border-top:1px solid #253b50;padding-top:32px;margin-top:42px}small{color:#86afc3;letter-spacing:2px;font:12px monospace}nav{display:flex;flex-wrap:wrap;gap:10px 20px}
</style></head><body><header><img src="mark.svg" width="32" alt=""><a href="./">SOMA</a><small>ARCHITECTURE AND VALIDATION</small></header><nav><a href="mirror.html">Body Mirror</a><a href="./#segments">Scan labels</a><a href="SOMA-Adapters.zip" download>Local adapters</a><a href="./#photo">Photo overlay</a><a href="./#brain">Brain</a><a href="./#organs">Organs</a><a href="./#functions/memory">Memory journey</a></nav><p><a href="research.html">Run browser benchmark and read the research review</a></p>'''
for block in src.strip().split('\n\n'):
 tag='h1' if block.startswith('# ') else 'h2' if block.startswith('## ') else 'p'
 page+=f'<{tag}>'+html.escape(block.lstrip('# '))+f'</{tag}>'
page+='<h2>Reproduce the test</h2><nav><a href="./#phantom">Open synthetic CT</a><a href="mri/phantom-review.json">Example measurements</a></nav>'
page+='<h2>Technical references</h2><nav><a href="https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_C.7.6.2.html">DICOM geometry</a><a href="https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_C.11.2.html">Display window</a><a href="https://nifti.nimh.nih.gov/nifti-1/documentation/nifti1fields/nifti1fields_pages/qsform.html/document_view.html">NIfTI coordinates</a></nav>'
page+='<h2>Data and licenses</h2><nav>'
for url,name in [('models/CREDITS.txt','BodyParts3D'),('models/sources.json','Mesh provenance'),('mri/credit.txt','MRI reference'),('vendor/three.txt','Three.js'),('vendor/meshoptimizer.txt','Meshoptimizer'),('search/LICENSE.txt','RuVector'),('vendor/lucide.txt','Lucide'),('fonts/LICENSE.txt','Fonts')]:
 assert Path('dist',url).exists()
 page+=f'<a href="{url}">{name}</a>'
Path('dist/architecture.html').write_text(page+'</nav></body></html>')
