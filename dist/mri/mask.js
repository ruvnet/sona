// New NIfTI 1 header. Never copy patient fields or extensions from a study.
// Keep the original native ordering, RAS affine, units and transform code.
const unitCodes={m:1,mm:2,'µm':3};
export function canExport(v){
 return !!(v&&v.transform!=='storage'&&unitCodes[v.unit]&&v.matrix&&v.origin&&
  v.nativeSpacing&&[1,2,3,4,5].includes(v.spaceCode)&&
  [...v.matrix.flat(),...v.origin,...v.nativeSpacing].every(x=>Number.isFinite(Math.fround(x))));
}
export function encodeMask(v,mask){
 if(!canExport(v))throw Error('Requires known orientation and spatial units.');
 const count=v.native.reduce((a,b)=>a*b,1);
 if(mask.length!==Math.ceil(count/8))throw Error('Mask size differs from the native shape.');
 const data=new Uint8Array(352+count);
 const head=new DataView(data.buffer);
 const i=(at,x)=>head.setInt16(at,x,true),f=(at,x)=>head.setFloat32(at,x,true);
 head.setInt32(0,348,true);
 i(40,3);
 for(let n=0;n<7;n++){i(42+2*n,v.native[n]??1);f(80+4*n,v.nativeSpacing[n]??1);}
 i(68,1002);i(70,2);i(72,8);f(76,1);f(108,352);f(112,1);
 data[123]=unitCodes[v.unit];f(124,1);i(254,v.spaceCode);
 for(let r=0;r<3;r++){
  for(let c=0;c<3;c++)f(280+16*r+4*c,v.matrix[r][c]);
  f(292+16*r,v.origin[r]);
 }
 data.set([110,43,49,0],344);
 for(let j=0;j<mask.length;j++){
  let bits=mask[j];
  if(bits)for(let k=0;k<8;k++,bits>>>=1)data[352+j*8+k]=bits&1;
 }
 return data;
}
