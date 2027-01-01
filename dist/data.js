import {groups} from './learn/groups.js'
import {neuro} from './learn/neuro.js'
import {organs} from './learn/organs.js'
export const defaults={
 skeleton:['Skeletal',true,84],muscles:['Muscular',false,85],organs:['Organs',true,86],
 arteries:['Arteries',true,67],veins:['Veins',true,60],nerves:['Neural',true,53],skin:['Skin',true,19]
}
export const facts={
 Heart:'A muscular pump that sends blood to the lungs and the rest of the body.',
 Brain:'Processes sensory signals and coordinates movement, memory and thought.',
 Skull:'The bones of the head surround the brain and support the face.',
 Liver:'Processes nutrients from the digestive tract and produces bile.',
 Stomach:'Mixes food with acid and enzymes before passing it into the small intestine.',
 Pancreas:'Produces digestive enzymes and hormones including insulin.',
 Spleen:'Filters blood and helps mount an immune response.',
 Sternum:'A flat bone at the front of the chest where the clavicles and rib cartilages attach.',
 Trachea:'Conducts air from the larynx toward the two main bronchi.',
 'Bronchial tree':'The branching airways that conduct air into the lungs.',
 Colon:'Absorbs water as digested material passes through the large intestine.',
 'Small intestine':'The main site of nutrient absorption in the digestive tract.',
 'Urinary bladder':'Stores urine until it leaves the body.',
 Skin:'The outer surface is shown as a translucent shell for anatomical context.',
 Pelvis:'The pelvic girdle transfers weight between the spine and lower limbs.',
 'Rib cage':'The ribs and sternum form a protective framework around the heart and lungs.',
 Spine:'A column of vertebrae that supports the trunk and surrounds the spinal canal.',
 Mandible:'The lower jaw supports the lower teeth and moves during chewing.',
 Aorta:'Carries blood from the left ventricle toward the systemic circulation.',
 kidney:'Filters blood and helps regulate fluid balance by producing urine.',
 lung:'Contains branching airways and air sacs where oxygen and carbon dioxide are exchanged.',
 clavicle:'Connects the sternum to the shoulder blade and supports the shoulder.',
 humerus:'The long bone that connects the shoulder and elbow.',
 scapula:'The shoulder blade forms part of the shoulder joint.',
 femur:'The thigh bone connects the hip to the knee.',
 tibia:'The larger weight bearing bone in the lower leg.',
 patella:'The kneecap protects the front of the knee joint.'
}
export function prepare(data){
 const ids=new Set(data.map(m=>m.id))
 for(const g of groups)if(!ids.has(g.id)&&g.ids.every(id=>ids.has(id)))data.push({...g})
 const list=data.filter(m=>m.layer==='skeleton')
 const grouped=[
  ['Skull',list.filter(m=>m.min[1]>1.484&&!/cartilage|hyoid|vertebra|atlas|axis/i.test(m.name))],
  ['Rib cage',list.filter(m=>/\brib\b|sternum|costal cartilage/i.test(m.name))],
  ['Pelvis',list.filter(m=>/hip bone|sacrum|coccyx/i.test(m.name))],
  ['Spine',list.filter(m=>/vertebra|^atlas$|^axis$|sacrum|coccyx/i.test(m.name))]
 ]
 for(let [name,ms] of grouped)if(ms.length)data.push({id:name,name,ids:ms.map(m=>m.id),layer:'skeleton',min:[0,1,2].map(i=>Math.min(...ms.map(m=>m.min[i]))),max:[0,1,2].map(i=>Math.max(...ms.map(m=>m.max[i])))})
 for(let m of data){
  m.short=m.name.replace(/^(Right|Left) /,'')
  m.system=defaults[m.layer][0]
  m.description=neuro[m.name]?.role||organs[m.name]?.role||facts[m.name]||facts[m.short]||''
  m.center=m.min.map((n,i)=>(n+m.max[i])/2)
  m.thumb=['liver','kidney','clavicle','skull','stomach','lung'].includes(m.short.toLowerCase())?m.short.toLowerCase():m.layer
 }
 return data
}
