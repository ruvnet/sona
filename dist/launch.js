// Direct imaging links don't load a renderer, anatomy index, or model assets.
// Closing imaging starts the atlas once. Hash changes cannot replace an open study.
const studio=document.getElementById('studio'),app=document.getElementById('app');
const hash=location.hash;
const volume=hash==='#volume'||hash==='#volumeCT'
const oblique=hash==='#oblique'||hash==='#obliqueCT'
const imaging=hash==='#signals'||oblique||volume||hash==='#compare'||hash==='#lab'||hash==='#imaging'||hash==='#phantom'||hash==='#segments';
function failed(){
 studio.hidden=false;
 app.inert=true;
 studio.innerHTML='<div style="padding:2rem">Could not load the viewer. <a href="./" style="color:#8aeaff">Retry atlas</a></div>';
}
async function body(){
 app.hidden=false;app.inert=false;studio.hidden=true;
 document.querySelectorAll('img[data-atlas]').forEach(img=>img.src=img.dataset.atlas);
 try{await import('./app.js')}catch{failed()}
}
if(hash==='#photo'){
 app.hidden=true;app.inert=true
 const slot=document.getElementById('photoStudio')
 slot.hidden=false;slot.innerHTML='<div role="status" style="margin:auto;padding:20px">Opening photo overlay…</div>'
 import('./photo/index.js').then(({mountPhoto})=>mountPhoto(slot,()=>{
   if(location.hash==='#photo')history.replaceState(null,'',location.pathname+location.search)
   body().then(()=>document.getElementById('photoTab').focus())
 })).catch(()=>{slot.hidden=true;failed()})
}else if(imaging){
 app.hidden=true;studio.hidden=false;
 studio.innerHTML='<div role="status" style="display:grid;place-content:center;min-height:100%;color:#85d9e8">Opening Imaging Studio…</div>';
 import('./mri/index.js').then(({mountMRI})=>mountMRI(studio,()=>{
   history.replaceState(null,'',location.pathname+location.search);
   body().then(()=>document.getElementById('mri').focus());
 },(hash==='#segments'||hash==='#compare'||hash==='#volumeCT'||hash==='#obliqueCT')?'segments':hash==='#phantom'?'phantom':'atlas',oblique?'oblique':volume?'volume':hash==='#compare'?'compare':hash==='#signals'?'signals':hash==='#lab')).catch(failed);
}else body();
