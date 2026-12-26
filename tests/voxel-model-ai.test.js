import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createAIModelTools} from '../src/core/AIModelTools.js';
test('AI creates and extrudes a mesh with undo',async()=>{const root=new THREE.Group(),objects=new Map(),stack=[];const bus={async execute(c){await c.execute();stack.push(c);}};const api=createAIModelTools({root,store:{registry:{objects,register:(id,o)=>objects.set(id,o)}},bus,refresh(){}});const {id}=await api.model_create({name:'crate',size:[1,1,1],color:'#abcdef'});const mesh=objects.get(id),before=mesh.geometry;const result=await api.model_edit({id,operation:'extrude',face:0,distance:.25});assert.ok(result.triangles>12);assert.notEqual(mesh.geometry,before);await stack.pop().undo();assert.equal(mesh.geometry,before);await assert.rejects(api.model_edit({id,operation:'weld',face:0,distance:0}));});
