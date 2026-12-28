import test from 'node:test';
import assert from 'node:assert/strict';
import {applyPose} from '../src/core/AIDirector.js';

test('single-key tracks preserve a finite static pose',()=>{
 const target={position:{fromArray(v){this.value=v;}},rotation:{set(...v){this.value=v;}}};
 applyPose(target,{keys:[{frame:0,position:[1,2,3],rotation:[90,0,-90]}]},12);
 assert.deepEqual(target.position.value,[1,2,3]);
 assert.deepEqual(target.rotation.value.slice(0,3),[Math.PI/2,0,-Math.PI/2]);
 assert.ok(target.rotation.value.slice(0,3).every(Number.isFinite));
});
