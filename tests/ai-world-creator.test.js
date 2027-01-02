import test from 'node:test';
import assert from 'node:assert/strict';
import {planAIWorld} from '../src/core/AIWorldCreator.js';

test('understands Arabic natural language and derives a complete forest world',()=>{
 const result=planAIWorld('أنشئ غابة كثيفة وسط الجبال مع نهر وجسر وشلال وضباب وقت الغروب',{seed:13,size:24});
 assert.equal(result.spec.type,'forest');
 assert.equal(result.spec.terrain,'mountains');
 assert.equal(result.spec.weather,'fog');
 assert.equal(result.spec.timeOfDay,'sunset');
 assert.ok(result.spec.structures.includes('bridge'));
 assert.ok(result.spec.details.includes('river'));
 assert.ok(result.spec.details.includes('waterfall'));
 assert.equal(result.spec.seed,13);
});

test('understands English prompts and explicit size and seed',()=>{
 const result=planAIWorld('Create a snowy mountain village with a castle, lanterns, snowfall at night size 48 seed 99');
 assert.equal(result.spec.type,'snowy');
 assert.equal(result.spec.terrain,'mountains');
 assert.equal(result.spec.size,48);
 assert.equal(result.spec.seed,99);
 assert.equal(result.spec.timeOfDay,'night');
 assert.equal(result.spec.weather,'snow');
 assert.ok(result.spec.structures.includes('castle'));
 assert.ok(result.spec.details.includes('lanterns'));
});

test('infers desert, ocean islands, city, cave and swamp biomes',()=>{
 assert.equal(planAIWorld('اصنع صحراء واسعة').spec.type,'desert');
 assert.equal(planAIWorld('Create ocean islands').spec.terrain,'islands');
 assert.equal(planAIWorld('ابن مدينة كبيرة').spec.type,'city');
 assert.equal(planAIWorld('أنشئ كهفاً عميقاً').spec.type,'cave');
 assert.equal(planAIWorld('Create a swamp').spec.type,'swamp');
});

test('rejects empty, oversized and invalid world descriptions',()=>{
 assert.throws(()=>planAIWorld(' '));
 assert.throws(()=>planAIWorld('x'.repeat(4001)));
 assert.throws(()=>planAIWorld('غابة حجم 100'));
});

test('Gemini world planner sends a structured request and validates the returned spec',async()=>{
 const {requestAIWorldPlan}=await import('../src/core/AIWorldCreator.js');
 let requestedUrl='',requestedBody;
 const fetchImpl=async(url,options)=>{
  requestedUrl=String(url);requestedBody=JSON.parse(options.body);
  return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({type:'forest',terrain:'mountains',weather:'fog',timeOfDay:'sunset',size:48,seed:99,structures:['bridge','castle'],details:['river','waterfall']})}]}}]})};
 };
 const result=await requestAIWorldPlan('غابة جبلية فيها قلعة ونهر',{apiKey:'test-key',model:'gemini-3.8-flash',fetchImpl});
 assert.match(requestedUrl,/generativelanguage\.googleapis\.com/);
 assert.equal(requestedBody.generationConfig.responseMimeType,'application/json');
 assert.equal(result.spec.type,'forest');assert.equal(result.spec.size,48);
 assert.deepEqual(result.spec.structures,['bridge','castle']);
});

test('Gemini planner rejects malformed and out-of-range model output',async()=>{
 const {requestAIWorldPlan}=await import('../src/core/AIWorldCreator.js');
 const fetchImpl=async()=>({ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({type:'forest',terrain:'mountains',weather:'fog',timeOfDay:'sunset',size:999,seed:99,structures:[],details:[]})}]}}]})});
 await assert.rejects(()=>requestAIWorldPlan('forest',{apiKey:'test',fetchImpl}));
 await assert.rejects(()=>requestAIWorldPlan('forest',{fetchImpl}));
});

test('keeps forest biome for a village in a forest and understands an oasis',()=>{
 const village=planAIWorld('قرية صغيرة وسط غابة كثيفة مع بيوت خشبية ونهر');
 assert.equal(village.spec.type,'forest');
 assert.ok(village.spec.structures.includes('house'));
 assert.ok(village.spec.details.includes('river'));
 const oasis=planAIWorld('واحة وسط صحراء مع نخيل');
 assert.equal(oasis.spec.type,'desert');
 assert.ok(oasis.spec.details.includes('lake'));
});

test('Gemini planner attaches supported reference images as inline data',async()=>{
 const {requestAIWorldPlan}=await import('../src/core/AIWorldCreator.js');
 let body;
 const fetchImpl=async(_url,options)=>{body=JSON.parse(options.body);return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({type:'beach',terrain:'islands',weather:'clear',timeOfDay:'sunset',size:24,seed:7,structures:['lighthouse'],details:['rocks']})}]}}]})};};
 const image=new Blob([new Uint8Array([1,2,3,4])],{type:'image/png'});
 const result=await requestAIWorldPlan('Create a world matching this picture',{apiKey:'test',image,fetchImpl});
 assert.equal(body.contents[0].parts[1].inlineData.mimeType,'image/png');
 assert.ok(body.contents[0].parts[1].inlineData.data.length>0);
 assert.equal(result.spec.type,'beach');
 await assert.rejects(()=>requestAIWorldPlan('x',{apiKey:'test',image:new Blob(['x'],{type:'image/gif'}),fetchImpl}));
});

test('AI world editing includes current settings and preserves context in the request',async()=>{
 const {requestAIWorldEdit}=await import('../src/core/AIWorldCreator.js');
 let prompt='';
 const fetchImpl=async(_url,options)=>{prompt=JSON.parse(options.body).contents[0].parts[0].text;return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({type:'forest',terrain:'mountains',weather:'rain',timeOfDay:'night',size:32,seed:12,structures:['castle'],details:['river','lanterns']})}]}}]})};};
 const current={type:'forest',terrain:'mountains',weather:'clear',timeOfDay:'day',size:32,seed:12,structures:['house'],details:['river']};
 const result=await requestAIWorldEdit('أضف قلعة وأجواء ليلية',current,{apiKey:'test',fetchImpl});
 assert.match(prompt,/Current world settings/);
 assert.match(prompt,/house/);
 assert.match(prompt,/أضف قلعة/);
 assert.equal(result.spec.timeOfDay,'night');
});

test('Gemini planner reports the provider error detail for unavailable models',async()=>{
 const {requestAIWorldPlan}=await import('../src/core/AIWorldCreator.js');
 const fetchImpl=async()=>({ok:false,status:404,text:async()=>JSON.stringify({error:{message:'Model gemini-2.0-flash is not found or is not supported.'}})});
 await assert.rejects(()=>requestAIWorldPlan('forest',{apiKey:'test',fetchImpl}),/Gemini HTTP 404: Model gemini-2.0-flash is not found/);
});

test('Gemini world planner retries all configured keys and models after transient failures',async()=>{
 const {requestAIWorldPlan}=await import('../src/core/AIWorldCreator.js');
 const attempts=[];
 const fetchImpl=async(url,options)=>{
  attempts.push({url:String(url),key:options.headers['x-goog-api-key']});
  if(attempts.length===1)return {ok:false,status:503,text:async()=>JSON.stringify({error:{message:'temporarily unavailable'}})};
  return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({type:'forest',terrain:'hills',weather:'clear',timeOfDay:'day',size:24,seed:7,structures:[],details:[]})}]}}]})};
 };
 const result=await requestAIWorldPlan('Create a forest',{apiKeys:['first','second'],models:['gemini-a','gemini-b'],fetchImpl});
 assert.equal(attempts.length,2);
 assert.equal(attempts[0].key,'first');
 assert.match(attempts[0].url,/gemini-a/);
 assert.equal(attempts[1].key,'first');
 assert.match(attempts[1].url,/gemini-b/);
 assert.equal(result.spec.type,'forest');
});

test('Gemini world planner does not retry malformed output or client errors',async()=>{
 const {requestAIWorldPlan}=await import('../src/core/AIWorldCreator.js');
 let attempts=0;
 const fetchImpl=async()=>{attempts++;return {ok:false,status:400,text:async()=>JSON.stringify({error:{message:'bad prompt'}})};};
 await assert.rejects(()=>requestAIWorldPlan('Create a forest',{apiKeys:['first','second'],models:['gemini-a','gemini-b'],fetchImpl}),/Gemini HTTP 400/);
 assert.equal(attempts,1);
});
