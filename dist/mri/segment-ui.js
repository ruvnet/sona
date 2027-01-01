import {previewCloud} from './point-cloud.js'
import {openMirror} from '../mirror/embed.js'
import {blendSegments} from './segments.js'
import {locate} from './volume.js'
const raw = (n)=>+n.toPrecision(5)
export function segmentUI(root,jump,schedule){
 const $=id=>root.getElementById(id),panel=$('labelPanel'),list=$('labelList')
 let vol=null,active=0,colors={},alpha=.6
 const labelName=it=>it.name[0].toUpperCase()+it.name.slice(1)
 function select(id){
  active=id
  $('allLabels').setAttribute('aria-pressed',!id)
  for(const el of list.children)el.setAttribute('aria-pressed',id===+el.dataset.key)
  if(id){
   const pt=colors[id].target
   jump(pt)
  }
  if(!alpha){$('lblOpacity').value=60;$('lblOpacity').oninput()}
  if(vol?.comparison){
   const q=vol.comparison
   $('lblDetails').textContent=id?('Shape overlap · Dice '+colors[id].dice.toFixed(3)):(q.onlyModel+' extra labels · '+q.missed+' missed. Select a label for its overlap score.')
  }
  schedule()
 }
 $('points3D').onclick=async()=>{
  const study=vol
  if(!study)return
  $('points3D').disabled=true
  $('points3D').textContent='Sampling label boundaries…'
  await new Promise(resolve=>setTimeout(resolve,30))
  try{if(vol===study&&panel.isConnected)openMirror({cloud:previewCloud(study),active:study.segments.rows.findIndex(r=>r.id===active)})}
  finally{$('points3D').disabled=false;$('points3D').textContent='Inspect labels in 3D'}
 }
 $('allLabels').onclick=()=>select(0)
 $('lblOpacity').oninput=()=>{
  alpha=+$('lblOpacity').value/100
  $('lblOpacity').style.setProperty('--fill',$('lblOpacity').value+'%')
  $('lblOpacityVal').textContent=$('lblOpacity').value+'%'
  schedule()
 }
 $('lblSearch').oninput=()=>{
  const q=$('lblSearch').value.trim().toLowerCase()
  let shown=0
  for(const btn of list.children){
   btn.hidden=!colors[btn.dataset.key].name.toLowerCase().includes(q)
   if(!btn.hidden)shown++
  }
  $('noLabels').hidden=shown>0
 }
 $('jumpLabels').onclick=()=>panel.scrollIntoView({block:'center'})
 function reset(input){
  vol=input?.segments?input:null
  active=0;colors={};list.replaceChildren()
  $('lblSearch').value='';$('noLabels').hidden=true
  $('jumpLabels').hidden=panel.hidden=!vol
  if(!vol)return
  const {task,rows}=vol.segments
  $('lblTitle').textContent=rows.length+(rows.length===1?' label':' labels')
  $('lblEngine').textContent=vol.engine
  $('changeStudy').textContent=vol.brain?'Open CT example':'Open MRI example'
  $('lblNotice').textContent=vol.demo?'Artificial CT for software testing. Shapes and predictions are not anatomy.':'Check that these files belong to the same study. Matching geometry cannot establish identity.'
  if(vol.brain)$('lblNotice').textContent='MNI152 population average. Predicted brain label for software testing only.'
  $('lblDetails').hidden=!vol.comparison
  $('compareLabels').hidden=!vol.alternate
  $('compareLabels').textContent=vol.predicted?'Show generated labels':'Show model output'
  $('lblOpacity').value=60;$('lblOpacity').oninput()
  for(const it of rows){
   colors[it.id]=it
   const btn=document.createElement('button')
   btn.dataset.key=it.id
   btn.innerHTML='<i></i><b></b><small></small>'
   btn.style.setProperty('--ink',it.color)
   btn.querySelector('b').textContent=labelName(it)+(it.edge?' *':'')
   btn.querySelector('small').textContent=raw(it.ml)+' mL'
   btn.title=it.count.toLocaleString('en')+' source voxels'+(it.edge?' · Reaches image edge':'')
   btn.onclick=()=>select(it.id)
   list.append(btn)
  }
  select(0)
 }
 function inspect(pos){
  if(!vol)return
  const id=vol.segments.values[locate(vol,...pos)]
  const name=id?labelName(colors[id]):id===0?'Background':'Outside'
  $('lblCursor').textContent=name
  $('lblCursor').style.color=colors[id]?.color||'var(--faint)'
  $('jumpLabels').textContent=active?labelName(colors[active]):'Labels'
 }
 return {reset,inspect,active:()=>active,select,key:()=>[active,alpha].join('.'),
  blend(k,pos,rgba){if(vol)blendSegments(vol,k,pos,rgba,active,alpha,colors)},
  report(){
   if(!vol)return null
   return {task:vol.segments.task,source:vol.engine,displayLabel:active||'all',opacity:alpha,
    structures:vol.segments.rows.map(({id,name,count,ml,edge,dice})=>({id,name,voxels:count,volumeML:raw(ml),touchesEdge:edge,...(dice!=null?{syntheticDice:raw(dice)}:{})}))}
  }}
}
