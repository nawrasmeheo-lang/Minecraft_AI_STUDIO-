import test from 'node:test';
import assert from 'node:assert/strict';
import {environmentFor,environmentLayout} from '../src/core/StoryEnvironment.js';

test('terrain generation is deterministic and bounded at the largest supported size',()=>{
 const spec=environmentFor({type:'forest',size:64,seed:42,terrain:'mountains',details:['river']});
 const first=environmentLayout(spec),second=environmentLayout(spec);
 assert.deepEqual(first,second);
 assert.ok(first.length>0&&first.length<=32000);
 assert.ok(first.some(block=>block.asset==='water'));
 assert.ok(first.some(block=>block.asset==='oak_leaves'));
});

test('river and lake details create water features',()=>{
 const river=environmentLayout(environmentFor({type:'plains',size:24,seed:4,details:['river']}));
 const lake=environmentLayout(environmentFor({type:'plains',size:24,seed:4,details:['lake']}));
 assert.ok(river.filter(block=>block.asset==='water').length>10);
 assert.ok(lake.filter(block=>block.asset==='water').length>10);
});

test('cave biome creates a chamber ceiling, walls and light sources',()=>{
 const cave=environmentLayout(environmentFor({type:'cave',size:24,seed:5,terrain:'valley'}));
 assert.ok(cave.some(block=>block.asset==='stone'&&block.position[1]>=5));
 assert.ok(cave.some(block=>block.asset==='glowstone'));
});

test('large forests use layered tree canopies',()=>{
 const forest=environmentLayout(environmentFor({type:'forest',size:32,seed:12,terrain:'hills'}));
 assert.ok(forest.filter(block=>block.asset==='oak_log').length>10);
 assert.ok(forest.filter(block=>block.asset==='oak_leaves').length>10);
});

test('desert oasis with palms generates water and palm canopies',()=>{
 const spec=environmentFor({type:'desert',size:32,seed:21,details:['lake','palm']});
 const blocks=environmentLayout(spec);
 assert.ok(blocks.some(block=>block.asset==='water'));
 assert.ok(blocks.some(block=>block.asset==='oak_log'&&block.position[1]>=5));
 assert.ok(blocks.some(block=>block.asset==='oak_leaves'&&block.position[1]>=5));
});
