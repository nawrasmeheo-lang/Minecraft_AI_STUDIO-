import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createLecxAdapter} from '../src/core/LecxAdapter.js';

const names=['Master','Pelvis','Torso','Head','L Arm IK','R Arm IK','L Leg IK','R Leg IK','L Arm Pole','R Arm Pole','L Leg Pole','R Leg Pole'];
const identity=[[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]];
function fixture(){
 const bones=names.map(name=>({name,parent:null,matrix_local:identity}));
 const metadata={name:'Lecx',schema_version:2,bone_rest_data:Object.fromEntries(names.map(name=>[name,{}])),attachment_points:{right_hand:{bone:'R Arm IK'}},original_actions:[]};
 const full={schema_version:1,rig:{name:'Lecx',bones,custom_properties:{jaw:{value:0.25}},drivers:[{path:'pose.bones["Head"].location',index:1,expression:'v*2',variables:[{name:'v',type:'SINGLE_PROP',targets:[{path:'["jaw"]'}]}]}]}};
 const adapter=createLecxAdapter(metadata,full),root=new THREE.Group();
 for(const name of names){const bone=new THREE.Bone();bone.name=name;root.add(bone);}
 return {adapter,root};
}
test('Lecx adapter resolves the exact named rig bones and sockets',()=>{
 const {adapter,root}=fixture();
 assert.equal(adapter.resolve(root,'Head').name,'Head');
 assert.equal(adapter.socket(root,'right_hand').name,'R Arm IK');
 assert.throws(()=>adapter.resolve(root,'Missing'));
});
test('Blender driver paths and custom-property targets are parsed and axis-converted',()=>{
 const {adapter,root}=fixture();
 const result=adapter.evaluateDrivers(root);
 assert.equal(result.applied,1);
 assert.deepEqual(result.unsupported,[]);
 assert.ok(Math.abs(adapter.resolve(root,'Head').position.z+0.5)<1e-9);
});
test('unsupported driver destinations are reported without aborting the rig',()=>{
 const {adapter,root}=fixture();
 adapter.drivers.push({path:'pose.bones["Head"].rotation_euler',index:0,expression:'1',variables:[]});
 const result=adapter.evaluateDrivers(root);
 assert.equal(result.applied,1);
 assert.equal(result.unsupported.length,1);
});
