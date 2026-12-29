import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {collectVoxelBlocks,normalizeSchematicBlocks,encodeSchematic,decodeSchematic} from '../src/core/MinecraftSchematic.js';

test('collects block positions from instanced world meshes',()=>{
 const group=new THREE.Group(),geometry=new THREE.BoxGeometry(1,1,1),material=new THREE.MeshBasicMaterial();
 const mesh=new THREE.InstancedMesh(geometry,material,2);mesh.name='grass_block';
 const a=new THREE.Object3D();a.position.set(-2,1,4);a.updateMatrix();mesh.setMatrixAt(0,a.matrix);
 a.position.set(3,0,-1);a.updateMatrix();mesh.setMatrixAt(1,a.matrix);group.add(mesh);
 const blocks=collectVoxelBlocks(group);
 assert.deepEqual(blocks.map(b=>b.position),[[-2,1,4],[3,0,-1]]);
});

test('normalizes duplicate blocks and computes bounded schematic dimensions',()=>{
 const world=normalizeSchematicBlocks([{asset:'stone',position:[-2,0,3]},{asset:'grass_block',position:[1,2,4]},{asset:'stone',position:[-2,0,3]}]);
 assert.equal(world.positions.length,2);
 assert.deepEqual(world.min,[-2,0,3]);
 assert.deepEqual(world.size,[4,3,2]);
 assert.throws(()=>normalizeSchematicBlocks([{asset:'unknown',position:[0,0,0]}]));
 assert.throws(()=>normalizeSchematicBlocks([{asset:'stone',position:[0,0,0]},{asset:'stone',position:[2000,2000,0]}]));
});

test('encodes a gzip-compressed Sponge schematic with Minecraft palette data',async()=>{
 const blob=await encodeSchematic([{asset:'grass_block',position:[0,0,0]},{asset:'oak_log',position:[1,0,0]},{asset:'water',position:[0,1,0]}]);
 assert.equal(blob.type,'application/octet-stream');
 const bytes=new Uint8Array(await blob.arrayBuffer());
 assert.deepEqual([...bytes.slice(0,2)],[0x1f,0x8b]);
 assert.ok(bytes.length>32);
});

test('round-trips Sponge schematics including negative world offsets',async()=>{
 const source=[{asset:'grass_block',position:[-4,2,7]},{asset:'oak_log',position:[-3,3,7]},{asset:'water',position:[-4,3,8]}];
 const blob=await encodeSchematic(source),decoded=await decodeSchematic(blob);
 assert.deepEqual(decoded.sort((a,b)=>a.position.join(',').localeCompare(b.position.join(','))),source.sort((a,b)=>a.position.join(',').localeCompare(b.position.join(','))));
});
