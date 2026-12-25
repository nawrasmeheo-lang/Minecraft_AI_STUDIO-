import * as THREE from 'three';
const finite=(v,d=0)=>Number.isFinite(Number(v))?Number(v):d;
const vec=(v,d=[0,0,0])=>Array.isArray(v)?d.map((x,i)=>finite(v[i],x)):d.map((x,i)=>finite(v?.[['x','y','z'][i]],x));
const rad=v=>v.map(n=>n*Math.PI/180);
export function disposeModel(root){const textures=new Set();root.traverse(o=>{if(o.geometry)o.geometry.dispose();for(const m of [].concat(o.material||[])){if(m.map)textures.add(m.map);m.dispose();}});textures.forEach(t=>t.dispose());}
export async function parseMimodel(source,{loadTexture,signal,maxParts=4096}={}){
 const data=typeof source==='string'?JSON.parse(source):source;
 if(!data||typeof data!=='object'||!Array.isArray(data.parts))throw Error('Expected JSON object with parts array');
 const root=new THREE.Group();root.name=String(data.name||'Model');const bones=new Map(), ids=new Set(), textures=new Map();
 async function material(def={}){
  const m=new THREE.MeshBasicMaterial({color:def.color??0xffffff,transparent:def.opacity!=null&&def.opacity<1,opacity:finite(def.opacity,1),side:def.doubleSided?THREE.DoubleSide:THREE.FrontSide});
  if(def.texture){if(!loadTexture)throw Error('Texture resolver required');if(!textures.has(def.texture)){const t=await loadTexture(def.texture,signal);if(!t?.isTexture)throw Error('Invalid texture');t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestFilter;t.generateMipmaps=false;t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;textures.set(def.texture,t);}m.map=textures.get(def.texture);}return m;
 }
 function transform(o,p){o.position.fromArray(vec(p.position??p.pivot));o.rotation.fromArray([...rad(vec(p.rotation)),'XYZ']);o.scale.fromArray(vec(p.scale,[1,1,1]));}
 async function build(p,parent,depth){
  if(signal?.aborted)throw new DOMException('Aborted','AbortError');if(!p||typeof p!=='object'||depth>64||ids.size>=maxParts)throw Error('Invalid model hierarchy or part limit');
  const id=String(p.id??p.name??'part-'+ids.size);if(ids.has(id))throw Error('Duplicate part: '+id);ids.add(id);
  const pivot=new THREE.Group();pivot.name=String(p.name??id);pivot.userData.modelId=id;transform(pivot,p);parent.add(pivot);if(p.bone||p.type==='bone')bones.set(id,pivot);
  if(p.size){const size=vec(p.size,[1,1,1]);if(size.some(x=>x<=0||x>100000))throw Error('Invalid part size');const g=new THREE.BoxGeometry(...size);g.translate(...vec(p.offset));const mesh=new THREE.Mesh(g,await material(p.material));mesh.name=pivot.name+' geometry';pivot.add(mesh);}
  if(p.children!=null&&!Array.isArray(p.children))throw Error('Invalid children');for(const child of p.children||[])await build(child,pivot,depth+1);
 }
 try{if(data.parts.length>maxParts)throw Error('Part limit exceeded');for(const p of data.parts)await build(p,root,0);return {root,bones,dispose:()=>disposeModel(root)};}catch(e){disposeModel(root);for(const t of textures.values())t.dispose();throw e;}
}
