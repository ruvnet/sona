// Local session encryption. SOMA10, 16 byte salt, 12 byte nonce, authenticated ciphertext.
const enc=new TextEncoder(),magic=enc.encode('SOMA10')
const check=(ok)=>{if(!ok)throw Error('Invalid session')}
export const locked=bytes=>magic.every((x,i)=>bytes[i]===x)
async function key(password,salt){
 check(typeof password==='string'&&password.length>=12&&password.length<=256)
 const raw=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,hash:'SHA-256',iterations:600000},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function seal(plain,password){
 const header=crypto.getRandomValues(new Uint8Array(34))
 header.set(magic)
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv:header.slice(22),additionalData:header},await key(password,header.slice(6,22)),enc.encode(plain))
 const out=new Uint8Array(header.length+cipher.byteLength)
 out.set(header);out.set(new Uint8Array(cipher),34)
 return out
}
export async function unseal(bytes,password){
 check(locked(bytes)&&bytes.length>50&&bytes.length<=8000100)
 const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(22,34),additionalData:bytes.slice(0,34)},await key(password,bytes.slice(6,22)),bytes.subarray(34))
 return new TextDecoder('utf-8',{fatal:true}).decode(data)
}
export function compatible(a,b){
 return !!(a&&b&&a!==b&&!a.imported&&!b.imported&&a.key!=null&&a.key===b.key&&a.z===b.z&&a.pixels&&b.pixels&&a.pixels.width===b.pixels.width&&a.pixels.height===b.pixels.height)
}
export function render(a,b,mode,amount,out){
 check(compatible(a,b))
 const x=a.pixels.data,y=b.pixels.data,W=a.pixels.width,cut=Math.round(amount*W/100)
 let count=0
 for(let i=0;i<x.length;i+=4){
  if(mode==='diff'){
   const delta=Math.max(Math.abs(x[i]-y[i]),Math.abs(x[i+1]-y[i+1]),Math.abs(x[i+2]-y[i+2]))
   if(delta>amount){
    count++;out[i]=255;out[i+1]=Math.max(30,234-delta);out[i+2]=50
   }else out[i]=out[i+1]=out[i+2]=x[i]*.26
  }else{
   const weight=mode==='blend'?amount/100:(i/4)%W<cut?1:0
   for(let k=i;k<i+3;k++)out[k]=Math.round(x[k]*weight+y[k]*(1-weight))
  }
  out[i+3]=255
 }
 return count
}
