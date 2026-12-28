import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dialogueTracks,attachDialogue} from '../src/core/StoryDialogue.js';

const plan=()=>({fps:24,shots:[{seconds:3,actors:[{id:'hero',face:[]}],dialogue:[
 {actor:'hero',text:'بابا نور',start:0.25,end:2.5}
]}]});

test('dialogue produces bounded Arabic viseme channels on the story timeline',()=>{
 const tracks=dialogueTracks(plan());
 assert.equal(tracks.length,1);
 assert.ok(tracks[0].keys.length>4);
 assert.ok(tracks[0].keys.every(k=>Number.isInteger(k.frame)&&k.frame>=6&&k.frame<=60));
 const controls=tracks[0].keys.flatMap(k=>Object.keys(k.controls));
 assert.ok(controls.includes('mouthPress'));
 assert.ok(controls.includes('mouthRound')||controls.includes('mouthWide'));
});

test('dialogue attachment preserves the source plan and adds normalized face keys',()=>{
 const source=plan();
 const result=attachDialogue(source);
 assert.equal(source.shots[0].actors[0].face.length,0);
 const face=result.shots[0].actors[0].face;
 assert.ok(face.length>0);
 assert.ok(face.every(k=>k.time>=0&&k.time<=1));
});
