import test from 'node:test';
import assert from 'node:assert/strict';
import {moveDirectKey,moveKeyCommand} from '../src/core/TimelineEdit.js';
const keys=[{frame:0,position:[0,0,0]},{frame:10,position:[1,2,3]}];
test('moves a key without mutating source',()=>{const out=moveDirectKey(keys,10,5);assert.deepEqual(out.map(k=>k.frame),[0,5]);assert.equal(keys[1].frame,10);});
test('rejects collision and invalid frames',()=>{assert.throws(()=>moveDirectKey(keys,10,0));assert.throws(()=>moveDirectKey(keys,10,-1));assert.throws(()=>moveDirectKey(keys,10,1.5));});
test('command supports undo and redo',()=>{const object={userData:{aiKeys:structuredClone(keys)}};const c=moveKeyCommand(object,10,5);c.execute();assert.equal(object.userData.aiKeys[1].frame,5);c.undo();assert.deepEqual(object.userData.aiKeys,keys);c.execute();assert.equal(object.userData.aiKeys[1].frame,5);});

import {editDirectKeys,pasteDirectKeys,replaceKeysCommand} from '../src/core/TimelineEdit.js';
test('group move preserves relative spacing and source',()=>{const keys=[{frame:2},{frame:5},{frame:12}];assert.deepEqual(editDirectKeys(keys,[2,5],{offset:3}).map(k=>k.frame),[5,8,12]);assert.equal(keys[0].frame,2);});
test('group move rejects collisions atomically',()=>{const keys=[{frame:2},{frame:5},{frame:12}];assert.throws(()=>editDirectKeys(keys,[2,5],{offset:7}));assert.deepEqual(keys.map(k=>k.frame),[2,5,12]);});
test('clipboard preserves relative spacing and rejects occupied targets',()=>{const keys=[{frame:2},{frame:5}];assert.deepEqual(pasteDirectKeys(keys,keys,10).map(k=>k.frame),[2,5,10,13]);assert.throws(()=>pasteDirectKeys(keys,keys,2));});
test('replacement undo restores original keys',()=>{const o={userData:{aiKeys:[{frame:1}]}};const c=replaceKeysCommand(o,[{frame:8}]);c.execute();assert.equal(o.userData.aiKeys[0].frame,8);c.undo();assert.equal(o.userData.aiKeys[0].frame,1);});

import {insertPoseKey} from '../src/core/TimelineEdit.js';
test('pose insertion replaces same frame and preserves ordering',()=>{const p={position:[1,2,3],rotation:[0,45,0]};const old=[{frame:10,position:[0,0,0]},{frame:20}];const next=insertPoseKey(old,10,p);assert.deepEqual(next.map(k=>k.frame),[10,20]);assert.deepEqual(next[0].rotation,[0,45,0]);assert.deepEqual(old[0].position,[0,0,0]);});

test('direct animation keys upsert same-frame fields without duplicates',async()=>{const {upsertDirectKey}=await import('../src/core/TimelineEdit.js');const a=upsertDirectKey([],10,{position:[1,2,3]});const b=upsertDirectKey(a,10,{rotation:[0,45,0]});const d=upsertDirectKey(b,4,{position:[0,0,0],rotation:[0,0,0]});assert.deepEqual(d.map(k=>k.frame),[4,10]);assert.deepEqual(d[1],{frame:10,position:[1,2,3],rotation:[0,45,0]});assert.throws(()=>upsertDirectKey(d,-1,{rotation:[0,0,0]}));assert.throws(()=>upsertDirectKey(d,11,{position:[0,0]}));});

test('direct track sampling tolerates legacy duplicate and malformed frames',async()=>{const {sampleDirectField}=await import('../src/core/TimelineEdit.js');const keys=[{frame:0,position:[0,0,0]},{frame:10,position:[10,0,0]},{frame:10,position:[20,0,0]},{frame:NaN,position:[99,0,0]},{frame:20,position:[30,0,0]}];assert.deepEqual(sampleDirectField(keys,'position',10),[20,0,0]);assert.deepEqual(sampleDirectField(keys,'position',15),[25,0,0]);assert.equal(sampleDirectField(keys,'scale',5),null);});


test('direct key operations reject malformed and duplicate frame data',()=>{
 assert.throws(()=>moveDirectKey([{frame:1},{frame:1}],1,2));
 assert.throws(()=>moveDirectKey([{frame:1}],Number.NaN,2));
 assert.throws(()=>pasteDirectKeys([],[{frame:1},{frame:1}],4));
 assert.throws(()=>insertPoseKey([],0,{position:[0,Number.NaN,0],rotation:[0,0,0]}));
});
test('direct replacement validates frames before creating an undo command',()=>{
 const object={userData:{aiKeys:[{frame:1}]}};
 assert.throws(()=>replaceKeysCommand(object,[{frame:1},{frame:1}]));
 assert.deepEqual(object.userData.aiKeys,[{frame:1}]);
});
