import test from 'node:test';
import assert from 'node:assert/strict';
import {applyVoxelBuildTool,sampleVoxelBlock} from '../src/core/VoxelBuildTools.js';

const world=[
 {asset:'grass_block',position:[0,0,0]},
 {asset:'stone',position:[1,0,0]},
 {asset:'dirt',position:[2,0,0]}
];

test('place inserts a block and replaces an occupied cell without mutating input',()=>{
 const next=applyVoxelBuildTool(world,{tool:'place',from:[0,1,0],asset:'oak_planks'});
 assert.equal(next.length,4);
 assert.ok(next.some(b=>b.asset==='oak_planks'&&b.position.join(',')==='0,1,0'));
 const replaced=applyVoxelBuildTool(world,{tool:'place',from:[1,0,0],asset:'glass'});
 assert.equal(replaced.length,3);
 assert.equal(replaced.find(b=>b.position.join(',')==='1,0,0').asset,'glass');
 assert.equal(world.find(b=>b.asset==='stone').asset,'stone');
});

test('erase removes only the block at the selected integer cell',()=>{
 const next=applyVoxelBuildTool(world,{tool:'erase',from:[1,0,0]});
 assert.deepEqual(next,[world[0],world[2]]);
 assert.equal(world.length,3);
});

test('sample returns the asset at a cell or null when empty',()=>{
 assert.equal(sampleVoxelBlock(world,[1,0,0]),'stone');
 assert.equal(sampleVoxelBlock(world,[9,0,0]),null);
});

test('line includes both endpoints and all 3D diagonal steps deterministically',()=>{
 const next=applyVoxelBuildTool([],{tool:'line',from:[-1,0,0],to:[2,3,0],asset:'stone'});
 assert.deepEqual(next.map(b=>b.position),[[-1,0,0],[0,1,0],[1,2,0],[2,3,0]]);
});

test('box fills an inclusive cuboid and is independent of endpoint order',()=>{
 const a=applyVoxelBuildTool([],{tool:'box',from:[1,1,1],to:[-1,0,0],asset:'stone'});
 const b=applyVoxelBuildTool([],{tool:'box',from:[-1,0,0],to:[1,1,1],asset:'stone'});
 assert.equal(a.length,12);
 assert.deepEqual(a,b);
});

test('coordinates are rounded to the integer block grid',()=>{
 const next=applyVoxelBuildTool([],{tool:'place',from:[1.4,-1.6,2.49],asset:'dirt'});
 assert.deepEqual(next[0].position,[1,-2,2]);
});

test('duplicate input cells are normalized to one block per coordinate',()=>{
 const next=applyVoxelBuildTool([
  {asset:'dirt',position:[0,0,0]},
  {asset:'stone',position:[0,0,0]}
 ],{tool:'place',from:[1,0,0],asset:'glass'});
 assert.equal(next.filter(b=>b.position.join(',')==='0,0,0').length,1);
});

test('rejects unsupported assets, malformed positions, and unknown tools',()=>{
 assert.throws(()=>applyVoxelBuildTool([],{tool:'place',from:[0,0,0],asset:'lava'}),/asset|block/i);
 assert.throws(()=>applyVoxelBuildTool([],{tool:'place',from:[0,NaN,0],asset:'stone'}),/position|coordinate/i);
 assert.throws(()=>applyVoxelBuildTool([],{tool:'drill',from:[0,0,0],asset:'stone'}),/tool/i);
});

test('rejects operations that exceed the interactive block limit without changing input',()=>{
 const full=Array.from({length:4},(_,x)=>({asset:'stone',position:[x,0,0]}));
 assert.throws(()=>applyVoxelBuildTool(full,{tool:'place',from:[4,0,0],asset:'stone',maxBlocks:4}),/limit|large|maximum/i);
 assert.equal(full.length,4);
});


test('rejects coordinates outside the supported schematic range',()=>{
 assert.throws(()=>applyVoxelBuildTool([],{tool:'place',from:[32768,0,0],asset:'stone'}),/coordinate|range|limit/i);
 assert.throws(()=>sampleVoxelBlock(world,[0,0,-32769]),/coordinate|range|limit/i);
});


test('3D diagonal line advances all three axes and includes both endpoints',()=>{
 const next=applyVoxelBuildTool([],{tool:'line',from:[-2,-2,-2],to:[1,1,1],asset:'stone'});
 assert.deepEqual(next.map(block=>block.position),[[-2,-2,-2],[-1,-1,-1],[0,0,0],[1,1,1]]);
});
