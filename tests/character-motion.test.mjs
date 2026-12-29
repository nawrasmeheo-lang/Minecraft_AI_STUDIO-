import test from 'node:test';import assert from 'node:assert/strict';import {semanticMotion,semanticBodyMotion,mergeMotionTracks} from '../src/core/CharacterMotion.js';
test('walk alternates limbs and rests',()=>{const t=semanticMotion('walk',0,24,24);assert.equal(t.length,4);assert.equal(t[0].keys.at(-1).frame,24);assert.ok(t[0].keys.some(k=>Math.abs(k.rotation[0])>1));assert.ok(Math.abs(t[0].keys[1].rotation[0]+t[1].keys[1].rotation[0])<1e-9);});
test('wave and quadruped',()=>{assert.deepEqual(semanticMotion('wave',0,24,24).map(t=>t.role),['rightArm']);assert.equal(semanticMotion('run',0,24,24,1,'quadruped').length,4);});
test('dedupe boundaries and reject invalid',()=>{const t=semanticMotion('walk',0,24,24);assert.equal(mergeMotionTracks([...t,...t])[0].keys.length,t[0].keys.length);assert.throws(()=>semanticMotion('bad',0,24,24));});

test('one frame jump preserves both rest boundaries',()=>{for(const t of semanticMotion('jump',0,1,24)){assert.deepEqual(t.keys.map(k=>k.frame),[0,1]);assert.deepEqual(t.keys.map(k=>k.rotation),[[0,0,0],[0,0,0]]);}});
test('negative animation frames rejected',()=>assert.throws(()=>semanticMotion('walk',-1,2,24)));
test('merged keys do not share mutable rotations',()=>{const source=semanticMotion('walk',0,24,24);const merged=mergeMotionTracks(source);merged[0].keys[0].rotation[0]=999;assert.notEqual(source[0].keys[0].rotation[0],999);});

test('rejects unsafe integer frame indices',()=>{assert.throws(()=>semanticMotion('walk',Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER+1,24));});
test('jump midpoint remains exact near maximum safe frame',()=>{const end=Number.MAX_SAFE_INTEGER;const t=semanticMotion('jump',end-4,end,24);assert.deepEqual(t[0].keys.map(k=>k.frame),[end-4,end-2,end]);});
test('wave starts and ends neutral even for one frame',()=>{for(const end of [1,24]){const t=semanticMotion('wave',0,end,24)[0];assert.deepEqual(t.keys[0].rotation,[0,0,0]);assert.deepEqual(t.keys.at(-1).rotation,[0,0,0]);}});
test('extreme finite fps cannot overflow gait frame arithmetic',()=>{const t=semanticMotion('walk',2,6,Number.MAX_VALUE);for(const track of t){assert.deepEqual(track.keys.map(k=>k.frame),[2,6]);assert.ok(track.keys.every(k=>k.rotation.every(Number.isFinite)));}});

test('locomotion blends to rest and bounds long clips',()=>{for(const action of ['walk','run','wave']){const tracks=semanticMotion(action,0,1000000,24);for(const t of tracks){assert.deepEqual(t.keys[0].rotation,[0,0,0]);assert.ok(t.keys.at(-1).rotation.every(v=>Math.abs(v)<1e-10));assert.ok(t.keys.length<=4097);assert.equal(t.keys.at(-1).frame,1000000);}}});

test('biped limb intensity scales linearly and zero intensity is neutral',()=>{const low=semanticMotion('walk',0,24,24,.5),normal=semanticMotion('walk',0,24,24,1),high=semanticMotion('walk',0,24,24,2);for(let i=0;i<normal.length;i++){for(let j=0;j<normal[i].keys.length;j++){const a=low[i].keys[j].rotation,b=normal[i].keys[j].rotation,c=high[i].keys[j].rotation;for(let axis=0;axis<3;axis++){assert.ok(Math.abs(a[axis]-b[axis]*.5)<1e-8);assert.ok(Math.abs(c[axis]-b[axis]*2)<1e-8);}}}for(const track of semanticMotion('walk',0,24,24,0))assert.ok(track.keys.every(k=>k.rotation.every(v=>v===0)));});
test('body motion validates all actions and applies intensity',()=>{assert.throws(()=>semanticBodyMotion('jump',-1,10,24));assert.throws(()=>semanticBodyMotion('fall',0,10,24,3));const a=semanticBodyMotion('jump',0,24,24,.5)[0],b=semanticBodyMotion('jump',0,24,24,1)[0];assert.equal(a.keys[1].position[1],b.keys[1].position[1]*.5);assert.throws(()=>semanticBodyMotion('sit',0,10,0));});
