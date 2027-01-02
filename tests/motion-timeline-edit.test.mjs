import test from 'node:test';
import assert from 'node:assert/strict';
import { editDirectKeys, replaceTrackKeysCommand } from '../src/core/TimelineEdit.js';

test('motion key edits move selected keys while preserving key payloads', () => {
  const keys = [
    { frame: 2, position: [1, 2, 3], easing: 'linear' },
    { frame: 5, position: [4, 5, 6] },
    { frame: 9, position: [7, 8, 9] }
  ];
  const moved = editDirectKeys(keys, [2, 5], { offset: 3 });
  assert.deepEqual(moved.map(key => key.frame), [8, 9, 12]);
  assert.equal(moved.find(key => key.frame === 8).easing, 'linear');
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
