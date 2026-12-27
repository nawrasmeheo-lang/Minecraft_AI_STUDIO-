import test from 'node:test';import assert from 'node:assert/strict';import {semanticMotion,mergeMotionTracks} from '../src/core/CharacterMotion.js';
test('walk alternates limbs and rests',()=>{const t=semanticMotion('walk',0,24,24);assert.equal(t.length,4);assert.equal(t[0].keys.at(-1).frame,24);assert.ok(t[0].keys.some(k=>Math.abs(k.rotation[0])>1));assert.equal(t[0].keys[1].rotation[0],-t[1].keys[1].rotation[0]);});
test('wave and quadruped',()=>{assert.deepEqual(semanticMotion('wave',0,24,24).map(t=>t.role),['rightArm']);assert.equal(semanticMotion('run',0,24,24,1,'quadruped').length,4);});
test('dedupe boundaries and reject invalid',()=>{const t=semanticMotion('walk',0,24,24);assert.equal(mergeMotionTracks([...t,...t])[0].keys.length,t[0].keys.length);assert.throws(()=>semanticMotion('bad',0,24,24));});

test('one frame jump preserves both rest boundaries',()=>{for(const t of semanticMotion('jump',0,1,24)){assert.deepEqual(t.keys.map(k=>k.frame),[0,1]);assert.deepEqual(t.keys.map(k=>k.rotation),[[0,0,0],[0,0,0]]);}});
test('negative animation frames rejected',()=>assert.throws(()=>semanticMotion('walk',-1,2,24)));
test('merged keys do not share mutable rotations',()=>{const source=semanticMotion('walk',0,24,24);const merged=mergeMotionTracks(source);merged[0].keys[0].rotation[0]=999;assert.notEqual(source[0].keys[0].rotation[0],999);});
