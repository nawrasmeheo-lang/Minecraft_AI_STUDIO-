import * as THREE from 'three';

function validateBoot(result){
 if(!result||typeof result!=='object'||Array.isArray(result))throw Error('Python add-on register action must return a JSON object');
 const ui=Array.isArray(result.ui)?result.ui:[];
 if(ui.length>32)throw Error('Python add-on may register at most 32 UI buttons');
 for(const item of ui)if(!item||typeof item.id!=='string'||typeof item.label!=='string'||typeof item.action!=='string')throw Error('Invalid Python UI contribution');
 return {...result,ui};
}

export function createPythonAddon({manifest,entry='main.py'}={}){
 if(!manifest||typeof manifest.id!=='string'||!manifest.id)throw Error('A Python add-on manifest is required');
 if(typeof entry!=='string'||!entry.endsWith('.py'))throw Error('Python entry must be a .py file');
 return {
  manifest,
  async register(api){
   const disposers=[];
   const invoke=async(action,payload={})=>api.python.run(entry,{action,...payload});
   const apply=async result=>{
    for(const operation of Array.isArray(result?.scene)?result.scene:[]){
     if(operation.op==='remove'){api.scene.remove(String(operation.id));continue;}
     if(operation.op==='add_box'){
      const size=Array.isArray(operation.size)?operation.size:[1,1,1];
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),new THREE.MeshStandardMaterial({color:operation.color??0x4b9cff}));
      mesh.name=String(operation.name||'Python Add-on Object');
      if(Array.isArray(operation.position)&&operation.position.length===3)mesh.position.fromArray(operation.position);
      api.scene.add(mesh);
     }else throw Error('Unsupported Python scene operation: '+String(operation.op));
    }
    return result?.value??result;
   };
   const boot=validateBoot(await invoke('register',{appVersion:api.manifest.minAppVersion}));
   for(const item of boot.ui){
    const button=document.createElement('button');
    button.type='button';button.textContent=item.label;button.title=item.description||item.label;
    disposers.push(api.platform.addUI('button',item.id,{element:button,onClick:async()=>{
     button.disabled=true;
     try{const result=await invoke(item.action,item.args||{});await apply(result);}
     catch(error){button.title='Python add-on error: '+(error?.message||String(error));}
     finally{button.disabled=false;}
    }}));
   }
   if(boot.aiProvider===true){
    disposers.push(api.platform.registerAIProvider('python-'+manifest.id,{generate:async input=>apply(await invoke('generate',{prompt:input.prompt,rig:input.rig,fps:input.fps}))}));
   }
   if(boot.assetProvider===true){
    disposers.push(api.platform.registerAssetProvider('python-'+manifest.id,{search:async query=>{const result=await invoke('search_assets',{query});return Array.isArray(result?.items)?result.items:[];}}));
   }
   for(const service of Array.isArray(boot.services)?boot.services:[]){
    if(!service||typeof service.id!=='string'||!Array.isArray(service.methods))throw Error('Invalid Python service declaration');
    const methods={};
    for(const method of service.methods){
     if(typeof method!=='string'||!/^[a-z][a-z0-9_]{0,39}$/.test(method))throw Error('Invalid Python service method');
     methods[method]=(...args)=>invoke('service',{service:service.id,method,args});
    }
    disposers.push(api.platform.registerService('python-'+service.id,methods));
   }
   return async()=>{
    for(const dispose of disposers.reverse())dispose?.();
    await invoke('unregister');
   };
  },
  async unregister(){}
 };
}
