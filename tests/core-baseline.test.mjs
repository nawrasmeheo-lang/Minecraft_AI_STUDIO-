import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { AIDirector, validateMotion, applyPose } from '../src/core/AIDirector.js';
import { parseMimodel } from '../src/core/MimodelParser.js';
import { AddonManager, createMCStudioAPI } from '../src/core/AddonManager.js';
import { validatePlan } from '../src/core/StoryDirector.js';
import { AssetLibrary } from '../src/core/AssetLibrary.js';
import JSZip from 'jszip';

test('AI motion validation accepts known bone tracks and sorts keys', () => {
  const result = validateMotion({
    fps: 24,
    durationFrames: 24,
    bones: [{ id: 'hero/arm', keys: [
      { frame: 12, position: [0, 1, 0], rotation: [0, 0, 30] },
      { frame: 0, position: [0, 0, 0], rotation: [0, 0, 0] },
    ] }],
    camera: { keys: [] },
  }, new Set(['hero/arm']));
  assert.deepEqual(result.bones[0].keys.map(key => key.frame), [0, 12]);
});

test('AI motion validation rejects unknown bones and duplicate frames', () => {
  const base = { fps: 24, durationFrames: 24, bones: [], camera: { keys: [] } };
  assert.throws(() => validateMotion({ ...base, bones: [{ id: 'missing', keys: [] }] }, new Set()), /Unknown/);
  assert.throws(() => validateMotion({
    ...base,
    bones: [{ id: 'arm', keys: [
      { frame: 0, position: [0, 0, 0], rotation: [0, 0, 0] },
      { frame: 0, position: [1, 0, 0], rotation: [0, 0, 0] },
    ] }],
  }, new Set(['arm'])), /duplicate key/i);
});

test('pose interpolation updates a Three.js object at an intermediate frame', () => {
  const target = new THREE.Group();
  applyPose(target, { keys: [
    { frame: 0, position: [0, 0, 0], rotation: [0, 0, 0] },
    { frame: 10, position: [10, 2, 0], rotation: [0, 0, 90] },
  ] }, 5);
  assert.deepEqual(target.position.toArray(), [5, 1, 0]);
  assert.ok(Math.abs(target.rotation.z - Math.PI / 4) < 1e-8);
});

test('Mimodel parser creates a hierarchy and rejects duplicate identifiers', async () => {
  const model = await parseMimodel({
    name: 'Test character',
    parts: [{ id: 'root', name: 'Root', bone: true, children: [
      { id: 'arm', name: 'Arm', size: [1, 2, 1] },
    ] }],
  });
  assert.equal(model.root.children[0].name, 'Root');
  assert.equal(model.bones.has('root'), true);
  assert.equal(model.root.children[0].children[0].children[0].isMesh, true);
  model.dispose();
  await assert.rejects(parseMimodel({
    parts: [{ id: 'same' }, { id: 'same' }],
  }), /Duplicate part/);
});

test('add-on manager enables and disables an add-on exactly once', async () => {
  let registered = 0;
  let cleaned = 0;
  const api = createMCStudioAPI({ getBones: () => [], getTimeline: () => ({}), getDirector: () => ({}) });
  const manager = new AddonManager(api);
  manager.register({
    bl_info: { id: 'test_addon', name: 'Test add-on', version: [1, 0, 0] },
    async register() { registered++; return () => { cleaned++; }; },
    async unregister() {},
  });
  await manager.enable('test_addon');
  await manager.enable('test_addon');
  assert.equal(registered, 1);
  await manager.disable('test_addon');
  await manager.disable('test_addon');
  assert.equal(cleaned, 1);
});

test('story plan validation enforces the expected shot schema', () => {
  const plan = {
    fps: 24,
    shots: [{
      seconds: 2,
      actors: [{ id: 'hero', asset: 'alex', position: [0, 0, 0], action: 'walk' }],
      camera: [{ time: 0, position: [4, 3, 6], rotation: [-10, 30, 0] }],
      blocks: [{ asset: 'grass_block', position: [0, -1, 0] }],
    }],
  };
  assert.equal(validatePlan(plan), plan);
  assert.throws(() => validatePlan({ ...plan, fps: 0 }), /Invalid story plan/);
});

test('Minecraft asset library indexes supported character and block model paths', async () => {
  const zip = new JSZip();
  zip.file('assets/minecraft/models/character/alex.mimodel', JSON.stringify({ parts: [] }));
  zip.file('assets/minecraft/models/block/grass_block.json', JSON.stringify({ elements: [] }));
  zip.file('assets/minecraft/models/character/readme.txt', 'not a model');
  const blob = await zip.generateAsync({ type: 'blob' });
  const library = await AssetLibrary.open(blob);
  assert.deepEqual(library.list('character'), ['assets/minecraft/models/character/alex.mimodel']);
  assert.deepEqual(library.list('block'), ['assets/minecraft/models/block/grass_block.json']);
  library.dispose();
});
