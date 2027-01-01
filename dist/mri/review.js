import {spacing} from './motion.js';
import {locate} from './volume.js';
export const titles={segmentMR:'Brain MRI · Model',segments:'Synthetic CT · Model',shapes:'Synthetic CT · Shapes',pair:'NIfTI · Label review',atlas:'MNI152 · T1 reference',phantom:'CT · Synthetic phantom',nifti:'NIfTI · Local volume',dicom:'DICOM · Local series'};
export const label=(kind,vol)=>kind==='dicom'?vol.modality+' · DICOM series':titles[kind];
export const round=v=>+v.toPrecision(6);
export function describe(vol){
 const factor=spacing(vol);
 const names=vol.transform!=='storage';
 const xy=factor?factor.map(round).join(' × ')+' mm':'Units unknown';
 return [
  ['Source grid',vol.native.join(' × ')],
  ['View grid',vol.dim.join(' × ')],
  ['View spacing',xy],
  ['Axes',names?'RAS · '+vol.transform:'IJK · Unknown orientation'],
  ['Sampling',vol.resampled?'Resampled · Nearest voxel':'Native grid'],
  ['Intensity',vol.intensityUnit==='HU'?'Hounsfield units':'Image values']
 ];
}
export function review(vol,kind,pos,records,win,region,overlay){
 const index=locate(vol,...pos),val=vol.values[index]*vol.slope+vol.bias;
 const known=vol.transform!=='storage';
 return {
   schema:'soma.review.1',use:'Research only. Unvalidated for diagnosis or treatment.',
   source:label(kind,vol),format:kind,modality:vol.modality|| (kind==='atlas'?'MR':null),
   grid:{native:vol.native,display:vol.dim,axes:known?'RAS':'IJK',
    sourceTransform:vol.transform,spatialUnit:vol.unit||null,spacing:vol.step,origin:vol.offset,
    nativeToWorld:known?vol.matrix:null,nativeOrigin:known?vol.origin:null,
    resampled:!!vol.resampled,sampling:'nearest voxel',intensityUnit:vol.intensityUnit||'image value'},
   cursor:{displayIndex:pos.slice(),scaledValue:Number.isFinite(val)?val:null},
   display:{window:win,tissueOverlay:overlay},
   measurementConvention:'Display plane coordinates start at zero at bottom left. Slice numbers start at one. Region seeds are native indices starting at zero.',
   measurements:records,region:region||null,
   limitations:['Measurements are estimates. Verify source units and orientation.','A regular stack can still be incomplete. No registration with the atlas.','No diagnosis, disease prediction or exclusion.'],
   ...(kind==='phantom'?{syntheticReference:vol.check}:{})
 };
}
export function reportText(doc){
 const lines=['SOMA    /    IMAGING STUDIO','Research worksheet',doc.use,'',doc.source,
  doc.grid.display.join(' × ')+' samples    '+doc.grid.axes,
  'Spacing    '+doc.grid.spacing.map(round).join(' × ')+' '+(doc.grid.spatialUnit||'units unknown'),
  'Intensity    '+doc.grid.intensityUnit,
  'Window    '+round(doc.display.window.width)+'    Level    '+round(doc.display.window.center),
  '','Measurements    '+doc.measurements.length];
 for(const entry of doc.measurements){
  const stat=entry.stats;
  const value=entry.distanceMm!=null?round(entry.distanceMm)+' mm':entry.angleDeg!=null?round(entry.angleDeg)+'°':
    stat?'Mean '+round(stat.mean)+' '+stat.unit+'    SD '+round(stat.sd)+'    n '+stat.n+
      '\nRange '+round(stat.min)+' to '+round(stat.max)+(stat.areaMm2!=null?'    Area '+round(stat.areaMm2)+' mm²':''):'';
  lines.push(entry.type.toUpperCase()+'    '+entry.plane+'    Slice '+entry.slice,value,'');
 }
 const r=doc.region;
 if(r){
  lines.push('3D connected region',r.voxelCount+' voxels'+(r.volume!=null?'    '+round(r.volume)+' '+r.unit:''),
   'Range '+r.lower+' to '+r.upper+'    Native seed '+r.seed.join(', '));
  if(r.touchesBoundary)lines.push('Region reaches a volume edge and may be incomplete.');
 }
 if(doc.segmentation){
  const seg=doc.segmentation
  lines.push('',seg.source,seg.task+' · Volumes count labeled voxels. Edge labels may be incomplete.')
  for(const x of seg.structures)lines.push(x.id+'   '+x.name+'   '+x.volumeML+' mL   '+x.voxels+' voxels'+(x.touchesEdge?'   Edge':''))
 }
 if(doc.syntheticReference)lines.push('Synthetic CT check    '+doc.syntheticReference.voxels.toLocaleString('en')+' matching voxels');
 return [...lines,'',...doc.limitations].join('\n');
}

// Width in CSS pixels for a physical distance on the active image plane.
// This describes source spacing, not physical monitor calibration.
export function scaleBar(vol,axis,pixelWidth,space){
 const step=spacing(vol);
 if(!step||!(space>=165)||!(pixelWidth>0))return null;
 const pxPerMM=pixelWidth/(vol.dim[axis]*step[axis]);
 const maxLength=Math.min(space*.22,100)/pxPerMM;
 if(!(maxLength>0)||!Number.isFinite(maxLength))return null;
 const power=10**Math.floor(Math.log10(maxLength));
 const length=[5,2,1].map(v=>v*power).find(x=>x<=maxLength);
 return length?{label:round(length)+' mm',width:length*pxPerMM}:null;
}
