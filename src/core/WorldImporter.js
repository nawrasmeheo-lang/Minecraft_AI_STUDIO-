import {OBJLoader} from 'three/examples/jsm/loaders/OBJLoader.js';
import {MTLLoader} from 'three/examples/jsm/loaders/MTLLoader.js';
import * as THREE from 'three';
const normalize=p=>p.replace(/\\/g,'/').split('/').reduce((a,s)=>{if(s==='..')a.pop();else if(s&&s!=='.')a.push(s);return a;},[]).join('/');
export async function importWorld(files){
 const map=new Map(),urls=[];
 for(const f of files){if(f.size>256*1024*1024)throw Error('World file too large: '+f.name);const p=normalize(f.webkitRelativePath||f.name);map.set(p,f);}
 const obj=[...map].find(([p])=>p.toLowerCase().endsWith('.obj'));if(!obj)throw Error('Select a folder containing an OBJ exported by Mineways');
 const base=obj[0].split('/').slice(0,-1).join('/');
 const resolve=p=>{p=decodeURI(p.split(/[?#]/)[0]);const full=normalize(base+'/'+p);return map.get(full)||[...map].find(([k])=>k.toLowerCase()===full.toLowerCase())?.[1];};
 const manager=new THREE.LoadingManager();manager.setURLModifier(url=>{const f=resolve(url);if(!f)return '';const u=URL.createObjectURL(f);urls.push(u);return u;});
 try{
 let done,pending=false;const loaded=new Promise(resolve=>{done=resolve;});manager.onStart=()=>{pending=true;};manager.onLoad=()=>{pending=false;done();};
 const text=await obj[1].text();const mtl=text.match(/^mtllib\s+(.+)$/im);const loader=new OBJLoader(manager);
 if(mtl){const f=resolve(mtl[1].trim());if(f){const materials=new MTLLoader(manager).parse(await f.text(),'');loader.setMaterials(materials);}}
 const world=loader.parse(text);if(pending)await loaded;world.name=obj[1].name;world.userData.world=true;
 const box=new THREE.Box3().setFromObject(world);if(box.isEmpty())throw Error('World contains no geometry');
 return {world,box,missing:mtl&&!resolve(mtl[1].trim())?'MTL not found':null};
 }finally{urls.forEach(URL.revokeObjectURL);}
}
