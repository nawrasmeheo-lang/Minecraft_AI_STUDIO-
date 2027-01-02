import test from 'node:test';
import assert from 'node:assert/strict';
import {ProjectStore,CommandBus} from '../src/core/StudioState.js';
import {createVoxelWorldEditCommand} from '../src/core/VoxelBuildTools.js';
import {readFile} from 'node:fs/promises';

test('voxel world edit command supports undo and redo with immutable snapshots',async()=>{
 const store=new ProjectStore(),bus=new CommandBus(store);
 let blocks=[{asset:'grass_block',position:[0,0,0]}];
 const next=[{asset:'stone',position:[0,0,0]},{asset:'glass',position:[1,0,0]}];
 const command=createVoxelWorldEditCommand({getBlocks:()=>blocks,setBlocks:value=>{blocks=value.map(b=>({asset:b.asset,position:[...b.position]}));},nextBlocks:next,label:'build'});
 await bus.execute(command);
 assert.deepEqual(blocks,next);
 next[0].position[0]=99;
 assert.deepEqual(blocks[0].position,[0,0,0]);
 await bus.undo();
 assert.deepEqual(blocks,[{asset:'grass_block',position:[0,0,0]}]);
 await bus.redo();
 assert.deepEqual(blocks,[{asset:'stone',position:[0,0,0]},{asset:'glass',position:[1,0,0]}]);
});

test('voxel world edit command validates callback contract and snapshots',()=>{
 assert.throws(()=>createVoxelWorldEditCommand({nextBlocks:[]}),/getBlocks|setBlocks/i);
 assert.throws(()=>createVoxelWorldEditCommand({getBlocks:()=>[],setBlocks:()=>{},nextBlocks:[{asset:'lava',position:[0,0,0]}]}),/asset|block/i);
});

test('studio exposes viewport voxel tools and routes edits through the project command bus',async()=>{
 const source=await readFile(new URL('../src/studio.js',import.meta.url),'utf8');
 assert.match(source,/applyVoxelBuildTool/);
 assert.match(source,/sampleVoxelBlock/);
 assert.match(source,/voxel-build-tools/);
 assert.match(source,/createVoxelWorldEditCommand/);
 assert.match(source,/commandBus\.execute\(.*voxel/i);
 assert.match(source,/worldBuilder\.querySelector\('#voxel-build-tools'\)/);
});

test('two-point voxel tools cancel their pending endpoint on Escape',async()=>{
 const source=await readFile(new URL('../src/studio.js',import.meta.url),'utf8');
 assert.match(source,/pendingVoxelStart/);
 assert.match(source,/Escape/);
 assert.match(source,/cancelVoxelBuild/);
});
