export function ease(t){if(!Number.isFinite(t))throw Error('Invalid timing');const x=Math.max(0,Math.min(1,t));return x*x*(3-2*x);}
export function sampleTrack(keys,frame){
 if(!Array.isArray(keys)||!keys.length||keys.length>601||!Number.isFinite(frame))throw Error('Invalid track');
 if(keys.some((k,i)=>!k||!Number.isFinite(k.frame)||!Array.isArray(k.position)||k.position.length!==3||!k.position.every(Number.isFinite)||!Array.isArray(k.rotation)||k.rotation.length!==3||!k.rotation.every(Number.isFinite)||(i>0&&k.frame<=keys[i-1].frame)))throw Error('Invalid ordered pose keys');
 let a=keys[0],b=keys.at(-1);if(frame<=a.frame)return {...a,frame,position:[...a.position],rotation:[...a.rotation]};if(frame>=b.frame)return {...b,frame,position:[...b.position],rotation:[...b.rotation]};
 for(let i=1;i<keys.length;i++)if(keys[i].frame>=frame){a=keys[i-1];b=keys[i];break;}
 const t=ease((frame-a.frame)/(b.frame-a.frame));return {frame,position:a.position.map((v,i)=>v+(b.position[i]-v)*t),rotation:a.rotation.map((v,i)=>v+(((b.rotation[i]-v+180)%360+360)%360-180)*t)};
}
export function blendPose(a,b,t,arc=0){const u=ease(t);if(!Number.isFinite(arc)||Math.abs(arc)>2)throw Error('Invalid arc');return {position:a.position.map((v,i)=>v+(b.position[i]-v)*u+(i===1?4*arc*u*(1-u):0)),rotation:a.rotation.map((v,i)=>v+(((b.rotation[i]-v+180)%360+360)%360-180)*u)};}

export function measureFootSlip(samples){
 if(!Array.isArray(samples)||samples.length>601||samples.some(s=>!s||typeof s.contact!=='boolean'||!Array.isArray(s.position)||s.position.length!==3||!s.position.every(Number.isFinite)))throw Error('Invalid foot samples');
 let max=0,anchor=null;for(const s of samples){if(!s.contact){anchor=null;continue;}if(!anchor)anchor=s.position;max=Math.max(max,Math.hypot(...s.position.map((v,i)=>v-anchor[i])));}return max;
}
export function resampleArc(keys,start,end,arc=0){
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||end>600)throw Error('Invalid arc interval');
 const a=sampleTrack(keys,start),b=sampleTrack(keys,end),out=[];
 for(let frame=start;frame<=end;frame++)out.push({frame,...blendPose(a,b,(frame-start)/(end-start),arc)});
 return out;
}
export function inertialRecovery(keys,start,end,rest={position:[0,0,0],rotation:[0,0,0]}){
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||end>600)throw Error('Invalid recovery interval');
 const a=sampleTrack(keys,start),out=[];
 if(!rest||!Array.isArray(rest.position)||rest.position.length!==3||!rest.position.every(Number.isFinite)||!Array.isArray(rest.rotation)||rest.rotation.length!==3||!rest.rotation.every(Number.isFinite))throw Error('Invalid rest pose');
 for(let frame=start;frame<=end;frame++)out.push({frame,...blendPose(a,rest,(frame-start)/(end-start))});
 return out;
}

export function estimateSupportCenter(contacts){
 if(!Array.isArray(contacts)||!contacts.length||contacts.length>256||contacts.some(p=>!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite)))throw Error('Invalid support contacts');
 return [0,1,2].map(i=>contacts.reduce((sum,p)=>sum+p[i],0)/contacts.length);
}
export function stabilizeSupport(hips,contacts,weight=1){
 if(!Number.isFinite(weight)||weight<0||weight>1)throw Error('Invalid support weight');
 const center=estimateSupportCenter(contacts);if(!Array.isArray(hips)||hips.length!==3||!hips.every(Number.isFinite))throw Error('Invalid hips position');
 return hips.map((v,i)=>i===1?v:v+(center[i]-v)*weight);
}
