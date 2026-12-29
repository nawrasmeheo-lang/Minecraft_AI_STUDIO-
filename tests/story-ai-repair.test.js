import test from 'node:test';
import assert from 'node:assert/strict';
import {auditStoryAssets,inspectStory,parseStoryResponse,repairStory,requestStoryWithRepair,validatePlan} from '../src/core/StoryDirector.js';

const plan=()=>({fps:24,shots:[{seconds:2,actors:[{id:'hero',asset:'alex',position:[0,0,0],target:[0,0,0],action:'walk',face:[]}],camera:[{time:0,position:[4,3,6],rotation:[-10,30,0]}],blocks:[{asset:'stone',position:[0,-1,0]}],dialogue:[{actor:'ghost',text:'hello',start:0,end:1}]}]});
const catalog=['models/character/alex.mimodel','models/block/stone.json'];

test('AI asset audit separates character and block namespaces',()=>{
 assert.deepEqual(auditStoryAssets(plan(),catalog),[]);
 assert.equal(auditStoryAssets(plan(),['models/character/alex.mimodel']).length,1);
});

test('AI plan inspection reports motion and missing-speaker issues',()=>{
 const report=inspectStory(plan(),catalog);
 assert.ok(report.issues.some(x=>x.kind==='motion'&&x.asset==='hero'));
 assert.ok(report.issues.some(x=>x.kind==='dialogue'&&x.asset==='ghost'));
 assert.equal(report.frames,48);
});

test('AI repair removes invalid dialogue and stops zero-displacement walking',()=>{
 const fixed=repairStory(plan());
 assert.equal(fixed.shots[0].actors[0].action,'idle');
 assert.deepEqual(fixed.shots[0].dialogue,[]);
 assert.doesNotThrow(()=>validatePlan(fixed));
});

test('AI response parser accepts fenced JSON and rejects malformed payloads',()=>{
 assert.deepEqual(parseStoryResponse('```json\n'+JSON.stringify(plan())+'\n```'),plan());
 assert.throws(()=>parseStoryResponse('not json'),/Invalid AI plan/);
});

test('AI retry repairs unknown assets before accepting a story',async()=>{
 let calls=0;const plans=[plan(),plan()];plans[0].shots[0].actors[0].asset='missing_hero';
 const fetchImpl=async(_url,options)=>{calls++;const body=JSON.parse(options.body);const answer=JSON.stringify(plans[Math.min(calls-1,1)]);return {ok:true,text:async()=>JSON.stringify({choices:[{message:{content:answer}}]})};};
 const result=await requestStoryWithRepair({endpoint:'https://api.openai.com/v1/chat/completions',model:'test-model',key:'test-key',direction:'make a short scene',catalog,fetchImpl});
 assert.equal(calls,2);assert.equal(result.shots[0].actors[0].asset,'alex');
});


test('AI repair supplies safe camera and environment defaults and removes malformed dialogue',()=>{
 const broken=plan();
 broken.shots[0].camera=[];
 broken.shots[0].environment=null;
 broken.shots[0].dialogue=[null,{actor:'hero',text:'   ',start:0,end:1},{actor:'hero',text:'hello',start:0,end:1}];
 const fixed=repairStory(broken);
 assert.equal(fixed.shots[0].camera.length,1);
 assert.equal(fixed.shots[0].environment.type,'plains');
 assert.deepEqual(fixed.shots[0].dialogue,[{actor:'hero',text:'hello',start:0,end:1}]);
 assert.doesNotThrow(()=>validatePlan(fixed));
});

test('AI inspection reports missing camera and environment without crashing on malformed dialogue',()=>{
 const broken=plan();
 broken.shots[0].camera=[];
 broken.shots[0].environment=null;
 broken.shots[0].dialogue=[null];
 const report=inspectStory(broken,catalog);
 assert.ok(report.issues.some(x=>x.kind==='camera'));
 assert.ok(report.issues.some(x=>x.kind==='environment'));
 assert.ok(report.issues.some(x=>x.kind==='dialogue'));
});
