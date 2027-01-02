import JSZip from 'jszip';
import * as THREE from 'three';
import {buildAssetIndex,queryAssetIndex} from './AssetIndexStore.js';
const PREFIX='assets/minecraft/';
export function isSafeArchivePath(name,originalName){
 if(typeof name!=='string'||!name||name.split('').some(ch=>ch.charCodeAt(0)<32)||name.startsWith('/')||name.startsWith(String.fromCharCode(92))||/^[a-zA-Z]:/.test(name)||name.includes(String.fromCharCode(92)))return false;
 if(originalName!==undefined&&originalName!==name)return false;
 const parts=name.split('/');return parts.every(part=>part&&part!=='.'&&part!=='..');
}
const ARCHIVE_LIMIT=128*1024*1024,EXPANDED_LIMIT=512*1024*1024,ENTRY_LIMIT=20000;
export class AssetLibrary{
 constructor(zip,additional=[]){this.archives=[zip,...additional];this.zip=zip;this.cache=new Map();this.closed=false;this.archiveReport={archives:this.archives.length,entries:0,duplicates:0,conflicts:[]};}
 assertOpen(){if(this.closed)throw Error('Asset library is closed');}
 file(path){for(const archive of this.archives){const f=archive.file(path);if(f)return f;}return null;}
 async buildDirectorIndex(id,options={}){this.assertOpen();return buildAssetIndex(id,[...this.list('character'),...this.list('block')],options);}
 async queryDirectorIndex(id,direction,options={}){this.assertOpen();return queryAssetIndex(id,direction,options);}
 catalog(query='',kind='character'){const q=String(query).trim().toLowerCase();return this.list(kind).filter(path=>path.toLowerCase().includes(q));}
 async describe(path){const data=await this.json(path);return {path,name:data.name||path.split('/').pop(),kind:path.endsWith('.mimodel')?'character':path.endsWith('.miframes')?'motion':'block',parts:Array.isArray(data.parts)?data.parts.length:0,texture:data.texture||null};}
 static async open(file,{additionalFiles=[]}={}){
  const files=[file,...additionalFiles];const sizeOf=f=>f?.size??f?.byteLength;if(!file||!Array.isArray(additionalFiles)||files.some(f=>!f||!Number.isFinite(sizeOf(f))||sizeOf(f)>ARCHIVE_LIMIT))throw Error('Invalid or oversized resource archive');
  const archives=[];let count=0,total=0;const seen=new Map(),report={archives:files.length,entries:0,duplicates:0,conflicts:[]};
  for(const input of files){const archive=await JSZip.loadAsync(input);for(const entry of Object.values(archive.files)){if(++count>ENTRY_LIMIT)throw Error('Too many archive entries');if(entry.dir)continue;const name=entry.name;if(!isSafeArchivePath(name,entry.unsafeOriginalName))throw Error('Unsafe archive path');const size=entry._data?.uncompressedSize||0;total+=size;if(total>EXPANDED_LIMIT)throw Error('Archives expand beyond limit');if(seen.has(name)){const previous=seen.get(name);if(previous.size===size&&previous.crc===entry._data?.crc32)report.duplicates++;else report.conflicts.push({path:name,kept:'earlier archive'});}else seen.set(name,{size,crc:entry._data?.crc32});}archives.push(archive);}
  report.entries=seen.size;const library=new AssetLibrary(archives[0],archives.slice(1));library.archiveReport=report;return library;
 }
 list(kind='character'){
  this.assertOpen();const specs={character:['models/character/','.mimodel'],block:['models/block/','.json'],motion:['models/character/','.miframes'],blockstate:['blockstates/','.json'],texture:['textures/','.png']};
  if(kind==='all')return [...new Set(this.archives.flatMap(a=>Object.values(a.files).filter(f=>!f.dir).map(f=>f.name)))].sort();
  const spec=specs[kind];if(!spec)throw Error('Unknown asset kind');const prefix=PREFIX+spec[0],suffix=spec[1];return [...new Set(this.archives.flatMap(a=>Object.values(a.files).filter(f=>!f.dir&&f.name.startsWith(prefix)&&f.name.endsWith(suffix)).map(f=>f.name)))].sort();
 }
 inventory(){this.assertOpen();const counts={character:this.list('character').length,block:this.list('block').length,motion:this.list('motion').length,blockstate:this.list('blockstate').length,texture:this.list('texture').length};return {...this.archiveReport,counts};}
 async json(path){this.assertOpen();const f=this.file(path);if(!f)throw Error('Missing asset: '+path);if((f._data?.uncompressedSize||0)>4*1024*1024)throw Error('Asset too large');return JSON.parse(await f.async('string'));}
 async texture(id){
  this.assertOpen();if(typeof id!=='string')throw Error('Invalid texture id');
  id=id.replace(/^minecraft:/,'');if(!/^[a-z0-9_./-]+$/.test(id)||id.split('/').some(part=>!part||part==='.'||part==='..'))throw Error('Invalid texture id');
  const path=PREFIX+'textures/'+id+'.png';
  if(!this.cache.has(path)){
   const pending=(async()=>{const f=this.file(path);if(!f)throw Error('Missing texture: '+id);if((f._data?.uncompressedSize||0)>16*1024*1024)throw Error('Texture too large');const blob=await f.async('blob');const url=URL.createObjectURL(blob);try{const t=await new THREE.TextureLoader().loadAsync(url);if(this.closed){t.dispose();throw Error('Asset library closed during texture loading');}t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestFilter;t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t;}finally{URL.revokeObjectURL(url);}})();
   this.cache.set(path,pending);
  }
  const pending=this.cache.get(path);try{return await pending;}catch(e){if(this.cache.get(path)===pending)this.cache.delete(path);throw e;}
 }
 dispose(){if(this.closed)return;this.closed=true;for(const pending of this.cache.values())Promise.resolve(pending).then(t=>t.dispose()).catch(()=>{});this.cache.clear();this.archives=[];}
 async block(path,seen=new Set()){if(seen.has(path)||seen.size>=32)throw Error('Cyclic or excessively deep block parent');seen.add(path);const d=await this.json(path);let parent={textures:{},elements:[]};if(d.parent&&!d.parent.startsWith('builtin/')){const id=d.parent.replace(/^minecraft:/,'');const p=PREFIX+'models/'+id+'.json';if(this.file(p))parent=await this.block(p,seen);}return {textures:{...parent.textures,...d.textures},elements:d.elements??parent.elements};}
}
const V=v=>Array.isArray(v)?v:[0,0,0];
const resolve=(textures,key)=>{const seen=new Set();while(key?.startsWith('#')){key=key.slice(1);if(seen.has(key))throw Error('Texture cycle');seen.add(key);key=textures[key];}return key;};
function uv(g,rect,w,h){const a=g.getAttribute('uv');for(let face=0;face<6;face++){const r=rect[face]||rect[0];const [u0,v0,u1,v1]=r;for(let j=0;j<4;j++){const right=j===0||j===2;const bottom=j===2||j===3;a.setXY(face*4+j,(right?u1:u0)/w,1-(bottom?v1:v0)/h);}}a.needsUpdate=true;}
export function mineImatorUVNet(from,to,origin){const [x,y,z]=from.map((n,i)=>to[i]-n),[u,v]=origin;if([x,y,z,u,v].some(n=>!Number.isFinite(n))||x<=0||y<=0||z<=0)throw Error('Invalid Mine-imator UV dimensions');return [[u+z+x,v+z,u+z+x+z,v+z+y],[u,v+z,u+z,v+z+y],[u+z,v,u+z+x,v+z],[u+z+x,v,u+z+2*x,v+z],[u+z,v+z,u+z+x,v+z+y],[u+z+x+z,v+z,u+z+x+z+x,v+z+y]];}
function cube(from,to,inflate=0){const s=from.map((n,i)=>Math.max(.001,to[i]-n+2*inflate));const g=new THREE.BoxGeometry(...s);g.translate(...from.map((n,i)=>(n+to[i])/2));return g;}
export async function character(lib,path){const d=await lib.json(path),root=new THREE.Group();root.name=d.name||path;root.userData.assetPath=path;root.userData.assetKind='mineimator-character';root.userData.rigParts=[];const tw=d.texture_size?.[0]||64,th=d.texture_size?.[1]||64;const materials=new Map();async function mat(id){if(!id)return new THREE.MeshBasicMaterial({color:0xb8b8b8});if(!materials.has(id)){const pending=lib.texture(id).then(t=>new THREE.MeshBasicMaterial({map:t,transparent:true,alphaTest:.1}));materials.set(id,pending);try{return await pending;}catch(e){materials.delete(id);throw e;}}return await materials.get(id);}
 let count=0;async function part(p,parent,depth=0,indexPath='0'){if(depth>64||++count>4096)throw Error('Model complexity limit');const o=new THREE.Group();o.name=p.name||'part';o.userData.modelId=indexPath+'/'+o.name;o.userData.sourceName=o.name;o.userData.partIndex=indexPath;root.userData.rigParts.push({id:o.userData.modelId,name:o.name,parent:parent.userData.modelId||null});o.userData.controlType='object-transform';o.userData.bend=p.bend||null;o.position.fromArray(V(p.position));o.rotation.set(...V(p.rotation).map(n=>n*Math.PI/180));parent.add(o);for(const s of p.shapes||[]){if(s.type!=='block')continue;const from=V(s.from),to=V(s.to);const g=cube(from,to,Number(s.inflate)||0);if(s.uv)uv(g,mineImatorUVNet(from,to,s.uv),tw,th);const mesh=new THREE.Mesh(g,await mat(s.texture||d.texture));mesh.position.fromArray(V(s.position));mesh.rotation.set(...V(s.rotation).map(n=>n*Math.PI/180));o.add(mesh);}for(const [i,c] of (p.parts||p.children||[]).entries())await part(c,o,depth+1,indexPath+'/'+i);}try{for(const [i,p] of (d.parts||[]).entries())await part(p,root,0,String(i));root.scale.setScalar(1/16);return root;}catch(e){disposeAsset(root);for(const value of materials.values()){try{(await value).dispose();}catch{}}throw e;}}
export async function block(lib,path){
 const d=await lib.block(path),root=new THREE.Group();root.name=path.split('/').pop();root.userData.assetPath=path;
 try{
 for(const e of d.elements||[]){
  const from=e.from||[0,0,0],to=e.to||[16,16,16],g=cube(from,to);g.translate(-8,-8,-8);
  const mesh=new THREE.Mesh(g,[]);root.add(mesh);
  const rect=[];
  for(const face of ['east','west','up','down','south','north']){
   const f=e.faces?.[face],id=f&&resolve(d.textures,f.texture);
   if(f&&!id)throw Error('Missing block texture mapping: '+face);
   const tex=id?await lib.texture(id):null;
   mesh.material.push(new THREE.MeshBasicMaterial({map:tex,transparent:true,alphaTest:.1,color:tex?0xffffff:0x888888}));
   rect.push(f?.uv||[0,0,16,16]);
  }
  uv(g,rect,16,16);
  if(e.rotation){if(!['x','y','z'].includes(e.rotation.axis))throw Error('Invalid block rotation axis');const pivot=new THREE.Group();pivot.position.fromArray(e.rotation.origin).addScalar(-8);mesh.position.copy(pivot.position).multiplyScalar(-1);pivot.rotation[e.rotation.axis]=e.rotation.angle*Math.PI/180;root.remove(mesh);pivot.add(mesh);root.add(pivot);}
 }
 root.scale.setScalar(1/16);return root;
 }catch(e){disposeAsset(root);throw e;}
}
export function disposeAsset(root){const ownedTextures=new Set([root.userData.customSkinTexture,root.userData.catalogTextureMap].filter(Boolean));for(const texture of ownedTextures)texture.dispose?.();const mats=new Set();root.traverse(o=>{o.geometry?.dispose();for(const m of [].concat(o.material||[]))mats.add(m);});for(const m of mats)m.dispose();}
export function rigIndex(root){const a=[];root.traverseVisible(o=>{if(o.userData.modelId)a.push({id:o.userData.modelId,name:o.name,parent:o.parent?.userData.modelId||null,position:o.position.toArray(),rotation:[o.rotation.x,o.rotation.y,o.rotation.z].map(v=>v*180/Math.PI),bend:o.userData.bend||null});});const actors=root.userData?.actorId||root.userData?.assetKind==='mineimator-character'?[root]:root.children.filter(c=>c.userData.actorId||c.userData.assetKind==='mineimator-character');if(actors.length===1){const o=actors[0];if(!a.some(item=>item.id===o.uuid))a.unshift({id:o.uuid,name:'ActorRoot',parent:null,position:o.position.toArray(),rotation:[o.rotation.x,o.rotation.y,o.rotation.z].map(v=>v*180/Math.PI)});}return a;}
export function terrain(seed=1,size=12){const root=new THREE.Group();root.name='Generated terrain';const geo=new THREE.BoxGeometry(1,1,1),mat=new THREE.MeshLambertMaterial({color:0x648b43});const mesh=new THREE.InstancedMesh(geo,mat,size*size);const m=new THREE.Matrix4();for(let x=0;x<size;x++)for(let z=0;z<size;z++){const h=Math.floor(2*Math.sin(x*.5+seed)*Math.cos(z*.4+seed));m.makeTranslation(x,h,z);mesh.setMatrixAt(x*size+z,m);}root.add(mesh);return root;}

export function actorRoots(root){const actors=[];root.traverse(o=>{if(o.userData?.actorId||o.userData?.assetKind==='mineimator-character')actors.push(o);});return actors;}
