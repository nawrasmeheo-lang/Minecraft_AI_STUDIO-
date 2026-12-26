import test from 'node:test';import assert from 'node:assert/strict';
import {createStoryWorkspace} from '../src/core/StoryDirector.js';
import {generateChapters,mergeChapters,chapterRanges} from '../src/core/LongStory.js';
const shot=seconds=>({seconds,actors:[],blocks:[],camera:[]});
const plan={fps:24,shots:[shot(1)]};
test('transactional edits and history',()=>{const w=createStoryWorkspace(plan);w.duplicateShot(0);w.insertShot(1,shot(2));w.removeShot(0);assert.equal(w.read().shots.length,2);w.undo();assert.equal(w.read().shots.length,3);w.redo();assert.equal(w.read().shots.length,2);assert.throws(()=>w.removeShot(9));});
test('chapter ranges and FPS validation',()=>{assert.deepEqual(chapterRanges({fps:24,shots:[shot(1),shot(2)]},1).map(x=>[x.start,x.end]),[[0,24],[24,72]]);assert.throws(()=>mergeChapters([plan,{...plan,fps:30}]));});
test('resume uses saved chapters without regenerating',async()=>{const direction=Array.from({length:1000},()=> 'scene').join(' ');let saved,calls=0;await assert.rejects(generateChapters(direction,async()=>{if(++calls===2)throw Error('offline');return plan;},{onCheckpoint:s=>{saved=s;}}));let resumed=0;const result=await generateChapters(direction,async()=>{resumed++;return plan;},{checkpoint:saved});assert.equal(result.shots.length,saved.chunks.length);assert.equal(resumed,saved.chunks.length-1);});
