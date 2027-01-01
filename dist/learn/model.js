import {neuro,neuroRefs} from './neuro.js'
import {organs,organRefs} from './organs.js'
import {paths,pathRefs} from './paths.js'
import {groups} from './groups.js'
import {cycles} from './cycles.js'

export const portals=['brain','organs','functions']
export const families={
 Cortex:'#42dfcc',Movement:'#ffbb59','Sensory pathways':'#78c8ff','Memory and emotion':'#f393d5',Connections:'#91a3fa',Brainstem:'#4bd8e8',Hormones:'#ffae60','Fluid spaces':'#4dd3ff','Eye and orbit':'#bcc4ff',
 Digestive:'#ffb674',Cardiovascular:'#ff766f',Respiratory:'#fc9f9f',Urinary:'#b798ff',Endocrine:'#f5e472',Immune:'#ed8eca',Senses:'#7ccfff',Reproductive:'#8de3c6',Muscular:'#f58c77'
}
export const parentOf=new Map(groups.flatMap(g=>g.ids.map(id=>[id,g.name])))
export const fact=m=>neuro[m.name]||organs[m.name]
export const source=m=>neuro[m.name]?neuroRefs[neuro[m.name].ref]:organRefs[organs[m.name]?.ref]
export const family=m=>fact(m)?.family||m.system
export const help=p=>pathRefs[p.ref]
export const neural=m=>m.layer==='nerves'||m.name==='Pituitary gland'
export const eye=m=>/eye|lacrimal|cornea|iris|vitreous|retina|lens|sclera/i.test(m.name)
const guides={
 brain:['Left precentral gyrus','Left hippocampus','Cerebellum','Hypothalamus','Left amygdala','Left occipital lobe','Corpus callosum','Medulla oblongata','Left optic nerve','Brain'],
 organs:['Heart','Left lung','Right lung','Liver','Stomach','Pancreas','Left kidney','Small intestine','Colon','Spleen','Left eye','Urinary bladder','Esophagus','Gallbladder']
}
export function color(m){
 const n=m.name
 if(m.layer==='nerves'){
  if(/occipital/.test(n))return '#9e82f2'
  if(/temporal gyrus|fusiform/.test(n))return '#ff8c79'
  if(/parietal|postcentral|angular|supramarginal/.test(n))return '#68b6ff'
  if(/Cerebellum/.test(n))return '#ec7ab5'
  if(/frontal gyrus|Orbital gyrus/.test(n))return '#45cdbb'
  if(/white matter/i.test(n))return '#799ab6'
 }
 if(n==='Heart')return '#ff695d'
 if(n==='Liver')return '#d27155'
 if(n==='Stomach')return '#ff9182'
 if(n==='Colon')return '#7ccac5'
 if(n==='Small intestine')return '#e79876'
 return families[family(m)]||'#84bcd6'
}
export const surface=m=>/gyrus|occipital lobe|lobule|insula|white matter|cerebellum/i.test(m.name)&&!/cingulate|parahippocampal|insula/i.test(m.name)
export function catalog(mode,items){
 if(mode==='functions')return paths
 const priority=m=>{const pos=guides[mode].indexOf(m.name);return pos===-1?100:pos}
 return items.filter(m=>mode==='brain'?neural(m):m.layer==='organs').sort((a,b)=>priority(a)-priority(b)||a.name.localeCompare(b.name))
}
export function motionFor(m){
 if(cycles[m.name])return cycles[m.name]
 if(m.name==='Heart')return {name:'Heartbeat',button:'Animate heartbeat',period:1050,caption:'Illustration of a pumping cycle. Timing and wall motion are schematic.'}
 if(/^(Left|Right) lung$/.test(m.name))return {name:'Breathing',button:'Animate breathing',period:4400,caption:'Illustration of lung expansion and recoil during breathing.'}
}
export const span=m=>Math.max(...m.min.map((v,i)=>m.max[i]-v))
export function entryList({mode,m,isolated,deep,items,path}){
 const focus={part:m,selected:true,color:m.layer==='nerves'?'#ffca55':m.name==='Heart'?'#ff5446':'#ff9d51',rim:'#ffedbe',order:3,opacity:1}
 if(isolated||m.name==='Brain'||m.name==='Skin')return [focus]
 if(m.name==='Right opponens pollicis'||/rectus femoris/.test(m.name)){
  const hand=m.name==='Right opponens pollicis'
  const bones=items.filter(q=>q.layer==='skeleton'&&(hand?
    q.center[0]<-.19&&q.center[1]<.97:
    q.name===m.name.split(' ')[0]+' femur'||q.name===m.name.split(' ')[0]+' patella'))
  return [...bones.map(part=>({part,color:'#82c6e0',opacity:.49,order:1})),focus]
 }
 const head=neural(m)||eye(m)||m.center[1]>1.48
 const inner=neural(m)&&!surface(m)
 const group=parentOf.get(m.id)
 const out=[],route=new Set(path?.steps.map(step=>step[0]))
 for(const part of items){
  if(part.id===m.id||part.name==='Brain')continue
  const child=parentOf.get(part.id)
  // Never submit the same anatomical triangles as both a group and its children.
  if(child&&child!=='Brain'&&child!==group||part.ids&&part.name===group)continue
  const brain=neural(part),org=part.layer==='organs'
  if(!brain&&!org)continue
  if(!head&&(brain||part.center[1]>1.48))continue
  if(head&&!brain&&part.center[1]<1.46)continue
  if(mode==='brain'&&!brain&&!/^(Left|Right) eye$/.test(part.name))continue
  if(mode==='organs'&&brain&&part.layer!=='organs')continue
  let opacity=.76,order=1
  if(mode==='brain'){
   opacity=surface(part)?deep?.055:inner?.17:.96:deep?.93:.82
   if(deep&&!surface(part))order=2
   if(/white matter/i.test(part.name)&&(inner||deep))continue
   if(!brain)opacity=inner?.25:.44
  }else{
   opacity=mode==='functions'?.12:group?.12:.68
   if(group&&group===child){opacity=.48;order=2}
   if(route.has(part.name)){opacity=.42;order=2}
   if(brain&&surface(part))opacity=.09
  }
  out.push({part,color:color(part),opacity,order})
 }
 return [...out,focus]
}
