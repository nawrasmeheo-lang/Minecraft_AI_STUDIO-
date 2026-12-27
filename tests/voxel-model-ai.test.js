import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createAIModelTools} from '../src/core/AIModelTools.js';
test('AI creates and extrudes a mesh with undo',async()=>{const root=new THREE.Group(),objects=new Map(),stack=[];const bus={async execute(c){await c.execute();stack.push(c);}};const api=createAIModelTools({root,store:{registry:{objects,register:(id,o)=>objects.set(id,o)}},bus,refresh(){}});const {id}=await api.model_create({name:'crate',size:[1,1,1],color:'#abcdef'});const mesh=objects.get(id),before=mesh.geometry;const result=await api.model_edit({id,operation:'extrude',face:0,distance:.25});assert.ok(result.triangles>12);assert.notEqual(mesh.geometry,before);await stack.pop().undo();assert.equal(mesh.geometry,before);await assert.rejects(api.model_edit({id,operation:'weld',face:0,distance:0}));});

test('AI extracts and bevels a face with undo and redo',async()=>{const root=new THREE.Group(),objects=new Map(),stack=[];const bus={async execute(c){await c.execute();stack.push(c);}};const api=createAIModelTools({root,store:{registry:{objects,register:(id,o)=>objects.set(id,o)}},bus,refresh(){}});const {id}=await api.model_create({name:'block',size:[1,1,1],color:'#abcdef'});const mesh=objects.get(id),original=mesh.geometry;const result=await api.model_edit({id,operation:'extract',face:0,distance:0});const command=stack.pop();assert.ok(objects.has(result.extractedId));assert.equal(mesh.children.length,1);await command.undo();assert.equal(mesh.geometry,original);assert.equal(mesh.children.length,0);await command.execute();assert.equal(mesh.children.length,1);await command.undo();const bevel=await api.model_edit({id,operation:'bevel',face:0,distance:.1});assert.ok(bevel.triangles>12);await stack.pop().undo();assert.equal(mesh.geometry,original);});

import {SceneToolExecutor,sceneToolDeclarations} from '../src/core/SceneToolExecutor.js';

test('Gemini scene executor routes model create/edit into the studio model tools',async()=>{
 const root=new THREE.Group(),objects=new Map(),stack=[];
 const registry={objects,register(id,o){objects.set(id,o);}};
 const store={registry,fps:24};
 const bus={async execute(command){await command.execute();stack.push(command);}};
 const modelTools=createAIModelTools({root,store,bus,refresh(){}});
 const executor=new SceneToolExecutor(modelTools);
 const declared=sceneToolDeclarations.map(tool=>tool.name);
 assert.ok(declared.includes('model_create'));
 assert.ok(declared.includes('model_edit'));
 const created=await executor.execute('model_create',{name:'AI prop',size:[1,2,1],color:'#aabbcc'});
 assert.ok(created.id);
 assert.equal(root.children.length,1);
 assert.equal(registry.objects.get(created.id).name,'AI prop');
 const edited=await executor.execute('model_edit',{id:created.id,operation:'extrude',face:0,distance:.2});
 assert.equal(edited.id,created.id);
 assert.ok(edited.triangles>12);
 await assert.rejects(executor.execute('model_create',{name:'bad',size:[-1,1,1],color:'#ffffff'}));
 await assert.rejects(executor.execute('model_edit',{id:created.id,operation:'delete',face:0,distance:1}));
});

test('Gemini function-call loop creates then edits a live scene mesh',async()=>{
 const {runGeminiTools}=await import('../src/core/SceneToolExecutor.js');
 const root=new THREE.Group(),objects=new Map(),stack=[];
 const registry={objects,register(id,o){objects.set(id,o);}};
 const bus={async execute(command){await command.execute();stack.push(command);}};
 const modelTools=createAIModelTools({root,store:{registry,fps:24},bus,refresh(){}});
 const executor=new SceneToolExecutor(modelTools);let turn=0,createdId=null;
 const fetchImpl=async(_url,options)=>{
  const request=JSON.parse(options.body);let parts;
  if(turn++===0)parts=[{functionCall:{name:'model_create',args:{name:'Gemini mesh',size:[1,1,1],color:'#abcdef'}}}];
  else if(turn===2){const result=request.contents.at(-1).parts[0].functionResponse.response.result;createdId=result.id;parts=[{functionCall:{name:'model_edit',args:{id:createdId,operation:'extrude',face:0,distance:.15}}}];}
  else parts=[{text:'Model created and edited'}];
  return {ok:true,json:async()=>({usageMetadata:{totalTokenCount:1},candidates:[{content:{parts}}]})};
 };
 assert.equal(await runGeminiTools({endpoint:'https://generativelanguage.googleapis.com/v1beta/models/test:generateContent',key:'test',model:'test',prompt:'Create a mesh and extrude a face',executor,fetchImpl}),'Model created and edited');
 assert.equal(turn,3);assert.ok(createdId);assert.equal(root.children.length,1);
 assert.ok(objects.get(createdId).geometry.getAttribute('position').count>36);
 assert.equal(stack.length,2);
});
