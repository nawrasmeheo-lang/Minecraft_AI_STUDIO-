import test from 'node:test';
import assert from 'node:assert/strict';
import {getSceneToolMode,runGeminiTools} from '../src/core/SceneToolExecutor.js';

test('classifies scene inspection as read-only and model edits as writes',()=>{
 assert.equal(getSceneToolMode('get_scene_summary'),'read');
 assert.equal(getSceneToolMode('inspect_object'),'read');
 assert.equal(getSceneToolMode('model_create'),'write');
 assert.equal(getSceneToolMode('model_edit'),'write');
 assert.equal(getSceneToolMode('unknown_tool'),null);
});

test('asks for approval before executing an AI write tool',async()=>{
 let executions=0,approval=null;
 const executor={async execute(){executions++;return {id:'mesh-1'};}};
 const fetchImpl=async()=>({ok:true,json:async()=>({candidates:[{content:{parts:[{functionCall:{name:'model_create',args:{name:'Tree',size:[1,2,1],color:'#abcdef'}}}]}}]})});
 await assert.rejects(()=>runGeminiTools({
  endpoint:'https://generativelanguage.googleapis.com/v1beta/models/test:generateContent',
  key:'secret',model:'test',prompt:'Create a tree',executor,fetchImpl,
  beforeExecute:async action=>{approval=action;return false;}
 }),error=>error.name==='UserDeclinedError');
 assert.equal(executions,0);
 assert.equal(approval.name,'model_create');
 assert.equal(approval.mode,'write');
 assert.deepEqual(approval.args,{name:'Tree',size:[1,2,1],color:'#abcdef'});
});

test('read-only AI tools do not require write approval',async()=>{
 let executions=0,approvalCalls=0;
 const executor={async execute(){executions++;return {frame:12};}};
 let turn=0;
 const fetchImpl=async()=>({ok:true,json:async()=>({usageMetadata:{totalTokenCount:1},candidates:[{content:{parts:turn++===0?[{functionCall:{name:'get_timeline_state',args:{}}}]:[{text:'Current frame is 12'}]}}]})});
 const result=await runGeminiTools({
  endpoint:'https://generativelanguage.googleapis.com/v1beta/models/test:generateContent',
  key:'secret',model:'test',prompt:'What is the current frame?',executor,fetchImpl,
  beforeExecute:async()=>{approvalCalls++;return true;}
 });
 assert.equal(result,'Current frame is 12');
 assert.equal(executions,1);
 assert.equal(approvalCalls,0);
});

test('task allowlist blocks AI tools outside the selected workflow',async()=>{
 let executions=0,approvals=0,turn=0;
 const fetchImpl=async()=>({ok:true,json:async()=>({usageMetadata:{totalTokenCount:1},candidates:[{content:{parts:turn++===0?[{functionCall:{name:'move_camera',args:{id:'cam',position:[1,2,3],frame:1}}}]:[{text:'That operation is outside this task.'}]}}]})});
 const result=await runGeminiTools({
  endpoint:'https://generativelanguage.googleapis.com/v1beta/models/test:generateContent',
  key:'secret',model:'test',prompt:'Create a model',executor:{async execute(){executions++;}},
  fetchImpl,allowedTools:['model_create','model_edit','get_scene_summary'],
  beforeExecute:async()=>{approvals++;return true;}
 });
 assert.equal(result,'That operation is outside this task.');
 assert.equal(executions,0);
 assert.equal(approvals,0);
});
