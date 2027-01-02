import test from 'node:test';
import assert from 'node:assert/strict';
import {playbackFrameInRange,normalizePlaybackRange,adjacentKeyFrame} from '../src/core/PlaybackClock.js';

test('playback range validates and clamps to project duration',()=>{
 assert.deepEqual(normalizePlaybackRange(4,20,30),{start:4,end:20});
 assert.throws(()=>normalizePlaybackRange(-1,4,10));
 assert.throws(()=>normalizePlaybackRange(5,4,10));
 assert.throws(()=>normalizePlaybackRange(0,11,10));
});
test('range playback loops inclusively without escaping in/out points',()=>{
 assert.deepEqual([0,1,2,3,4,5].map(n=>playbackFrameInRange(n,5,7,'loop')),[5,6,7,5,6,7]);
 assert.equal(playbackFrameInRange(500,5,7,'loop'),7);
});
test('once playback stops at the out point and pingpong reverses smoothly',()=>{
 assert.deepEqual([0,1,2,3,4,5,6].map(n=>playbackFrameInRange(n,3,5,'once')),[3,4,5,5,5,5,5]);
 assert.deepEqual([0,1,2,3,4,5,6,7].map(n=>playbackFrameInRange(n,3,5,'pingpong')),[3,4,5,4,3,4,5,4]);
 assert.equal(playbackFrameInRange(100,9,9,'pingpong'),9);
});
test('adjacent key navigation ignores duplicates and returns strict neighbors',()=>{
 const keys=[{frame:12},{frame:3},{frame:7},{frame:7},{frame:-2},{frame:2.5}];
 assert.equal(adjacentKeyFrame(7,keys,-1),3);
 assert.equal(adjacentKeyFrame(7,keys,1),12);
 assert.equal(adjacentKeyFrame(0,keys,-1),null);
 assert.equal(adjacentKeyFrame(12,keys,1),null);
 assert.throws(()=>adjacentKeyFrame(-1,keys,1));
});
