import test from 'node:test';
import assert from 'node:assert/strict';
import {moveDirectKey,moveKeyCommand} from '../src/core/TimelineEdit.js';
const keys=[{frame:0,position:[0,0,0]},{frame:10,position:[1,2,3]}];
test('moves a key without mutating source',()=>{const out=moveDirectKey(keys,10,5);assert.deepEqual(out.map(k=>k.frame),[0,5]);assert.equal(keys[1].frame,10);});
test('rejects collision and invalid frames',()=>{assert.throws(()=>moveDirectKey(keys,10,0));assert.throws(()=>moveDirectKey(keys,10,-1));assert.throws(()=>moveDirectKey(keys,10,1.5));});
test('command supports undo and redo',()=>{const object={userData:{aiKeys:structuredClone(keys)}};const c=moveKeyCommand(object,10,5);c.execute();assert.equal(object.userData.aiKeys[1].frame,5);c.undo();assert.deepEqual(object.userData.aiKeys,keys);c.execute();assert.equal(object.userData.aiKeys[1].frame,5);});
