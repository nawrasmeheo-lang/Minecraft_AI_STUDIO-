const STORAGE_KEY='minecraft-ai-studio:motion-library:v2';
const LEGACY_KEY='minecraft-ai-studio:saved-motions:v1';
const LIMIT=100,MAX_BYTES=5*1024*1024,MAX_NAME=80;
const clone=value=>JSON.parse(JSON.stringify(value));
const validMotion=data=>data&&typeof data==='object'&&Number.isInteger(data.fps)&&data.fps>0&&data.fps<=240&&Number.isInteger(data.durationFrames)&&data.durationFrames>=0&&data.durationFrames<=36000&&Array.isArray(data.bones)&&data.bones.length>0&&data.bones.length<=512&&data.bones.every(track=>track&&typeof track.id==='string'&&track.id.length<=256&&Array.isArray(track.keys)&&track.keys.length<=20000);
const cleanName=name=>String(name||'').trim().replace(/[\\u0000-\\u001f]/g,'').slice(0,MAX_NAME);
const normalize=(entry,index=0)=>{if(!entry||!validMotion(entry.data))return null;const name=cleanName(entry.name)||'حركة '+(index+1);return {id:typeof entry.id==='string'&&entry.id.length<=128?entry.id:'legacy-'+index+'-'+name,name,data:clone(entry.data),rigIds:Array.isArray(entry.rigIds)?entry.rigIds.filter(x=>typeof x==='string').slice(0,512):[],createdAt:Number.isFinite(entry.createdAt)?entry.createdAt:Date.now(),updatedAt:Number.isFinite(entry.updatedAt)?entry.updatedAt:Date.now()};};
export function createMotionLibrary(storage){
 if(storage===undefined){try{storage=globalThis.localStorage;}catch{storage=null;}}
 let entries=[];
 const persist=()=>{try{const raw=JSON.stringify(entries);if(raw.length>MAX_BYTES)return false;storage?.setItem(STORAGE_KEY,raw);return !!storage;}catch{return false;}};
 try{let raw=storage?.getItem(STORAGE_KEY);if(!raw)raw=storage?.getItem(LEGACY_KEY);const parsed=JSON.parse(raw||'[]');if(Array.isArray(parsed))entries=parsed.map(normalize).filter(Boolean).slice(-LIMIT);}catch{}
 return {
  list(){return entries.map(e=>({...e,data:clone(e.data),rigIds:[...e.rigIds]}));},
  save({name,data,rigIds=[]}){if(!validMotion(data))throw Error('لا توجد حركة صالحة للحفظ');const safeName=cleanName(name);if(!safeName)throw Error('اكتب اسماً للحركة');if(!Array.isArray(rigIds)||rigIds.length>512||!rigIds.every(x=>typeof x==='string'))throw Error('معرّف هيكل الشخصية غير صالح');const now=Date.now(),entry={id:'motion-'+now.toString(36)+'-'+Math.random().toString(36).slice(2,9),name:safeName,data:clone(data),rigIds:[...new Set(rigIds)],createdAt:now,updatedAt:now};entries.push(entry);if(entries.length>LIMIT)entries=entries.slice(-LIMIT);return {entry:this.list().find(x=>x.id===entry.id),persisted:persist()};},
  remove(id){const before=entries.length;entries=entries.filter(e=>e.id!==id);return {removed:entries.length!==before,persisted:persist()};},
  rename(id,name){const entry=entries.find(e=>e.id===id);if(!entry)throw Error('الحركة غير موجودة');const safeName=cleanName(name);if(!safeName)throw Error('اكتب اسماً للحركة');entry.name=safeName;entry.updatedAt=Date.now();return {entry:this.list().find(e=>e.id===id),persisted:persist()};},
  export(){return {format:'minecraft-ai-studio-motion-library',version:1,motions:this.list()};},
  import(payload){const parsed=typeof payload==='string'?JSON.parse(payload):payload;const incoming=Array.isArray(parsed)?parsed:parsed?.format==='minecraft-ai-studio-motion-library'&&parsed.version===1?parsed.motions:null;if(!Array.isArray(incoming)||incoming.length>LIMIT)throw Error('ملف مكتبة الحركات غير صالح أو يتجاوز 100 حركة');const valid=incoming.map(normalize).filter(Boolean);if(!valid.length)throw Error('لا يحتوي الملف على حركات صالحة');const ids=new Set(entries.map(e=>e.id));for(const entry of valid){if(ids.has(entry.id))entry.id=entry.id+'-import-'+Math.random().toString(36).slice(2,7);ids.add(entry.id);entries.push(entry);}entries=entries.slice(-LIMIT);return {imported:valid.length,persisted:persist()};}
 };
}
