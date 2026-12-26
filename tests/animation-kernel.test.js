import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {normalizeTrack,evaluateTrack,attachChecked,verifiedRig} from '../src/core/AnimationKernel.js';
test('tracks sort and interpolate deterministically',()=>{const t=normalizeTrack({id:'x',keys:[{frame:10,value:[10]},{frame:0,value:[0]}]});assert.deepEqual(evaluateTrack(t,5),[5]);assert.throws(()=>normalizeTrack({id:'x',keys:[{frame:0,value:[0]},{frame:0,value:[1]}]}));});
test('keep world and undo preserve transforms',()=>{const root=new THREE.Group(),a=new THREE.Group(),b=new THREE.Group(),o=new THREE.Object3D();root.add(a,b);a.position.x=4;b.position.x=-3;a.add(o);o.position.y=2;root.updateMatrixWorld(true);const before=o.getWorldPosition(new THREE.Vector3()).toArray();const state=attachChecked(o,b);assert.deepEqual(o.getWorldPosition(new THREE.Vector3()).toArray(),before);state.undo();assert.equal(o.parent,a);assert.deepEqual(o.getWorldPosition(new THREE.Vector3()).toArray(),before);});
test('rig rejects unverified semantic mappings',()=>{assert.throws(()=>verifiedRig(new THREE.Group(),{version:'1',controls:{hand:'guessed'}}));});

test('CCD reports convergence and rejects arbitrary chains',async()=>{const {solveVerifiedCCD}=await import('../src/core/AnimationKernel.js');const a=new THREE.Object3D(),b=new THREE.Object3D(),c=new THREE.Object3D();a.add(b);b.add(c);b.position.x=1;c.position.x=1;a.updateMatrixWorld(true);const result=solveVerifiedCCD([a,b,c],new THREE.Vector3(1,1,0));assert.ok(Number.isFinite(result.residual));assert.throws(()=>solveVerifiedCCD([a,c],new THREE.Vector3()));});
