import test from 'node:test';
import assert from 'node:assert/strict';
import {requestStory} from '../src/core/StoryDirector.js';
const plan={fps:24,shots:[{seconds:2,actors:[],camera:[],blocks:[]}]};
const direction='البطل يقرأ الخريطة ثم يشاهد بث الملك';
test('Gemini receives episode rules and returns validated JSON',async()=>{
 let call;
 const result=await requestStory({endpoint:'https://generativelanguage.googleapis.com/v1beta/models',model:'gemini-test',key:'test',direction,catalog:[],fetchImpl:async(url,options)=>{call={url,options};return {ok:true,text:async()=>JSON.stringify({candidates:[{content:{parts:[{text:JSON.stringify(plan)}]}}]})};}});
 assert.deepEqual(result,plan);
 assert.match(call.url,/gemini-test:generateContent$/);
 const body=JSON.parse(call.options.body);
 assert.match(body.systemInstruction.parts[0].text,/six-island/);
 assert.match(body.systemInstruction.parts[0].text,/No magic/);
 assert.equal(body.generationConfig.responseMimeType,'application/json');
});
test('OpenAI compatible providers retain JSON response mode',async()=>{
 let call;
 const result=await requestStory({endpoint:'https://example.test/v1/chat/completions',model:'test',key:'test',direction,catalog:[],fetchImpl:async(url,options)=>{call={url,options};return {ok:true,text:async()=>JSON.stringify({choices:[{message:{content:JSON.stringify(plan)}}]})};}});
 assert.deepEqual(result,plan);
 assert.equal(JSON.parse(call.options.body).response_format.type,'json_object');
});

test('story generation rotates saved Gemini keys and model names after provider errors',async()=>{
 const calls=[];
 const result=await requestStory({endpoint:'https://generativelanguage.googleapis.com/v1beta/models',keys:['bad-key','good-key'],models:['missing-model','working-model'],direction,catalog:[],fetchImpl:async(url,options)=>{
  calls.push({url,key:options.headers['x-goog-api-key']});
  if(options.headers['x-goog-api-key']==='bad-key'||url.includes('missing-model'))return {ok:false,status:403,text:async()=>JSON.stringify({error:{message:'provider rejected candidate'}})};
  return {ok:true,text:async()=>JSON.stringify({candidates:[{content:{parts:[{text:JSON.stringify(plan)}]}}]})};
 }});
 assert.deepEqual(result,plan);
 assert.equal(calls.length,4);
 assert.ok(calls.some(call=>call.key==='good-key'&&call.url.endsWith('working-model:generateContent')));
});
