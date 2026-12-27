import test from 'node:test';
import assert from 'node:assert/strict';
import {SceneToolExecutor,sceneToolDeclarations} from '../src/core/SceneToolExecutor.js';
test('observation tools execute and reject undeclared arguments',async()=>{
 const e=new SceneToolExecutor({get_timeline_state:async()=>({frame:7}),find_object:async a=>a});
 assert.deepEqual(await e.execute('get_timeline_state',{}),{frame:7});
 assert.deepEqual(await e.execute('find_object',{query:'Lecx'}),{query:'Lecx'});
 await assert.rejects(()=>e.execute('find_object',{query:'Lecx',extra:true}));
 await assert.rejects(()=>e.execute('toString',{}));
 assert.ok(sceneToolDeclarations.some(x=>x.name==='get_world_position'));
});

test('model weld does not require a face selection',async()=>{
 let received=null;
 const executor=new SceneToolExecutor({model_edit:async args=>{received=args;return {id:args.id,operation:args.operation};}});
 const declaration=sceneToolDeclarations.find(tool=>tool.name==='model_edit');
 assert.ok(!declaration.parameters.required.includes('face'));
 assert.deepEqual(await executor.execute('model_edit',{id:'mesh-1',operation:'weld',distance:0.001}),{id:'mesh-1',operation:'weld'});
 assert.deepEqual(received,{id:'mesh-1',operation:'weld',distance:0.001});
 await assert.rejects(executor.execute('model_edit',{id:'mesh-1',operation:'extrude',distance:0.1}),/Invalid model edit/);
});
