import {generateLocalMotion} from './LocalDirector.js';
const names={walk:'مشي',run:'ركض',jump:'قفز',wave:'تلويح',idle:'وقوف'};
export function createMotionPlan(steps,fps=24){
 if(!Array.isArray(steps)||!steps.length||steps.length>32||!Number.isInteger(fps)||fps<1||fps>60)throw Error('خطة الحركة غير صالحة.');
 let frame=0;
 return steps.map(step=>{if(!step||!Object.hasOwn(names,step.action)||!Number.isFinite(step.seconds)||step.seconds<=0)throw Error('مرحلة حركة غير صالحة.');const duration=Math.round(step.seconds*fps);if(duration<1||frame+duration>600)throw Error('تجاوزت الحركة المدة المسموحة.');const start=frame;frame+=duration;return {action:step.action,label:names[step.action],start,end:frame};});
}
export function buildMotion(rig,steps,fps=24){
 const plan=createMotionPlan(steps,fps),map=new Map();
 for(const step of plan){const clip=generateLocalMotion(rig,step.action,fps,(step.end-step.start)/fps);for(const bone of clip.bones){let track=map.get(bone.id);if(!track){track={id:bone.id,keys:[]};map.set(bone.id,track);}for(const key of bone.keys){const shifted={...key,frame:step.start+key.frame,position:[...key.position],rotation:[...key.rotation]};const last=track.keys.at(-1);if(last?.frame===shifted.frame)track.keys[track.keys.length-1]=shifted;else track.keys.push(shifted);}}}
 return {fps,durationFrames:plan.at(-1).end,bones:[...map.values()],camera:{keys:[]},plan};
}
