const ACTIONS=new Set(['walk','run','jump','wave','idle']);
export function validatePlan(plan,{fps=24,maxFrames=36000}={}){
 if(!Number.isInteger(fps)||fps<1||fps>60||!Array.isArray(plan)||!plan.length||plan.length>128)throw Error('Invalid animation plan');
 let end=0;
 return plan.map(step=>{if(!step||!ACTIONS.has(step.action)||!Number.isFinite(step.seconds)||step.seconds<=0||step.seconds>600)throw Error('Invalid animation step');const start=end;end+=Math.round(step.seconds*fps);if(end<=start||end>maxFrames)throw Error('Animation frame limit');return {action:step.action,start,end};});
}
export function chunkFrames(total,size=600){
 if(!Number.isInteger(total)||total<1||total>36000||!Number.isInteger(size)||size<1||size>600)throw Error('Invalid frame range');
 const out=[];for(let start=0;start<total;start+=size)out.push({start,end:Math.min(total,start+size)});return out;
}
export function createTokenLedger(){
 const entries=new Map();
 return {record(key,model,usage){if(typeof key!=='string'||!key||typeof model!=='string'||!model)throw Error('Invalid ledger identity');const n=Number(usage?.totalTokenCount);if(!Number.isSafeInteger(n)||n<0)return false;const id=JSON.stringify([key,model]);const e=entries.get(id)||{key,model,tokens:0,calls:0};e.tokens+=n;e.calls++;entries.set(id,e);return true;},snapshot(){return [...entries.values()].map(e=>({...e}));}};
}
export function routeModels(models,attempt=0){
 const unique=[...new Set(models.filter(m=>typeof m==='string'&&m.trim()).map(m=>m.trim()))];if(!unique.length)return [];const offset=((attempt%unique.length)+unique.length)%unique.length;return [...unique.slice(offset),...unique.slice(0,offset)];
}
