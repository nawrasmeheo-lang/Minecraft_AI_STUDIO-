// Canonical project coordinates: Three.js world/local units; rotations: radians internally.
// Frames are zero-based integers. Persistent IDs are independent of display names.
const copy=value=>structuredClone(value);
export class SceneObjectRegistry {
 constructor(){this.objects=new Map();}
 register(id,object){if(typeof id!=='string'||!id.trim()||this.objects.has(id))throw Error('Invalid or duplicate object ID');this.objects.set(id,object);return object;}
 get(id){const object=this.objects.get(id);if(!object)throw Error('Unknown object: '+id);return object;}
 remove(id){const object=this.get(id);this.objects.delete(id);return object;}
}
export class ProjectStore extends EventTarget {
 constructor(){super();this.registry=new SceneObjectRegistry();this.frame=0;this.fps=24;this.revision=0;this.selection=new Set();}
 changed(){this.revision++;this.dispatchEvent(new Event('change'));}
 select(ids){for(const id of ids)this.registry.get(id);this.selection=new Set(ids);this.changed();}
 setFrame(frame){if(!Number.isInteger(frame)||frame<0||frame>36000)throw Error('Invalid frame');this.frame=frame;this.changed();}
}
export class CommandBus {
 constructor(context,{limit=100}={}){if(!Number.isInteger(limit)||limit<1)throw Error('Invalid history limit');this.context=context;this.limit=limit;this.past=[];this.future=[];this.queue=Promise.resolve();}
 enqueue(fn){const next=this.queue.then(fn);this.queue=next.catch(()=>{});return next;}
 execute(command){return this.enqueue(async()=>{if(!command||typeof command.execute!=='function'||typeof command.undo!=='function')throw Error('Invalid command');await command.validate?.(this.context);let result;try{result=await command.execute(this.context);}catch(error){try{await command.undo(this.context);}catch(rollback){throw new AggregateError([error,rollback],'Command and rollback failed');}throw error;}this.past.push(command);if(this.past.length>this.limit)this.past.shift();this.future.length=0;this.context.changed?.();return result;});}
 undo(){return this.enqueue(async()=>{const command=this.past.at(-1);if(!command)return false;await command.undo(this.context);this.past.pop();this.future.push(command);this.context.changed?.();return true;});}
 redo(){return this.enqueue(async()=>{const command=this.future.at(-1);if(!command)return false;try{await command.execute(this.context);}catch(error){try{await command.undo(this.context);}catch(rollback){throw new AggregateError([error,rollback],'Redo and rollback failed');}throw error;}this.future.pop();this.past.push(command);this.context.changed?.();return true;});}
}
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
export class SetTransformCommand {
 constructor(id,{position,rotation,scale}={}){this.type='set-transform';this.id=id;this.value=copy({position,rotation,scale});}
 validate(ctx){ctx.registry.get(this.id);for(const [key,value] of Object.entries(this.value))if(value!==undefined&&!vec(value))throw Error('Invalid '+key);}
 capture(o){return {position:o.position.toArray(),rotation:o.rotation.toArray().slice(0,3),scale:o.scale.toArray()};}
 apply(o,value){for(const key of ['position','rotation','scale'])if(value[key])o[key].fromArray(value[key]);o.updateMatrixWorld?.(true);}
 execute(ctx){const o=ctx.registry.get(this.id);this.before??=this.capture(o);this.apply(o,this.value);}
 undo(ctx){if(this.before)this.apply(ctx.registry.get(this.id),this.before);}
 serialize(){return {type:this.type,id:this.id,value:copy(this.value)};}
 static deserialize(data){if(data.type!=='set-transform')throw Error('Invalid command type');return new SetTransformCommand(data.id,data.value);}
}
// Adapter bridge: capture only declared affected nodes, including their animation keys.
// Async commands are serialized by the bus. Failed operations restore their prior state.
export function snapshotCommand(type,nodes,operation){
 const unique=[...new Set(nodes.filter(Boolean))];let before,after,result;
 const capture=()=>unique.map(o=>({o,position:o.position.toArray(),rotation:o.rotation.toArray().slice(0,3),scale:o.scale.toArray(),keys:copy(o.userData.aiKeys??null)}));
 const restore=state=>{if(!state)return;for(const s of state){s.o.position.fromArray(s.position);s.o.rotation.set(...s.rotation);s.o.scale.fromArray(s.scale);if(s.keys===null)delete s.o.userData.aiKeys;else s.o.userData.aiKeys=copy(s.keys);s.o.updateMatrixWorld?.(true);}};
 return {type,execute:async()=>{if(after){restore(after);return result;}before=capture();result=await operation();after=capture();return result;},undo:async()=>restore(before)};
}

// Reversible scene insertion adapter. Only objects created by this operation
// are removed; unrelated scene changes are never replaced by a full snapshot.
export function sceneInsertionCommand(type,root,registry,operation){
 let additions=null,result;
 const remove=()=>{if(!additions)return;for(const {node,entries} of additions){node.removeFromParent();for(const [key,value] of entries)if(registry.get(key)===value)registry.delete(key);}};
 return {type,execute:async()=>{if(additions){for(const {node,entries} of additions){root.add(node);for(const [key,value] of entries)registry.set(key,value);}return result;}
 const before=new Set(root.children),oldKeys=new Set(registry.keys());try{result=await operation();additions=root.children.filter(node=>!before.has(node)).map(node=>({node,entries:[...registry].filter(([key,value])=>!oldKeys.has(key)&&value===node)}));return result;}catch(error){for(const node of [...root.children])if(!before.has(node))node.removeFromParent();for(const key of [...registry.keys()])if(!oldKeys.has(key))registry.delete(key);throw error;}},undo:remove};
}
