import test from 'node:test';
import assert from 'node:assert/strict';
import {parseArabicStory,compileArabicStory,gazeRotation,gaitRotation,cameraEase} from '../src/core/OfflineMinutePlanner.js';
import {planOfflineWorld,applyOfflineWorld} from '../src/core/OfflineWorldBuilder.js';
test('offline context follows named actor and recognizes punctuation idle',()=>{
 const actors=[{id:'a',name:'البطل',position:[0,0,0],bones:[{id:'leg',name:'Left Leg'}]},{id:'b',name:'الحارس',position:[0,0,0],bones:[]}];
 const result=compileArabicStory('البطل يمشي. الحارس يركض. ثم يقف.',actors);
 assert.ok(result.motion.bones.find(t=>t.id==='b').keys.some(k=>k.position?.[0]>0));
 assert.equal(parseArabicStory('يقف.').events[0].action,'idle');
 assert.equal(parseArabicStory('يقفز.').events.some(e=>e.action==='idle'),false);
});
test('gait alternates limbs and excludes IK controls',()=>{
 assert.ok(gaitRotation('leg',1,Math.PI/2)[0]>0);
 assert.ok(gaitRotation('leg',-1,Math.PI/2)[0]<0);
 const actor={id:'a',name:'البطل',position:[0,0,0],bones:[{id:'ik',name:'L Arm IK'},{id:'leg',name:'Left Leg'}]};
 const result=compileArabicStory('البطل يمشي.',[actor]);
 assert.equal(result.motion.bones.some(t=>t.id==='ik'),false);
 assert.ok(result.motion.bones.find(t=>t.id==='leg').keys.length>5);
});
test('offline builder respects bounds, color and explicit confirmation',async()=>{
 const plan=planOfflineWorld('ابن عدد 3 مكعبات حمراء حجم 2x3x4 يمين تباعد 5');
 assert.equal(plan.blocks.length,3);assert.deepEqual(plan.blocks[2].position,[10,0,0]);assert.equal(plan.blocks[0].color,'#b83b3b');
 let calls=0;const tools={create_world_block:async()=>({id:String(++calls)})};
 assert.equal((await applyOfflineWorld(plan,tools)).cancelled,true);
 assert.equal(calls,0);assert.equal((await applyOfflineWorld(plan,tools,{confirm:async()=>true})).created,3);
 assert.throws(()=>planOfflineWorld('ابن عدد 101 مكعب'),/100/);
 await assert.rejects(()=>applyOfflineWorld(planOfflineWorld('ابن قلعة'),tools,{confirm:async()=>true}),/المبنى المعقد/);
});

test('story movement follows heading and jump lands',()=>{const a={id:'hero',name:'البطل',position:[0,2,0],rotation:[0,90,0],bones:[]};const m=compileArabicStory('البطل يمشي. ثم يقفز.',[a]).motion.bones[0];assert.ok(m.keys.some(k=>k.position[2]<-1));assert.equal(m.keys.at(-1).position[1],2);assert.ok(m.keys.some(k=>k.position[1]>2));});

test('jump raises arms and restores rest pose',()=>{const a={id:'a',name:'البطل',position:[0,0,0],bones:[{id:'arm',name:'Left Arm',position:[0,1,0],rotation:[10,0,0]}]};const t=compileArabicStory('البطل يقفز.',[a]).motion.bones.find(t=>t.id==='arm');assert.ok(t.keys.some(k=>k.rotation[0]===-35));assert.equal(t.keys.at(-1).rotation[0],10);});

test('gaze computes cardinal target direction and handles coincident points',()=>{assert.equal(gazeRotation([0,0,0],[1,0,0])[1],90);assert.deepEqual(gazeRotation([0,0,0],[0,0,0]),[0,0,0]);});

test('camera easing is bounded and smooth at endpoints',()=>{assert.equal(cameraEase(0),0);assert.equal(cameraEase(1),1);assert.equal(cameraEase(.5),.5);assert.ok(cameraEase(.01)<.001);});
