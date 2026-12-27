import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFollowCameraTrack,createMotionPlan,parseLocalMotionPlan} from '../src/core/MotionCreator.js';

test('strict local planner accepts sequential actions and rejects vague modifiers',()=>{
 assert.deepEqual(parseLocalMotionPlan('يمشي ثم يقفز'),[{action:'walk',seconds:2},{action:'jump',seconds:2}]);
 assert.equal(parseLocalMotionPlan('يمشي بسرعة ثم يقفز'),null);
 assert.equal(parseLocalMotionPlan('run thenjump'),null);
 assert.equal(parseLocalMotionPlan('run ثمقفز'),null);
});

test('follow camera points down toward the actor and stays finite',()=>{
 const plan=createMotionPlan(parseLocalMotionPlan('يمشي 3 بلوك ثم يلتفت يمين'),24);
 const camera=createFollowCameraTrack(plan,[0,0,0]);
 assert.ok(camera.keys.length>=2);
 assert.ok(camera.keys[0].rotation[0]<0);
 assert.ok(camera.keys.every(k=>k.position.every(Number.isFinite)&&k.rotation.every(Number.isFinite)));
});
