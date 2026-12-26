import * as THREE from 'three';
import {mergeVertices} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const key=v=>v.map(n=>Math.round(n*1e6)).join(',');
export function editPlanarFace(geometry,faceIndex,{distance=0,inset=0}={}){
 if(!Number.isInteger(faceIndex)||faceIndex<0||!Number.isFinite(distance)||!Number.isFinite(inset)||inset<0||inset>=1)throw Error('Invalid face operation');
 const g=geometry.index?geometry.toNonIndexed():geometry.clone(),p=g.getAttribute('position');
 if(!p||p.count%3||faceIndex>=p.count/3)throw Error('Invalid triangle');
 const triangles=[];
 for(let i=0;i<p.count;i+=3){const v=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(p,i+j));const n=new THREE.Triangle(...v).getNormal(new THREE.Vector3());triangles.push({v,n,keys:v.map(a=>key(a.toArray()))});}
 const seed=triangles[faceIndex],plane=seed.n.dot(seed.v[0]),selected=new Set([faceIndex]);let changed=true;
 while(changed){changed=false;for(let i=0;i<triangles.length;i++){if(selected.has(i))continue;const t=triangles[i];if(t.n.dot(seed.n)<.99999||t.v.some(v=>Math.abs(seed.n.dot(v)-plane)>1e-5))continue;for(const j of selected){if(t.keys.filter(k=>triangles[j].keys.includes(k)).length>=2){selected.add(i);changed=true;break;}}}}
 const edges=new Map(),points=new Map();for(const i of selected){const t=triangles[i];for(let j=0;j<3;j++){const a=t.v[j],b=t.v[(j+1)%3],ka=t.keys[j],kb=t.keys[(j+1)%3];points.set(ka,a);const k=[ka,kb].sort().join('|');const e=edges.get(k);if(e)e.count++;else edges.set(k,{a,b,count:1});}}
 const boundary=[...edges.values()].filter(e=>e.count===1);if(!boundary.length)throw Error('No editable boundary');
 const center=new THREE.Vector3();for(const v of points.values())center.add(v);center.multiplyScalar(1/points.size);
 const transform=v=>v.clone().lerp(center,inset).addScaledVector(seed.n,distance);
 const out=[];const tri=(a,b,c)=>out.push(...a.toArray(),...b.toArray(),...c.toArray());
 for(let i=0;i<triangles.length;i++){const [a,b,c]=triangles[i].v;if(selected.has(i))tri(transform(a),transform(b),transform(c));else tri(a,b,c);}
 for(const {a,b} of boundary){const aa=transform(a),bb=transform(b);tri(a,b,bb);tri(a,bb,aa);}
 const result=new THREE.BufferGeometry();result.setAttribute('position',new THREE.Float32BufferAttribute(out,3));result.computeVertexNormals();result.computeBoundingBox();result.computeBoundingSphere();g.dispose();return result;
}
export function weldGeometry(geometry,tolerance=.0001){if(!Number.isFinite(tolerance)||tolerance<=0)throw Error('Invalid weld tolerance');const g=geometry.clone();g.deleteAttribute('normal');g.deleteAttribute('uv');const result=mergeVertices(g,tolerance);result.computeVertexNormals();result.computeBoundingBox();result.computeBoundingSphere();g.dispose();return result;}

export function extractPlanarFace(geometry,faceIndex){
 const g=geometry.index?geometry.toNonIndexed():geometry.clone(),p=g.getAttribute('position');
 if(!p||!Number.isInteger(faceIndex)||faceIndex<0||faceIndex>=p.count/3)throw Error('Invalid face');
 const triangles=[];for(let i=0;i<p.count;i+=3){const v=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(p,i+j));triangles.push({v,n:new THREE.Triangle(...v).getNormal(new THREE.Vector3()),keys:v.map(a=>key(a.toArray()))});}
 const seed=triangles[faceIndex],plane=seed.n.dot(seed.v[0]),selected=new Set([faceIndex]);let changed=true;
 while(changed){changed=false;for(let i=0;i<triangles.length;i++){const t=triangles[i];if(selected.has(i)||t.n.dot(seed.n)<.99999||t.v.some(v=>Math.abs(seed.n.dot(v)-plane)>1e-5))continue;if([...selected].some(j=>t.keys.filter(k=>triangles[j].keys.includes(k)).length>=2)){selected.add(i);changed=true;}}}
 const build=keep=>{const out=[];for(let i=0;i<triangles.length;i++)if(keep(i))for(const v of triangles[i].v)out.push(...v.toArray());const result=new THREE.BufferGeometry();result.setAttribute('position',new THREE.Float32BufferAttribute(out,3));result.computeVertexNormals();result.computeBoundingBox();result.computeBoundingSphere();return result;};g.dispose();return {remaining:build(i=>!selected.has(i)),extracted:build(i=>selected.has(i))};
}
export function bevelPlanarFace(geometry,faceIndex,amount){if(!Number.isFinite(amount)||amount<=0||amount>=1)throw Error('Invalid bevel');return editPlanarFace(geometry,faceIndex,{inset:amount,distance:-amount});}
