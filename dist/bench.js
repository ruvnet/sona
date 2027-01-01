const $=s=>document.querySelector(s);
let job,log,timer;
function stop(){
 clearTimeout(timer);job?.terminate();job=null;
 $('#run').disabled=false;
 $('#run').textContent='Run again';
}
function fail(msg){
 stop();
 $('#status').textContent=msg;
 $('#status').className='error';
 $('#download').hidden=true;
}
$('#run').onclick=()=>{
 if(job)return;
 $('#download').hidden=true;$('#run').disabled=true;$('#run').textContent='Testing…';
 $('#status').className='';
 $('#status').textContent='Checking the synthetic CT against independent references…';
 $('#local').textContent='';
 log={build:'SOMA 4',timestamp:new Date().toISOString(),input:'Synthetic CT and 512 × 512 × 96 test array',units:'ms per three planes in batches of four'};
 try{
  job=new Worker('./bench-worker.js',{type:'module'});
  job.onerror=job.onmessageerror=()=>fail('Test unavailable. Check worker and Web Crypto support.');
  job.onmessage=({data})=>{
    if(data.error){fail(data.error);return}
    if(data.checks){
      log.checks=data.checks;
      $('#status').textContent='Reference checks passed. Timing 120 three plane draws…';
    }
    if(data.timing){
      stop();log.timing=data.timing;
      $('#status').textContent='Passed · 301,056 CT values, display pixels and mask cells. All 14,336 projection depths matched.';
      $('#status').className='ok';
      const ms=n=>n>0?n.toFixed(2)+' ms':'Below timer resolution';
      $('#local').textContent='This browser    '+ms(log.timing.median)+' median    /    '+ms(log.timing.p95)+' p95';
      $('#download').hidden=false;
    }
  };
  timer=setTimeout(()=>fail('Benchmark timed out. Close other active tabs and retry.'),45000);
  job.postMessage({run:true});
 }catch{fail('This browser could not start the test.')}
};
$('#download').onclick=()=>{
 const a=document.createElement('a');
 a.download='SOMA4.json';
 a.href=URL.createObjectURL(new Blob([JSON.stringify(log,null,2)],{type:'application/json'}));
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000);
};
window.addEventListener('pagehide',stop);
