import {localBoneTracks} from './LocalDirector.js';
import * as THREE from 'three';
import {yieldToUI} from './Performance.js';
import {compactCatalog} from './DirectorAssets.js';
import {environmentFor} from './StoryEnvironment.js';
import {environmentLayout} from './StoryEnvironment.js';
import {generateChapters} from './LongStory.js';
import {semanticMotion,mergeMotionTracks} from './CharacterMotion.js';
import {recommendMineImatorMotion,applyMineImatorMotion} from './MineImatorMotion.js';
import {attachDialogue,dialogueTracks} from './StoryDialogue.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {character,block,rigIndex,disposeAsset} from './AssetLibrary.js';
import {runGeminiWithFallback,isRetryableAIError} from './AIRequestRouter.js';
const finite=n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=100000;
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(finite);
const safe=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(s);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const key=(frame,position,rotation=[0,0,0])=>({frame,position,rotation});
const SYSTEM='You are a Minecraft story director. Return ONLY JSON: {"fps":24,"shots":[{"seconds":4,"actors":[{"id":"hero","asset":"alex","position":[0,0,0],"action":"walk"}],"face":[{"time":0,"controls":{"blink":0,"smile":0}}],"camera":[{"time":0,"position":[4,3,6],"rotation":[-10,30,0]}],"blocks":[{"asset":"grass_block","position":[0,-1,0]}]}]}. Use only asset names from catalog. Actions idle,walk,run,jump,wave. Reuse actor IDs across shots. Positions XYZ in meters, rotations degrees XYZ. Face controls blink,smile,mouthOpen,browRaise values 0..1. Actor optional target [x,y,z], rotation [x,y,z], motionProfile biped/quadruped, intensity 0..2. Dialogue [{actor,text,start,end}] per shot. Environment per shot {type:beach|ocean|city|forest|cave|plains|desert|snowy|swamp|village|custom,origin:[x,y,z],size:4..64,seed:integer,custom?:string,description?:string,terrain?:flat|hills|mountains|islands|valley,weather?:clear|rain|snow|fog|storm,timeOfDay?:day|sunset|night,structures?:string[],details?:string[],useLibrary?:boolean}. Include a concise environment description, terrain shape, weather and time of day; list visible structures and set dressing. Set useLibrary true so available Minecraft block assets are used. Every shot MUST include an environment object; never omit it. Reuse the same environment type, origin, seed, terrain, structures and description for every shot in the same location; only change them when the story travels. For a requested 10-minute animation, plan approximately 600 seconds total at 24 fps (about 14,400 frames), distributed across enough shots with varied establishing, action and transition shots. If the user specifies another runtime, follow that runtime instead. Lecx asset name lecx when configured. Camera time 0..1. Max 100 shots, 32 actors total, 1000 blocks. Return no code or markdown.';
const EPISODE_RULES = [
 'For Arabic or Syrian dialect, preserve the characters’ voice, informal dialogue and comic pauses; do not translate it to formal Arabic unless requested.',
 'No magic, supernatural powers or zombie substitutions when the story excludes them. Holograms are technology, not magic.',
 'For a six-island archipelago preserve two connected central islands and four surrounding islands; the southern island can be visually beautiful despite its cruel ruler.',
 'Use image-backed scenery for distant cities when the catalog contains suitable rendered backgrounds; do not invent unavailable assets.',
 'Plan slow cinematic forward camera moves, cuts between locations, a proud fearful excited observer, royal party, king and queen, hero on rock with sword and map, monster combat, broadcast, recruitment, home and academy arrival only when requested.',
 'For long stories preserve actor identity and continuity. Mark missing assets or unsupported actions rather than silently replacing them. Use dialogue and camera timing; do not claim professional animation when only procedural motion is available.'
].join(' ');
export function validatePlan(p){
 if(!p||!Number.isInteger(p.fps)||p.fps<1||p.fps>60||!Array.isArray(p.shots)||!p.shots.length||p.shots.length>100)throw Error('Invalid story plan');
 const actors=new Set();let blocks=0,frames=0;
 for(const s of p.shots){
  if(!s||!finite(s.seconds)||s.seconds<=0||s.seconds>120||!Array.isArray(s.actors)||!Array.isArray(s.camera)||!Array.isArray(s.blocks))throw Error('Invalid shot');
  if(s.environment!==undefined&&s.environment!==null)environmentFor(s.environment);
  frames+=Math.max(1,Math.round(s.seconds*p.fps));
  const shotActors=new Set();
  for(const a of s.actors){if(!a||!safe(a.id)||!safe(a.asset)||!vec(a.position)||!['idle','walk','run','jump','wave'].includes(a.action)||!Array.isArray(a.face||[])||(a.target!==undefined&&!vec(a.target))||(a.rotation!==undefined&&!vec(a.rotation))||(a.intensity!==undefined&&(!finite(a.intensity)||a.intensity<0||a.intensity>2))||(a.motionProfile!==undefined&&!['biped','quadruped'].includes(a.motionProfile)))throw Error('Invalid actor');if(shotActors.has(a.id))throw Error('Duplicate actor in shot: '+a.id);shotActors.add(a.id);actors.add(a.id);}
  for(const a of s.actors)for(const f of (a.face||[])){if(!f||!finite(f.time)||f.time<0||f.time>1||!f.controls||(typeof f.controls!=='object'||Array.isArray(f.controls))||Object.keys(f.controls).some(k=>!['blink','smile','mouthOpen','browRaise'].includes(k)||!finite(f.controls[k])||f.controls[k]<0||f.controls[k]>1))throw Error('Invalid facial key');}
  if(actors.size>32)throw Error('Actor limit');
  blocks+=s.blocks.length;if(blocks>1000)throw Error('Block limit');
  for(const b of s.blocks)if(!b||!safe(b.asset)||!vec(b.position))throw Error('Invalid block');
  for(const c of s.camera)if(!c||!finite(c.time)||c.time<0||c.time>1||!vec(c.position)||!vec(c.rotation))throw Error('Invalid camera');
 }
 if(frames>36000)throw Error('Story frame limit');return p;
}

// Verify generated references before scene construction; never silently substitute an asset.
export function auditStoryAssets(plan,catalog){
 validatePlan(plan);if(!Array.isArray(catalog))throw Error('Invalid asset catalog');
 const names={character:new Map(),block:new Map()};
 for(const item of catalog){const path=typeof item==='string'?item:item?.path;if(typeof path!=='string')continue;const kind=/(?:^|\/)models\/block\//i.test(path)?'block':/(?:^|\/)models\/character\//i.test(path)?'character':null;if(!kind)continue;const name=path.split('/').pop().replace(/\.[^.]+$/,'').toLowerCase();const entries=names[kind];entries.set(name,(entries.get(name)||0)+1);}
 const issues=[];for(let i=0;i<plan.shots.length;i++){const shot=plan.shots[i];for(const a of shot.actors){const n=names.character.get(a.asset.toLowerCase())||0;if(n!==1)issues.push({shot:i,kind:'character',asset:a.asset,reason:n?'ambiguous':'missing'});}for(const b of shot.blocks){const n=names.block.get(b.asset.toLowerCase())||0;if(n!==1)issues.push({shot:i,kind:'block',asset:b.asset,reason:n?'ambiguous':'missing'});}}
 return issues;
}
export function parseStoryResponse(answer){
 if(typeof answer!=='string'||answer.length>2_000_000)throw Error('Invalid AI response');
 const trimmed=answer.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
 try{return validatePlan(JSON.parse(trimmed));}catch(e){throw Error('Invalid AI plan: '+e.message);}
}
export async function requestStoryWithRepair(options){
 let last;for(let attempt=0;attempt<3;attempt++){
  if(options.signal?.aborted)throw options.signal.reason||new DOMException('Cancelled','AbortError');
  try{const plan=await requestStory({...options,direction:attempt?options.direction+'\nRepair the previous invalid plan. Validation error: '+String(last?.message||'').slice(0,400):options.direction});const candidate=repairStory(plan);dialogueTracks(candidate);const report=inspectStory(candidate,options.catalog);if(report.issues.length)throw Error('Story review failed: '+report.issues.slice(0,12).map(i=>i.kind+': '+(i.asset||i.reason)).join(', '));return candidate;}catch(e){if(options.signal?.aborted||/AI HTTP (401|403|429)/.test(e.message))throw e;last=e;}
 }throw last;
}
// Deterministic preflight diagnostics for motion, dialogue and camera continuity.
export function inspectStory(plan,catalog=[]){
 const issues=auditStoryAssets(plan,catalog);const timeline=indexStory(plan);
 for(let i=0;i<plan.shots.length;i++){const shot=plan.shots[i];if(!shot.camera.length)issues.push({shot:i,kind:'camera',reason:'missing camera'});if(!shot.environment)issues.push({shot:i,kind:'environment',reason:'missing environment'});for(const a of shot.actors){if(a.action==='walk'||a.action==='run'){if(a.target&&a.position.every((v,j)=>Math.abs(v-a.target[j])<0.001))issues.push({shot:i,kind:'motion',asset:a.id,reason:'zero displacement'});}}
 for(const line of Array.isArray(shot.dialogue)?shot.dialogue:[]){if(!line||!shot.actors.some(a=>a.id===line.actor))issues.push({shot:i,kind:'dialogue',asset:line?.actor||'unknown',reason:'speaker absent'});else if(typeof line.text!=='string'||!line.text.trim()||line.text.length>500||!finite(line.start)||!finite(line.end)||line.start<0||line.end>shot.seconds||line.start>=line.end)issues.push({shot:i,kind:'dialogue',asset:line.actor,reason:'invalid timing or text'});}
 if(i>0){const previous=plan.shots[i-1];for(const a of shot.actors){const before=previous.actors.find(x=>x.id===a.id);if(before&&before.asset!==a.asset)issues.push({shot:i,kind:'continuity',asset:a.id,reason:'actor asset changed'});}}
 }return {frames:timeline.frames,fps:timeline.fps,shots:timeline.shots.length,issues};
}
export function repairStory(plan){
 if(!plan||!Array.isArray(plan.shots))throw Error('Invalid story plan');
 const copy=structuredClone(plan);
 for(const shot of copy.shots){
  if(!Array.isArray(shot.dialogue))shot.dialogue=[];
  shot.dialogue=shot.dialogue.filter(line=>line&&shot.actors?.some(a=>a.id===line.actor)&&typeof line.text==='string'&&line.text.trim()&&line.text.length<=500&&finite(line.start)&&finite(line.end)&&line.start>=0&&line.end<=shot.seconds&&line.start<line.end);
  if(!Array.isArray(shot.camera)||!shot.camera.length)shot.camera=[{time:0,position:[4,3,6],rotation:[-10,30,0]}];
  if(!shot.environment){shot.environment={type:'plains',origin:[0,0,0],size:16,seed:1,terrain:'flat',weather:'clear',timeOfDay:'day',description:'Open grassy plains',useLibrary:true};}
  else {try{shot.environment=environmentFor(shot.environment);}catch{shot.environment={type:'plains',origin:[0,0,0],size:16,seed:1,terrain:'flat',weather:'clear',timeOfDay:'day',description:'Open grassy plains',useLibrary:true};}}
  for(const a of shot.actors||[]){if(['walk','run'].includes(a.action)&&a.target&&a.position.every((v,j)=>Math.abs(v-a.target[j])<0.001))a.action='idle';}
 }
 return validatePlan(copy);
}
// Pure timeline index: frame ranges are half-open, including the final frame only as an endpoint.
export function indexStory(plan){
 validatePlan(plan);let cursor=0;
 const shots=plan.shots.map((shot,i)=>{const frames=Math.max(1,Math.round(shot.seconds*plan.fps));const entry={index:i,start:cursor,end:cursor+frames,frames,actors:shot.actors.map(a=>a.id)};cursor+=frames;return entry;});
 return {fps:plan.fps,frames:cursor,shots};
}
export function shotAtFrame(index,frame){
 if(!Number.isInteger(frame)||frame<0||frame>=index.frames)return null;
 let lo=0,hi=index.shots.length-1;while(lo<=hi){const mid=(lo+hi)>>1,s=index.shots[mid];if(frame<s.start)hi=mid-1;else if(frame>=s.end)lo=mid+1;else return s;}return null;
}
export function sliceStory(plan,first,last){
 const index=indexStory(plan);if(!Number.isInteger(first)||!Number.isInteger(last)||first<0||last>index.shots.length||first>=last)throw Error('Invalid shot range');
 return {...plan,shots:plan.shots.slice(first,last)};
}
export function createStoryWorkspace(plan,{historyLimit=20}={}){
 if(!Number.isInteger(historyLimit)||historyLimit<0||historyLimit>50)throw Error('Invalid history limit');
 let current=structuredClone(validatePlan(plan)),undo=[],redo=[];
 const clone=structuredClone,read=()=>clone(current);
 const check=i=>{if(!Number.isInteger(i)||i<0||i>=current.shots.length)throw Error('Invalid shot');};
 const save=(stack,value)=>{if(historyLimit){stack.push(clone(value));if(stack.length>historyLimit)stack.shift();}};
 const edit=fn=>{const next=read();fn(next);validatePlan(next);save(undo,current);current=next;redo=[];return read();};
 return {read,index:()=>indexStory(current),canUndo:()=>!!undo.length,canRedo:()=>!!redo.length,
 replaceShot:(i,shot)=>{check(i);return edit(p=>{p.shots[i]=clone(shot);});},
 insertShot:(i,shot)=>{if(!Number.isInteger(i)||i<0||i>current.shots.length)throw Error('Invalid insertion');return edit(p=>p.shots.splice(i,0,clone(shot)));},
 removeShot:i=>{check(i);return edit(p=>p.shots.splice(i,1));},
 duplicateShot:i=>{check(i);return edit(p=>p.shots.splice(i+1,0,clone(p.shots[i])));},
 moveShot:(from,to)=>{check(from);check(to);return edit(p=>{const [shot]=p.shots.splice(from,1);p.shots.splice(to,0,shot);});},
 undo:()=>{if(undo.length){save(redo,current);current=undo.pop();}return read();},
 redo:()=>{if(redo.length){save(undo,current);current=redo.pop();}return read();}
 };
}
export function splitStoryText(text,maxChars=12000){
 if(typeof text!=='string'||!text.trim()||!Number.isInteger(maxChars)||maxChars<128||maxChars>12000)throw Error('Invalid story text or chunk size');
 const chunks=[];let rest=text.trim();while(rest.length){if(chunks.length>=100)throw Error('Story text exceeds chunk limit');if(rest.length<=maxChars){chunks.push(rest);break;}let cut=rest.lastIndexOf('\n',maxChars);if(cut<maxChars/3)cut=rest.lastIndexOf(' ',maxChars);if(cut<maxChars/3)cut=maxChars;chunks.push(rest.slice(0,cut).trim());rest=rest.slice(cut).trim();}return chunks;
}
export async function requestStory({endpoint,model,key,keys,models,direction,catalog,signal,fetchImpl=fetch}){
 const url=new URL(endpoint);if(url.protocol!=='https:'||url.username||url.password)throw Error('HTTPS endpoint required');
 const keyCandidates=Array.isArray(keys)?keys:[key],modelCandidates=Array.isArray(models)?models:[model];
 if(!keyCandidates.some(value=>typeof value==='string'&&value.trim())||!modelCandidates.some(value=>typeof value==='string'&&value.trim())||typeof direction!=='string'||!direction.trim()||!Array.isArray(catalog))throw Error('Model, API key and direction required');
 const userContent=JSON.stringify({direction:direction.slice(0,12000),catalog:compactCatalog(catalog,direction,80)});
 const gemini=url.hostname==='generativelanguage.googleapis.com';
 return runGeminiWithFallback({keys:keyCandidates,models:modelCandidates,signal,shouldRetry:error=>[400,401,403,404].includes(Number(error?.status))||isRetryableAIError(error),request:async({key:activeKey,model:activeModel,signal:requestSignal})=>{
  let response;
  if(gemini){
   const base=url.toString().replace(/\\/$/,'');
   const target=/\\/models\\/[^/]+:(?:generateContent|streamGenerateContent)$/.test(url.pathname)?base:base+'/'+encodeURIComponent(activeModel)+':generateContent';
   response=await fetchImpl(target,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':activeKey},body:JSON.stringify({systemInstruction:{parts:[{text:SYSTEM+' '+EPISODE_RULES}]},contents:[{role:'user',parts:[{text:userContent}]}],generationConfig:{temperature:0,responseMimeType:'application/json'}}),signal:requestSignal});
  }else{
   response=await fetchImpl(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+activeKey},body:JSON.stringify({model:activeModel,temperature:0,response_format:{type:'json_object'},messages:[{role:'system',content:SYSTEM+' '+EPISODE_RULES},{role:'user',content:userContent}]}),signal:requestSignal});
  }
  const raw=await response.text();
  if(!response.ok){let detail='';try{detail=JSON.parse(raw)?.error?.message||'';}catch{}const error=Error('AI HTTP '+response.status+(detail?': '+detail:''));error.status=response.status;throw error;}
  if(raw.length>2_000_000)throw Error('AI response too large');
  const payload=JSON.parse(raw);const answer=gemini?payload.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join(''):payload.choices?.[0]?.message?.content;
  if(typeof answer!=='string')throw Error('Missing AI plan');
  return parseStoryResponse(answer);
 }});
}
// Generate sequential chapters with explicit continuity and bounded aggregate validation.
export async function requestLongStory(options){
 return generateChapters(options.direction,({chapter,total,text,continuity,signal})=>requestStory({...options,signal,direction:JSON.stringify({chapter,total,text,continuity,instruction:'Return shots for this chapter only. Preserve existing actor IDs and assets.'})}),{checkpoint:options.checkpoint,signal:options.signal,onCheckpoint:async state=>{await options.onCheckpoint?.(state);options.onProgress?.({completed:state.next,total:state.chunks.length});}});
}
function resolve(list,name){const n=name.toLowerCase();const exact=list.filter(p=>p.split('/').pop().replace(/\.[^.]+$/,'').toLowerCase()===n);if(exact.length!==1)throw Error('Asset not found or ambiguous: '+name);return exact[0];}
export function boneAction(rig,action,start,end){
 const tracks=[];if(action==='idle')return tracks;
 for(const b of rig){
  const n=b.name.toLowerCase();let axis=-1,amp=0;
  if(/leg|foot|paw/.test(n)){axis=0;const side=/right/.test(n)?-1:/left/.test(n)?1:(b.position?.[0]<0?-1:1);const depth=b.position?.[2]<0?-1:1;amp=30*side*depth;}
  else if(/arm|wing/.test(n)){axis=0;amp=/right/.test(n)?30:/left/.test(n)?-30:(b.position?.[0]<0?30:-30);}else if(/tail/.test(n)){axis=1;amp=action==='run'?18:10;}
  if(action==='wave'){if(!/right.*arm|arm.*right/.test(n))continue;axis=2;amp=55;}
  if(axis<0)continue;
  const keys=[];const period=action==='run'?8:action==='wave'?12:16;
  for(let f=start;f<=end;f+=period/2){const r=[0,0,0];r[axis]=keys.length%2?amp:-amp;keys.push(key(Math.round(f),[0,0,0],r));}
  if(keys.length)tracks.push({id:b.id,name:b.name,keys});
 }
 return tracks;
}
export function sampleLibraryMotion(model,data,rig,start,end,fps){
 const duration=Math.max(1,end-start),sourceLength=Math.max(1,Number(data.length)||1),sourceFps=Math.max(1,Number(data.tempo)||24);
 const nodes=new Map();model.traverse(o=>{if(o.userData.modelId)nodes.set(o.userData.modelId,o);});
 const tracks=rig.map(b=>({id:b.id,name:b.name,keys:[]}));
 for(let frame=start;frame<=end;frame++){const source=Math.min(sourceLength,(frame-start)*sourceFps/fps);applyMineImatorMotion(model,data,source);for(let i=0;i<rig.length;i++){const node=nodes.get(rig[i].id);if(node)tracks[i].keys.push({frame,position:node.position.toArray(),rotation:[node.rotation.x,node.rotation.y,node.rotation.z].map(v=>v*180/Math.PI)});}}
 return tracks.filter(t=>t.keys.length);
}
async function glb(root){return new GLTFExporter().parseAsync(root,{binary:true,onlyVisible:true,trs:true});}
export async function compileStory(plan,library,blenderScript,{signal,lecx={},lecxContext=null,lecxAddon=null}={}){
 plan=attachDialogue(validatePlan(plan));const charList=library.list('character'),blockList=library.list('block'),motionList=library.list('motion');
 const timeline=indexStory(plan);const {default:JSZip}=await import('jszip');const zip=new JSZip();
 const out={version:1,fps:plan.fps,frames:0,actors:[],blocks:[],camera:[],dialogue:dialogueTracks(plan),environments:[]};
 const actorMap=new Map(),blockMap=new Map();let offset=0,lastEnvironmentKey=null,lastEnvironment=null;
 for(const shot of plan.shots){
  await yieldToUI(signal);
  if(signal?.aborted)throw new DOMException('Aborted','AbortError');
  const duration=Math.max(1,Math.round(shot.seconds*plan.fps)),end=offset+duration;
  if(shot.environment){const env=environmentFor(shot.environment),environmentKey=JSON.stringify(env);let entry=environmentKey===lastEnvironmentKey?lastEnvironment:null;if(entry){entry.end=end;}else{entry={...env,start:offset,end,resources:[],missingResources:[]};out.environments.push(entry);if(env.useLibrary){const instances=environmentLayout(env);if(instances.length>12000)throw Error('Environment instance limit');const groups=new Map();const missing=[];const aliases={dirt:['dirt','grass_block'],oak_planks:['oak_planks','oak_log'],cobblestone:['cobblestone','stone'],glowstone:['glowstone','sea_lantern','stone'],poppy:['poppy','dandelion','oak_leaves'],oak_fence:['oak_fence','oak_log'],moss_block:['moss_block','grass_block'],snow_block:['snow_block','white_wool','stone'],spruce_log:['spruce_log','oak_log'],spruce_leaves:['spruce_leaves','oak_leaves'],cactus:['cactus','oak_log']};for(const b of instances){const candidates=aliases[b.asset]||[b.asset];const path=blockList.find(p=>candidates.includes(p.split('/').pop().replace(/\.json$/i,'').toLowerCase()));if(!path){missing.push(b.asset);continue;}if(!groups.has(path))groups.set(path,[]);groups.get(path).push(b.position);}entry.missingResources=[...new Set(missing)];for(const [asset,positions] of groups){let path=blockMap.get(asset);if(!path){const model=await block(library,asset);try{path='models/block_'+blockMap.size+'.glb';zip.file(path,await glb(model));blockMap.set(asset,path);}finally{disposeAsset(model);}}entry.resources.push({glb:path,positions});}}}lastEnvironmentKey=environmentKey;lastEnvironment=entry;}else{lastEnvironmentKey=null;lastEnvironment=null;}
  if(signal?.aborted)throw new DOMException('Aborted','AbortError');
  for(const a of shot.actors){
   const config=lecx[a.id];if(config?.pose_cues){if(typeof config.pose_library!=='string'||!config.pose_library||!Array.isArray(config.pose_cues)||config.pose_cues.some(c=>!Number.isInteger(c.frame)||c.frame<0||typeof c.pose!=='string'||!c.pose.toLowerCase().endsWith('.json')||(c.strength!=null&&(!Number.isFinite(c.strength)||c.strength<0||c.strength>1))))throw Error('Invalid Lecx pose library or cues');}if(config&&(!config.bones||typeof config.bones!=='object'||Array.isArray(config.bones)))throw Error('Invalid Lecx mapping');const asset=config?'Lecx':resolve(charList,a.asset);let actor=actorMap.get(a.id);
   if(actor&&actor.asset!==asset)throw Error('Actor changes model: '+a.id);
   if(!actor){
    if(config){if(!config.blend||!config.collection||!config.bones)throw Error('Explicit Lecx blend, collection and bones required: '+a.id);actor={id:a.id,asset,keys:[],bones:[],face:[],semantic:[],rig:'lecx'};actorMap.set(a.id,actor);out.actors.push(actor);}else{
    const model=await character(library,asset);
    try{
     const binary=await glb(model);
     const path='models/'+a.id+'.glb';zip.file(path,binary);
     actor={id:a.id,asset,glb:path,keys:[],bones:[],face:[],semantic:[]};actorMap.set(a.id,actor);out.actors.push(actor);
     actor._rig=rigIndex(model);actor._model=await character(library,asset);
    }finally{disposeAsset(model);}}
   }
   for(const f of (a.face||[]))actor.face.push({frame:offset+Math.round(f.time*duration),controls:f.controls});
   actor.keys.push(key(offset,a.position,a.rotation||[0,0,0]));
   const dest=a.target?[...a.target]:[...a.position];if(!a.target&&(a.action==='walk'||a.action==='run'))dest[2]-=a.action==='run'?3:1.5;
   actor.keys.push(key(end,dest,a.rotation||[0,0,0]));
   if(a.action==='jump')actor.keys.push(key(offset+Math.floor(duration/2),[(a.position[0]+dest[0])/2,(a.position[1]+dest[1])/2+1,(a.position[2]+dest[2])/2],a.rotation||[0,0,0]));
   const motion=semanticMotion(a.action,offset,end,plan.fps,a.intensity??1,a.motionProfile||'biped');actor.semantic.push(...motion);let tracks=[];if(actor.rig!=='lecx'){const selected=a.action==='idle'?null:recommendMineImatorMotion(motionList,{action:a.action,character:a.asset});if(selected&&end-offset<=1200){try{const data=await library.json(selected);tracks=sampleLibraryMotion(actor._model,data,actor._rig,offset,end,plan.fps);if(tracks.length){actor.motionSources??=[];actor.motionSources.push({start:offset,end,path:selected});}}catch(e){actor.motionWarnings??=[];actor.motionWarnings.push(String(e.message));}}if(!tracks.length)tracks=localBoneTracks(actor._rig,a.action,offset,end,plan.fps,a.motionProfile||'biped',a.intensity??1);if(a.action!=='idle'&&!tracks.length){actor.motionWarnings??=[];actor.motionWarnings.push('No compatible joints for '+a.action);}}
   for(const t of tracks){let existing=actor.bones.find(b=>b.id===t.id);if(!existing){existing={id:t.id,name:t.name,keys:[]};actor.bones.push(existing);}existing.keys.push(...t.keys);}
  }
  for(const b of shot.blocks){const asset=resolve(blockList,b.asset);let path=blockMap.get(asset);if(!path){const model=await block(library,asset);try{path='models/block_'+blockMap.size+'.glb';zip.file(path,await glb(model));blockMap.set(asset,path);}finally{disposeAsset(model);}}out.blocks.push({id:b.asset+'_'+out.blocks.length,asset:b.asset,glb:path,position:b.position,scale:[1,1,1]});}
  for(const c of shot.camera)out.camera.push(key(offset+Math.round(c.time*duration),c.position,c.rotation));
  offset=end;
 }
 out.frames=offset;
 out.shots=timeline.shots.map(({index,start,frames,actors})=>({index:index+1,start,frames,actors}));
 if(!out.camera.length)out.camera.push(key(0,[4,3,6],[-10,30,0]));
 const dedupe=keys=>{const m=new Map(keys.map(k=>[k.frame,k]));return [...m.values()].sort((a,b)=>a.frame-b.frame);};
 out.camera=dedupe(out.camera);
 const uniqueFace=keys=>{const m=new Map();for(const k of keys){m.set(k.frame,{frame:k.frame,controls:{...(m.get(k.frame)?.controls||{}),...k.controls}});}return [...m.values()].sort((a,b)=>a.frame-b.frame);};
 for(const a of out.actors){delete a._rig;if(a._model){disposeAsset(a._model);delete a._model;}a.keys=dedupe(a.keys);for(const b of a.bones)b.keys=dedupe(b.keys);a.face=uniqueFace(a.face);a.semantic=mergeMotionTracks(a.semantic);}
 if(Object.keys(lecx).length){zip.file('rig_mapping.json',JSON.stringify(lecx));if(lecxContext)zip.file('lecx_context.py',lecxContext);else if(Object.values(lecx).some(c=>c.skin_operator))throw Error('Lecx context helper required for skin operator');}if(lecxAddon)zip.file('blender_addons/lecx_addon.py',lecxAddon);zip.file('story.json',JSON.stringify(out));zip.file('import_story.py',blenderScript);
 zip.file('README.txt','Bundled Lecx addon registers for this import session.\nImport and save Blender project: blender --background --python import_story.py -- bundle.zip project.blend\nOptional Eevee H.264 MP4 render (may take substantial time): blender --background --python import_story.py -- bundle.zip project.blend render.mp4\nThe render starts only when the third argument is supplied.');
 return {plan:out,blob:await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:1},streamFiles:true})};
}
