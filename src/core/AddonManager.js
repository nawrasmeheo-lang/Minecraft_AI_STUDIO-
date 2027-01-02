const ID=/^[a-z][a-z0-9_-]{1,63}$/;
const CAPABILITIES=new Set(['bones.read','timeline.read','timeline.write','director.run','scene.read','scene.write','assets.read','assets.write','commands.register','network','storage']);
const VERSION=/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const clone=value=>value===undefined||value===null?value:JSON.parse(JSON.stringify(value));
const timeout=async(promise,ms,label)=>{let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(`${label} timed out after ${ms}ms`)),ms);})]);}finally{clearTimeout(timer);}};
function normalizeManifest(module){
 const raw=module?.manifest||module?.bl_info;const id=raw?.id;
 if(!ID.test(id||''))throw Error('Invalid add-on id');
 if(typeof module.register!=='function'||typeof module.unregister!=='function')throw Error(`Add-on ${id} must export register() and unregister()`);
 const version=Array.isArray(raw.version)?raw.version.join('.'):raw.version;
 if(!VERSION.test(version||''))throw Error(`Add-on ${id} has an invalid semantic version`);
 const capabilities=[...new Set(raw.capabilities||raw.permissions||[])];
 for(const capability of capabilities)if(!CAPABILITIES.has(capability))throw Error(`Unknown capability "${capability}" in ${id}`);
 const dependencies=raw.dependencies||{};
 if(!dependencies||typeof dependencies!=='object'||Array.isArray(dependencies))throw Error(`Invalid dependencies in ${id}`);
 return Object.freeze({id,name:String(raw.name||id),version,author:String(raw.author||'Unknown'),description:String(raw.description||''),category:String(raw.category||'General'),minAppVersion:String(raw.minAppVersion||'0.1.0'),capabilities:Object.freeze(capabilities),dependencies:Object.freeze({...dependencies}),homepage:typeof raw.homepage==='string'?raw.homepage:null,entry:String(raw.entry||'')});
}
function versionParts(value){return String(value).split('-')[0].split('.').map(Number);}
function satisfies(version,range='*'){
 if(!range||range==='*')return true;const actual=versionParts(version),wanted=versionParts(String(range).replace(/^[~^>=< ]+/,''));
 const compare=()=>{for(let i=0;i<3;i++){if((actual[i]||0)!==(wanted[i]||0))return (actual[i]||0)>(wanted[i]||0)?1:-1;}return 0;};
 if(String(range).startsWith('>='))return compare()>=0;if(String(range).startsWith('>'))return compare()>0;if(String(range).startsWith('<='))return compare()<=0;if(String(range).startsWith('<'))return compare()<0;
 if(String(range).startsWith('^'))return actual[0]===wanted[0]&&compare()>=0;if(String(range).startsWith('~'))return actual[0]===wanted[0]&&actual[1]===wanted[1]&&compare()>=0;return compare()===0;
}
class EventHub{
 constructor(){this.listeners=new Map();}
 on(name,handler,signal){if(typeof handler!=='function')throw Error('Event handler must be a function');const set=this.listeners.get(name)||new Set();set.add(handler);this.listeners.set(name,set);const off=()=>{set.delete(handler);if(!set.size)this.listeners.delete(name);};signal?.addEventListener('abort',off,{once:true});return off;}
 emit(name,payload){for(const handler of [...(this.listeners.get(name)||[])])handler(clone(payload));}
 clear(){this.listeners.clear();}
}
export class AddonManager{
 constructor(api,{appVersion='0.1.0',storage=globalThis.localStorage||null,lifecycleTimeout=5000}={}){this.api=Object.freeze({...api});this.appVersion=appVersion;this.storage=storage;this.lifecycleTimeout=lifecycleTimeout;this.items=new Map();this.grants=new Map();this.events=new EventHub();this.commands=new Map();this.memoryStorage=new Map();}
 register(module){const manifest=normalizeManifest(module);if(this.items.has(manifest.id))throw Error(`Add-on "${manifest.id}" is already installed`);if(!satisfies(this.appVersion,`>=${manifest.minAppVersion}`))throw Error(`${manifest.name} requires app version ${manifest.minAppVersion}`);this.items.set(manifest.id,{manifest,module,state:'installed',error:null,cleanup:null,controller:null,installedAt:Date.now(),enabledAt:null});this.events.emit('addon:installed',{id:manifest.id});return manifest;}
 install(module){return this.register(module);}
 list(){return [...this.items.values()].map(item=>({...item.manifest,state:item.state,active:item.state==='enabled',error:item.error,missingPermissions:this.missingPermissions(item.manifest.id),installedAt:item.installedAt,enabledAt:item.enabledAt}));}
 get(id){return this.items.has(id)?this.list().find(item=>item.id===id):null;}
 grant(id,capabilities){if(!this.items.has(id))throw Error(`Unknown add-on "${id}"`);const allowed=this.grants.get(id)||new Set();for(const cap of Array.isArray(capabilities)?capabilities:[capabilities]){if(!CAPABILITIES.has(cap))throw Error(`Unknown capability "${cap}"`);allowed.add(cap);}this.grants.set(id,allowed);this.events.emit('addon:permissions-changed',{id,capabilities:[...allowed]});}
 async revoke(id,capability){const allowed=this.grants.get(id);if(!allowed)return;const item=this.items.get(id);if(item?.state==='enabled'&&item.manifest.capabilities.includes(capability))await this.disable(id);allowed.delete(capability);if(!allowed.size)this.grants.delete(id);this.events.emit('addon:permissions-changed',{id,capabilities:[...(this.grants.get(id)||[])]});}
 missingPermissions(id){const item=this.items.get(id);if(!item)return[];const allowed=this.grants.get(id)||new Set();return item.manifest.capabilities.filter(cap=>!allowed.has(cap));}
 #dependencyErrors(item){const errors=[];for(const [id,range] of Object.entries(item.manifest.dependencies)){const dep=this.items.get(id);if(!dep)errors.push(`Missing dependency: ${id}`);else if(!satisfies(dep.manifest.version,range))errors.push(`${id} ${range} required; installed ${dep.manifest.version}`);else if(dep.state!=='enabled')errors.push(`Dependency is not enabled: ${id}`);}return errors;}
 #context(item){
  const id=item.manifest.id,allowed=new Set(this.grants.get(id)||[]),signal=item.controller.signal;const requireCapability=cap=>{if(signal.aborted)throw Error(`Add-on "${id}" is shutting down`);if(!allowed.has(cap))throw Error(`Permission denied: ${cap}`);};
  return Object.freeze({id,manifest:item.manifest,signal,
   bones:Object.freeze({list:()=>{requireCapability('bones.read');return (this.api.bones?.()||[]).map(b=>({id:b.id||b.userData?.modelId||'',name:b.name||'',position:b.position?.toArray?.()||b.position||[0,0,0],rotation:b.rotation?.toArray?.().slice(0,3)||b.rotation||[0,0,0],scale:b.scale?.toArray?.()||b.scale||[1,1,1]}));}}),
   timeline:Object.freeze({read:()=>{requireCapability('timeline.read');return this.api.timeline?.().read?.()??null;},addTrack:track=>{requireCapability('timeline.write');if(!track||typeof track.id!=='string'||!Array.isArray(track.keys))throw Error('Invalid timeline track');return this.api.timeline?.().addTrack?.(clone(track));},removeTrack:id=>{requireCapability('timeline.write');return this.api.timeline?.().removeTrack?.(id);}}),
   director:Object.freeze({generate:()=>{requireCapability('director.run');return this.api.director?.().generate?.();}}),
   events:Object.freeze({on:(name,handler)=>this.events.on(`${id}:${name}`,handler,signal),emit:(name,payload)=>this.events.emit(`${id}:${name}`,payload)}),
   commands:Object.freeze({register:(name,handler)=>{requireCapability('commands.register');if(!/^[a-z][a-z0-9_.-]{1,79}$/.test(name)||typeof handler!=='function')throw Error('Invalid command');const key=`${id}:${name}`;if(this.commands.has(key))throw Error(`Command already registered: ${name}`);this.commands.set(key,{handler,signal});const off=()=>this.commands.delete(key);signal.addEventListener('abort',off,{once:true});return off;},execute:async(name,args)=>{const entry=this.commands.get(`${id}:${name}`);if(!entry)throw Error(`Unknown command: ${name}`);if(entry.signal.aborted)throw Error('Command owner is disabled');return entry.handler(clone(args));},list:()=>[...this.commands.keys()].filter(key=>key.startsWith(`${id}:`)).map(key=>key.slice(id.length+1))}),
   storage:Object.freeze({get:key=>{requireCapability('storage');return this.#storageGet(id,key);},set:(key,value)=>{requireCapability('storage');this.#storageSet(id,key,value);},remove:key=>{requireCapability('storage');this.#storageRemove(id,key);},keys:()=>{requireCapability('storage');return this.#storageKeys(id);}})
  });
 }
 #storageKey(id,key){if(typeof key!=='string'||!key||key.length>128)throw Error('Invalid storage key');return `mcstudio.addon.${id}.${key}`;}
 #storageGet(id,key){const full=this.#storageKey(id,key);try{const raw=this.storage?.getItem(full);return raw==null?clone(this.memoryStorage.get(full)):JSON.parse(raw);}catch{return clone(this.memoryStorage.get(full));}}
 #storageSet(id,key,value){const full=this.#storageKey(id,key),safe=clone(value);this.memoryStorage.set(full,safe);try{this.storage?.setItem(full,JSON.stringify(safe));}catch{}}
 #storageRemove(id,key){const full=this.#storageKey(id,key);this.memoryStorage.delete(full);try{this.storage?.removeItem(full);}catch{}}
 #storageKeys(id){const prefix=`mcstudio.addon.${id}.`,keys=new Set([...this.memoryStorage.keys()].filter(key=>key.startsWith(prefix)).map(key=>key.slice(prefix.length)));try{for(let i=0;i<(this.storage?.length||0);i++){const key=this.storage.key(i);if(key?.startsWith(prefix))keys.add(key.slice(prefix.length));}}catch{}return [...keys];}
 async enable(id){const item=this.items.get(id);if(!item)throw Error(`Unknown add-on "${id}"`);if(item.state==='enabled')return;if(item.state==='enabling'||item.state==='disabling')throw Error(`Add-on "${id}" is busy`);const missing=this.missingPermissions(id);if(missing.length)throw Error(`Permissions required: ${missing.join(', ')}`);const dependencies=this.#dependencyErrors(item);if(dependencies.length)throw Error(dependencies.join('; '));item.state='enabling';item.error=null;item.controller=new AbortController();this.events.emit('addon:state',{id,state:item.state});try{const cleanup=await timeout(Promise.resolve(item.module.register(this.#context(item))),this.lifecycleTimeout,`${item.manifest.name} activation`);if(cleanup!==undefined&&typeof cleanup!=='function')throw Error('register() must return a cleanup function or undefined');item.cleanup=cleanup||null;item.state='enabled';item.enabledAt=Date.now();this.events.emit('addon:enabled',{id});}catch(error){item.controller.abort();item.cleanup=null;item.state='error';item.error=error?.message||String(error);this.events.emit('addon:error',{id,error:item.error});throw error;}}
 async disable(id){const item=this.items.get(id);if(!item||item.state==='installed')return;if(item.state==='disabling')return;item.state='disabling';this.events.emit('addon:state',{id,state:item.state});let failure=null;const context=this.#context(item);try{await timeout(Promise.resolve(item.cleanup?.()),this.lifecycleTimeout,`${item.manifest.name} cleanup`);}catch(error){failure=error;}try{await timeout(Promise.resolve(item.module.unregister(context)),this.lifecycleTimeout,`${item.manifest.name} shutdown`);}catch(error){failure=failure||error;}item.controller?.abort();for(const key of [...this.commands.keys()])if(key.startsWith(`${id}:`))this.commands.delete(key);item.cleanup=null;item.controller=null;item.state=failure?'error':'installed';item.error=failure?.message||null;this.events.emit(failure?'addon:error':'addon:disabled',{id,error:item.error});if(failure)throw failure;}
 async uninstall(id){const item=this.items.get(id);if(!item)return false;if(item.state==='enabled'||item.state==='error')await this.disable(id);this.items.delete(id);this.grants.delete(id);for(const key of this.#storageKeys(id))this.#storageRemove(id,key);this.events.emit('addon:uninstalled',{id});return true;}
 async dispose(){const failures=[];for(const id of [...this.items.keys()].reverse()){const item=this.items.get(id);if(item.state==='enabled'||item.state==='error')try{await this.disable(id);}catch(error){failures.push(error);}}this.events.clear();if(failures.length)throw new AggregateError(failures,'One or more add-ons failed to shut down');}
}
export function createMCStudioAPI({getBones,getTimeline,getDirector}){return Object.freeze({bones:()=>getBones?.()||[],timeline:()=>getTimeline?.()||null,director:()=>getDirector?.()||null});}
