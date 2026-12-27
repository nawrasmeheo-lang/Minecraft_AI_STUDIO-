import {semanticMotion} from './CharacterMotion.js';
const roles={leftArm:/^(left.?arm|l.?arm|arm.?left|front.?left.?leg)$/i,rightArm:/^(right.?arm|r.?arm|arm.?right|front.?right.?leg)$/i,leftLeg:/^(left.?leg|l.?leg|leg.?left|rear.?left.?leg)$/i,rightLeg:/^(right.?leg|r.?leg|leg.?right|rear.?right.?leg)$/i,frontLeft:/^(front.?left.?leg|left.?arm)$/i,frontRight:/^(front.?right.?leg|right.?arm)$/i,rearLeft:/^(rear.?left.?leg|left.?leg)$/i,rearRight:/^(rear.?right.?leg|right.?leg)$/i};
const commands=[['run',/run|sprint|يركض|يجري|ركض|جري/],['walk',/walk|move|يمشي|امش|مشي|يتحرك/],['jump',/jump|يقفز|اقفز|قفز/],['wave',/wave|يلوح|لوح|تحية/],['idle',/idle|stand|يقف|ثابت/]];
export function shouldUseLocalAnimation(text){return typeof text==='string'&&/^(?:walk|run|jump|wave|idle|يمشي|امش|مشي|يركض|يجري|ركض|جري|يقفز|اقفز|قفز|يلوح|لوح|يقف|ثابت)[.!؟\s]*$/iu.test(text.trim());}
export function localDirection(text){return commands.find(([,pattern])=>pattern.test(text.toLowerCase()))?.[0]||null;}
export function localBoneTracks(rig,action,start,end,fps,profile='biped',intensity=1){
 const semantic=semanticMotion(action,start,end,fps,intensity,profile);const tracks=[];
 for(const t of semantic){const pattern=roles[t.role];const candidates=rig.filter(b=>pattern.test(b.name.trim()));const preferred=candidates.find(b=>!/(ik|wrist|pole|holder)/i.test(b.name))||candidates[0];if(!preferred)continue;const base=preferred.rotation||[0,0,0];const pos=preferred.position||[0,0,0];tracks.push({id:preferred.id,name:preferred.name,keys:t.keys.map(k=>({frame:k.frame,position:[...pos],rotation:k.rotation.map((v,i)=>v+base[i])}))});}
 return tracks;
}
export function generateLocalMotion(rig,text,fps=24,seconds=4){const action=localDirection(text);if(!action)throw Error('لم أتعرف على الحركة. اكتب مثلاً: يمشي، يركض، يقفز، يلوح أو يقف.');if(!rig.length)throw Error('حمّل شخصية أولاً.');const durationFrames=Math.round(fps*seconds);const bones=localBoneTracks(rig,action,0,durationFrames,fps);if(action!=='idle'&&!bones.length)throw Error('لم أجد مفاصل مناسبة لهذه الشخصية.');return {fps,durationFrames,bones,camera:{keys:[]},action};}
