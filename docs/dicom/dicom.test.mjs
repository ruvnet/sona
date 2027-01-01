import test from 'node:test';
import assert from 'node:assert/strict';
import {readSeries} from '../../dist/mri/dicom.js';
import {locate} from '../../dist/mri/volume.js';
import {fixture,element} from './fixture.mjs';

const files=(opts={})=>[2,0,1].map(i=>fixture(i,typeof opts==='function'?opts(i):opts));
const ds=(...values)=>['DS',values.join('\\')];
const cs=(...values)=>['CS',values.join('\\')];
const pair=opts=>[fixture(0),fixture(1,opts)];
const bad=async cases=>{for(const [name,opts] of Object.entries(cases))await assert.rejects(readSeries(files(opts)),Error,name);};
const sample=(v,...xyz)=>v.values[locate(v,...xyz)]*v.slope+v.bias;
for(const explicit of [false,true])for(const modality of ['CT','MR']){
  test((explicit?'Explicit':'Implicit')+' VR '+modality+' is spatially sorted and converted to RAS',async()=>{
    const progress=[];
    const v=await readSeries(files({explicit,modality}),{onProgress:t=>progress.push(t)});
    assert.equal(v.format,'DICOM');assert.equal(v.transform,'DICOM');assert.equal(v.unit,'mm');
    assert.equal(v.modality,modality);
    assert.deepEqual(v.dim,[4,3,3]);assert.deepEqual(v.step,[.75,1.5,2.5]);assert.deepEqual(v.offset,[-12.25,-23,30]);
    const ct=modality==='CT';
    assert.equal(v.intensityUnit,ct?'HU':'');
    assert.deepEqual(v.window,ct?{center:40,width:400}:undefined);
    assert.equal(sample(v,0,0,0),ct?-1013:11);
    assert.equal(sample(v,3,2,2),ct?-824:200);
    assert.equal(progress[0],0);assert.equal(progress.at(-1),1);
    assert.deepEqual(progress,[...progress].sort((a,b)=>a-b));
  });
}
test('Instance order is independent from physical order, and thickness is not slice spacing',async()=>{
  const v=await readSeries(files(i=>({tags:{0x00200013:['IS',20-i],0x00180088:null}})));
  assert.deepEqual(v.step,[.75,1.5,2.5]);assert.equal(v.values[0],0);assert.equal(v.values[24],200);
});
test('Sagittal scan with normal along minus LPS X and anisotropic spacing',async()=>{
  const v=await readSeries(files(i=>({tags:{0x00200032:ds(10-2.5*i,20,30),0x00200037:ds(0,0,1,0,1,0)}})));
  assert.deepEqual(v.dim,[3,3,4]);assert.deepEqual(v.step,[2.5,1.5,.75]);
  assert.deepEqual(v.offset,[-10,-23,30]);
  assert.equal(v.values[locate(v,0,2,0)],0);assert.equal(v.values[locate(v,2,0,3)],211);
});
test('True oblique stack produces a larger grid with empty margins',async()=>{
  const v=await readSeries(files(i=>({tags:{0x00200032:ds(10,20-1.5*i,30+2*i),0x00200037:ds(1,0,0,0,.8,.6)}})));
  assert.ok(v.dim[1]>3&&v.dim[2]>3);
  assert.equal(locate(v,0,0,0),-1);
});
test('Signed 12 and 16 bit data and unused bit masking',async()=>{
  for(const [stored,raw,expected] of [[12,[0x8fff,0x8800,0xf7ff],[-1,-2048,2047]],[16,[65535,32768,32767],[-1,-32768,32767]]]){
    const v=await readSeries(files({signed:true,stored,pixel:(i,j)=>raw[j%3]}));
    assert.deepEqual([...v.values.slice(0,3)],expected);
  }
  const v=await readSeries(files({pixel:()=>0xfff0}));
  assert.equal(v.values[0],4080);
});
test('Padding is removed in stored space before varying slice calibrations',async()=>{
  const v=await readSeries(files(i=>({signed:true,pixel:(z,j)=>j-3,tags:{
    0x00280120:['SS',-3],0x00280121:['SS',-2],0x00281053:ds(2+i),0x00281052:ds(-1+i)
  }})));
  assert.equal(v.bias,0);assert.equal(v.slope,1);
  assert.deepEqual([...v.values.slice(0,5)],[NaN,NaN,-3,-1,1]);
  assert.deepEqual([...v.values.slice(24,29)],[NaN,NaN,-3,1,5]);
  assert.equal(v.low,-3);assert.equal(v.high,33);
  await assert.rejects(readSeries(files({tags:{0x00280120:['US',0],0x00280121:['US',4095]}})),/usable/);
});
test('First matching window is preserved and inconsistent window omitted',async()=>{
  const v=await readSeries(files({tags:{0x00281050:ds(-10,40),0x00281051:ds(300,800)}}));
  assert.deepEqual(v.window,{center:-10,width:300});
  const mixed=await readSeries(files(i=>({tags:{0x00281050:ds(30+i)}})));
  assert.equal(mixed.window,undefined);
});
test('Empty, partial, repeated, mixed and misaligned stacks rejected',async()=>{
  for(const list of [
    [],[fixture(1)],Array(1025).fill(fixture(0)),[fixture(0),fixture(0)],
    [fixture(0),fixture(2)], [fixture(0),fixture(1),fixture(3)],
    pair({explicit:false}),pair({modality:'MR'}),pair({cols:6}),pair({signed:true}),pair({stored:14}),
    pair({tags:{0x0020000d:['UI','2.27.123']}}),pair({tags:{0x0020000e:['UI','2.27.123']}}),
    pair({tags:{0x00200052:['UI','2.27.123']}}),pair({tags:{0x00200013:['IS','1']}}),
    pair({tags:{0x00200037:ds(-1,0,0,0,-1,0)}}),pair({tags:{0x00280030:ds(1.5,.9)}}),
    pair({tags:{0x00200032:ds(10,20,30)}}),pair({tags:{0x00200032:ds(10,20,36)}}),
    pair({tags:{0x00200032:ds(10.3,20,32.5)}}),pair({tags:{0x00200012:['IS','2']}}),
    pair({tags:{0x00180081:ds(10)}}),pair({tags:{0x00200100:['IS','2']}}),
    pair({meta:{0x00020003:['UI','2.25.10000']},tags:{0x00080018:['UI','2.25.10000']}}),
    files(i=>({tags:{0x00180088:null,0x00200032:ds(10,20,[30,32.5,37.5][i])}}))
  ])await assert.rejects(readSeries(list));
});
test('Only native, single frame, monochrome, classic CT and MR are accepted',async()=>{
  await bad({
    jpeg:{meta:{0x00020010:['UI','1.2.840.10008.1.2.4.50']}},
    bigEndian:{meta:{0x00020010:['UI','1.2.840.10008.1.2.2']}},
    deflated:{meta:{0x00020010:['UI','1.2.840.10008.1.2.1.99']}},
    enhanced:{meta:{0x00020002:['UI','1.2.840.10008.5.1.4.1.1.2.1']},tags:{0x00080016:['UI','1.2.840.10008.5.1.4.1.1.2.1']}},
    imageType:{tags:{0x00080008:cs('DERIVED','PRIMARY','AXIAL')}},
    localizer:{tags:{0x00080008:cs('ORIGINAL','PRIMARY','LOCALIZER')}},
    mosaic:{modality:'MR',tags:{0x00080008:cs('ORIGINAL','PRIMARY','M','MOSAIC')}},
    multiEnergy:{tags:{0x00189361:cs('YES')}},lossyHistory:{tags:{0x00282110:cs('01')}},
    burnedIn:{tags:{0x00280301:cs('YES')}},quadruped:{tags:{0x00102210:cs('QUADRUPED')}},
    frames:{tags:{0x00280008:['IS',2]}},temporal:{tags:{0x00200105:['IS',2]}},
    expectedCount:{tags:{0x00201002:['IS',4]}},rgb:{tags:{0x00280004:cs('RGB')}},
    mono1:{tags:{0x00280004:cs('MONOCHROME1')}},samples:{tags:{0x00280002:['US',3]}},
    floating:{tags:{0x7fe00008:['OF',Buffer.alloc(4)]}},bytePixels:{tags:{0x7fe00010:['OB',Buffer.alloc(24)]}},
    shortPixels:{tags:{0x7fe00010:['OW',Buffer.alloc(22)]}},signed:{tags:{0x00280103:['US',2]}},
    allocated:{tags:{0x00280100:['US',8]}},stored:{stored:11},highbit:{tags:{0x00280102:['US',15]}}
  });
});
test('Bad orientation, units, padding and windows rejected',async()=>{
  await bad({
    tilt:{tags:{0x00181120:ds(15)}},emptyUID:{tags:{0x0020000e:['UI','']}},invalidUID:{tags:{0x00200052:['UI','2.25.01']}},
    nonnumeric:{tags:{0x00280030:ds('NaN',1)}},spacing:{tags:{0x00280030:ds(0,1)}},
    duplicateAxis:{tags:{0x00200037:ds(1,0,0,1,0,0)}},badCosines:{tags:{0x00200037:ds(2,0,0,0,1,0)}},
    missingPosition:{tags:{0x00200032:null}},invalidOrigin:{tags:{0x00200032:ds(1,2,3,4)}},
    ctMissingScale:{tags:{0x00281053:null}},ctMissingCalibration:{tags:{0x00281053:null,0x00281052:null}},
    ctUnit:{tags:{0x00281054:['LO','US']}},mrUnit:{modality:'MR',tags:{0x00281054:['LO','HU']}},
    slope:{tags:{0x00281053:ds(0)}},bias:{tags:{0x00281052:ds('1E999')}},
    padding:{tags:{0x00280120:['US',4096]}},missingPadding:{tags:{0x00280121:['US',3]}},
    range:{tags:{0x00280120:['US',4],0x00280121:['US',3]}},vr:{tags:{0x00280120:['SS',0]}},
    width:{tags:{0x00281051:ds(0)}},missingWidth:{tags:{0x00281051:null}},
    lut:{tags:{0x00283000:['SQ',Buffer.alloc(0)]}},nonlinear:{tags:{0x00281056:cs('SIGMOID')}}
  });
});
test('Corrupt Part 10 boundaries, duplicate tags and malformed metadata rejected',async()=>{
  const b=Buffer.from(await fixture(0).arrayBuffer());
  const mutate=(offset,n)=>{const a=Buffer.from(b);a.writeUInt32LE(n,offset);return a;};
  for (const bytes of [
    b.subarray(0,100),b.subarray(0,b.length-2),mutate(128,0),mutate(140,0),mutate(140,65537),
    mutate(b.length-28,0xffffffff),mutate(b.length-28,23),Buffer.concat([b,element(0x7fe00010,'OW',Buffer.alloc(24))]),
    Buffer.concat([b,Buffer.alloc(1)])
  ])await assert.rejects(readSeries([new Blob([bytes]),fixture(1)]));
  await bad({
    version:{meta:{0x00020001:['OB',Buffer.from([0,0])]}},missingImpl:{meta:{0x00020012:null}},
    classMismatch:{meta:{0x00020002:['UI','1.2.3.4']}},instanceMismatch:{meta:{0x00020003:['UI','1.2.3.4']}}
  });
});
test('Limits apply before payload decoding, progress is cancellable, and failures carry no file data',async()=>{
  const large=new Blob([new Uint8Array(8*1024*1024)]);
  await assert.rejects(readSeries(Array(17).fill(large)),/128 MiB/);
  await assert.rejects(readSeries([new Blob([large,'x']),fixture(1)]),/8 MiB/);
  const controller=new AbortController();
  await assert.rejects(readSeries(files(),{signal:controller.signal,onProgress:t=>{if(t>=.5)controller.abort('SENSITIVE');}}),
    err=>err.name==='AbortError'&&!err.message.includes('SENSITIVE'));
  class BrokenFile extends Blob{async arrayBuffer(){throw new Error('SENSITIVE');}}
  await assert.rejects(readSeries([new BrokenFile(),fixture(1)]),err=>!err.message.includes('SENSITIVE'));
  const v=await readSeries(files({tags:{0x00100010:['PN','SENSITIVE'],0x00100020:['LO','SENSITIVE']}}));
  assert.ok(!JSON.stringify(v).includes('SENSITIVE'));
  assert.ok(!JSON.stringify(v).includes('2.25.100'));
});
