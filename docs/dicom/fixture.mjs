// Synthetic Part 10 files for unit tests. No clinical or identifying information.
import {Buffer} from 'node:buffer';
function short(n){const b=Buffer.alloc(2);b.writeUInt16LE(n);return b;}
function long(n){const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;}
export function element(tag,vr,value,explicit=true){
  let data=Buffer.isBuffer(value)?value:vr==='US'||vr==='SS'?short(value&65535):vr==='UL'?long(value):Buffer.from(String(value),'ascii');
  if(data.length&1)data=Buffer.concat([data,Buffer.from([vr==='UI'?0:32])]);
  const fields=[short(tag>>>16),short(tag&65535)];
  if(explicit){
    fields.push(Buffer.from(vr));
    if(['OW','OB','SQ','UN','OF','OD','UT','UC','UR'].includes(vr))fields.push(short(0),long(data.length));
    else fields.push(short(data.length));
  }else fields.push(long(data.length));
  return Buffer.concat([...fields,data]);
}
export function fixture(index,opts={}){
  const mr=opts.modality==='MR',explicit=opts.explicit!==false;
  const sop=mr?'1.2.840.10008.5.1.4.1.1.4':'1.2.840.10008.5.1.4.1.1.2';
  const uid='2.25.'+(10000+index);
  const meta={
    0x00020001:['OB',Buffer.from([0,1])],0x00020002:['UI',sop],0x00020003:['UI',uid],
    0x00020010:['UI',explicit?'1.2.840.10008.1.2.1':'1.2.840.10008.1.2'],0x00020012:['UI','2.25.987654'],
    ...opts.meta
  };
  const rows=opts.rows||3,cols=opts.cols||4,stored=opts.stored||12;
  const pixels=Buffer.alloc(rows*cols*2);
  for(let i=0;i<rows*cols;i++)pixels.writeUInt16LE((opts.pixel?.(index,i)??(100*index+i))&65535,2*i);
  const dataset={
    0x00080008:['CS',mr?'ORIGINAL\\PRIMARY\\M':'ORIGINAL\\PRIMARY\\AXIAL'],
    0x00080016:['UI',sop],0x00080018:['UI',uid],0x00080060:['CS',mr?'MR':'CT'],
    0x00180050:['DS','1.5'],0x00180088:['DS','2.5'],
    0x0020000d:['UI','2.25.100'],0x0020000e:['UI','2.25.101'],
    0x00200013:['IS',index+1],
    0x00200032:['DS',[10,20,30+2.5*index].join('\\')],0x00200037:['DS',[1,0,0,0,1,0].join('\\')],
    0x00200052:['UI','2.25.102'],0x00280002:['US',1],0x00280004:['CS','MONOCHROME2'],
    0x00280010:['US',rows],0x00280011:['US',cols],0x00280030:['DS',[1.5,.75].join('\\')],
    0x00280100:['US',16],0x00280101:['US',stored],0x00280102:['US',stored-1],0x00280103:['US',opts.signed?1:0],
    ...(!mr?{0x00281050:['DS','40'],0x00281051:['DS','400'],0x00281052:['DS','-1024'],0x00281053:['DS','1']}:{}),
    0x7fe00010:['OW',pixels],
    ...opts.tags
  };
  const encode=(fields,mode)=>Buffer.concat(Object.entries(fields).filter(([,v])=>v!==null).sort(([a],[b])=>Number(a)-Number(b)).map(([tag,[vr,value]])=>element(Number(tag),vr,value,mode)));
  const head=encode(meta,true);
  return new Blob([Buffer.alloc(128),Buffer.from('DICM'),element(0x00020000,'UL',head.length),head,encode(dataset,explicit)]);
}
