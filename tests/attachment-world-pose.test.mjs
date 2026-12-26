import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {reparentPreservingWorld,detachPreservingWorld} from '../src/core/MineImatorMotion.js';
const near=(a,b)=>assert.ok(a.distanceTo(b)<1e-7, `${a.toArray()} != ${b.toArray()}`);
test('attachment follows joint and detachment keeps world pose',()=>{
 const scene=new THREE.Scene(),actor=new THREE.Group(),joint=new THREE.Group(),gear=new THREE.Group();
 scene.add(actor,gear);actor.add(joint);actor.position.set(2,1,-3);joint.position.set(.5,1,0);gear.position.set(4,2,1);gear.rotation.set(.2,.4,.1);
 const before=gear.getWorldPosition(new THREE.Vector3()),q=gear.getWorldQuaternion(new THREE.Quaternion());
 reparentPreservingWorld(gear,joint);near(gear.getWorldPosition(new THREE.Vector3()),before);assert.ok(1-Math.abs(q.dot(gear.getWorldQuaternion(new THREE.Quaternion())))<1e-7);
 joint.position.x+=2;const moved=gear.getWorldPosition(new THREE.Vector3());assert.ok(moved.distanceTo(before)>1);
 detachPreservingWorld(gear,scene);joint.position.y+=5;near(gear.getWorldPosition(new THREE.Vector3()),moved);assert.equal(gear.parent,scene);
});
