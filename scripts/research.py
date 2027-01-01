from pathlib import Path
import re,html
page="""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Research and performance | SOMA</title><link rel="stylesheet" href="research.css"><link rel="icon" href="mark.svg"><script type="module" src="bench.js"></script></head><body>
<header><a href="./"><img src="mark.svg" width="34" alt="">SOMA</a><nav><a href="./#imaging">CT &amp; MRI</a><a href="architecture.html">Architecture</a></nav></header>
<main>
<div class="eyebrow">SOMA 04 &nbsp; / &nbsp; RESEARCH EDITION</div>
<h1>Imaging performance</h1>
<p class="lead">The median time to compute three CT planes fell from 10.05 to 1.13 ms on our test machine. We checked the output against the previous viewer and independent imaging software.</p>
<section id="device"><div class="eyebrow">LOCAL CHECK</div><h2>Test this browser</h2>
<p id="status" role="status">Verify a synthetic CT, then time a 512 × 512 × 96 test volume. No patient files, sign up or data submission.</p>
<output id="local"></output><div class="tools"><button id="run">Run benchmark</button><button id="download" hidden>Save JSON</button><a href="./#phantom">Open test CT</a></div>
<details><summary>What the test measures</summary><p>A local worker checks CT intensities, grayscale pixels, mask cells and maximum intensity projection depths against fixed references. It then times three planes over 30 batches of four draws after five warmup batches. Times exclude file import, display and GPU presentation. The timing array uses about 48 MiB. Browser timer precision and device load affect results.</p></details></section>
<section><div class="eyebrow">PAIRED MEASUREMENTS</div><h2>What changed in v4</h2>
<p>Median compute time in milliseconds. Shorter bars are faster. Each row has its own scale.</p>
<div class="legend"><i></i> v3 <i></i> v4</div>"""
rows=[('CT import',214.57,49.51),('MRI import',211.36,30.17),('Three CT planes',10.048,1.126),('CT window adjustment',10.037,1.704),('Three MRI planes',3.692,.673),('Oblique MRI',8.401,3.174),('MRI with tissue map',2.052,.574),('CT insert segmentation',.3888,.0743),('Whole CT test volume',14.6097,1.2065),('3D body, full detail',121.02,91.61),('3D lung, full detail',141.47,93.36)]
for name,a,b in rows:
 page+=f'<div class="chart"><div>{name}<strong>{a/b:.2f}×</strong></div><div><span></span><b>{a:g}</b></div><div><span style="width:{b/a*100:.3f}%"></span><b>{b:g}</b></div></div>'
page+="""<details><summary>Inputs, methods and limitations</summary>
<p>Node 24.24 on Linux x64. Alternating baseline and candidate order. Each median compares the same input with SOMA v3. Imports use 12 pairs of 512 × 512 × 64 synthetic CT and MR studies in memory. Slice drawing uses 60 pairs with preallocated buffers. CT uses 512 × 512 × 96, MRI uses 256 × 256 × 160 and oblique MRI uses 192 × 192 × 96. The tissue test uses the MNI average at 65% map opacity. Segmentation uses 21 pairs with 5,785 and 301,056 selected voxels. The anatomy tests compare a software renderer across 21 poses per view at full detail.</p>
<p>Tail latency varied between runs. In 12 paired uncompressed 32 MiB NIfTI reads, p90 rose from 51.14 to 72.84 ms despite a lower median. In a second run with 40 pairs, p90 fell from 56.95 to 46.95 ms. Keep checking this on real devices. The 3D improvements apply only to the CPU fallback. Neither these tests nor the local speed check measure end to end frame rates, hardware compatibility, or clinical performance.</p></details>
</section><p>101 automated tests and 10 full resolution repeats passed. For 81 projections, all 224,722 tested jumps to source coordinates matched the independent NumPy reference. <a href="architecture.html">Read the validation record</a>.</p><section><div class="eyebrow">IMAGING ENGINEERING</div><h2>Where the next gains are</h2>
<p>Cornerstone uses a shared image cache to avoid maintaining multiple volume copies. SOMA now streams compressed NIfTI bytes into a single payload and retains only the displayed projection and its depth indices. The next size constraint is the 128 MiB study limit. Evaluate bounded storage for large volumes before raising it. <a href="https://www.cornerstonejs.org/docs/concepts/cornerstone-core/voxelmanager/">Cornerstone voxel management</a></p>
<p>VTK.js v38 adds WebGPU oblique reslicing, curved planar reformation, shadows and segmentation outlines. For SOMA, keep the CPU as a reference. Test future GPU projections against every reference depth and the original volume before using them for navigation. <a href="https://www.kitware.com/vtk-js-v38-expands-webgpu-imaging-and-mesh-processing/">Kitware release notes</a></p>
</section><article id="models"><div class="eyebrow">RESEARCH REVIEW</div>"""
for block in Path('docs/research/clinical.md').read_text().strip().split('\n\n'):
 if block.startswith('1. '):
  page+='<ol>'+''.join('<li>'+html.escape(line[3:])+'</li>' for line in block.splitlines())+'</ol>'
  continue
 tag='h2' if block.startswith('# ') else 'h3' if block.startswith('## ') else 'h4' if block.startswith('### ') else 'p'
 text=html.escape(block.lstrip('# '))
 text=re.sub(r'\[([^\]]+)\]\((https://[^)]+)\)',r'<a href="\2" rel="noreferrer">\1</a>',text)
 page+=f'<{tag}>{text}</{tag}>'
page+='</article><footer><a href="architecture.html">Architecture and validation</a><a href="./">Return to SOMA</a></footer></main></body></html>'
Path('dist/research.html').write_text(page)
