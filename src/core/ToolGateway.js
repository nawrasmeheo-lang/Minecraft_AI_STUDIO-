// Canonical coordinates: Three.js/Minecraft +Y up, character forward -Z,
// right +X. Blender Z-up is converted by the Lecx adapter. API angles are degrees.
export const toolDefinitions=[
 {name:'get_timeline_state',mode:'read',fields:[]},
 {name:'get_project_capabilities',mode:'read',fields:[]},
 {name:'get_scene_summary',mode:'read',fields:[]},
 {name:'inspect_object',mode:'read',fields:['id']},
 {name:'find_object',mode:'read',fields:['query']},
 {name:'get_world_position',mode:'read',fields:['id']},
 {name:'get_character_direction',mode:'read',fields:['id']},
 {name:'create_world_block',mode:'write',fields:['position','size','color']},
 {name:'create_camera',mode:'write',fields:['position','target','fov']},
 {name:'move_camera',mode:'write',fields:['id','position','target','frame']},
 {name:'set_current_frame',mode:'write',fields:['frame']},
 {name:'set_transform',mode:'write',fields:['id','position','rotationDegrees','scale']},
 {name:'model_create',mode:'write',fields:['name','size','color']},
 {name:'model_edit',mode:'write',fields:['id','operation','face','distance']}
];
export function createGateway({store,bus,setFrame,getFrame,capabilities=()=>[],worldTools={},modelTools={}}){
 const vector=(v,n)=>{if(!Array.isArray(v)||v.length!==3||v.some(x=>!Number.isFinite(x)))throw Error('Invalid '+n);return v;};
 const object=id=>{const o=store.registry.objects.get(id);if(!o)throw Error('Unknown object');return o;};
 return async function execute(call){
  if(!call||typeof call!=='object'||!toolDefinitions.some(t=>t.name===call.name))throw Error('Unsupported tool');
  const spec=toolDefinitions.find(t=>t.name===call.name),a=call.arguments??{};
  if(!a||typeof a!=='object'||Array.isArray(a))throw Error('Invalid arguments');
  if(Object.keys(a).some(k=>!spec.fields.includes(k)))throw Error('Unknown argument');
  switch(call.name){
   case 'create_world_block':return worldTools.create_block(a);
   case 'create_camera':return worldTools.create_camera(a);
   case 'move_camera':return worldTools.move_camera(a);
   case 'model_create':if(!modelTools.model_create)throw Error('Modeling tools unavailable');return modelTools.model_create(a);
   case 'model_edit':if(!modelTools.model_edit)throw Error('Modeling tools unavailable');return modelTools.model_edit(a);
   case 'get_project_capabilities':return {tools:toolDefinitions.map(t=>t.name),capabilities:capabilities()};
   case 'get_timeline_state':return {frame:getFrame(),fps:store.fps};
   case 'get_scene_summary':return {count:store.registry.objects.size,objects:[...store.registry.objects.values()].slice(0,50).map(o=>({id:o.uuid,name:o.name}))};
   case 'find_object':{if(typeof a.query!=='string'||!a.query.trim())throw Error('Invalid query');const q=a.query.toLowerCase();return [...store.registry.objects.values()].filter(o=>o.name.toLowerCase().includes(q)).slice(0,30).map(o=>({id:o.uuid,name:o.name}));}
   case 'get_world_position':{const o=object(a.id);o.updateWorldMatrix(true,false);const p=o.position.clone();o.getWorldPosition(p);return {id:o.uuid,position:p.toArray()};}
   case 'get_character_direction':{const o=object(a.id);o.updateWorldMatrix(true,false);const q=o.quaternion.clone();o.getWorldQuaternion(q);return {id:o.uuid,localForward:[0,0,-1],direction:o.position.clone().set(0,0,-1).applyQuaternion(q).toArray(),units:'world'};}
   case 'inspect_object':{const o=object(a.id);return {id:o.uuid,name:o.name,position:o.position.toArray(),rotationDegrees:o.rotation.toArray().slice(0,3).map(x=>x*180/Math.PI),scale:o.scale.toArray()};}
   case 'set_current_frame':if(!Number.isInteger(a.frame)||a.frame<0||a.frame>100000)throw Error('Invalid frame');setFrame(a.frame);return {frame:getFrame()};
   case 'set_transform':{const o=object(a.id);let before;const p=a.position?vector(a.position,'position'):null,r=a.rotationDegrees?vector(a.rotationDegrees,'rotation'):null,s=a.scale?vector(a.scale,'scale'):null;if(!p&&!r&&!s)throw Error('Empty transform');await bus.execute({type:'set-transform',execute(){before={p:o.position.clone(),q:o.quaternion.clone(),s:o.scale.clone()};if(p)o.position.fromArray(p);if(r)o.rotation.set(...r.map(x=>x*Math.PI/180));if(s)o.scale.fromArray(s);},undo(){if(before){o.position.copy(before.p);o.quaternion.copy(before.q);o.scale.copy(before.s);}}});return {id:o.uuid};}
  }
 };
}
