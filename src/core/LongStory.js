import {validatePlan,indexStory,splitStoryText} from './StoryDirector.js';
const clone=structuredClone;
export function continuity(plan){
 const actors=new Map();for(const shot of plan.shots)for(const actor of shot.actors){const previous=actors.get(actor.id);if(previous&&previous.asset!==actor.asset)throw Error('Actor changes model: '+actor.id);actors.set(actor.id,{id:actor.id,asset:actor.asset,position:clone(actor.position),action:actor.action});}return [...actors.values()];
}
export function mergeChapters(plans){if(!Array.isArray(plans)||!plans.length)throw Error('No chapters');const fps=validatePlan(plans[0]).fps;const shots=[];for(const p of plans){validatePlan(p);if(p.fps!==fps)throw Error('Chapter FPS mismatch');shots.push(...p.shots);}const result=validatePlan({fps,shots});continuity(result);return clone(result);}
export function storyCheckpoint(direction,plans=[]){const chunks=splitStoryText(direction,4000);if(plans.length>chunks.length)throw Error('Too many completed chapters');const combined=plans.length?mergeChapters(plans):null;return {version:1,direction,chunks,plans:clone(plans),next:plans.length,continuity:combined?continuity(combined):[]};}
export function restoreCheckpoint(data){if(!data||data.version!==1||typeof data.direction!=='string'||!Array.isArray(data.plans))throw Error('Invalid checkpoint');return storyCheckpoint(data.direction,data.plans);}
export async function generateChapters(direction,generate,{checkpoint,signal,onCheckpoint}={}){
 let state=checkpoint?restoreCheckpoint(checkpoint):storyCheckpoint(direction);
 if(state.direction!==direction)throw Error('Checkpoint belongs to another story');
 while(state.next<state.chunks.length){if(signal?.aborted)throw new DOMException('Aborted','AbortError');const plan=await generate({chapter:state.next+1,total:state.chunks.length,text:state.chunks[state.next],continuity:clone(state.continuity),signal});if(signal?.aborted)throw new DOMException('Aborted','AbortError');state=storyCheckpoint(direction,[...state.plans,plan]);await onCheckpoint?.(clone(state));}
 return mergeChapters(state.plans);
}
export function chapterRanges(plan,shotsPerChapter=10){const idx=indexStory(plan);if(!Number.isInteger(shotsPerChapter)||shotsPerChapter<1)throw Error('Invalid chapter size');const ranges=[];for(let i=0;i<idx.shots.length;i+=shotsPerChapter){const last=Math.min(i+shotsPerChapter,idx.shots.length);ranges.push({first:i,last,start:idx.shots[i].start,end:idx.shots[last-1].end});}return ranges;}
