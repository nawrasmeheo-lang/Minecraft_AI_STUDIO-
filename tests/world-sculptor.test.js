import test from 'node:test';
import assert from 'node:assert/strict';
import {sculptVoxelTerrain,scatterVoxelDetails} from '../src/core/WorldSculptor.js';
const world=[];for(let x=-3;x<=3;x++)for(let z=-3;z<=3;z++)for(let y=0;y<=2;y++)world.push({asset:y===2?'grass_block':'dirt',position:[x,y,z]});

test('raises and lowers terrain only inside the brush',()=>{
 const raised=sculptVoxelTerrain(world,{operation:'raise',center:[0,0],radius:1,strength:2});
 const center=raised.find(b=>b.position[0]===0&&b.position[2]===0&&b.asset==='grass_block');
 const edge=raised.find(b=>b.position[0]===3&&b.position[2]===0&&b.asset==='grass_block');
 assert.equal(center.position[1],4);assert.equal(edge.position[1],2);
 const lowered=sculptVoxelTerrain(world,{operation:'lower',center:[0,0],radius:1,strength:1});
 assert.equal(lowered.find(b=>b.position[0]===0&&b.position[2]===0&&b.asset==='grass_block').position[1],1);
});

test('paint and smooth preserve the original input and block count',()=>{
 const painted=sculptVoxelTerrain(world,{operation:'paint',center:[0,0],radius:1,strength:1,material:'snow_block'});
 assert.ok(painted.some(b=>b.asset==='snow_block'));
 assert.equal(world.some(b=>b.asset==='snow_block'),false);
 const smooth=sculptVoxelTerrain(world,{operation:'smooth',center:[0,0],radius:2,strength:1});
 assert.equal(smooth.length,world.length);
});

test('procedurally scatters reproducible trees, rocks, flowers and lanterns',()=>{
 for(const kind of ['trees','rocks','flowers','lanterns']){
  const a=scatterVoxelDetails(world,{kind,count:4,seed:9,area:24});
  const b=scatterVoxelDetails(world,{kind,count:4,seed:9,area:24});
  assert.deepEqual(a,b);assert.ok(a.length>world.length);
 }
});


test('supports linear and smooth radial brush falloff without changing blocks outside the brush',()=>{
 const linear=sculptVoxelTerrain(world,{operation:'raise',center:[0,0],radius:2,strength:4,falloff:'linear'});
 const topAt=(blocks,x,z)=>blocks.filter(b=>b.position[0]===x&&b.position[2]===z&&b.asset==='grass_block')[0].position[1];
 assert.equal(topAt(linear,0,0),6);
 assert.equal(topAt(linear,1,0),4);
 assert.equal(topAt(linear,2,0),2);
 const smooth=sculptVoxelTerrain(world,{operation:'raise',center:[0,0],radius:2,strength:4,falloff:'smooth'});
 assert.equal(topAt(smooth,0,0),6);
 assert.equal(topAt(smooth,2,0),2);
 assert.equal(topAt(smooth,3,0),2);
});

test('validates terrain brush falloff modes',()=>{
 assert.throws(()=>sculptVoxelTerrain(world,{operation:'raise',falloff:'unknown'}),/falloff/i);
});

test('rejects unsupported sculpt and scatter settings',()=>{
 assert.throws(()=>sculptVoxelTerrain(world,{operation:'explode'}));
 assert.throws(()=>sculptVoxelTerrain(world,{operation:'paint',material:'lava'}));
 assert.throws(()=>scatterVoxelDetails(world,{kind:'animals',count:4}));
});

test('scatters details on top of an already fully covered terrain',()=>{
 const terrain=[];for(let x=-3;x<=3;x++)for(let z=-3;z<=3;z++)terrain.push({asset:'grass_block',position:[x,0,z]});
 const scattered=scatterVoxelDetails(terrain,{kind:'trees',count:5,seed:17,area:7});
 assert.ok(scattered.length>terrain.length);
 assert.ok(scattered.some(block=>block.asset==='oak_log'));
});
