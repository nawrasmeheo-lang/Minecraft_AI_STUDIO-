import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import JSZip from 'jszip';
import {AssetLibrary,rigIndex} from '../src/core/AssetLibrary.js';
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

test('resource catalog filters and describes models',async()=>{
 const zip=new JSZip();
 zip.file('assets/minecraft/models/character/wolf.mimodel',JSON.stringify({name:'Wolf',parts:[{}]}));
 zip.file('assets/minecraft/models/block/stone.json','{}');
 const lib=new AssetLibrary(zip);
 assert.equal(lib.catalog('wolf').length,1);
 assert.equal((await lib.describe(lib.catalog('wolf')[0])).name,'Wolf');
 assert.equal(lib.catalog('', 'block').length,1);
 assert.throws(()=>lib.list('unknown'));
 lib.dispose();assert.throws(()=>lib.list());
});
test('resource parent and texture traversal are rejected',async()=>{
 const zip=new JSZip();
 zip.file('assets/minecraft/models/block/a.json',JSON.stringify({parent:'minecraft:block/a'}));
 const lib=new AssetLibrary(zip);
 await assert.rejects(lib.block('assets/minecraft/models/block/a.json'),/Cyclic/);
 await assert.rejects(lib.texture('../secret'),/Invalid/);
 lib.dispose();
});
