export const LOW_MEMORY=Object.freeze({pixelRatio:1,maxScanPage:32,maxCachedTextures:32,textureBytes:64*1024*1024,archiveCompression:0,antialias:false});
export function scanPageSize(value=LOW_MEMORY.maxScanPage){if(!Number.isInteger(value)||value<1)throw Error('Invalid page size');return Math.min(value,LOW_MEMORY.maxScanPage);}
export function textureBytes(texture){const image=texture?.image;const w=image?.width,h=image?.height;if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1)throw Error('Invalid texture dimensions');return w*h*4;}
export function createTextureBudget({maxEntries=LOW_MEMORY.maxCachedTextures,maxBytes=LOW_MEMORY.textureBytes}={}){
 if(!Number.isInteger(maxEntries)||maxEntries<0||!Number.isSafeInteger(maxBytes)||maxBytes<0)throw Error('Invalid texture budget');
 const entries=new Map();let bytes=0;
 const remove=(id,dispose=true)=>{const e=entries.get(id);if(!e)return false;entries.delete(id);bytes-=e.bytes;if(dispose)e.texture.dispose();return true;};
 return {get bytes(){return bytes;},get size(){return entries.size;},has:id=>entries.has(id),remove,
 touch(id){const e=entries.get(id);if(!e)return false;entries.delete(id);entries.set(id,e);return true;},
 add(id,texture){const size=textureBytes(texture);if(entries.has(id))throw Error('Duplicate texture');if(size>maxBytes||maxEntries===0)throw Error('Texture exceeds budget');while(entries.size>=maxEntries||bytes+size>maxBytes)remove(entries.keys().next().value);entries.set(id,{texture,bytes:size});bytes+=size;return texture;},
 clear(){for(const id of [...entries.keys()])remove(id);}
 };
}
export async function yieldToUI(signal){if(signal?.aborted)throw new DOMException('Aborted','AbortError');await new Promise(resolve=>setTimeout(resolve,0));if(signal?.aborted)throw new DOMException('Aborted','AbortError');}
export function performanceReport(samples){if(!Array.isArray(samples)||!samples.length||samples.some(x=>!Number.isFinite(x)||x<0))throw Error('Invalid samples');const sorted=[...samples].sort((a,b)=>a-b);return {count:sorted.length,mean:sorted.reduce((a,b)=>a+b,0)/sorted.length,p95:sorted[Math.ceil(sorted.length*.95)-1],max:sorted.at(-1)};}
