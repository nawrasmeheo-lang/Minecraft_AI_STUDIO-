import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {rigIndex} from '../src/core/AssetLibrary.js';
import {validatePlan,boneAction} from '../src/core/StoryDirector.js';

test('invalid story inputs fail safely',()=>{
 for(const value of [null,{}, {fps:24,shots:[null]}, {fps:24,shots:[]}]) assert.throws(()=>validatePlan(value));
});
test('part identifiers remain stable and hidden nodes are excluded',()=>{
 const root=new THREE.Group(),part=new THREE.Group(),hidden=new THREE.Group();
 part.userData.modelId='0/leg';hidden.userData.modelId='1/leg';hidden.visible=false;
 root.add(part,hidden);assert.deepEqual(rigIndex(root).map(x=>x.id),['0/leg']);
});
test('animal tracks retain IDs and alternate leg direction',()=>{
 const rig=[{id:'0',name:'leg',position:[1,0,1]},{id:'1',name:'leg',position:[-1,0,1]}];
 const tracks=boneAction(rig,'walk',0,24);
 assert.equal(tracks.length,2);assert.notEqual(tracks[0].keys[0].rotation[0],tracks[1].keys[0].rotation[0]);
 assert.deepEqual(boneAction(rig,'idle',0,24),[]);
});
