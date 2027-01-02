const ID=/^[a-z][a-z0-9_-]{1,63}$/;
const TYPES=new Set(['button','panel','menu','tab','inspector']);
const REGISTRIES=['renderers','aiProviders','assetProviders','libraries','services'];
const clean=value=>JSON.parse(JSON.stringify(value));
function validateId(id){if(!ID.test(id||''))throw Error('Invalid extension identifier');return id;}
function elementFrom(value){if(value instanceof HTMLElement)return value;if(typeof value==='function'){const node=value();if(node instanceof HTMLElement)return node;}throw Error('UI contribution must provide an HTMLElement or a factory returning one');}
export class ExtensionPlatform{
 constructor({documentRef=globalThis.document,pythonRuntime=null,appVersion='0.1.0'}={}){this.document=documentRef;this.pythonRuntime=pythonRuntime;this.appVersion=appVersion;this.registries=Object.fromEntries(REGISTRIES.map(name=>[name,new Map()]));this.ui=new Map();this.events=new Map();this.active=new Map();this.revision=0;}
 #put(registry,owner,id,value,{priority=0,replace=false}={}){validateId(owner);validateId(id);if(!value||typeof value!=='object'&&typeof value!=='function')throw Error('Extension contribution must be an object');const entries=this.registries[registry];if(!entries)throw Error('Unknown extension registry');const key=owner+':'+id;if(entries.has(key))throw Error('Contribution already registered: '+key);if(replace){for(const [other,item] of entries)if(item.id===id&&item.priority<=priority)entries.delete(other);}const record={owner,id,value,priority:Number(priority)||0,registeredAt:Date.now()};entries.set(key,record);this.revision++;this.emit('provider:registered',{registry,id,owner});return()=>{entries.delete(key);this.revision++;this.emit('provider:removed',{registry,id,owner});};}
 #list(registry){return [...this.registries[registry].values()].sort((a,b)=>b.priority-a.priority||a.registeredAt-b.registeredAt).map(item=>({owner:item.owner,id:item.id,priority:item.priority,value:item.value}));}
 registerRenderer(owner,id,provider,options){if(typeof provider?.render!=='function'&&!provider?.isRenderer)throw Error('Renderer provider must expose render() or isRenderer');return this.#put('renderers',owner,id,provider,options);}
 registerAIProvider(owner,id,provider,options){if(typeof provider?.generate!=='function')throw Error('AI provider must expose generate()');return this.#put('aiProviders',owner,id,provider,options);}
 registerAssetProvider(owner,id,provider,options){if(typeof provider?.search!=='function'&&!Array.isArray(provider?.formats))throw Error('Asset provider must expose search() or formats');return this.#put('assetProviders',owner,id,provider,options);}
 registerLibrary(owner,id,library,options){if(typeof library?.search!=='function'&&typeof library?.get!=='function')throw Error('Library must expose search() or get()');return this.#put('libraries',owner,id,library,options);}
 registerService(owner,id,service,options){return this.#put('services',owner,id,service,options);}
 list(registry){if(!REGISTRIES.includes(registry))throw Error('Unknown registry');return this.#list(registry).map(({owner,id,priority})=>({owner,id,priority}));}
 resolve(registry,id){if(!REGISTRIES.includes(registry))throw Error('Unknown registry');return this.#list(registry).find(item=>item.id===id)||null;}
 setActive(registry,id){if(!REGISTRIES.includes(registry))throw Error('Unknown registry');if(id!==null&&!this.resolve(registry,id))throw Error('Provider not found: '+id);this.active.set(registry,id);this.revision++;this.emit('provider:changed',{registry,id});return id;}
 resolveActive(registry){if(!REGISTRIES.includes(registry))throw Error('Unknown registry');const selected=this.active.get(registry);return selected?this.resolve(registry,selected):this.#list(registry)[0]||null;}
 async invoke(registry,id,method,...args){const entry=this.resolve(registry,id);if(!entry)throw Error('Extension provider not found: '+id);const fn=entry.value?.[method];if(typeof fn!=='function')throw Error('Provider method unavailable: '+method);return fn.apply(entry.value,args);}
 async invokeActive(registry,method,...args){const entry=this.resolveActive(registry);if(!entry)throw Error('No active provider registered for '+registry);const fn=entry.value?.[method];if(typeof fn!=='function')throw Error('Active provider does not implement '+method);return fn.apply(entry.value,args);}
 registerUI(owner,type,id,definition){validateId(owner);validateId(id);if(!TYPES.has(type))throw Error('Unsupported UI contribution type: '+type);if(!definition||typeof definition!=='object')throw Error('Invalid UI contribution');const key=owner+':'+type+':'+id;if(this.ui.has(key))throw Error('UI contribution already registered: '+key);this.ui.set(key,{owner,type,id,definition});this.revision++;this.emit('ui:changed',{owner,type,id});return()=>{this.ui.delete(key);this.revision++;this.emit('ui:changed',{owner,type,id});};}
 mountUI(targets={}){const mounted=[];for(const item of this.ui.values()){const target=targets[item.type]||targets.default;if(!target)continue;const host=typeof target==='string'?this.document?.querySelector(target):target;if(!host)continue;const node=elementFrom(item.definition.element||item.definition.render);node.dataset.extensionOwner=item.owner;node.dataset.extensionId=item.id;if(item.type==='button')node.type=node.type||'button';if(item.type==='button')node.addEventListener('click',()=>item.definition.onClick?.());host.append(node);mounted.push(()=>node.remove());}return()=>mounted.forEach(dispose=>dispose());}
 on(name,handler){const handlers=this.events.get(name)||new Set();handlers.add(handler);this.events.set(name,handlers);return()=>{handlers.delete(handler);if(!handlers.size)this.events.delete(name);};}
 emit(name,payload){for(const handler of [...(this.events.get(name)||[])])handler(payload);}
 async runPython(owner,entry,input={}){validateId(owner);if(!this.pythonRuntime?.run)throw Error('Python runtime is not available in this build');if(typeof entry!=='string'||!entry.endsWith('.py')||entry.includes('..')||entry.startsWith('/')||entry.includes('\\\\'))throw Error('Python entry must be a relative .py file inside the add-on folder');return this.pythonRuntime.run({pluginId:owner,entry,input:clean(input)});}
 isProviderActivated(registry,id){return this.providerRuntime?.get(registry)?.provider===this.resolve(registry,id)?.value;}\n async deactivateProvider(registry){
  const current=this.active.get(registry);const runtime=this.providerRuntime?.get(registry);let failure=null;
  if(runtime){this.providerRuntime.delete(registry);try{await runtime.cleanup?.();}catch(error){failure=error;}try{await runtime.provider?.deactivate?.(runtime.context);}catch(error){failure=failure?new AggregateError([failure,error],'Provider shutdown failed'):error;}}
  this.active.delete(registry);this.revision++;this.emit('provider:changed',{registry,id:null,previous:current||null});if(failure)throw failure;return current||null;
 }
 async activateProvider(registry,id,context={}){
  if(!REGISTRIES.includes(registry))throw Error('Unknown registry');
  if(id===null||id===''){await this.deactivateProvider(registry);return null;}
  const entry=this.resolve(registry,id);if(!entry)throw Error('Provider not found: '+id);
  if(this.active.get(registry)===id&&this.providerRuntime?.has(registry))return id;
  await this.deactivateProvider(registry);
  const runtimeContext=Object.freeze({...context,providerId:id,owner:entry.owner});
  try{
   await entry.value?.activate?.(runtimeContext);
   const cleanup=await entry.value?.mount?.(runtimeContext);
   if(cleanup!==undefined&&typeof cleanup!=='function')throw Error('Provider mount() must return a cleanup function or nothing');
   if(!this.providerRuntime)this.providerRuntime=new Map();
   this.providerRuntime.set(registry,{provider:entry.value,context:runtimeContext,cleanup});
   this.active.set(registry,id);this.revision++;this.emit('provider:changed',{registry,id});return id;
  }catch(error){try{await entry.value?.deactivate?.(runtimeContext);}catch{}this.active.delete(registry);throw error;}
 }
 snapshot(){return {appVersion:this.appVersion,revision:this.revision,providers:Object.fromEntries(REGISTRIES.map(name=>[name,{active:this.resolveActive(name)?.id||null,items:this.#list(name).map(item=>({owner:item.owner,id:item.id,priority:item.priority}))}])),ui:[...this.ui.values()].map(item=>({owner:item.owner,type:item.type,id:item.id}))};}
 removeOwner(owner){for(const registry of REGISTRIES){const active=this.resolveActive(registry);if(active?.owner===owner){const runtime=this.providerRuntime?.get(registry);this.providerRuntime?.delete(registry);try{Promise.resolve(runtime?.cleanup?.()).catch(error=>console.warn('Extension provider cleanup failed',error));}catch(error){console.warn('Extension provider cleanup failed',error);}try{Promise.resolve(runtime?.provider?.deactivate?.(runtime.context)).catch(error=>console.warn('Extension provider deactivation failed',error));}catch(error){console.warn('Extension provider deactivation failed',error);}this.active.delete(registry);}for(const [key,item] of this.registries[registry])if(item.owner===owner)this.registries[registry].delete(key);}for(const [key,item] of this.ui)if(item.owner===owner)this.ui.delete(key);for(const [registry,id] of this.active)if(this.resolve(registry,id)===null)this.active.delete(registry);this.revision++;this.emit('owner:removed',{owner});}
}
export function createExtensionPlatform(options){return new ExtensionPlatform(options);}
