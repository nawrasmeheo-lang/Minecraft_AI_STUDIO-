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
