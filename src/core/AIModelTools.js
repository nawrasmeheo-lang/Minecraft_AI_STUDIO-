import * as THREE from 'three';
import {editPlanarFace,weldGeometry} from './VoxelModelOps.js';
export function createAIModelTools({root,store,bus,refresh}){
 const find=id=>{const o=store.registry.objects.get(id);if(!o?.isMesh)throw Error('Mesh not found: '+id);return o;};
 return {
 async model_create({name,size,color}){if(typeof name!=='string'||!name.trim()||name.length>80||!Array.isArray(size)||size.length!==3||size.some(n=>!Number.isFinite(n)||n<=0||n>128)||!/^#[0-9a-f]{6}$/i.test(color))throw Error('Invalid model');const m=new THREE.Mesh(new THREE.BoxGeometry(...size),new THREE.MeshStandardMaterial({color}));m.name=name;await bus.execute({type:'model:create',execute(){root.add(m);store.registry.register(m.uuid,m);refresh();},undo(){m.removeFromParent();if(store.registry.objects.get(m.uuid)===m)store.registry.objects.delete(m.uuid);refresh();}});return {id:m.uuid,name:m.name};},
 async model_edit({id,operation,face,distance}){const m=find(id);if(!['extrude','inset','weld'].includes(operation)||!Number.isFinite(distance)||Math.abs(distance)>128)throw Error('Invalid operation');if(operation!=='weld'&&(!Number.isInteger(face)||face<0))throw Error('Invalid face');let before,after;await bus.execute({type:'model:'+operation,execute(){if(!after){before=m.geometry;after=operation==='weld'?weldGeometry(before,distance):editPlanarFace(before,face,operation==='extrude'?{distance}:{inset:distance});}m.geometry=after;refresh();},undo(){if(before)m.geometry=before;refresh();}});return {id,operation,triangles:m.geometry.index?m.geometry.index.count/3:m.geometry.getAttribute('position').count/3};}
 };
}
