import test from 'node:test';
import assert from 'node:assert/strict';
import {validateMotion,applyPose} from '../src/core/AIDirector.js';

const valid={fps:24,durationFrames:24,bones:[{id:'hero/arm',keys:[
 {frame:0,position:[0,0,0],rotation:[0,0,0]},
 {frame:24,position:[2,0,0],rotation:[0,90,0]}
]}],camera:{keys:[{frame:0,position:[1,2,3],rotation:[0,0,0]}]}};

test('validates and normalizes a motion plan',()=>{
 const result=validateMotion(valid,new Set(['hero/arm']));
 assert.equal(result.bones.length,1);
 assert.equal(result.durationFrames,24);
});

test('rejects unknown bone identifiers',()=>{
 assert.throws(()=>validateMotion(valid,new Set()),/Unknown or duplicate bone/);
});

test('rejects duplicate or out-of-range keyframes',()=>{
 const duplicate=structuredClone(valid);
 duplicate.bones[0].keys[1].frame=0;
 assert.throws(()=>validateMotion(duplicate,new Set(['hero/arm'])),/Invalid or duplicate key/);
 const outside=structuredClone(valid);
 outside.bones[0].keys[1].frame=25;
 assert.throws(()=>validateMotion(outside,new Set(['hero/arm'])),/Invalid or duplicate key/);
});

test('interpolates positions and rotations at the requested frame',()=>{
 const target={position:{fromArray(v){this.x=v[0];this.y=v[1];this.z=v[2];return this;},lerp(v,t){this.x+=(v.x-this.x)*t;this.y+=(v.y-this.y)*t;this.z+=(v.z-this.z)*t;}},rotation:{set(x,y,z,order){Object.assign(this,{x,y,z,order});}}};
 applyPose(target,valid.bones[0],12);
 assert.equal(target.position.x,1);
 assert.equal(target.rotation.y,Math.PI/4);
});
