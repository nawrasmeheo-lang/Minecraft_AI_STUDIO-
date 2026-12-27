import {OBJLoader} from 'three/examples/jsm/loaders/OBJLoader.js';
import {MTLLoader} from 'three/examples/jsm/loaders/MTLLoader.js';
import * as THREE from 'three';
import {chunkWorld,optimizeInstances} from './EditorExtras.js';
const normalize=p=>p.replace(/\\/g,'/').split('/').reduce((a,s)=>{if(s==='..')a.pop();else if(s&&s!=='.')a.push(s);return a;},[]).join('/');
export async function importWorld(files){
 const entries=Array.from(files||[]);if(!entries.length||entries.length>10000)throw Error('World file count is invalid');
 const map=new Map(),urls=[],missing=[];let totalBytes=0;
 for(const f of entries){if(!f||typeof f.name!=='string'||!Number.isSafeInteger(f.size)||f.size<0)throw Error('Invalid world file');if(f.size>256*1024*1024)throw Error('World file too large: '+f.name);totalBytes+=f.size;if(totalBytes>512*1024*1024)throw Error('World folder exceeds 512 MB');const p=normalize(f.webkitRelativePath||f.name);if(!p)throw Error('Invalid world file path');if(map.has(p))throw Error('Duplicate world file path: '+p);map.set(p,f);}
 const obj=[...map].find(([p])=>p.toLowerCase().endsWith('.obj'));if(!obj)throw Error('Select a folder containing an OBJ exported by Mineways');
 const base=obj[0].split('/').slice(0,-1).join('/');
 const resolve=p=>{p=p.split(/[?#]/)[0];try{p=decodeURI(p);}catch{}const full=normalize(base+'/'+p),lower=full.toLowerCase();const direct=map.get(full)||[...map].find(([k])=>k.toLowerCase()===lower)?.[1];if(direct)return direct;const suffix='/'+normalize(p).toLowerCase();const matches=[...map].filter(([k])=>('/'+k.toLowerCase()).endsWith(suffix));return matches.length===1?matches[0][1]:null;};
 const manager=new THREE.LoadingManager();manager.setURLModifier(url=>{const f=resolve(url);if(!f){missing.push(url);return 'data:application/octet-stream,';}const u=URL.createObjectURL(f);urls.push(u);return u;});
 try{
 let done,pending=false;const loaded=new Promise(resolve=>{done=resolve;});manager.onStart=()=>{pending=true;};manager.onLoad=()=>{pending=false;done();};
 const text=await obj[1].text();const mtl=text.match(/^mtllib\s+(.+)$/im);const loader=new OBJLoader(manager);
 if(mtl){const f=resolve(mtl[1].trim());if(f){const materials=new MTLLoader(manager).parse(await f.text(),'');loader.setMaterials(materials);}}
 const world=loader.parse(text);if(pending)await loaded;world.name=obj[1].name;world.userData.world=true;
 const chunks=chunkWorld(world);world.userData.chunkCount=chunks;optimizeInstances(world);
 const box=new THREE.Box3().setFromObject(world);if(box.isEmpty())throw Error('World contains no geometry');
 return {world,box,missing:mtl&&!resolve(mtl[1].trim())?'MTL not found':missing.length?missing.length+' missing texture references':null};
 }finally{urls.forEach(URL.revokeObjectURL);}
}
