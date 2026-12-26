import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createWorldCameraTools} from '../src/core/WorldCameraTools.js';
import {SceneToolExecutor,sceneToolDeclarations} from '../src/core/SceneToolExecutor.js';
test('world and camera commands undo cleanly',async()=>{
 const root=new THREE.Group(),objects=new Map(),registry={objects,register:(id,o)=>objects.set(id,o)};
 const bus={async execute(c){await c.execute();this.last=c;return {id:[...objects.keys()].at(-1)};}};
 const api=createWorldCameraTools({root,registry,bus});
 await api.create_block({position:[1,2,3]});assert.equal(root.children.length,1);bus.last.undo();assert.equal(root.children.length,0);
 await api.create_camera({position:[0,2,5]});const cam=root.children[0];await api.move_camera({id:cam.uuid,position:[2,2,5],frame:12});assert.equal(cam.userData.aiKeys.length,1);bus.last.undo();assert.equal(cam.userData.aiKeys.length,0);
});
test('Gemini executor exposes world and camera functions',async()=>{
 const names=sceneToolDeclarations.map(x=>x.name);assert.ok(names.includes('create_world_block'));assert.ok(names.includes('create_camera'));assert.ok(names.includes('move_camera'));
 const e=new SceneToolExecutor({create_world_block:async a=>a});await assert.rejects(()=>e.execute('create_world_block',{position:[NaN,0,0]}));assert.deepEqual(await e.execute('create_world_block',{position:[0,0,0]}),{position:[0,0,0]});
});
