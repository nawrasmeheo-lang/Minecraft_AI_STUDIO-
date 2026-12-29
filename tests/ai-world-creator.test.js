import test from 'node:test';
import assert from 'node:assert/strict';
import {planAIWorld} from '../src/core/AIWorldCreator.js';

test('understands Arabic natural language and derives a complete forest world',()=>{
 const result=planAIWorld('أنشئ غابة كثيفة وسط الجبال مع نهر وجسر وشلال وضباب وقت الغروب',{seed:13,size:24});
 assert.equal(result.spec.type,'forest');
 assert.equal(result.spec.terrain,'mountains');
 assert.equal(result.spec.weather,'fog');
 assert.equal(result.spec.timeOfDay,'sunset');
 assert.ok(result.spec.structures.includes('bridge'));
 assert.ok(result.spec.details.includes('river'));
 assert.ok(result.spec.details.includes('waterfall'));
 assert.equal(result.spec.seed,13);
});

test('understands English prompts and explicit size and seed',()=>{
 const result=planAIWorld('Create a snowy mountain village with a castle, lanterns, snowfall at night size 48 seed 99');
 assert.equal(result.spec.type,'snowy');
 assert.equal(result.spec.terrain,'mountains');
 assert.equal(result.spec.size,48);
 assert.equal(result.spec.seed,99);
 assert.equal(result.spec.timeOfDay,'night');
 assert.equal(result.spec.weather,'snow');
 assert.ok(result.spec.structures.includes('castle'));
 assert.ok(result.spec.details.includes('lanterns'));
});

test('infers desert, ocean islands, city, cave and swamp biomes',()=>{
 assert.equal(planAIWorld('اصنع صحراء واسعة').spec.type,'desert');
 assert.equal(planAIWorld('Create ocean islands').spec.terrain,'islands');
 assert.equal(planAIWorld('ابن مدينة كبيرة').spec.type,'city');
 assert.equal(planAIWorld('أنشئ كهفاً عميقاً').spec.type,'cave');
 assert.equal(planAIWorld('Create a swamp').spec.type,'swamp');
});

test('rejects empty, oversized and invalid world descriptions',()=>{
 assert.throws(()=>planAIWorld(' '));
 assert.throws(()=>planAIWorld('x'.repeat(4001)));
 assert.throws(()=>planAIWorld('غابة حجم 100'));
});
