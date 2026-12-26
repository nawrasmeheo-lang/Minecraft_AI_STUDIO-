import {directorAssets} from './DirectorAssets.js';
const DB='mc-studio-assets',VERSION=1;
function open(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,VERSION);r.onupgradeneeded=()=>{const db=r.result;db.createObjectStore('pages');db.createObjectStore('heads');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Asset index database blocked'));});}
function tx(db,mode,fn){return new Promise((resolve,reject)=>{const t=db.transaction(['pages','heads'],mode);let value;try{value=fn(t);}catch(e){t.abort();reject(e);return;}t.oncomplete=()=>resolve(value);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error('Index transaction aborted'));});}
function get(db,store,key){return new Promise((resolve,reject)=>{const t=db.transaction(store);const r=t.objectStore(store).get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function valid(id){if(typeof id!=='string'||!id.trim()||id.length>256)throw Error('Invalid index identity');return id;}
export async function buildAssetIndex(id,paths,{signal,pageSize=128,onProgress}={}){
 valid(id);if(!Array.isArray(paths)||!Number.isInteger(pageSize)||pageSize<1||pageSize>512)throw Error('Invalid index input');
 const db=await open(),generation=crypto.randomUUID(),written=[];let published=false;try{
 const sorted=[...new Set(paths)].sort();for(let i=0;i<sorted.length;i+=pageSize){if(signal?.aborted)throw new DOMException('Aborted','AbortError');const page=sorted.slice(i,i+pageSize);if(page.some(p=>typeof p!=='string'||p.includes('..')||p.startsWith('/')))throw Error('Invalid resource path');const key=generation+':'+written.length;await tx(db,'readwrite',t=>t.objectStore('pages').put(page,key));written.push(key);onProgress?.(Math.min(i+pageSize,sorted.length),sorted.length);await new Promise(r=>setTimeout(r,0));}
 if(signal?.aborted)throw new DOMException('Aborted','AbortError');
 const old=await get(db,'heads',id);await tx(db,'readwrite',t=>t.objectStore('heads').put({generation,pages:written,count:sorted.length},id));
 published=true;if(old?.pages)await tx(db,'readwrite',t=>{for(const k of old.pages)t.objectStore('pages').delete(k);}).catch(()=>{});return {count:sorted.length,pages:written.length};
 }catch(e){if(!published)await tx(db,'readwrite',t=>{for(const k of written)t.objectStore('pages').delete(k);});throw e;}finally{db.close();}
}
export async function queryAssetIndex(id,direction,{limit=80,signal}={}){
 valid(id);const db=await open();try{const head=await get(db,'heads',id);if(!head)throw Error('Asset index not found');const paths=[];for(const key of head.pages){if(signal?.aborted)throw new DOMException('Aborted','AbortError');const page=await get(db,'pages',key);if(!page)throw Error('Asset index incomplete');paths.push(...page);await new Promise(r=>setTimeout(r,0));}return directorAssets(paths,direction,{limit}).names;}finally{db.close();}
}
