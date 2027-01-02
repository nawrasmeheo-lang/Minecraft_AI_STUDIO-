import test from 'node:test';
import assert from 'node:assert/strict';
import {createPythonAddon} from '../src/core/PythonAddonAdapter.js';

test('loads declarative Python UI and bridges actions into the scene API',async()=>{
 const calls=[],buttons=[],scene=[];
 const module=createPythonAddon({manifest:{id:'python_bridge',name:'Python Bridge',version:'1.0.0',capabilities:['python.run','ui.modify','scene.write','ai.provider','assets.provider']}});
 const api={
  manifest:module.manifest,
  python:{run:async(entry,input)=>{calls.push({entry,input});if(input.action==='register')return{ui:[{id:'make_cube',label:'Make cube',action:'add_cube'}],aiProvider:true,assetProvider:true};if(input.action==='add_cube')return{scene:[{op:'add_box',name:'Python Cube',position:[0,1,0]}]};if(input.action==='generate')return{fps:24,durationFrames:24,bones:[]};if(input.action==='search_assets')return{items:[{id:'a'}]};return{ok:true};}},
  scene:{add:object=>scene.push(object),remove:id=>scene.filter(item=>item.uuid!==id)},
  platform:{addUI:(type,id,definition)=>{buttons.push(definition);return()=>{};},registerAIProvider:(id,provider)=>{api.ai=provider;return()=>{};},registerAssetProvider:(id,provider)=>{api.assets=provider;return()=>{};},registerService:()=>()=>{}}
 };
 const original=globalThis.document;
 globalThis.document={createElement:()=>({type:'',textContent:'',title:'',disabled:false})};
 try{
  const cleanup=await module.register(api);
  assert.equal(buttons.length,1);
  await buttons[0].onClick();
  assert.equal(scene.length,1);
  assert.equal(scene[0].name,'Python Cube');
  assert.equal((await api.ai.generate({prompt:'walk',rig:[],fps:24})).durationFrames,24);
  assert.deepEqual(await api.assets.search('cube'),[{id:'a'}]);
  await cleanup();
  assert.equal(calls.at(-1).input.action,'unregister');
 }finally{globalThis.document=original;}
});
test('rejects malformed Python extension registration data',async()=>{
 const module=createPythonAddon({manifest:{id:'python_bad',version:'1.0.0'}});
 const original=globalThis.document;globalThis.document={createElement:()=>({})};
 try{
  await assert.rejects(module.register({manifest:module.manifest,python:{run:async()=>({ui:[{id:'bad'}]})},platform:{}}),/Invalid Python UI/);
 }finally{globalThis.document=original;}
});
