import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePlan,chunkFrames,createTokenLedger,routeModels} from '../src/core/AnimationAIRouter.js';
test('plans preserve boundaries and reject invalid steps',()=>{assert.deepEqual(validatePlan([{action:'walk',seconds:1},{action:'jump',seconds:.5}]),[{action:'walk',start:0,end:24},{action:'jump',start:24,end:36}]);assert.throws(()=>validatePlan([{action:'fly',seconds:1}]));assert.throws(()=>validatePlan([{action:'walk',seconds:NaN}]));assert.throws(()=>validatePlan([{action:'walk',seconds:2000}]));});
test('chunks cover long timelines without gaps',()=>{assert.deepEqual(chunkFrames(1201),[{start:0,end:600},{start:600,end:1200},{start:1200,end:1201}]);assert.throws(()=>chunkFrames(0));assert.throws(()=>chunkFrames(20,601));});
test('ledger separates key and model without leaking references',()=>{const l=createTokenLedger();assert.equal(l.record('key1','m',{totalTokenCount:100}),true);l.record('key2','m',{totalTokenCount:50});assert.equal(l.record('key1','m',{}),false);const a=l.snapshot();assert.equal(a[0].tokens,100);a[0].tokens=0;assert.equal(l.snapshot()[0].tokens,100);assert.equal(l.snapshot().length,2);});
test('model routing rotates and deduplicates',()=>{assert.deepEqual(routeModels(['a','b','a','c'],1),['b','c','a']);assert.deepEqual(routeModels([],1),[]);});
