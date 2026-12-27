import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lecXMotionRig,generateLocalMotion} from '../src/core/LocalDirector.js';
import {parseLocalMotionPlan,buildMotion} from '../src/core/MotionCreator.js';
const names=['Master','Pelvis','Torso','L Arm ','R Arm ','L Leg FK','R Leg FK','Head'];
const rig=names.map((name,i)=>({id:'Lecx/'+i,name,position:[0,0,0],rotation:[0,0,0]}));
test('Lecx keeps original IDs and maps FK controls',()=>{
 const mapped=lecXMotionRig(rig);
 assert.equal(mapped.find(b=>b.role==='leftArm').id,'Lecx/3');
 assert.equal(mapped.find(b=>b.name==='ActorRoot').id,'Lecx/0');
 const clip=generateLocalMotion(rig,'walk',24,2);
 assert.ok(clip.bones.some(b=>b.id==='Lecx/3'));
});
test('Arabic sequence produces original master track',()=>{
 const plan=parseLocalMotionPlan('لكزس يمشي 3 بلوك ثم يلتفت يمين ثم يقفز');
 assert.deepEqual(plan.map(x=>x.action),['walk','turn','jump']);
 const motion=buildMotion(rig,plan,24);
 assert.equal(motion.bones.find(b=>b.id==='Lecx/0').keys.at(-1).position[2],-3);
});
test('incomplete Lecx fails closed',()=>{
 assert.throws(()=>lecXMotionRig(rig.filter(b=>b.name!=='R Leg FK')),/غير مكتمل/);
});
