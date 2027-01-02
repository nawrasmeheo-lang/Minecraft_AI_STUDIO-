import test from 'node:test';
import assert from 'node:assert/strict';
import {ExtensionPlatform} from '../src/core/ExtensionPlatform.js';

test('activates providers in lifecycle order and cleans previous provider',async()=>{
 const platform=new ExtensionPlatform({documentRef:null});const events=[];
 platform.registerRenderer('addon_one','first',{activate:()=>events.push('activate:first'),mount:()=>{events.push('mount:first');return()=>events.push('cleanup:first');},deactivate:()=>events.push('deactivate:first'),render(){}});
 platform.registerRenderer('addon_two','second',{activate:()=>events.push('activate:second'),mount:()=>{events.push('mount:second');return()=>events.push('cleanup:second');},deactivate:()=>events.push('deactivate:second'),render(){}});
 await platform.activateProvider('renderers','first',{canvas:{}});
 await platform.activateProvider('renderers','second');
 assert.deepEqual(events,['activate:first','mount:first','cleanup:first','deactivate:first','activate:second','mount:second']);
 await platform.deactivateProvider('renderers');
 assert.deepEqual(events.slice(-2),['cleanup:second','deactivate:second']);
});
test('cleans active provider when its owner is removed',async()=>{
 const platform=new ExtensionPlatform({documentRef:null});let disposed=0;
 platform.registerRenderer('addon_owner','custom',{mount:()=>()=>disposed++,render(){}});
 await platform.activateProvider('renderers','custom');platform.removeOwner('addon_owner');
 assert.equal(disposed,1);assert.equal(platform.resolveActive('renderers'),null);
});
