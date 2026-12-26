import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {sampleLibraryMotion} from '../src/core/StoryDirector.js';
test('library motion samples articulated transforms at story frame rate',()=>{
 const root=new THREE.Group(),arm=new THREE.Group();arm.name='left_arm';arm.userData.modelId='0/left_arm';arm.userData.sourceName='left_arm';root.add(arm);
 const rig=[{id:'0/left_arm',name:'left_arm',position:[0,0,0]}];
 const data={length:24,tempo:24,keyframes:[{position:0,part_name:'left_arm',values:{ROT_X:0}},{position:24,part_name:'left_arm',values:{ROT_X:90}}]};
 const tracks=sampleLibraryMotion(root,data,rig,10,22,24);
 assert.equal(tracks.length,1);assert.equal(tracks[0].keys.length,13);assert.equal(tracks[0].keys[0].frame,10);assert.equal(tracks[0].keys.at(-1).frame,22);assert.ok(Math.abs(tracks[0].keys.at(-1).rotation[0]-45)<.001);
});
