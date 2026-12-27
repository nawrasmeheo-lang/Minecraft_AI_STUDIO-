import test from 'node:test';
import assert from 'node:assert/strict';
import {runNMAI,validateNMAIOutput} from '../src/core/NMAI.js';
test('NMAI accepts motion and short conversation',()=>{
 assert.deepEqual(validateNMAIOutput('{"steps":[],"reply":"أهلاً"}'),{steps:[],reply:'أهلاً'});
 assert.equal(validateNMAIOutput('{"steps":[{"action":"jump","seconds":2}]}').steps[0].action,'jump');
});
test('NMAI rejects malformed and unsafe plans',()=>{
 for(const x of ['no','{"steps":[{"action":"fly","seconds":2}]}','{"steps":[{"action":"walk","seconds":0}]}','{"steps":[],"reply":3}'])assert.throws(()=>validateNMAIOutput(x));
});
test('NMAI passes bounded inference settings and validates generated output',async()=>{
 let seen;
 const result=await runNMAI({prompt:'اقفز',load:async()=>async(messages,options)=>{seen={messages,options};return [{generated_text:'{"steps":[{"action":"jump","seconds":2}],"reply":"جاهز"}'}];}});
 assert.equal(result.reply,'جاهز');assert.equal(seen.options.do_sample,false);assert.equal(seen.options.max_new_tokens,128);
});
test('NMAI does not load an already cancelled request',async()=>{
 const c=new AbortController();c.abort();let loaded=false;
 await assert.rejects(runNMAI({prompt:'hi',signal:c.signal,load:async()=>{loaded=true;}}),{name:'AbortError'});assert.equal(loaded,false);
});
