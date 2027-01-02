import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createModelPreset} from '../src/core/ModelPresets.js';

const presets=['cube','sphere','cylinder','stairs','wall','roof','arch','pillar'];

test('creates every primitive and architectural preset as a named Three.js group',()=>{
 for(const preset of presets){
  const group=createModelPreset(THREE,preset);
  assert.ok(group.isGroup,preset);
  assert.equal(group.userData.modelPreset,preset);
  assert.ok(group.children.length>0,preset);
  let meshes=0;group.traverse(node=>{if(node.isMesh)meshes++;});
  assert.ok(meshes>0,preset);
 }
});

test('applies requested dimensions and material color to preset meshes',()=>{
 const group=createModelPreset(THREE,'cube',{width:3,height:4,depth:5,color:'#12abef'});
 const mesh=group.children[0];
 assert.deepEqual(mesh.geometry.parameters,{width:3,height:4,depth:5,widthSegments:1,heightSegments:1,depthSegments:1});
 assert.equal(mesh.material.color.getHexString(),'12abef');
});

test('separate preset instances own independent geometry and materials',()=>{
 const a=createModelPreset(THREE,'cube'),b=createModelPreset(THREE,'cube');
 assert.notEqual(a.children[0].geometry,b.children[0].geometry);
 assert.notEqual(a.children[0].material,b.children[0].material);
});

test('rejects unsupported presets and invalid or excessive dimensions',()=>{
 assert.throws(()=>createModelPreset(THREE,'unknown'),/preset/i);
 assert.throws(()=>createModelPreset(THREE,'cube',{width:0}),/dimension/i);
 assert.throws(()=>createModelPreset(THREE,'cube',{height:65}),/dimension/i);
 assert.throws(()=>createModelPreset(THREE,'cube',{depth:NaN}),/dimension/i);
});
