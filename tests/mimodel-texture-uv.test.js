import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mineImatorUVNet} from '../src/core/AssetLibrary.js';
test('Mine-imator cube UV net gives every face a non-zero rectangle',()=>{
 const faces=mineImatorUVNet([0,0,0],[4,8,2],[10,20]);
 assert.equal(faces.length,6);
 for(const [u0,v0,u1,v1] of faces){assert.ok(u1>u0,'face UV width must be positive');assert.ok(v1>v0,'face UV height must be positive');}
 assert.deepEqual(faces[1],[10,22,12,30]);
});
test('Mine-imator cube UV net preserves each face dimensions and texture origin',()=>{
 const faces=mineImatorUVNet([0,0,0],[4,8,2],[10,20]);
 assert.deepEqual(faces[0],[16,22,18,30]);
 assert.deepEqual(faces[2],[12,20,16,22]);
 assert.deepEqual(faces[3],[16,20,20,22]);
 assert.deepEqual(faces[4],[12,22,16,30]);
 assert.deepEqual(faces[5],[18,22,22,30]);
});
test('Mine-imator cube UV net rejects invalid dimensions',()=>{
 assert.throws(()=>mineImatorUVNet([0,0,0],[4,8,0],[0,0]),/Invalid Mine-imator UV dimensions/);
 assert.throws(()=>mineImatorUVNet([0,0,0],[4,8,2],[NaN,0]),/Invalid Mine-imator UV dimensions/);
});
