import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createGateway} from '../src/core/ToolGateway.js';
import {SceneToolExecutor,runGeminiTools,runGeminiToolFallback} from '../src/core/SceneToolExecutor.js';
import {characterTools,solveCCD} from '../src/core/CharacterControlTools.js';
import {createWorldCameraTools} from '../src/core/WorldCameraTools.js';
import {parseMinuteRequest,parseArabicStory,compileOfflineMinute,compileArabicStory} from '../src/core/OfflineMinutePlanner.js';
import {importWorld} from '../src/core/WorldImporter.js';
import {actorRoots} from '../src/core/AssetLibrary.js';

test('gateway requires declared mandatory arguments and respects project frame limit',async()=>{
 const o=new THREE.Object3D(),store={registry:{objects:new Map([[o.uuid,o]])},fps:24};
 let frame=0;const call=createGateway({store,bus:{execute:async c=>c.execute()},setFrame:f=>frame=f,getFrame:()=>frame});
 await assert.rejects(call({name:'set_current_frame'}),/Invalid arguments/);
 await assert.rejects(call({name:'set_current_frame',arguments:{frame:36001}}),/Invalid frame/);
 await assert.rejects(call({name:'set_transform',arguments:{position:[1,2,3]}}),/Invalid arguments/);
 await call({name:'set_current_frame',arguments:{frame:36000}});
 assert.equal(frame,36000);
});

test('camera keyframes cannot exceed the studio timeline',async()=>{
 const root=new THREE.Group(),objects=new Map(),registry={objects,register:(id,o)=>objects.set(id,o)};
 const bus={execute:async command=>await command.execute()};
 const tools=createWorldCameraTools({root,registry,bus});
 const {id}=await tools.create_camera({position:[0,2,5]});
 await assert.rejects(tools.move_camera({id,position:[1,2,3],frame:36001}),/Invalid frame/);
});

test('character inspection rejects missing and out-of-range frames',async()=>{
 const inspect=characterTools({observe:(actor,frame)=>({actor,frame})}).inspect_character.run;
 await assert.rejects(inspect({actor:'hero'}),/Invalid inspection request/);
 await assert.rejects(inspect({actor:'hero',frame:36001}),/Invalid inspection request/);
 assert.deepEqual(await inspect({actor:'hero',frame:24}),{actor:'hero',frame:24});
});

test('IK solver rejects malformed chains and unsafe iteration counts',()=>{
 assert.throws(()=>solveCCD([],new THREE.Vector3()),/IK chain/);
 const a=new THREE.Object3D(),b=new THREE.Object3D();a.add(b);
 assert.throws(()=>solveCCD([a,b],new THREE.Vector3(),{iterations:1000}),/IK chain/);
 assert.throws(()=>solveCCD([a,b],new THREE.Vector3(NaN,0,0)),/IK chain/);
});

test('scene executor validates its budget configuration',()=>{
 assert.throws(()=>new SceneToolExecutor({}, {limit:0}),/configuration/);
 assert.throws(()=>new SceneToolExecutor({}, {limit:1.5}),/configuration/);
});

test('failed scene mutations do not consume the operation budget',async()=>{
 let fail=true,calls=0;
 const executor=new SceneToolExecutor({create_camera:async()=>{calls++;if(fail)throw Error('camera failure');return {id:'camera'};}},{limit:1});
 await assert.rejects(executor.execute('create_camera',{position:[0,2,5]}),/camera failure/);
 assert.equal(executor.used,0);
 fail=false;
 assert.deepEqual(await executor.execute('create_camera',{position:[0,2,5]}),{id:'camera'});
 assert.equal(executor.used,1);
 assert.equal(calls,2);
});

test('camera and character mutations consume the same bounded operation budget',async()=>{
 let cameraMoves=0;
 const executor=new SceneToolExecutor({move_camera:async()=>{cameraMoves++;},moveCharacter:async()=>{}},{limit:1});
 await executor.execute('move_camera',{id:'cam-1',position:[1,2,3],frame:0});
 assert.equal(executor.used,1);
 await assert.rejects(executor.execute('move_camera',{id:'cam-1',position:[2,2,3],frame:1}),/operation limit/);
 assert.equal(cameraMoves,1);
});

test('Arabic and Persian numerals are parsed in offline minute requests',()=>{
 assert.equal(parseMinuteRequest('مشهد دقيقة كل ١٠ ثواني').segmentFrames,240);
 assert.equal(parseMinuteRequest('مشهد دقيقة كل ۱۰ ثواني').segmentFrames,240);
});

test('offline minute rejects duplicate actor identifiers',()=>{
 assert.throws(()=>compileOfflineMinute('مشهد دقيقة امش',[{id:'hero',position:[0,0,0]},{id:'hero',position:[1,0,0]}]),/مكررة/);
});

test('Arabic story rejects duplicate actor identifiers instead of overwriting tracks',()=>{
 assert.throws(()=>compileArabicStory('البطل يمشي.',[{id:'hero',name:'البطل',position:[0,0,0]},{id:'hero',name:'الصديق',position:[1,0,0]}]),/مكررة/);
});

test('Gemini tool runner never sends API keys to arbitrary HTTPS hosts',async()=>{
 let requests=0;
 await assert.rejects(runGeminiTools({endpoint:'https://attacker.example/v1beta/models/x:generateContent',key:'secret',model:'x',prompt:'hello',executor:{execute(){}},fetchImpl:async()=>{requests++;}}),/Trusted Gemini endpoint/);
 assert.equal(requests,0);
});

test('Gemini tool runner rejects invalid token budgets before network access',async()=>{
 let requests=0;
 await assert.rejects(runGeminiTools({endpoint:'https://generativelanguage.googleapis.com/v1beta/models/x:generateContent',key:'secret',model:'x',prompt:'hello',maxTokens:0,executor:{execute(){}},fetchImpl:async()=>{requests++;}}),/Invalid Gemini tool request/);
 assert.equal(requests,0);
});

test('world importer rejects duplicate normalized paths before parsing',async()=>{
 const file=(name,path)=>({name,webkitRelativePath:path,size:1,text:async()=>'not parsed'});
 await assert.rejects(importWorld([file('world.obj','world/world.obj'),file('duplicate.obj','world/world.obj')]),/Duplicate world file path/);
});

test('world importer enforces a total folder size limit',async()=>{
 const file=(name,size)=>({name,webkitRelativePath:name,size,text:async()=>'not parsed'});
 await assert.rejects(importWorld([file('a.obj',256*1024*1024),file('b.mtl',256*1024*1024),file('c.png',1)]),/exceeds 512 MB/);
});

test('concurrent AI scene mutations cannot overrun the shared budget',async()=>{
 let release,calls=0;
 const gate=new Promise(resolve=>{release=resolve;});
 const executor=new SceneToolExecutor({create_camera:async()=>{calls++;await gate;}},{limit:1});
 const first=executor.execute('create_camera',{position:[0,1,2]});
 await Promise.resolve();
 await assert.rejects(executor.execute('create_camera',{position:[1,1,2]}),/operation limit/);
 release();
 await first;
 assert.equal(calls,1);
 assert.equal(executor.used,1);
 assert.equal(executor.pending,0);
});

test('offline actor discovery returns character roots, never individual rig joints',()=>{
 const scene=new THREE.Group(),hero=new THREE.Group(),arm=new THREE.Bone(),leg=new THREE.Bone(),friend=new THREE.Group();
 hero.userData.actorId='hero';friend.userData.actorId='friend';arm.userData.modelId='hero/arm';leg.userData.modelId='hero/leg';
 hero.add(arm,leg);scene.add(hero,friend);
 assert.deepEqual(actorRoots(scene),[hero,friend]);
});

test('Gemini usage is attributed to the actual key slot and model',async()=>{
 const usage=[];
 await runGeminiToolFallback({keys:['key-a'],models:['model-z'],endpoint:'https://generativelanguage.googleapis.com/v1beta/models',prompt:'test',executor:{execute(){}},onUsage:value=>usage.push(value),fetchImpl:async()=>({ok:true,json:async()=>({usageMetadata:{totalTokenCount:7},candidates:[{content:{parts:[{text:'done'}]}}]})})});
 assert.equal(usage.length,1);
 assert.equal(usage[0].keyLabel,'key-1');
 assert.equal(usage[0].model,'model-z');
 assert.equal(usage[0].totalTokenCount,7);
});

test('Arabic-Indic and Persian timestamps are recognized in story narration',()=>{
 assert.equal(parseArabicStory('بعد ١٠ ثواني يمشي').events[0].start,10);
 assert.equal(parseArabicStory('بعد ۱۰ ثواني يمشي').events[0].start,10);
});
