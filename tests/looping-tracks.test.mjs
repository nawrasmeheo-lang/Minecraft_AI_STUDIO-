import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateLoopedTrack } from '../src/core/LoopingTracks.js';

test('looped scalar tracks interpolate across the cycle seam', () => {
  const track = { id: 'root-x', keys: [
    { frame: 4, value: [4] },
    { frame: 8, value: [8] }
  ] };
  assert.deepEqual(evaluateLoopedTrack(track, 9, 12), [7.5]);
  assert.deepEqual(evaluateLoopedTrack(track, -3, 12), [7.5]);
  assert.deepEqual(evaluateLoopedTrack(track, 12, 12), [4]);
});

test('looped quaternion tracks use normalized spherical interpolation at the seam', () => {
  const track = { id: 'root-q', type: 'quaternion', keys: [
    { frame: 0, value: [0, 0, 0, 1] },
    { frame: 6, value: [0, 0, 1, 0] }
  ] };
  const value = evaluateLoopedTrack(track, 9, 12);
  assert.ok(Math.abs(Math.hypot(...value) - 1) < 1e-9);
  assert.ok(value[2] > 0 && value[3] > 0);
});

test('loop evaluator rejects invalid durations and out-of-range keys', () => {
  assert.throws(() => evaluateLoopedTrack({ id: 'x', keys: [] }, 0, 0));
  assert.throws(() => evaluateLoopedTrack({ id: 'x', keys: [{ frame: 12, value: [1] }] }, 0, 12));
});
