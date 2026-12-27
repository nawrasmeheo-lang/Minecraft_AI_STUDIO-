import {blendPose,sampleTrack,resampleArc,inertialRecovery} from './MotionTiming.js';
import {assessMotion} from './AnimationQuality.js';
import {generateLocalMotion} from './LocalDirector.js';
const names={walk:'مشي',run:'ركض',jump:'قفز',wave:'تلويح',idle:'وقوف'};
const localWords={walk:'walk',run:'run',jump:'jump',wave:'wave',idle:'idle','يمشي':'walk','امش':'walk','مشي':'walk','يركض':'run','يجري':'run','ركض':'run','جري':'run','يقفز':'jump','اقفز':'jump','قفز':'jump','يلوح':'wave','لوح':'wave','تحية':'wave','يقف':'idle','ثابت':'idle'};
export function parseLocalMotionPlan(text){
 if(typeof text!=='string')return null;
 const parts=text.trim().toLowerCase().split(/(?:\s*[،,]\s*|\s+(?:ثم|then)\s+)/u).map(s=>s.trim().replace(/[.!؟]+$/u,'').trim());
 if(!parts.length||parts.length>32||parts.some(s=>!Object.hasOwn(localWords,s)))return null;
 return parts.map(s=>({action:localWords[s],seconds:2}));
}
export function createMotionPlan(steps,fps=24){
 if(!Array.isArray(steps)||!steps.length||steps.length>32||!Number.isInteger(fps)||fps<1||fps>60)throw Error('خطة الحركة غير صالحة.');
 let frame=0;
 return steps.map(step=>{if(!step||!Object.hasOwn(names,step.action)||!Number.isFinite(step.seconds)||step.seconds<=0)throw Error('مرحلة حركة غير صالحة.');if(!Number.isInteger(step.followThrough??0)||(step.followThrough??0)<0||(step.followThrough??0)>Math.round(step.seconds*fps)||!Number.isFinite(step.arc??0)||Math.abs(step.arc??0)>2)throw Error('قوس حركة غير صالح.');const duration=Math.round(step.seconds*fps);if(duration<1||frame+duration>600)throw Error('تجاوزت الحركة المدة المسموحة.');const start=frame;frame+=duration;return {action:step.action,label:names[step.action],arc:step.arc??0,followThrough:step.followThrough??0,start,end:frame};});
}
export function buildMotion(rig,steps,fps=24){
 const plan=createMotionPlan(steps,fps),map=new Map(),footConstraints=[];
 for(const [index,step] of plan.entries()){const clip=generateLocalMotion(rig,step.action,fps,(step.end-step.start)/fps);for(const bone of clip.bones){let track=map.get(bone.id);if(!track){track={id:bone.id,keys:[]};map.set(bone.id,track);}let shifted=bone.keys.map(key=>({...key,frame:step.start+key.frame,position:[...key.position],rotation:[...key.rotation]}));if(step.arc&&shifted.length>1){const curved=[];for(let i=1;i<shifted.length;i++){const segment=resampleArc([shifted[i-1],shifted[i]],shifted[i-1].frame,shifted[i].frame,step.arc);curved.push(...(i===1?segment:segment.slice(1)));}shifted=curved;}if(step.followThrough){const cut=step.end-step.followThrough;const rest=rig.find(b=>b.id===bone.id);const recovery=inertialRecovery(shifted,cut,step.end,rest);shifted=shifted.filter(k=>k.frame<cut).concat(recovery);}const previous=track.keys.at(-1);if(index>0&&previous){const end=Math.min(step.end,step.start+Math.max(1,Math.round(fps*.2))),target=sampleTrack(shifted,end),blended=[];for(let frame=step.start;frame<=end;frame++){const pose=blendPose(previous,target,(frame-step.start)/(end-step.start));blended.push({frame,...pose});}shifted.splice(0,shifted.length,...blended,...shifted.filter(k=>k.frame>end));}for(const key of shifted){const last=track.keys.at(-1);if(last?.frame===key.frame)track.keys[track.keys.length-1]=key;else track.keys.push(key);}}}
 for(const [i,step] of steps.entries()){if(step.footConstraints!==undefined){if(!Array.isArray(step.footConstraints))throw Error('Invalid foot constraints');for(const d of step.footConstraints){if(!d||!Array.isArray(d.chain)||d.chain.length<2||new Set(d.chain).size!==d.chain.length||!d.chain.every(id=>rig.some(b=>b.id===id)))throw Error('Unknown foot chain');footConstraints.push({...d,chain:[...d.chain],start:plan[i].start,end:plan[i].end,cycles:d.cycles??1});}}}
 const result={footConstraints,gait:footConstraints,fps,durationFrames:plan.at(-1).end,bones:[...map.values()],camera:{keys:[]},plan};const quality=assessMotion(result);if(!quality.accepted)throw Error('Motion quality gate: '+quality.issues.join(', '));return {...result,quality};
}
