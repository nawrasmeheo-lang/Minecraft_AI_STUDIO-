import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFollowCameraTrack,createMotionPlan,parseLocalMotionPlan} from '../src/core/MotionCreator.js';
test('Arabic sequence creates finite follow camera keys',()=>{const p=createMotionPlan(parseLocalMotionPlan('يمشي 3 بلوك ثم يلتفت يمين'),24);const c=createFollowCameraTrack(p,[0,0,0]);assert.equal(c.keys[0].frame,0);assert.equal(c.keys.at(-1).frame,p.at(-1).end);assert.ok(c.keys.every(k=>k.position.every(Number.isFinite)&&k.rotation.every(Number.isFinite)));assert.ok(c.keys[0].rotation[0]<0);});
test('programmatic plan rejects invalid travel',()=>{assert.throws(()=>createMotionPlan([{action:'walk',seconds:2,distance:Infinity}],24));});
