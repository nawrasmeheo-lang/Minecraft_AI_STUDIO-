import test from 'node:test';
import assert from 'node:assert/strict';
import {playbackFrame} from '../src/core/PlaybackClock.js';
test('looping playback includes the final zero-based frame',()=>{assert.equal(playbackFrame(0,24,true),0);assert.equal(playbackFrame(23.9,24,true),23);assert.equal(playbackFrame(24,24,true),24);assert.equal(playbackFrame(25,24,true),0);});
test('non-loop playback clamps at the final frame',()=>{assert.equal(playbackFrame(24,24,false),24);assert.equal(playbackFrame(900,24,false),24);assert.equal(playbackFrame(0,0,false),0);});
test('playback clock rejects invalid values',()=>{assert.throws(()=>playbackFrame(-1,24));assert.throws(()=>playbackFrame(1,1.5));assert.throws(()=>playbackFrame(Infinity,24));assert.throws(()=>playbackFrame(1,36001));});
