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
 assert.match(source,/id="voxel-build-tools"/);
 assert.match(source,/const command=createVoxelWorldEditCommand/);
 assert.match(source,/return commandBus\.execute\(command\)/);
});

test('two-point voxel tools cancel their pending endpoint on Escape',async()=>{
 const source=await readFile(new URL('../src/studio.js',import.meta.url),'utf8');
 assert.match(source,/pendingVoxelStart/);
 assert.match(source,/Escape/);
 assert.match(source,/cancelVoxelBuild/);
});


test('terrain sculpt and detail scatter results use undoable voxel world commands',async()=>{
 const {sculptVoxelTerrain,scatterVoxelDetails}=await import('../src/core/WorldSculptor.js');
 const store=new ProjectStore(),bus=new CommandBus(store);
 const initial=[];for(let x=-2;x<=2;x++)for(let z=-2;z<=2;z++)initial.push({asset:'grass_block',position:[x,0,z]});
 let blocks=initial;
 const sculpted=sculptVoxelTerrain(initial,{operation:'raise',center:[0,0],radius:1,strength:2});
 await bus.execute(createVoxelWorldEditCommand({getBlocks:()=>blocks,setBlocks:value=>{blocks=value;},nextBlocks:sculpted,label:'terrain'}));
 assert.notDeepEqual(blocks,initial);
 await bus.undo();assert.deepEqual(blocks,initial);
 await bus.redo();assert.deepEqual(blocks,sculpted);
 const scattered=scatterVoxelDetails(initial,{kind:'flowers',count:3,seed:5,area:8});
 await bus.execute(createVoxelWorldEditCommand({getBlocks:()=>blocks,setBlocks:value=>{blocks=value;},nextBlocks:scattered,label:'scatter'}));
 assert.deepEqual(blocks,scattered);
 await bus.undo();assert.deepEqual(blocks,sculpted);
});

test('terrain and scatter UI handlers share the undoable world replacement path',async()=>{
 const source=await readFile(new URL('../src/studio.js',import.meta.url),'utf8');
 assert.match(source,/await executeVoxelEdit\(nextBlocks,'تعديل التضاريس'\)/);
 assert.match(source,/await executeVoxelEdit\(nextBlocks,'إضافة تفاصيل إلى العالم'\)/);
});


test('new, imported, or cleared worlds cancel pending two-point build operations',async()=>{
 const source=await readFile(new URL('../src/studio.js',import.meta.url),'utf8');
 assert.ok(source.includes("cancelVoxelBuild('تم استيراد عالم جديد"));
 assert.ok(source.includes("cancelVoxelBuild('تم إنشاء عالم جديد"));
 assert.ok(source.includes("cancelVoxelBuild('تم مسح العالم"));
});


test('failed voxel preview replacement rolls back to the previous block snapshot',async()=>{
 const store=new ProjectStore(),bus=new CommandBus(store);
 const initial=[{asset:'grass_block',position:[0,0,0]}];
 let blocks=initial;
 const command=createVoxelWorldEditCommand({
  getBlocks:()=>blocks,
  nextBlocks:[{asset:'stone',position:[1,0,0]}],
  setBlocks:value=>{if(value.some(block=>block.asset==='stone'))throw new Error('preview failed');blocks=value;}
 });
 await assert.rejects(bus.execute(command),/preview failed/);
 assert.deepEqual(blocks,initial);
});

test('world preview is built before the active rendered group is replaced',async()=>{
 const source=await readFile(new URL('../src/studio.js',import.meta.url),'utf8');
 const start=source.indexOf('function replaceGeneratedWorldBlocks');
 const end=source.indexOf('async function executeVoxelEdit',start);
 const replacement=source.slice(start,end);
 assert.ok(replacement.indexOf('const next=buildEnvironmentPreview(blocks)')<replacement.indexOf('root.add(next)'));
 assert.ok(replacement.indexOf('root.add(next)')<replacement.indexOf('root.remove(previous)'));
});


test('undoable voxel edits enforce the interactive world-size limit',()=>{
 const blocks=Array.from({length:32001},(_,index)=>({asset:'stone',position:[index-16000,0,0]}));
 assert.throws(()=>createVoxelWorldEditCommand({getBlocks:()=>[],setBlocks:()=>{},nextBlocks:blocks}),/interactive|limit|large/i);
});


test('successful viewport block actions report their completed operation',async()=>{
 const source=await readFile(new URL('../src/studio.js',import.meta.url),'utf8');
 assert.ok(source.includes("voxelBuildStatus.textContent='تم وضع بلوك"));
 assert.ok(source.includes("voxelBuildStatus.textContent='تمت إزالة بلوك"));
 assert.ok(source.includes("voxelBuildStatus.textContent='تم تنفيذ أداة البناء"));
});
