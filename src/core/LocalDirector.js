import {semanticMotion,semanticBodyMotion} from './CharacterMotion.js';
const roles={leftArm:/^(left.?arm|l.?arm|arm.?left|front.?left.?leg)$/i,rightArm:/^(right.?arm|r.?arm|arm.?right|front.?right.?leg)$/i,leftLeg:/^(left.?leg|l.?leg|leg.?left|rear.?left.?leg)$/i,rightLeg:/^(right.?leg|r.?leg|leg.?right|rear.?right.?leg)$/i,hips:/^(hips|hip|pelvis)$/i,chest:/^(chest|torso|body)$/i,frontLeft:/^(front.?left.?leg|left.?arm)$/i,frontRight:/^(front.?right.?leg|right.?arm)$/i,rearLeft:/^(rear.?left.?leg|left.?leg)$/i,rearRight:/^(rear.?right.?leg|right.?leg)$/i};
const commands=[['run',/run|sprint|يركض|يجري|ركض|جري/],['walk',/walk|move|يمشي|امش|مشي|يتحرك/],['jump',/jump|يقفز|اقفز|قفز/],['wave',/wave|يلوح|لوح|تحية/],['idle',/idle|stand|يقف|ثابت/],['turn',/turn|يلتفت|التفت|يدور/],['sit',/sit|يجلس|اجلس/],['fall',/fall|يسقط|سقوط/]];
export function shouldUseLocalAnimation(text){return typeof text==='string'&&/^(?:walk|run|jump|wave|idle|يمشي|امش|مشي|يركض|يجري|ركض|جري|يقفز|اقفز|قفز|يلوح|لوح|يقف|ثابت)[.!؟\s]*$/iu.test(text.trim());}
export function localDirection(text){return typeof text==='string'?commands.find(([,pattern])=>pattern.test(text.toLowerCase()))?.[0]||null:null;}
// Lecx 2.8: use the confirmed FK deform controls, never guess IK or poles.
const LECX_ROLES={'L Arm':'leftArm','R Arm':'rightArm','L Leg FK':'leftLeg','R Leg FK':'rightLeg','Pelvis':'hips','Torso':'chest'};
export function lecXMotionRig(rig){
 if(!Array.isArray(rig))throw Error('حمّل شخصية أولاً.');
 const names=new Set(rig.map(b=>String(b?.name||'').trim()));
 if(!names.has('Master')||!names.has('Torso')||!names.has('Pelvis'))return rig;
 const mapped=rig.map(b=>{const name=String(b?.name||'').trim();return {...b,role:LECX_ROLES[name]||null,name:name==='Master'?'ActorRoot':b.name};});
 for(const role of ['leftArm','rightArm','leftLeg','rightLeg'])if(mapped.filter(b=>b.role===role).length!==1)throw Error('ريغ لكزس غير مكتمل: '+role);
 return mapped;
}
export function localBoneTracks(rig,action,start,end,fps,profile='biped',intensity=1){
 if(!Array.isArray(rig)||rig.some(b=>!b||typeof b.name!=='string'))throw Error('بيانات هيكل الشخصية غير صالحة.');
 const semantic=[...semanticMotion(action,start,end,fps,intensity,profile),...(profile==='biped'?semanticBodyMotion(action,start,end,fps,intensity):[])];const tracks=[];
 for(const t of semantic){const pattern=roles[t.role];const candidates=rig.filter(b=>b.role===t.role||(!b.role&&pattern.test(b.name.trim())));const preferred=candidates.find(b=>!/(ik|wrist|pole|holder)/i.test(b.name))||candidates[0];if(!preferred)continue;const base=preferred.rotation||[0,0,0];const pos=preferred.position||[0,0,0];tracks.push({id:preferred.id,name:preferred.name,role:t.role,keys:t.keys.map(k=>({frame:k.frame,position:pos.map((v,i)=>v+(k.position?.[i]||0)),rotation:k.rotation.map((v,i)=>v+base[i])}))});}
 return tracks;
}
export function generateLocalMotion(rig,text,fps=24,seconds=4){rig=lecXMotionRig(rig);const action=localDirection(text);if(!action)throw Error('لم أتعرف على الحركة. اكتب مثلاً: يمشي، يركض، يقفز، يلوح أو يقف.');if(!Array.isArray(rig)||!rig.length)throw Error('حمّل شخصية أولاً.');if(!Number.isInteger(fps)||fps<1||fps>60||!Number.isFinite(seconds)||seconds<=0||fps*seconds>600)throw Error('مدة الحركة أو معدل الإطارات غير صالح.');const durationFrames=Math.round(fps*seconds);if(durationFrames<1)throw Error('مدة الحركة قصيرة جداً.');const bones=action==='idle'?rig.map(b=>({id:b.id,name:b.name,keys:[{frame:0,position:[...(b.position||[0,0,0])],rotation:[...(b.rotation||[0,0,0])]}]})):localBoneTracks(rig,action,0,durationFrames,fps);if(action!=='idle'&&!bones.length)throw Error('لم أجد مفاصل مناسبة لهذه الشخصية.');const required=action==='wave'?['rightArm']:['leftArm','rightArm','leftLeg','rightLeg'];if(action!=='idle'){if(required.some(role=>!bones.some(b=>b.role===role))||new Set(bones.map(b=>b.id)).size!==bones.length||bones.some(b=>!b.id))throw Error('هيكل الشخصية غير مكتمل أو ملتبس؛ لا يمكن اعتماد الحركة.');}if(bones.some(b=>!b.id||!b.keys.length||b.keys.some(k=>!Number.isSafeInteger(k.frame)||k.frame<0||k.frame>durationFrames||![...k.position,...k.rotation].every(Number.isFinite))))throw Error('بيانات الحركة غير صالحة.');return {fps,durationFrames,bones,camera:{keys:[]},action};}
