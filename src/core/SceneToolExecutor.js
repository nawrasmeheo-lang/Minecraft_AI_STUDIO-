import {characterTools} from './CharacterControlTools.js';
const vector=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const id=v=>typeof v==='string'&&/^[\w.-]{1,64}$/.test(v);
const xyz={type:'array',items:{type:'number'}};
const tools={
 model_create:{type:'object',properties:{name:{type:'string'},size:xyz,color:{type:'string'}},required:['name','size','color']},
 model_edit:{type:'object',properties:{id:{type:'string'},operation:{type:'string',enum:['extrude','inset','weld','bevel','extract']},face:{type:'integer'},distance:{type:'number'}},required:['id','operation','distance']},
 get_timeline_state:{type:'object',properties:{},required:[]},
 get_scene_summary:{type:'object',properties:{},required:[]},
 inspect_object:{type:'object',properties:{id:{type:'string'}},required:['id']},
 get_world_position:{type:'object',properties:{id:{type:'string'}},required:['id']},
 get_character_direction:{type:'object',properties:{id:{type:'string'}},required:['id']},
 find_object:{type:'object',properties:{query:{type:'string'}},required:['query']},
 create_world_block:{type:'object',properties:{position:xyz,size:xyz,color:{type:'string'}},required:['position']},
 create_camera:{type:'object',properties:{position:xyz,target:xyz,fov:{type:'number'}},required:['position']},
 move_camera:{type:'object',properties:{id:{type:'string'},position:xyz,target:xyz,frame:{type:'integer'}},required:['id','position','frame']},
 create_block:{type:'object',properties:{asset:{type:'string'},position:{type:'array',items:{type:'number'}},id:{type:'string'}},required:['asset','position','id']},
 clone_axis:{type:'object',properties:{source:{type:'string'},axis:{type:'string',enum:['x','y','z']},count:{type:'integer'},step:{type:'number'}},required:['source','axis','count','step']},
 move_character:{type:'object',properties:{actor:{type:'string'},position:{type:'array',items:{type:'number'}},frame:{type:'integer'}},required:['actor','position','frame']},
 rotate_character:{type:'object',properties:{actor:{type:'string'},rotation:{type:'array',items:{type:'number'}},frame:{type:'integer'}},required:['actor','rotation','frame']}
};
for(const [name,t] of Object.entries(characterTools({})))tools[name]={type:'object',properties:t.schema,required:Object.keys(t.schema)};
const readOnlyTools=new Set(['get_timeline_state','get_project_capabilities','get_scene_summary','inspect_object','find_object','get_world_position','get_character_direction','inspect_character']);
export function getSceneToolMode(name){return Object.hasOwn(tools,name)?(readOnlyTools.has(name)?'read':'write'):null;}
export const sceneToolDeclarations=Object.entries(tools).map(([name,parameters])=>({name,description:name.replaceAll('_',' '),parameters}));
export class SceneToolExecutor{
 constructor(adapter,{limit=1000}={}){if(!adapter||!Number.isSafeInteger(limit)||limit<1)throw Error('Invalid scene executor configuration');this.adapter=adapter;this.limit=limit;this.used=0;this.pending=0;}
 async execute(name,args){
  if(!Object.hasOwn(tools,name)||!args||typeof args!=='object'||Array.isArray(args))throw Error('Unknown scene tool');
  const schema=tools[name];if(Object.keys(args).some(k=>!Object.hasOwn(schema.properties,k))||schema.required.some(k=>args[k]===undefined))throw Error('Invalid tool arguments');
  if(name==='model_create'){if(!vector(args.size)||typeof args.name!=='string'||!/^#[0-9a-f]{6}$/i.test(args.color))throw Error('Invalid model');return this.mutate(1,()=>this.adapter.model_create(args));}
  if(name==='model_edit'){if(typeof args.id!=='string'||!['extrude','inset','weld','bevel','extract'].includes(args.operation)||!Number.isFinite(args.distance)||(args.operation!=='weld'&&(!Number.isInteger(args.face)||args.face<0)))throw Error('Invalid model edit');return this.mutate(1,()=>this.adapter.model_edit(args));}
  if(['get_timeline_state','get_scene_summary','inspect_object','get_world_position','get_character_direction','find_object'].includes(name)){if(Object.keys(args).some(k=>!tools[name].required.includes(k))||tools[name].required.some(k=>typeof args[k]!=='string'||!args[k]))throw Error('Invalid observation');return this.adapter[name](args);}
  if(name==='create_world_block'){if(!vector(args.position)||(args.size&&!vector(args.size)))throw Error('Invalid block');return this.mutate(1,()=>this.adapter[name](args));}
  if(name==='create_camera'){if(!vector(args.position)||(args.target&&!vector(args.target)))throw Error('Invalid camera');return this.mutate(1,()=>this.adapter[name](args));}
  if(name==='move_camera'){if(!id(args.id)||!vector(args.position)||(args.target!==undefined&&!vector(args.target))||!Number.isInteger(args.frame)||args.frame<0||args.frame>36000)throw Error('Invalid camera move');return this.mutate(1,()=>this.adapter[name](args));}
  if(name==='create_block'){if(!id(args.id)||!id(args.asset)||!vector(args.position))throw Error('Invalid block');await this.mutate(1,()=>this.adapter.createBlock(args));return {id:args.id};}
  if(name==='clone_axis'){if(!id(args.source)||!['x','y','z'].includes(args.axis)||!Number.isInteger(args.count)||args.count<1||args.count>256||!Number.isFinite(args.step)||Math.abs(args.step)>128)throw Error('Invalid clone');await this.mutate(args.count,()=>this.adapter.cloneAxis(args));return {count:args.count};}
  if(!id(args.actor))throw Error('Invalid actor');if(characterTools(this.adapter)[name]){const tool=characterTools(this.adapter)[name];return name==='inspect_character'?await tool.run(args):await this.mutate(1,()=>tool.run(args));}if(!Number.isInteger(args.frame)||args.frame<0||args.frame>36000)throw Error('Invalid actor or frame');
  if(name==='move_character'){if(!vector(args.position))throw Error('Invalid position');await this.mutate(1,()=>this.adapter.moveCharacter(args));}
  if(name==='rotate_character'){if(!vector(args.rotation))throw Error('Invalid rotation');await this.mutate(1,()=>this.adapter.rotateCharacter(args));}
  return {actor:args.actor,frame:args.frame};
 }
 async mutate(n,operation){if(!Number.isSafeInteger(n)||n<1||this.used+this.pending+n>this.limit)throw Error('Scene operation limit');this.pending+=n;try{const result=await operation();this.used+=n;return result;}finally{this.pending-=n;}}
}
function compactResult(r){if(!r||typeof r!=='object')return r;if(Array.isArray(r))return r.map(compactResult);const out={...r};if(out.joints)out.joints=out.joints.map(j=>({id:j.id,position:j.position}));if(out.state)out.state=compactResult(out.state);return out;}
export async function runGeminiTools({endpoint,key,model,prompt,executor,fetchImpl=fetch,signal,onUsage=()=>{},beforeExecute,allowedTools,maxTokens=100000}){
 if(typeof key!=='string'||!key.trim()||typeof model!=='string'||!model.trim()||typeof prompt!=='string'||!prompt.trim()||typeof executor?.execute!=='function'||!Number.isSafeInteger(maxTokens)||maxTokens<1)throw Error('Invalid Gemini tool request');const url=new URL(endpoint);if(url.protocol!=='https:'||url.hostname!=='generativelanguage.googleapis.com'||!url.pathname.startsWith('/v1beta/models/')||url.search||url.hash||url.username||url.password)throw Error('Trusted Gemini endpoint required');const messages=[{role:'user',parts:[{text:prompt}]}];let calls=0,used=0;
 for(let turn=0;turn<8;turn++){
  if(signal?.aborted)throw signal.reason||new DOMException('Aborted','AbortError');
  if(used>=maxTokens)throw Error('Gemini token budget reached');
  const response=await fetchImpl(url.href,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify({contents:messages,tools:[{functionDeclarations:sceneToolDeclarations}],generationConfig:{maxOutputTokens:Math.min(768,maxTokens-used),temperature:0}}),signal});if(!response.ok){try{await response.body?.cancel?.();}catch{}throw Error('Gemini HTTP '+response.status);}
  const data=await response.json();if(signal?.aborted)throw signal.reason||new DOMException('Aborted','AbortError');if(!data||typeof data!=='object'||!Array.isArray(data.candidates)||!Array.isArray(data.candidates[0]?.content?.parts))throw Error('Invalid Gemini tool response');const usage=data.usageMetadata||{};const reported=Number(usage.totalTokenCount);if(Number.isFinite(reported)&&reported>=0)used+=reported;else used=maxTokens;onUsage({...usage,operationTokenCount:used,maxTokens});const parts=data.candidates[0].content.parts;if(!parts.length||parts.some(p=>!p||typeof p!=='object'||Array.isArray(p)))throw Error('Invalid Gemini response parts');if(data.candidates[0].finishReason&&data.candidates[0].finishReason!=='STOP')throw Error('Gemini tool response incomplete: '+data.candidates[0].finishReason);messages.push({role:'model',parts});const results=[];
  for(const part of parts){if(signal?.aborted)throw signal.reason||new DOMException('Aborted','AbortError');const call=part?.functionCall;if(!call)continue;if(++calls>32)throw Error('Tool call limit');if(Array.isArray(allowedTools)&&!allowedTools.includes(call.name)){results.push({functionResponse:{name:call.name,response:{error:'Tool is not allowed for the selected AI task'}}});continue;}try{const mode=getSceneToolMode(call.name);if(mode==='write'&&beforeExecute){const approved=await beforeExecute({name:call.name,args:call.args??{},mode});if(approved===false){const declined=Error('User declined the proposed scene change');declined.name='UserDeclinedError';throw declined;}}const result=await executor.execute(call.name,call.args);results.push({functionResponse:{name:call.name,response:{result:compactResult(result)}}});}catch(e){if(signal?.aborted||e?.name==='AbortError')throw signal?.reason||e;if(e?.name==='UserDeclinedError')throw e;results.push({functionResponse:{name:call.name,response:{error:e.message}}});}}
  if(!results.length)return parts.map(p=>p?.text||'').join('');messages.push({role:'user',parts:results});
 }
 throw Error('Tool turn limit');
}

export async function runGeminiToolFallback({keys,models,onAttempt=()=>{},...options}){
 if(!Array.isArray(keys)||!Array.isArray(models))throw Error('Gemini key and model lists required');const base=new URL(options.endpoint);if(base.protocol!=='https:'||base.hostname!=='generativelanguage.googleapis.com'||base.pathname!=='/v1beta/models'||base.search||base.hash||base.username||base.password)throw Error('Trusted Gemini endpoint required');
 const uniqueKeys=[...new Set(keys.filter(k=>typeof k==='string').map(k=>k.trim()).filter(Boolean))];
 const uniqueModels=[...new Set(models.filter(m=>typeof m==='string').map(m=>m.trim()).filter(Boolean))];
 if(!uniqueKeys.length||!uniqueModels.length)throw Error('Gemini key and model required');
 let lastError;
 for(let keyIndex=0;keyIndex<uniqueKeys.length;keyIndex++){const key=uniqueKeys[keyIndex];for(const model of uniqueModels){
  let calls=0;onAttempt({model,keyLabel:'key-'+(keyIndex+1)});
  const executor={async execute(...args){calls++;return options.executor.execute(...args);}};
  const reportUsage=usage=>options.onUsage?.({...usage,keyLabel:'key-'+(keyIndex+1),model});
  try{return await runGeminiTools({...options,onUsage:reportUsage,key,model,executor,endpoint:options.endpoint.replace(/\/$/,'')+'/'+encodeURIComponent(model)+':generateContent'});}
  catch(error){lastError=error;if(options.signal?.aborted||error?.name==='AbortError'||error?.name==='UserDeclinedError'||calls||!/HTTP (429|500|502|503|504)\b/.test(error.message))throw error;}
 }}
 throw lastError||Error('Gemini unavailable');
}
