import * as THREE from 'three';
const MODES=new Set(['override','additive']),EASINGS=new Set(['linear','smooth','easeIn','easeOut']);
const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
export function transitionWeight(elapsed,duration,easing='smooth'){
 if(!Number.isFinite(elapsed)||!Number.isFinite(duration)||duration<0||!EASINGS.has(easing))throw Error('Invalid transition');
 if(duration===0)return 1;const t=clamp(elapsed/duration);
 if(easing==='easeIn')return t*t;if(easing==='easeOut')return 1-(1-t)*(1-t);if(easing==='smooth')return t*t*(3-2*t);return t;
}
function vector(v,n,label){if(!Array.isArray(v)||v.length!==n||!v.every(Number.isFinite))throw Error('Invalid '+label);return v;}
export function blendPoseLayers(layers,restPose={}){
 if(!Array.isArray(layers)||!restPose||typeof restPose!=='object')throw Error('Invalid animation layers');
 const ids=new Set();for(const l of layers){if(!l||typeof l.id!=='string'||!l.id||ids.has(l.id)||!l.pose||typeof l.pose!=='object'||!MODES.has(l.mode??'override')||!Number.isFinite(l.weight)||l.weight<0||l.weight>1)throw Error('Invalid animation layer');ids.add(l.id);}
 const nodes=new Set(Object.keys(restPose));for(const l of layers)for(const id of Object.keys(l.pose))nodes.add(id);
 const out={};
 for(const id of nodes){
  const rest=restPose[id]||{},rp=vector(rest.position||[0,0,0],3,'rest position'),rs=vector(rest.scale||[1,1,1],3,'rest scale'),rq=new THREE.Quaternion().fromArray(vector(rest.quaternion||[0,0,0,1],4,'rest quaternion')).normalize();
  let p=[...rp],s=[...rs],q=rq.clone();
  const active=layers.filter(l=>(l.mode??'override')==='override'&&l.weight>0&&l.pose[id]),sum=active.reduce((n,l)=>n+l.weight,0);
  if(sum>0){
   const restWeight=Math.max(0,1-sum),denom=Math.max(1,sum);
   p=p.map((v,i)=>(v*restWeight+active.reduce((n,l)=>n+vector(l.pose[id].position||rp,3,'position')[i]*l.weight,0))/denom);
   s=s.map((v,i)=>(v*restWeight+active.reduce((n,l)=>n+vector(l.pose[id].scale||rs,3,'scale')[i]*l.weight,0))/denom);
   let accumulated=restWeight;
   for(const l of active){const w=l.weight/denom,next=new THREE.Quaternion().fromArray(vector(l.pose[id].quaternion||rq.toArray(),4,'quaternion')).normalize();if(accumulated===0){q.copy(next);accumulated=w;}else q.slerp(next,w/(accumulated+w));accumulated+=w;}
   q.normalize();
  }
  for(const l of layers.filter(x=>(x.mode??'override')==='additive'&&x.weight>0&&x.pose[id])){
   const v=l.pose[id],w=l.weight;
   if(v.position)p=p.map((n,i)=>n+vector(v.position,3,'additive position')[i]*w);
   if(v.scale)s=s.map((n,i)=>n+(vector(v.scale,3,'additive scale')[i]-1)*w);
   if(v.quaternion)q.multiply(new THREE.Quaternion().identity().slerp(new THREE.Quaternion().fromArray(vector(v.quaternion,4,'additive quaternion')).normalize(),w)).normalize();
  }
  out[id]={position:p,scale:s,quaternion:q.toArray()};
 }
 return out;
}
export function createAnimationTransition({duration=12,easing='smooth'}={}){
 if(!Number.isFinite(duration)||duration<0||!EASINGS.has(easing))throw Error('Invalid transition settings');
 let current=null,previous=null,start=0,span=duration,curve=easing;
 return {set(state,frame,{duration:nextDuration=span,easing:nextEasing=curve}={}){if(typeof state!=='string'||!state||!Number.isFinite(frame)||frame<0||!Number.isFinite(nextDuration)||nextDuration<0||!EASINGS.has(nextEasing))throw Error('Invalid transition state');if(state===current)return false;previous=current;current=state;start=frame;span=nextDuration;curve=nextEasing;return true;},sample(frame){if(!Number.isFinite(frame)||frame<0)throw Error('Invalid transition frame');const weight=transitionWeight(Math.max(0,frame-start),span,curve);return {current,previous,weight,previousWeight:1-weight,complete:weight>=1};},reset(state=null){current=state;previous=null;start=0;span=duration;curve=easing;},get state(){return current;}};
}
export function createAnimationEventTrack(events=[]){
 if(!Array.isArray(events))throw Error('Invalid animation events');
 const sorted=events.map(e=>{if(!e||!Number.isSafeInteger(e.frame)||e.frame<0||typeof e.type!=='string'||!e.type)throw Error('Invalid animation event');return structuredClone(e);}).sort((a,b)=>a.frame-b.frame);let last=null;
 return {seek(frame){if(!Number.isSafeInteger(frame)||frame<0)throw Error('Invalid event frame');last=frame;return [];},advance(frame){if(!Number.isSafeInteger(frame)||frame<0)throw Error('Invalid event frame');if(last===null){last=frame;return [];}if(frame<last){last=frame;return [];}const fired=sorted.filter(e=>e.frame>last&&e.frame<=frame).map(event=>structuredClone(event));last=frame;return fired;},reset(){last=null;}};
}
