import {locatorTexture} from './motion.js';
// The same decoded slices as the 2D panes, using physical spacing.
// Viewer axes are R, P, S so the superior face looks toward the user.
export function makeLocator(root,panes,requestPaint) {
  const grid=root.querySelector('.grid');
  const button=root.querySelector('#spatial');
  const textures=[];
  const stage=root.querySelector('.locator');
  const cube=root.querySelector('.space');
  const faces=Array.from(cube.querySelectorAll('canvas'));
  let enabled=false,tilt=58,spin=-31,drag;
  const update=()=>cube.style.transform='rotateX('+tilt+'deg) rotateZ('+spin+'deg)';
  const focus=root.querySelector('#angle');
  function setFocus(on){
    grid.classList.toggle('focused',on);
    focus.setAttribute('aria-pressed',on);
    focus.querySelector('b').textContent=on?'All slices':'3D slices';
    requestPaint();
  }
  function toggle(on){
    setFocus(false);
    enabled=on;
    grid.classList.toggle('spatial',on);
    button.setAttribute('aria-pressed',on);
    requestPaint();
  }
  function reset(){
    tilt=58;spin=-31;update();
  }
  button.onclick=()=>toggle(!enabled);
  focus.onclick=()=>setFocus(!grid.classList.contains('focused'));
  stage.onpointerdown=e=>{
    if(e.button!==0 || !e.isPrimary)return;
    stage.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,tilt,spin];
  };
  stage.onpointermove=e=>{
    if(!drag||!e.isPrimary)return;
    tilt=Math.min(175,Math.max(5,drag[2]-(e.clientY-drag[1])*.6));
    spin=drag[3]+(e.clientX-drag[0])*.6;
    update();
  };
  stage.onlostpointercapture=()=>{drag=null;};
  stage.onkeydown=e=>{
    if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();e.stopPropagation();
    if(e.key==='ArrowUp')tilt=Math.min(175,tilt+8);
    if(e.key==='ArrowDown')tilt=Math.max(5,tilt-8);
    if(e.key==='ArrowLeft')spin-=8;
    if(e.key==='ArrowRight')spin+=8;
    update();
  };
  reset();
  function paint(volume,pos){
    if(!enabled)return;
    const lengths=volume.dim.map((v,k)=>v*volume.step[k]);
    const scale=Math.max(0,Math.min(stage.clientHeight,stage.clientWidth)-8)/Math.hypot(...lengths);
    const [x,y,z]=lengths.map(v=>v*scale);
    const [rx,ay,sz]=pos.map((v,k)=>((v+.5)/volume.dim[k]-.5)*lengths[k]*scale);
    const settings=[
      [x,y,'translateZ('+sz+'px)'],
      [x,z,'translateY('+(-ay)+'px) rotateX(-90deg)'],
      [y,z,'translateX('+rx+'px) rotateZ(-90deg) rotateX(-90deg)']
    ];
    faces.forEach((face,k)=>{
      const [width,height,transform]=settings[k];
      face.style.width=width+'px';
      face.style.height=height+'px';
      face.style.transform='translate(-50%, -50%) '+transform;
      if(face.dataset.key===panes[k].last)return;
      const source=panes[k].context.canvas;
      if(face.width!==source.width||face.height!==source.height){
        face.width=source.width;face.height=source.height;
        textures[k]=null;
      }
      const context=face.getContext('2d');
      if(volume.reference && volume.strides){
        textures[k]??=context.createImageData(face.width,face.height);
        locatorTexture(volume,k,pos,panes[k].image.data,textures[k].data);
        context.putImageData(textures[k],0,0);
      } else {
        context.drawImage(source,0,0);
      }
      face.dataset.key=panes[k].last;
    });
  }
  return {paint,reset};
}
