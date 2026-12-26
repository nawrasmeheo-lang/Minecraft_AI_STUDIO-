import {test} from 'node:test';
import assert from 'node:assert/strict';
import {environmentFor,environmentLayout,editEnvironment} from '../src/core/StoryEnvironment.js';
test('all presets validate and generate bounded layouts',()=>{for(const type of ['beach','ocean','city','forest','cave','plains','custom']){const e=environmentFor({type,custom:'desert',size:16});const a=environmentLayout(e);assert.deepEqual(a,environmentLayout(e));assert.ok(a.length<=12000);}});
test('reject invalid descriptors',()=>{for(const input of [{type:'unknown'},{type:'beach',size:65},{type:'forest',seed:-1},{type:'custom'},{type:'ocean',origin:[0,NaN,0]}])assert.throws(()=>environmentFor(input));});
test('editing is immutable and retains library setting',()=>{const p={shots:[{environment:{type:'beach',useLibrary:true}}]};const n=editEnvironment(p,0,{type:'forest'});assert.equal(p.shots[0].environment.type,'beach');assert.equal(n.shots[0].environment.useLibrary,true);});
