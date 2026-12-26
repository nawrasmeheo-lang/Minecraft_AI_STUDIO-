const actions=new Set(['create_world_block','create_camera','move_camera','move_character','rotate_character','model_create','model_edit']);
const validFrame=n=>Number.isInteger(n)&&n>=0&&n<=36000;
export function validateStory(plan){
 if(!plan||!Array.isArray(plan.scenes)||plan.scenes.length<1||plan.scenes.length>30)throw Error('Invalid story scenes');
 let previous=0,total=0;
 for(const scene of plan.scenes){
  if(!validFrame(scene.start)||!validFrame(scene.end)||scene.start<previous||scene.end<=scene.start||!Array.isArray(scene.actions))throw Error('Invalid scene timing');
  previous=scene.end;total+=scene.actions.length;if(total>300)throw Error('Story action limit');
  for(const a of scene.actions){if(!a||!actions.has(a.tool)||!a.args||typeof a.args!=='object'||Array.isArray(a.args))throw Error('Unsupported story action');if(a.args.frame!==undefined&&(!validFrame(a.args.frame)||a.args.frame<scene.start||a.args.frame>scene.end))throw Error('Action outside scene');}
 }
 return plan;
}
export async function generateOnlineStory({endpoint,request,fetchImpl=fetch,signal}){
 const url=new URL(endpoint);if(url.protocol!=='https:')throw Error('HTTPS required');
 if(typeof request!=='string'||!request.trim()||request.length>5000)throw Error('Invalid story request');
 const response=await fetchImpl(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({request,format:'studio-story-v1',fps:24,tools:[...actions]}),signal});
 if(!response.ok)throw Error('Story service HTTP '+response.status);
 return validateStory(await response.json());
}
export async function executeStory(plan,executor,{confirm=async()=>false,onProgress=()=>{}}={}){
 validateStory(plan);if(!await confirm(plan))return {executed:0,cancelled:true};
 let executed=0;
 for(const scene of plan.scenes)for(const action of scene.actions){const result=await executor.execute(action.tool,action.args);executed++;onProgress({executed,tool:action.tool,result});}
 return {executed,cancelled:false};
}
