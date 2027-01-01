// Display anchors projected from atlas bounding box centres. Labels are
// navigation shortcuts. No coordinate or photo data is encoded in a link.
const labels={
 atlas:[['Brain','Brain',539,192],['Heart','Heart',570,637],['Stomach','Stomach',594,817],['Pelvis','Pelvis',540,1158],['Knee','Right patella',426,1821]],
 skeleton:[['Skull','Skull',539,214],['Sternum','Sternum',540,612],['Arm','Left humerus',807,699],['Pelvis','Pelvis',540,1158],['Femur','Right femur',413,1513],['Tibia','Left tibia',641,2097]],
 organs:[['Heart','Heart',570,637],['Lung','Right lung',449,611],['Stomach','Stomach',594,817],['Liver','Liver',526,807],['Bladder','Urinary bladder',539,1221]],
 brain:[['Brain','Brain',539,192],['Motor cortex','Left precentral gyrus',584,124],['Cerebellum','Cerebellum',539,235],['Optic nerve','Left optic nerve',562,212]],
 vessels:[['Carotid','Right common carotid artery',519,463],['Aorta','Arch of aorta',560,535],['Arm artery','Left brachial artery',792,748],['Femoral','Right femoral artery',467,1444]],
 muscles:[['Chest','Sternocostal part of right pectoralis major',405,636],['Biceps','Long head of left biceps brachii',796,721],['Thigh','Left rectus femoris',692,1525],['Shin','Left tibialis anterior',669,2133]]
}
export function markers(system){
 return labels[system].map(([label,name,x,y],i)=>{
  const page=system==='brain'||name==='Brain'?'brain':system==='organs'||['Heart','Stomach'].includes(name)?'organs':'structure'
  return {label,name,point:[x,y],left:i%2===0,href:'./#'+page+'/'+encodeURIComponent(name)}
 })
}
