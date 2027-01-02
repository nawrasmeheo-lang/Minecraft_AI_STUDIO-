import test from 'node:test';
import assert from 'node:assert/strict';
import {runGeminiWithFallback,isRetryableAIError} from '../src/core/AIRequestRouter.js';

test('tries unique key/model pairs until a request succeeds',async()=>{
 const calls=[];
 const result=await runGeminiWithFallback({
  keys:['key-a','key-b','key-a'],models:['model-a','model-b','model-a'],
  request:async({key,model})=>{calls.push([key,model]);if(key==='key-b'&&model==='model-a')return 'ok';const error=new Error('Gemini HTTP 503');error.status=503;throw error;}
 });
 assert.equal(result,'ok');
 assert.deepEqual(calls,[['key-a','model-a'],['key-a','model-b'],['key-b','model-a']]);
});

test('stops immediately for non-retryable provider errors',async()=>{
 let attempts=0;const error=new Error('Gemini HTTP 400');error.status=400;
 await assert.rejects(()=>runGeminiWithFallback({keys:['a','b'],models:['m'],request:async()=>{attempts++;throw error;}}),/HTTP 400/);
 assert.equal(attempts,1);
});

test('cancellation stops fallback traversal and preserves AbortError',async()=>{
 const controller=new AbortController();let attempts=0;
 await assert.rejects(()=>runGeminiWithFallback({
  keys:['a','b'],models:['m'],
  request:async()=>{attempts++;controller.abort();const error=new Error('aborted');error.name='AbortError';throw error;},
  signal:controller.signal
 }),error=>error.name==='AbortError');
 assert.equal(attempts,1);
});

test('rejects missing request candidates and invalid request functions',async()=>{
 await assert.rejects(()=>runGeminiWithFallback({keys:[],models:['m'],request:async()=>1}),/key and model/i);
 await assert.rejects(()=>runGeminiWithFallback({keys:['a'],models:['m'],request:null}),/request/i);
});

test('recognizes transient network and server failures only',()=>{
 assert.equal(isRetryableAIError(Object.assign(new Error('busy'),{status:429})),true);
 assert.equal(isRetryableAIError(Object.assign(new Error('busy'),{status:503})),true);
 assert.equal(isRetryableAIError(Object.assign(new Error('bad request'),{status:400})),false);
 assert.equal(isRetryableAIError(Object.assign(new Error('aborted'),{name:'AbortError'})),false);
 assert.equal(isRetryableAIError(new TypeError('network failed')),true);
});
