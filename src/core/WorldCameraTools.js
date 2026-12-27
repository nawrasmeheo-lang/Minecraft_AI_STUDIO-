import * as THREE from 'three';
const vec=v=>{if(!Array.isArray(v)||v.length!==3||v.some(n=>!Number.isFinite(n)))throw Error('Expected finite XYZ');return v;};
export function createWorldCameraTools({root,registry,bus,refresh=()=>{}}){
 const find=id=>{const o=registry.objects.get(id);if(!o)throw Error('Unknown object');return o;};
 const insert=(type,object)=>bus.execute({type,execute(){root.add(object);if(!registry.objects.has(object.uuid))registry.register(object.uuid,object);refresh();return {id:object.uuid};},undo(){object.removeFromParent();registry.objects.delete(object.uuid);refresh();}});
 return {
 async create_block({position,size=[1,1,1],color='#808080'}){vec(position);vec(size);if(size.some(n=>n<=0||n>1000)||!/^#[0-9a-f]{6}$/i.test(color))throw Error('Invalid block');const o=new THREE.Mesh(new THREE.BoxGeometry(...size),new THREE.MeshStandardMaterial({color}));o.position.fromArray(position);o.name='Block';return insert('world:create-block',o);},
 async create_camera({position,target=[0,0,0],fov=50}){vec(position);vec(target);if(!Number.isFinite(fov)||fov<1||fov>179)throw Error('Invalid FOV');const o=new THREE.PerspectiveCamera(fov,16/9,.1,1000);o.name='Camera';o.position.fromArray(position);o.lookAt(...target);o.userData.aiKeys=[];return insert('camera:create',o);},
 async move_camera({id,position,target,frame}){const o=find(id);if(!o.isCamera)throw Error('Not a camera');vec(position);if(target)vec(target);if(!Number.isInteger(frame)||frame<0||frame>36000)throw Error('Invalid frame');let before;return bus.execute({type:'camera:move',execute(){before={p:o.position.clone(),q:o.quaternion.clone(),keys:[...o.userData.aiKeys||[]]};o.position.fromArray(position);if(target)o.lookAt(...target);const keys=before.keys.filter(k=>k.frame!==frame);keys.push({frame,position:o.position.toArray(),rotation:o.rotation.toArray().slice(0,3).map(n=>n*180/Math.PI)});keys.sort((a,b)=>a.frame-b.frame);o.userData.aiKeys=keys;refresh();return {id,frame};},undo(){if(!before)return;o.position.copy(before.p);o.quaternion.copy(before.q);o.userData.aiKeys=before.keys;refresh();}});}
 };
}
