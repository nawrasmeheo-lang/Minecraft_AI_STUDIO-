import {test} from 'node:test';
import assert from 'node:assert/strict';
import {environmentFor,environmentLayout,editEnvironment} from '../src/core/StoryEnvironment.js';
test('all presets validate and generate bounded layouts',()=>{for(const type of ['beach','ocean','city','forest','cave','plains','desert','snowy','swamp','village','custom']){const e=environmentFor({type,custom:'desert',size:16});const a=environmentLayout(e);assert.deepEqual(a,environmentLayout(e));assert.ok(a.length<=12000);}});
test('reject invalid descriptors',()=>{for(const input of [{type:'unknown'},{type:'beach',size:65},{type:'forest',seed:-1},{type:'custom'},{type:'ocean',origin:[0,NaN,0]}])assert.throws(()=>environmentFor(input));});
test('editing is immutable and retains library setting',()=>{const p={shots:[{environment:{type:'beach',useLibrary:true}}]};const n=editEnvironment(p,0,{type:'forest'});assert.equal(p.shots[0].environment.type,'beach');assert.equal(n.shots[0].environment.useLibrary,true);});

test('detailed environments validate and create bounded varied layouts',()=>{
 const env=environmentFor({type:'forest',size:32,seed:7,description:'Ancient forest beside a ruined tower',terrain:'mountains',weather:'fog',timeOfDay:'sunset',structures:['ruined tower','wooden bridge'],details:['moss','lanterns']});
 assert.equal(env.terrain,'mountains');assert.equal(env.weather,'fog');assert.equal(env.timeOfDay,'sunset');
 const layout=environmentLayout(env);assert.ok(layout.length>0);assert.ok(layout.length<=12000);
 assert.ok(layout.some(b=>b.asset==='oak_log'));assert.ok(layout.some(b=>b.asset==='stone'));assert.ok(layout.some(b=>b.asset==='moss_block'));assert.ok(layout.some(b=>b.asset==='glowstone'));
});
test('reject invalid descriptive environment fields',()=>{
 assert.throws(()=>environmentFor({type:'forest',weather:'hurricane'}));
 assert.throws(()=>environmentFor({type:'forest',terrain:'unknown'}));
 assert.throws(()=>environmentFor({type:'forest',structures:Array(17).fill('tower')}));
});

test('new biomes create their expected terrain and props',()=>{
 const desert=environmentLayout(environmentFor({type:'desert',size:24,seed:4}));
 const snowy=environmentLayout(environmentFor({type:'snowy',size:24,seed:4}));
 const village=environmentLayout(environmentFor({type:'village',size:24,seed:4}));
 assert.ok(desert.some(b=>b.asset==='sand'));
 assert.ok(snowy.some(b=>b.asset==='snow_block'));
 assert.ok(village.some(b=>b.asset==='oak_log'));
});
