import test from 'node:test';
import assert from 'node:assert/strict';
import { editDirectKeys, replaceTrackKeysCommand, setTrackKeyInterpolation } from '../src/core/TimelineEdit.js';

test('motion key edits move selected keys while preserving key payloads', () => {
  const keys = [
    { frame: 2, position: [1, 2, 3], easing: 'linear' },
    { frame: 5, position: [4, 5, 6] },
    { frame: 9, position: [7, 8, 9] }
  ];
  const moved = editDirectKeys(keys, [2, 5], { offset: 3 });
  assert.deepEqual(moved.map(key => key.frame), [5, 8, 9]);
  assert.equal(moved.find(key => key.frame === 5).easing, 'linear');
  assert.deepEqual(keys.map(key => key.frame), [2, 5, 9]);
});

test('motion key edits reject collisions and out-of-range destinations', () => {
  const keys = [{ frame: 2, value: [1] }, { frame: 5, value: [2] }];
  assert.throws(() => editDirectKeys(keys, [2], { offset: 3 }), /مشغول/);
  assert.throws(() => editDirectKeys(keys, [2], { offset: -3 }), /غير صالح/);
});

test('motion track key command supports execute and undo without mutating snapshots', () => {
  const track = { id: 'arm', keys: [{ frame: 1, position: [0, 0, 0] }] };
  const command = replaceTrackKeysCommand(track, [{ frame: 4, position: [1, 0, 0] }]);
  command.execute();
  assert.equal(track.keys[0].frame, 4);
  command.undo();
  assert.equal(track.keys[0].frame, 1);
});

import { pasteTrackKeys } from '../src/core/TimelineEdit.js';

test('motion clipboard pastes a frame-relative segment and preserves metadata', () => {
  const existing = [{ frame: 0, position: [0, 0, 0] }];
  const clipboard = [
    { frame: 4, position: [1, 0, 0], interpolation: 'easeIn' },
    { frame: 7, position: [2, 0, 0] }
  ];
  const pasted = pasteTrackKeys(existing, clipboard, 12);
  assert.deepEqual(pasted.map(key => key.frame), [0, 12, 15]);
  assert.equal(pasted[1].interpolation, 'easeIn');
  assert.deepEqual(clipboard.map(key => key.frame), [4, 7]);
});

test('motion clipboard rejects occupied or invalid target frames', () => {
  assert.throws(() => pasteTrackKeys([{ frame: 12, value: [0] }], [{ frame: 1, value: [1] }], 12), /مشغول/);
  assert.throws(() => pasteTrackKeys([], [{ frame: 1, value: [1] }], -1), /صالحة/);
});

import { reverseTrackKeys } from '../src/core/TimelineEdit.js';

test('selected motion keys reverse timing without changing their values', () => {
  const keys = [
    { frame: 2, value: [10] },
    { frame: 4, value: [20] },
    { frame: 8, value: [30] }
  ];
  const reversed = reverseTrackKeys(keys, [2, 8]);
  assert.deepEqual(reversed, [
    { frame: 2, value: [30] },
    { frame: 4, value: [20] },
    { frame: 8, value: [10] }
  ]);
  assert.deepEqual(keys.map(key => key.frame), [2, 4, 8]);
});


test('selected motion keys can change interpolation without changing payloads', () => {
  const keys = [
    { frame: 2, value: [1, 2, 3], tag: 'keep' },
    { frame: 5, value: [4, 5, 6], interpolation: 'linear' },
    { frame: 9, value: [7, 8, 9] }
  ];
  const smoothed = setTrackKeyInterpolation(keys, [2, 9], 'easeInOut');
  assert.equal(smoothed[0].interpolation, 'easeInOut');
  assert.equal(smoothed[2].interpolation, 'easeInOut');
  assert.equal(smoothed[0].tag, 'keep');
  assert.equal(smoothed[1].interpolation, 'linear');
  assert.equal(keys[0].interpolation, undefined);
});

test('motion interpolation rejects unknown modes and missing selected keys', () => {
  const keys = [{ frame: 1, value: [0] }];
  assert.throws(() => setTrackKeyInterpolation(keys, [1], 'spring'), /غير صالح/);
  assert.throws(() => setTrackKeyInterpolation(keys, [2], 'step'), /غير موجودة/);
});
