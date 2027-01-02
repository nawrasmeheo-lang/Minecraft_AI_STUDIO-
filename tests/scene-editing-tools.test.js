import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ProjectStore, CommandBus } from '../src/core/StudioState.js';
import { createSceneEditingCommands } from '../src/core/SceneEditingTools.js';

function fixture() {
  const root = new THREE.Group();
  const store = new ProjectStore();
  const bus = new CommandBus(store);
  const parent = new THREE.Group();
  parent.name = 'Parent';
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: '#ff0000' }));
  mesh.name = 'Cube';
  parent.add(mesh);
  root.add(parent);
  parent.traverse(node => store.registry.register(node.uuid, node));
  return { root, store, bus, parent, mesh, commands: createSceneEditingCommands({ root, registry: store.registry }) };
}

test('duplicate creates an independent registered subtree and undo/redo preserves identity', async () => {
  const { root, store, bus, parent, mesh, commands } = fixture();
  const command = commands.duplicate(mesh, { offset: [2, 0, 0] });
  const duplicate = await bus.execute(command);
  assert.equal(parent.children.length, 2);
  assert.notEqual(duplicate.uuid, mesh.uuid);
  assert.equal(store.registry.get(duplicate.uuid), duplicate);
  assert.notEqual(duplicate.geometry, mesh.geometry);
  assert.notEqual(duplicate.material, mesh.material);
  assert.equal(duplicate.position.x, 2);

  await bus.undo();
  assert.equal(parent.children.length, 1);
  assert.equal(store.registry.objects.has(duplicate.uuid), false);
  await bus.redo();
  assert.equal(parent.children[1], duplicate);
  assert.equal(store.registry.get(duplicate.uuid), duplicate);
});

test('duplicate registers every descendant and uses fresh identifiers', async () => {
  const { store, bus, parent, commands } = fixture();
  const copy = await bus.execute(commands.duplicate(parent));
  const originalIds = new Set();
  parent.traverse(node => originalIds.add(node.uuid));
  copy.traverse(node => {
    assert.equal(originalIds.has(node.uuid), false);
    assert.equal(store.registry.get(node.uuid), node);
  });
});

test('delete removes only the selected subtree and undo restores sibling order', async () => {
  const { root, store, bus, parent, mesh, commands } = fixture();
  const sibling = new THREE.Group();
  sibling.name = 'Sibling';
  root.add(sibling);
  store.registry.register(sibling.uuid, sibling);
  const command = commands.remove(parent);
  await bus.execute(command);
  assert.deepEqual(root.children, [sibling]);
  assert.equal(store.registry.objects.has(parent.uuid), false);
  assert.equal(store.registry.objects.has(mesh.uuid), false);
  await bus.undo();
  assert.deepEqual(root.children, [parent, sibling]);
  assert.equal(store.registry.get(parent.uuid), parent);
  assert.equal(store.registry.get(mesh.uuid), mesh);
  await bus.redo();
  assert.deepEqual(root.children, [sibling]);
});

test('world root and detached objects cannot be removed or duplicated', () => {
  const { root, commands } = fixture();
  const detached = new THREE.Group();
  assert.throws(() => commands.remove(root), /root/i);
  assert.throws(() => commands.duplicate(root), /root/i);
  assert.throws(() => commands.remove(detached), /scene/i);
  assert.throws(() => commands.duplicate(detached), /scene/i);
});


test('transform lock is reversible and keeps the object identity',async()=>{
 const { store, bus, mesh, commands } = fixture();
 const command = commands.setTransformLocked(mesh, true);
 await bus.execute(command);
 assert.equal(mesh.userData.transformLocked, true);
 await bus.undo();
 assert.equal(mesh.userData.transformLocked, undefined);
 await bus.redo();
 assert.equal(mesh.userData.transformLocked, true);
 assert.equal(store.registry.get(mesh.uuid), mesh);
});


test('stale scene commands reject before changing detached objects',async()=>{
 const first=fixture();
 const remove=first.commands.remove(first.mesh);
 first.parent.remove(first.mesh);
 await assert.rejects(first.bus.execute(remove),/scene/i);
 assert.equal(first.mesh.parent,null);
 assert.equal(first.store.registry.get(first.mesh.uuid),first.mesh);

 const second=fixture();
 const duplicate=second.commands.duplicate(second.mesh);
 second.parent.remove(second.mesh);
 await assert.rejects(second.bus.execute(duplicate),/scene/i);
 assert.equal(second.parent.children.length,0);
});
