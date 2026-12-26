import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {generateLocalMotion,localDirection} from '../src/core/LocalDirector.js';
test('Arabic directions produce bounded tracks on real rig names',()=>{const rig=['Left Arm','Right Arm','Left Leg','Right Leg'].map((name,i)=>({id:String(i),name,position:[0,0,0],rotation:[0,0,0]}));const motion=generateLocalMotion(rig,'الشخصية تمشي',24,4);assert.equal(motion.action,'walk');assert.equal(motion.bones.length,4);assert.ok(motion.bones.every(t=>t.keys.every(k=>k.frame>=0&&k.frame<=96)));assert.equal(localDirection('اقفز'),'jump');assert.throws(()=>generateLocalMotion([], 'يمشي'));});
