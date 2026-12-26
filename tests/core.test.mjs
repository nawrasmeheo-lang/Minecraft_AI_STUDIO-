import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import JSZip from 'jszip';
import {AssetLibrary,rigIndex} from '../src/core/AssetLibrary.js';
import {validatePlan,boneAction,indexStory,shotAtFrame,sliceStory,createStoryWorkspace,splitStoryText} from '../src/core/StoryDirector.js';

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

const shot=(seconds=2)=>({seconds,actors:[],camera:[],blocks:[]});
test('long timeline indexes exact half-open boundaries',()=>{
 const p={fps:24,shots:Array.from({length:100},()=>shot(10))},idx=indexStory(p);
 assert.equal(idx.frames,24000);assert.equal(shotAtFrame(idx,239).index,0);assert.equal(shotAtFrame(idx,240).index,1);assert.equal(shotAtFrame(idx,24000),null);
 assert.equal(indexStory(sliceStory(p,10,20)).frames,2400);
 assert.throws(()=>sliceStory(p,20,10));
});
test('story edits are isolated and reversible',()=>{
 const p={fps:24,shots:[shot(1),shot(2)]},w=createStoryWorkspace(p);
 w.moveShot(0,1);assert.equal(w.read().shots[0].seconds,2);assert.equal(p.shots[0].seconds,1);
 w.undo();assert.equal(w.read().shots[0].seconds,1);w.redo();assert.equal(w.read().shots[0].seconds,2);
 assert.throws(()=>w.replaceShot(0,shot(-1)));assert.equal(w.read().shots[0].seconds,2);
});
test('long text segmentation preserves ordered content',()=>{
 const text=Array.from({length:200},(_,i)=>'scene'+i).join(' ');
 const chunks=splitStoryText(text,128);
 assert.ok(chunks.length>1);assert.ok(chunks.every(c=>c.length<=128));assert.equal(chunks.join(' '),text);
});

import {scanPageSize,createTextureBudget,performanceReport} from '../src/core/Performance.js';
test('low-memory scan pages are bounded',()=>{assert.equal(scanPageSize(100),32);assert.equal(scanPageSize(2),2);assert.throws(()=>scanPageSize(0));});
test('texture budget evicts least recently used entries and disposes them',()=>{let disposed=0;const texture=()=>({image:{width:2,height:2},dispose(){disposed++;}});const b=createTextureBudget({maxEntries:2,maxBytes:32});b.add('a',texture());b.add('b',texture());b.touch('a');b.add('c',texture());assert.equal(b.has('b'),false);assert.equal(b.bytes,32);b.clear();assert.equal(disposed,3);assert.equal(b.bytes,0);});
test('frame timing report calculates p95',()=>{assert.equal(performanceReport([1,2,3,4]).p95,4);assert.throws(()=>performanceReport([]));});
