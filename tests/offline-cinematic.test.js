import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseLocalMotionPlan,buildMotion} from '../src/core/MotionCreator.js';
test('Arabic cinematic direction parses actions distance and turn',()=>{
 const p=parseLocalMotionPlan('ستيف يمشي 3 بلوك ثم يلتفت يمين ثم يقفز ثم يلوح');
 assert.deepEqual(p.map(x=>x.action),['walk','turn','jump','wave']);
 assert.equal(p[0].distance,3);assert.equal(p[1].turn,-90);
});
test('whole actor travels and turns without network',()=>{
 const rig=['ActorRoot','LeftArm','RightArm','LeftLeg','RightLeg','Body'].map((name,i)=>({id:String(i),name,position:[0,0,0],rotation:[0,0,0]}));
 const m=buildMotion(rig,parseLocalMotionPlan('يمشي 3 بلوك ثم يلتفت يمين'),24);
 const root=m.bones.find(x=>x.id==='0');assert.ok(root);assert.equal(root.keys.at(-1).position[2],-3);assert.equal(root.keys.at(-1).rotation[1],-90);
});
test('unsupported directions do not silently produce idle',()=>assert.equal(parseLocalMotionPlan('يركب سيارة'),null));
