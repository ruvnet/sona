// This handoff is a one use same origin callback. No identifiers in navigation,
// storage, URLs or inter-window messages. The parent retains its current study.
export function openMirror(data){
 const dialog=document.createElement('dialog'),frame=document.createElement('iframe')
 dialog.setAttribute('aria-label','3D view')
 dialog.style.cssText='background:#07121e;padding:0;position:fixed;inset:0;margin:0;border:0;width:100%;max-width:100%;height:100%;max-height:100%;border-radius:0;overflow:hidden;'
 frame.style.cssText='display:block;width:100%;height:100%;border:0'
 frame.title='Body Mirror';frame.src='./mirror.html#view'
 frame.readOnce=()=>{const input=data;data=null;return input}
 const close=()=>dialog.close()
 frame.exitView=close
 dialog.addEventListener('close',()=>{
  window.removeEventListener('pagehide',close);data=null;frame.readOnce=null;frame.exitView=null
  frame.remove();dialog.remove()
 },{once:true})
 window.addEventListener('pagehide',close,{once:true})
 dialog.append(frame);document.body.append(dialog);dialog.showModal()
}
