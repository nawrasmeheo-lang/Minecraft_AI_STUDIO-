import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePlan,chunkFrames,createTokenLedger,routeModels} from '../src/core/AnimationAIRouter.js';
test('plans preserve boundaries and reject invalid steps',()=>{assert.deepEqual(validatePlan([{action:'walk',seconds:1},{action:'jump',seconds:.5}]),[{action:'walk',start:0,end:24},{action:'jump',start:24,end:36}]);assert.throws(()=>validatePlan([{action:'fly',seconds:1}]));assert.throws(()=>validatePlan([{action:'walk',seconds:NaN}]));assert.throws(()=>validatePlan([{action:'walk',seconds:2000}]));});
test('chunks cover long timelines without gaps',()=>{assert.deepEqual(chunkFrames(1201),[{start:0,end:600},{start:600,end:1200},{start:1200,end:1201}]);assert.throws(()=>chunkFrames(0));assert.throws(()=>chunkFrames(20,601));});
test('ledger separates key and model without leaking references',()=>{const l=createTokenLedger();assert.equal(l.record('key1','m',{totalTokenCount:100}),true);l.record('key2','m',{totalTokenCount:50});assert.equal(l.record('key1','m',{}),false);const a=l.snapshot();assert.equal(a[0].tokens,100);a[0].tokens=0;assert.equal(l.snapshot()[0].tokens,100);assert.equal(l.snapshot().length,2);});
test('model routing rotates and deduplicates',()=>{assert.deepEqual(routeModels(['a','b','a','c'],1),['b','c','a']);assert.deepEqual(routeModels([],1),[]);});

import {AIDirector,describeScene,validateMotion} from '../src/core/AIDirector.js';
test('director rejects duplicate scene ids and empty tracks',()=>{
 const node={userData:{modelId:'a'},name:'a',parent:null,position:{toArray:()=>[0,0,0]}};
 assert.throws(()=>describeScene({traverse:fn=>[node,node].forEach(fn)}),/Duplicate/);
 assert.throws(()=>validateMotion({fps:24,durationFrames:1,bones:[{id:'a',keys:[]}],camera:{keys:[]}},new Set(['a'])),/Empty/);
});
test('director refuses untrusted endpoint before loading secret',async()=>{
 let loaded=false;
 const d=new AIDirector({getKey:()=>{loaded=true;return 'secret';},endpoint:'https://example.com/v1beta/openai/chat/completions',model:'test'});
 await assert.rejects(d.generate({},'walk'),/endpoint/);assert.equal(loaded,false);
});
test('director does not fetch if cancelled while loading key',async()=>{
 const c=new AbortController();let fetched=false;
 const d=new AIDirector({getKey:async()=>{c.abort();return 'secret';},endpoint:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',model:'test',fetchImpl:()=>{fetched=true;}});
 await assert.rejects(d.generate({traverse(fn){fn({userData:{modelId:'a'},name:'a',parent:null,position:{toArray:()=>[0,0,0]}});}},'walk',c.signal),{name:'AbortError'});assert.equal(fetched,false);
});

import {shouldUseLocalAnimation,localDirection,generateLocalMotion} from '../src/core/LocalDirector.js';
test('offline routing accepts only exact simple commands',()=>{
 for(const prompt of ['walk','RUN!','يمشي','يركض','يقفز؟','يلوح','يقف'])assert.equal(shouldUseLocalAnimation(prompt),true,prompt);
 for(const prompt of ['walk backwards','run then jump','يمشي بسرعة','لا يركض','runway','',null])assert.equal(shouldUseLocalAnimation(prompt),false,String(prompt));
 assert.equal(localDirection('يركض'),'run');
 assert.equal(localDirection('يقفز'),'jump');
});
test('offline generation does not require network and rejects unsupported rig',()=>{
 const rig=[{id:'la',name:'leftArm',rotation:[0,0,0],position:[0,0,0]},{id:'ra',name:'rightArm',rotation:[0,0,0],position:[0,0,0]},{id:'ll',name:'leftLeg',rotation:[0,0,0],position:[0,0,0]},{id:'rl',name:'rightLeg',rotation:[0,0,0],position:[0,0,0]}];
 const motion=generateLocalMotion(rig,'walk',24,4);
 assert.equal(motion.durationFrames,96);assert.ok(motion.bones.length);assert.ok(motion.bones.every(b=>rig.some(r=>r.id===b.id)));
 assert.throws(()=>generateLocalMotion([], 'walk'),/حمّل/);
 assert.throws(()=>generateLocalMotion([{id:'x',name:'unknown'}], 'walk'),/مفاصل/);
});

test('animation director retries transient errors only and preserves bone names',async()=>{
 const calls=[];const node={userData:{modelId:'a'},name:'leftArm',parent:null,position:{toArray:()=>[0,0,0]}};
 const motion={fps:24,durationFrames:1,bones:[{id:'a',keys:[{frame:0,position:[0,0,0],rotation:[0,0,0]}]}],camera:{keys:[]}};
 const d=new AIDirector({getKey:async()=> 'key',endpoint:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',models:['a','b','a'],fetchImpl:async(url,opts)=>{const body=JSON.parse(opts.body);calls.push(body.model);assert.equal(JSON.parse(body.messages[1].content).scene[0].name,'leftArm');return calls.length===1?{ok:false,status:429}:{ok:true,text:async()=>JSON.stringify({choices:[{message:{content:JSON.stringify(motion)}}]})};}});
 assert.equal((await d.generate({traverse:fn=>fn(node)},'animate')).bones.length,1);assert.deepEqual(calls,['a','b']);
});
test('animation director does not retry authorization or invalid output',async()=>{
 let calls=0;const make=fetchImpl=>new AIDirector({getKey:async()=> 'key',endpoint:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',models:['a','b'],fetchImpl});
 await assert.rejects(make(async()=>{calls++;return {ok:false,status:401};}).generate({traverse(fn){fn({userData:{modelId:'a'},name:'a',parent:null,position:{toArray:()=>[0,0,0]}});}},'animate'),/401/);assert.equal(calls,1);
 calls=0;await assert.rejects(make(async()=>{calls++;return {ok:true,text:async()=>'{bad'};}).generate({traverse(fn){fn({userData:{modelId:'a'},name:'a',parent:null,position:{toArray:()=>[0,0,0]}});}},'animate'));assert.equal(calls,1);
});

test('network failures retry once per distinct model; cancellation never retries',async()=>{
 const make=fetchImpl=>new AIDirector({getKey:async()=> 'key',endpoint:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',models:['a','b','b'],fetchImpl});
 let calls=0;await assert.rejects(make(async()=>{calls++;throw new TypeError('network');}).generate({traverse(fn){fn({userData:{modelId:'a'},name:'a',parent:null,position:{toArray:()=>[0,0,0]}});}},'animate'),/network/);assert.equal(calls,2);
 calls=0;const controller=new AbortController();await assert.rejects(make(async()=>{calls++;controller.abort();return {ok:false,status:503};}).generate({traverse(fn){fn({userData:{modelId:'a'},name:'a',parent:null,position:{toArray:()=>[0,0,0]}});}},'animate',controller.signal),{name:'AbortError'});assert.equal(calls,1);
});
test('truncated animation output is rejected',async()=>{
 const d=new AIDirector({getKey:async()=> 'key',endpoint:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',model:'a',fetchImpl:async()=>({ok:true,text:async()=>JSON.stringify({choices:[{finish_reason:'length',message:{content:'{}'}}]})})});
 await assert.rejects(d.generate({traverse(fn){fn({userData:{modelId:'a'},name:'a',parent:null,position:{toArray:()=>[0,0,0]}});}},'animate'),/incomplete: length/);
});

test('AI pose interpolation uses shortest rotation and preserves exact endpoints',async()=>{
 const {applyPose}=await import('../src/core/AIDirector.js');
 const target={position:{fromArray(){return {lerp(){}}}},rotation:{set(...args){this.values=args;}}};
 const track={keys:[{frame:0,position:[0,0,0],rotation:[0,179,0]},{frame:10,position:[0,0,0],rotation:[0,-179,0]}]};
 applyPose(target,track,5);assert.ok(Math.abs(Math.abs(target.rotation.values[1])-Math.PI)<1e-10);
 applyPose(target,track,0);assert.ok(Math.abs(target.rotation.values[1]-179*Math.PI/180)<1e-10);
 applyPose(target,track,10);assert.ok(Math.abs(target.rotation.values[1]+179*Math.PI/180)<1e-10);
});

test('failed Gemini response body is released before fallback',async()=>{
 let calls=0,released=0;
 const d=new AIDirector({getKey:async()=> 'key',endpoint:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',models:['a','b'],fetchImpl:async()=>{calls++;if(calls===1)return {ok:false,status:429,body:{cancel:async()=>{released++;}}};assert.equal(released,1);return {ok:true,text:async()=>JSON.stringify({choices:[{message:{content:JSON.stringify({fps:24,durationFrames:1,bones:[],camera:{keys:[]}})}}]})};}});
 await d.generate({traverse(fn){fn({userData:{modelId:'a'},name:'a',parent:null,position:{toArray:()=>[0,0,0]}});}},'animate');assert.equal(calls,2);
});

test('Gemini rejects incomplete reasons, malformed envelopes and blank credentials',async()=>{
 const make=(key,payload)=>new AIDirector({getKey:async()=>key,endpoint:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',model:'a',fetchImpl:async()=>({ok:true,text:async()=>JSON.stringify(payload)})});
 const root={traverse(fn){fn({userData:{modelId:'a'},name:'a',parent:null,position:{toArray:()=>[0,0,0]}});}};
 await assert.rejects(make('  ',{}).generate(root,'walk'),/API key/);
 await assert.rejects(make('key',null).generate(root,'walk'),/envelope/);
 await assert.rejects(make('key',{choices:[{finish_reason:'content_filter',message:{content:'{}'}}]}).generate(root,'walk'),/incomplete: content_filter/);
 await assert.rejects(make('key',{choices:[{finish_reason:'stop',message:{content:''}}]}).generate(root,'walk'),/empty/);
});

test('AI motion rejects malformed containers and bone tracks',()=>{
 const valid={fps:24,durationFrames:1,bones:[],camera:{keys:[]}};
 assert.throws(()=>validateMotion({...valid,camera:[]},new Set()),/schema/);
 assert.throws(()=>validateMotion({...valid,bones:[null]},new Set()),/track ID/);
 assert.throws(()=>validateMotion({...valid,bones:[{id:'',keys:[]}]},new Set()),/track ID/);
 assert.throws(()=>validateMotion({...valid,bones:[{id:'unknown',keys:[]}]},new Set()),/Unknown/);
});
test('AI director rejects missing endpoint explicitly',async()=>{
 const d=new AIDirector({getKey:async()=> 'key',model:'a'});
 await assert.rejects(d.generate({traverse(fn){fn({userData:{modelId:'a'},name:'a',parent:null,position:{toArray:()=>[0,0,0]}});}},'walk'),/endpoint required/);
});

test('Gemini tool calls execute before final text and return timeline state',async()=>{
 const {runGeminiTools}=await import('../src/core/SceneToolExecutor.js');
 const calls=[];let turn=0;
 const result=await runGeminiTools({endpoint:'https://generativelanguage.googleapis.com/v1beta/models/test:generateContent',key:'test',model:'test',prompt:'move',executor:{async execute(name,args){calls.push([name,args]);return {frame:args.frame};}},fetchImpl:async()=>({ok:true,json:async()=>({usageMetadata:{totalTokenCount:1},candidates:[{content:{parts:turn++===0?[{functionCall:{name:'move_character',args:{actor:'a',position:[1,0,0],frame:12}}}]:[{text:'done'}]}}]})})});
 assert.equal(result,'done');assert.equal(calls.length,1);assert.equal(calls[0][1].frame,12);
});

test('Gemini fallback uses next independent key only before tool execution',async()=>{
 const {runGeminiToolFallback}=await import('../src/core/SceneToolExecutor.js');
 const keys=[];
 const fetchImpl=async(url,opts)=>{keys.push(opts.headers['x-goog-api-key']);if(keys.length===1)return {ok:false,status:429};return {ok:true,json:async()=>({usageMetadata:{totalTokenCount:1},candidates:[{content:{parts:[{text:'done'}]}}]})};};
 const result=await runGeminiToolFallback({keys:['k1','k2','k2'],models:['m'],endpoint:'https://generativelanguage.googleapis.com/v1beta/models',prompt:'x',executor:{execute(){}},fetchImpl});
 assert.equal(result,'done');assert.deepEqual(keys,['k1','k2']);
});
test('Gemini fallback never repeats potentially mutated scene',async()=>{
 const {runGeminiToolFallback}=await import('../src/core/SceneToolExecutor.js');let requests=0;
 await assert.rejects(runGeminiToolFallback({keys:['k1','k2'],models:['m'],endpoint:'https://generativelanguage.googleapis.com/v1beta/models',prompt:'x',executor:{execute(){}},fetchImpl:async()=>{requests++;return requests===1?{ok:true,json:async()=>({usageMetadata:{totalTokenCount:1},candidates:[{content:{parts:[{functionCall:{name:'get_timeline_state',args:{}}}]}}]})}:{ok:false,status:503};}}),/503/);
 assert.equal(requests,2);
});

test('Gemini tool runner rejects malformed and truncated responses',async()=>{
 const {runGeminiTools}=await import('../src/core/SceneToolExecutor.js');
 const base={endpoint:'https://generativelanguage.googleapis.com/v1beta/models/test:generateContent',key:'test',model:'test',prompt:'x',executor:{execute(){throw Error('must not execute');}}};
 for(const payload of [null,{candidates:[]},{candidates:[{finishReason:'MAX_TOKENS',content:{parts:[{text:'partial'}]}}]}]){
  await assert.rejects(runGeminiTools({...base,fetchImpl:async()=>({ok:true,json:async()=>payload})}),/Invalid Gemini tool response|incomplete/);
 }
});
test('Gemini tool runner releases rejected HTTP response body',async()=>{
 const {runGeminiTools}=await import('../src/core/SceneToolExecutor.js');let released=0;
 await assert.rejects(runGeminiTools({endpoint:'https://generativelanguage.googleapis.com/v1beta/models/test:generateContent',key:'test',model:'test',prompt:'x',executor:{execute(){}},fetchImpl:async()=>({ok:false,status:429,body:{async cancel(){released++;}}})}),/429/);
 assert.equal(released,1);
});

test('Gemini fallback refuses untrusted credential destination',async()=>{
 const {runGeminiToolFallback}=await import('../src/core/SceneToolExecutor.js');let fetched=false;
 await assert.rejects(runGeminiToolFallback({keys:['secret'],models:['m'],endpoint:'https://example.test',prompt:'x',executor:{},fetchImpl:()=>{fetched=true;}}),/Trusted Gemini endpoint/);
 assert.equal(fetched,false);
});

test('direct timeline takes shortest angular path and holds endpoints',async()=>{
 const {sampleDirectField}=await import('../src/core/TimelineEdit.js');
 const keys=[{frame:10,rotation:[0,179,0],position:[0,0,0]},{frame:20,rotation:[0,-179,0],position:[10,0,0]}];
 assert.equal(Math.abs(sampleDirectField(keys,'rotation',15)[1]),180);
 assert.deepEqual(sampleDirectField(keys,'position',0),[0,0,0]);
 assert.deepEqual(sampleDirectField(keys,'rotation',20),[0,-179,0]);
 assert.deepEqual(sampleDirectField(keys,'position',15),[5,0,0]);
 assert.equal(sampleDirectField([], 'rotation',0),null);
});

test('main director supports the native Gemini endpoint configured in the studio',async()=>{
 const motion={fps:24,durationFrames:1,bones:[{id:'a',keys:[{frame:0,position:[0,0,0],rotation:[0,0,0]}]}],camera:{keys:[]}};
 const d=new AIDirector({getKey:async()=> 'key',endpoint:'https://generativelanguage.googleapis.com/v1beta/models',model:'test',fetchImpl:async(url,opts)=>{
  assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/test:generateContent');assert.equal(opts.headers['x-goog-api-key'],'key');assert.ok(JSON.parse(opts.body).contents);
  return {ok:true,text:async()=>JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(motion)}]}}]})};
 }});
 const result=await d.generate({traverse(fn){fn({userData:{modelId:'a'},name:'a',parent:null,position:{toArray:()=>[0,0,0]}});}},'walk');
 assert.equal(result.bones[0].id,'a');
});

test('Gemini tool cancellation propagates without another request',async()=>{const {runGeminiTools}=await import('../src/core/SceneToolExecutor.js');const controller=new AbortController();let requests=0;await assert.rejects(runGeminiTools({endpoint:'https://generativelanguage.googleapis.com/v1beta/models/test:generateContent',key:'test',model:'m',prompt:'x',signal:controller.signal,fetchImpl:async()=>{requests++;return {ok:true,json:async()=>({candidates:[{content:{parts:[{functionCall:{name:'get_timeline_state',args:{}}}]}}]})};},executor:{async execute(){controller.abort();throw new DOMException('Aborted','AbortError');}}}),e=>e.name==='AbortError');assert.equal(requests,1);});
test('Gemini tool runner rejects malformed response parts',async()=>{const {runGeminiTools}=await import('../src/core/SceneToolExecutor.js');await assert.rejects(runGeminiTools({endpoint:'https://generativelanguage.googleapis.com/v1beta/models/test:generateContent',key:'test',model:'m',prompt:'x',fetchImpl:async()=>({ok:true,json:async()=>({candidates:[{content:{parts:[null,{text:'ok'}]}}]})}),executor:{execute(){}}}),/Invalid Gemini response parts/);});

test('offline idle preserves the rig pose and validates timing',()=>{const rig=[{id:'a',name:'body',position:[1,2,3],rotation:[10,20,30]}];const m=generateLocalMotion(rig,'يقف',24,4);assert.deepEqual(m.bones[0].keys[0],{frame:0,position:[1,2,3],rotation:[10,20,30]});assert.equal(m.durationFrames,96);assert.throws(()=>generateLocalMotion(rig,'idle',0,4),/معدل/);assert.throws(()=>generateLocalMotion(rig,'idle',24,26),/معدل/);});

test('offline locomotion requires complete unique rig controls',()=>{const rig=['leftArm','rightArm','leftLeg','rightLeg'].map((name,i)=>({id:String(i),name,position:[0,0,0],rotation:[0,0,0]}));assert.equal(generateLocalMotion(rig,'walk',24,4).bones.length,4);assert.throws(()=>generateLocalMotion(rig.slice(0,3),'walk'),/مكتمل/);assert.throws(()=>generateLocalMotion(rig.map(b=>({...b,id:'same'})),'run'),/مكتمل/);assert.throws(()=>generateLocalMotion(rig,'walk',24,.001),/قصيرة/);assert.equal(generateLocalMotion([rig[1]],'wave').bones.length,1);});
test('gait samples have opposing limbs and rest boundaries',async()=>{const {semanticMotion}=await import('../src/core/CharacterMotion.js');for(const action of ['walk','run']){const t=semanticMotion(action,0,96,24);const a=t.find(x=>x.role==='leftArm').keys,b=t.find(x=>x.role==='rightArm').keys;assert.equal(a[0].rotation[0],0);assert.equal(a.at(-1).rotation[0],0);assert.ok(a.some(k=>Math.abs(k.rotation[0])>1));assert.ok(a.every((k,i)=>Math.abs(k.rotation[0]+b[i].rotation[0])<1e-9));}});

test('reference gait poses expose contact down passing up and alternate continuously',async()=>{const {BIPED_GAIT_POSES,sampleBipedGait,semanticMotion}=await import('../src/core/CharacterMotion.js');assert.deepEqual(BIPED_GAIT_POSES.map(p=>p.name),['contact','down','passing','up','contact']);assert.ok(sampleBipedGait(.125).hipY<0);assert.ok(sampleBipedGait(.375).hipY>0);assert.equal(sampleBipedGait(0).leg,-sampleBipedGait(.5).leg);for(const p of [.5,1]){const a=sampleBipedGait(p-1e-6),b=sampleBipedGait(p+1e-6);assert.ok(Math.abs(a.leg-b.leg)<.001);assert.ok(Math.abs(a.arm-b.arm)<.001);}const t=semanticMotion('walk',0,96,24);assert.ok(t.find(x=>x.role==='leftArm').keys.some(k=>Math.abs(k.rotation[2])>0));assert.ok(t.every(x=>x.keys.every(k=>k.rotation.every(Number.isFinite))));});

test('motion arcs and recovery preserve endpoints',async()=>{
 const {resampleArc,inertialRecovery,measureFootSlip}=await import('../src/core/MotionTiming.js');
 const keys=[{frame:0,position:[0,0,0],rotation:[0,0,0]},{frame:4,position:[4,0,0],rotation:[0,90,0]}];
 const arc=resampleArc(keys,0,4,1);assert.equal(arc.length,5);assert.equal(arc[2].position[1],1);assert.deepEqual(arc[4].position,[4,0,0]);
 const recovery=inertialRecovery(keys,0,4);assert.deepEqual(recovery.at(-1).rotation,[0,0,0]);
 assert.equal(measureFootSlip([{contact:true,position:[0,0,0]},{contact:true,position:[.1,0,0]}]),.1);
 assert.throws(()=>measureFootSlip([{contact:true,position:[NaN,0,0]}]));
});

test('support correction preserves height and validates contacts',async()=>{
 const {estimateSupportCenter,stabilizeSupport}=await import('../src/core/MotionTiming.js');
 const contacts=[[0,0,0],[2,0,4]];
 assert.deepEqual(estimateSupportCenter(contacts),[1,0,2]);
 assert.deepEqual(stabilizeSupport([3,5,4],contacts,.5),[2,5,3]);
 assert.throws(()=>estimateSupportCenter([]));
 assert.throws(()=>stabilizeSupport([0,0,0],contacts,2));
});

test('animation quality gate rejects angular jumps and accepts smooth wrap',async()=>{
 const {assessMotion}=await import('../src/core/AnimationQuality.js');
 const key=(frame,x)=>({frame,position:[0,0,0],rotation:[x,0,0]});
 assert.equal(assessMotion({durationFrames:2,bones:[{id:'a',keys:[key(0,179),key(1,-179)]}]}).accepted,true);
 assert.equal(assessMotion({durationFrames:2,bones:[{id:'a',keys:[key(0,0),key(1,120)]}]}).accepted,false);
 assert.equal(assessMotion({durationFrames:2,bones:[]}).accepted,false);
});

test('quality gate rejects duplicate tracks and out of bounds frames',async()=>{
 const {assessMotion}=await import('../src/core/AnimationQuality.js');
 const key={frame:3,position:[0,0,0],rotation:[0,0,0]};
 const report=assessMotion({durationFrames:2,bones:[{id:'a',keys:[key]},{id:'a',keys:[key]}]});
 assert.equal(report.accepted,false);assert.ok(report.issues.includes('duplicate track'));assert.ok(report.issues.includes('invalid key'));
});

test('offline planner parses compound commands without accepting ambiguous prompts',async()=>{
 const {parseLocalMotionPlan}=await import('../src/core/MotionCreator.js');
 assert.deepEqual(parseLocalMotionPlan('يمشي ثم يقفز'),[{action:'walk',seconds:2},{action:'jump',seconds:2}]);
 assert.deepEqual(parseLocalMotionPlan('run then jump').map(x=>x.action),['run','jump']);
 assert.equal(parseLocalMotionPlan('يمشي بسرعة ثم يقفز'),null);
});
test('offline vision detects invalid motion and skips unchanged inputs',async()=>{
 const {inspectMotion,createVisionMonitor}=await import('../src/core/MotionVision.js');
 const motion={durationFrames:2,bones:[{id:'a',keys:[{frame:3,position:[0,0,0],rotation:[0,0,0]}]}]};
 assert.equal(inspectMotion(motion).accepted,false);
 let calls=0;const monitor=createVisionMonitor({onReport:()=>calls++});
 monitor.check(motion);monitor.check(motion);assert.equal(calls,1);
 monitor.reset();monitor.check(motion);assert.equal(calls,2);
 monitor.setEnabled(false);monitor.check({});assert.equal(calls,2);
});

test('recovery returns to the rig rest transform and static tracks survive arcs',async()=>{
 const {inertialRecovery}=await import('../src/core/MotionTiming.js');
 const {buildMotion}=await import('../src/core/MotionCreator.js');
 const rest={position:[2,3,4],rotation:[10,20,30]};
 const keys=[{frame:0,position:[5,6,7],rotation:[40,50,60]}];
 const recovery=inertialRecovery(keys,0,2,rest);
 assert.deepEqual(recovery.at(-1).position,rest.position);assert.deepEqual(recovery.at(-1).rotation,rest.rotation);
 const rig=[{id:'a',name:'unknown',...rest}];
 const motion=buildMotion(rig,[{action:'idle',seconds:1,arc:1,followThrough:2}],24);
 assert.ok(motion.bones[0].keys.length);assert.deepEqual(motion.bones[0].keys.at(-1).position,rest.position);
});

test('offline parser does not split conjunctions inside words',async()=>{
 const {parseLocalMotionPlan}=await import('../src/core/MotionCreator.js');
 assert.equal(parseLocalMotionPlan('run thenjump'),null);
 assert.equal(parseLocalMotionPlan('run ثمقفز'),null);
 assert.equal(parseLocalMotionPlan('run, jump').length,2);
 assert.equal(parseLocalMotionPlan('run then jump').length,2);
});

test('vision rejects missing motion, invalid duration and blank identifiers',async()=>{
 const {inspectMotion}=await import('../src/core/MotionVision.js');
 assert.equal(inspectMotion(null).accepted,false);
 for(const durationFrames of [0,-1,601,1.5]){
  const report=inspectMotion({durationFrames,bones:[]});
  assert.equal(report.accepted,false);assert.ok(report.issues.includes('invalid duration'));
 }
 const report=inspectMotion({durationFrames:2,bones:[{id:' ',keys:[{frame:0,position:[0,0,0],rotation:[0,0,0]}]}]});
 assert.equal(report.accepted,false);assert.ok(report.issues.includes('invalid track'));
});

test('motion resource limits reject malformed and excessive inputs',async()=>{
 const {blendPose,resampleArc,inertialRecovery,measureFootSlip,estimateSupportCenter,sampleTrack}=await import('../src/core/MotionTiming.js');
 const {buildMotion,parseLocalMotionPlan}=await import('../src/core/MotionCreator.js');
 const pose={position:[0,0,0],rotation:[0,0,0]};
 const key={frame:0,...pose};
 const rig=[{id:'a',name:'body',...pose}];
 const stage={action:'idle',seconds:1};
 assert.throws(()=>blendPose(pose,pose,.5,3));
 assert.throws(()=>resampleArc([key],-1,2));
 assert.throws(()=>inertialRecovery([key],0,601));
 assert.throws(()=>measureFootSlip(Array(602).fill({contact:true,position:[0,0,0]})));
 assert.throws(()=>estimateSupportCenter(Array(257).fill([0,0,0])));
 assert.throws(()=>sampleTrack(Array(602).fill(key),0));
 assert.equal(parseLocalMotionPlan('x'.repeat(1025)),null);
 assert.throws(()=>buildMotion([{...rig[0],id:' '}],[stage]),/rig/);
 assert.throws(()=>buildMotion(rig,[{...stage,footConstraints:Array(17).fill({})}]),/constraints/);
 assert.throws(()=>buildMotion(rig,[{...stage,footConstraints:[{chain:['a','a'],cycles:0}]}]),/chain/);
 assert.throws(()=>buildMotion(rig,[{...stage,footConstraints:[{chain:Array(17).fill('a')}]}]),/chain/);
 assert.ok(buildMotion(rig,[stage]).bones.length);
});

test('dedicated local AI creates compound motion without network',async()=>{const {createLocalAI}=await import('../src/core/MotionCreator.js');const rig=['leftArm','rightArm','leftLeg','rightLeg'].map((name,i)=>({id:String(i),name,position:[0,0,0],rotation:[0,0,0]}));const result=createLocalAI(rig,'يمشي ثم يقفز',24);assert.equal(result.provider,'local');assert.equal(result.network,false);assert.equal(result.motion.plan.length,2);assert.equal(result.quality.accepted,true);assert.throws(()=>createLocalAI(rig,'يطير بسرعة'),/Unsupported/);});

test('studio rig snapshots include rest rotation required by local AI',async()=>{
 const THREE=await import('three');
 const {rigIndex}=await import('../src/core/AssetLibrary.js');
 const {buildMotion}=await import('../src/core/MotionCreator.js');
 const root=new THREE.Group(),bone=new THREE.Object3D();
 bone.userData.modelId='body';bone.name='body';bone.position.set(1,2,3);bone.rotation.set(Math.PI/2,0,0);root.add(bone);
 const rig=rigIndex(root);
 assert.deepEqual(rig[0].position,[1,2,3]);assert.ok(Math.abs(rig[0].rotation[0]-90)<1e-9);
 const motion=buildMotion(rig,[{action:'idle',seconds:1}],24);
 assert.ok(motion.bones.length);
});

test('local animation rejects invalid rigs before rig detection',()=>{assert.throws(()=>generateLocalMotion(null,'walk'),/حمّل شخصية/);assert.throws(()=>generateLocalMotion(undefined,'idle'),/حمّل شخصية/);assert.throws(()=>generateLocalMotion([],'walk'),/حمّل شخصية/);});

test('local semantic tracks reject malformed rig entries explicitly',async()=>{const {localBoneTracks}=await import('../src/core/LocalDirector.js');for(const rig of [null,[null],[{}],[{name:12}]])assert.throws(()=>localBoneTracks(rig,'walk',0,24,24),/هيكل الشخصية/);});

test('Gemini fallback trims and deduplicates key and model identifiers',async()=>{
 const {runGeminiToolFallback}=await import('../src/core/SceneToolExecutor.js');const attempts=[];const sent=[];
 const result=await runGeminiToolFallback({keys:[' k1 ','k1','  ','k2'],models:[' m ','m'],endpoint:'https://generativelanguage.googleapis.com/v1beta/models',prompt:'x',executor:{execute(){}},onAttempt:x=>attempts.push(x),fetchImpl:async(url,opts)=>{sent.push([String(url),opts.headers['x-goog-api-key']]);return sent.length===1?{ok:false,status:429,body:{cancel:async()=>{}}}:{ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:'ok'}]}}]})};}});
 assert.equal(result,'ok');assert.equal(sent.length,2);assert.equal(sent[0][0],'https://generativelanguage.googleapis.com/v1beta/models/m:generateContent');assert.deepEqual(sent.map(x=>x[1]),['k1','k2']);assert.deepEqual(attempts.map(x=>x.keyLabel),['key-1','key-2']);
});
