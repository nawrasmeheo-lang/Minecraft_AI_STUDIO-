const actions=new Set(['walk','run','jump','wave','idle']);
export function validateNMAIOutput(raw){
 if(typeof raw!=='string'||raw.length>8192)throw Error('Invalid local model output');
 const x=JSON.parse(raw);
 if(!x||!Array.isArray(x.steps)||x.steps.length>32||x.steps.some(s=>!s||!actions.has(s.action)||!Number.isFinite(s.seconds)||s.seconds<=0||s.seconds>10)||x.reply!==undefined&&(typeof x.reply!=='string'||x.reply.length>240))throw Error('Invalid local model plan');
 return {steps:x.steps.map(s=>({action:s.action,seconds:s.seconds})),reply:x.reply||''};
}
export async function runNMAI({prompt,load,signal}){
 if(typeof prompt!=='string'||!prompt.trim()||prompt.length>1024||typeof load!=='function')throw Error('Invalid local inference request');
 if(signal?.aborted)throw new DOMException('Aborted','AbortError');
 const model=await load();
 if(signal?.aborted)throw new DOMException('Aborted','AbortError');
 const messages=[{role:'system',content:'Return only JSON with steps (actions: walk, run, jump, wave, idle; seconds: 2) and an optional short reply. Preserve action order. Use empty steps for conversation.'},{role:'user',content:prompt}];
 const output=await model(messages,{max_new_tokens:128,do_sample:false,return_full_text:false});
 if(signal?.aborted)throw new DOMException('Aborted','AbortError');
 const text=Array.isArray(output)?output[0]?.generated_text:output?.generated_text;
 return validateNMAIOutput(text);
}
