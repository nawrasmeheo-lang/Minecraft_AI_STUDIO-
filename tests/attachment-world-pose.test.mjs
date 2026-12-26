import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {reparentPreservingWorld,detachPreservingWorld,applyMineImatorMotion} from '../src/core/MineImatorMotion.js';
const near=(a,b)=>assert.ok(a.distanceTo(b)<1e-7, `${a.toArray()} != ${b.toArray()}`);
test('attachment follows joint and detachment keeps world pose',()=>{
 const scene=new THREE.Scene(),actor=new THREE.Group(),joint=new THREE.Group(),gear=new THREE.Group();
 scene.add(actor,gear);actor.add(joint);actor.position.set(2,1,-3);joint.position.set(.5,1,0);gear.position.set(4,2,1);gear.rotation.set(.2,.4,.1);
 const before=gear.getWorldPosition(new THREE.Vector3()),q=gear.getWorldQuaternion(new THREE.Quaternion());
 reparentPreservingWorld(gear,joint);near(gear.getWorldPosition(new THREE.Vector3()),before);assert.ok(1-Math.abs(q.dot(gear.getWorldQuaternion(new THREE.Quaternion())))<1e-7);
 joint.position.x+=2;const moved=gear.getWorldPosition(new THREE.Vector3());assert.ok(moved.distanceTo(before)>1);
 detachPreservingWorld(gear,scene);joint.position.y+=5;near(gear.getWorldPosition(new THREE.Vector3()),moved);assert.equal(gear.parent,scene);
});

test('animation does not reset detached equipment',()=>{
 const scene=new THREE.Scene(),root=new THREE.Group(),joint=new THREE.Group(),gear=new THREE.Group();joint.name='arm';gear.userData.equipment=true;scene.add(root);root.add(joint);joint.add(gear);gear.position.set(2,1,0);
 const motion={length:10,keyframes:[{part_name:'arm',position:0,values:{ROT_Z:0}},{part_name:'arm',position:10,values:{ROT_Z:90}}]};
 applyMineImatorMotion(root,motion,0);applyMineImatorMotion(root,motion,10);detachPreservingWorld(gear,scene);const before=gear.matrixWorld.toArray();applyMineImatorMotion(root,motion,0);gear.updateWorldMatrix(true,false);gear.matrixWorld.toArray().forEach((v,i)=>assert.ok(Math.abs(v-before[i])<1e-7));
});
