import test from 'node:test';
import assert from 'node:assert/strict';
import {ExtensionPlatform} from '../src/core/ExtensionPlatform.js';

test('registers and resolves renderer providers by priority',async()=>{
 const platform=new ExtensionPlatform({documentRef:null});
 platform.registerRenderer('addon_one','three',{render:()=> 'three'},{priority:1});
 platform.registerRenderer('addon_two','webgpu',{render:()=> 'webgpu'},{priority:10});
 assert.equal(platform.resolveActive('renderers').id,'webgpu');
 platform.setActive('renderers','three');
 assert.equal(await platform.invokeActive('renderers','render'),'three');
 assert.equal(platform.snapshot().providers.renderers.active,'three');
});
test('registers AI, asset, library and service extension points',async()=>{
 const platform=new ExtensionPlatform({documentRef:null});
 platform.registerAIProvider('addon_one','local',{generate:prompt=>'local:'+prompt});
 platform.registerAssetProvider('addon_one','hd-assets',{search:q=>[q],formats:['glb']});
 platform.registerLibrary('addon_one','library',{search:q=>[q]});
 platform.registerService('addon_one','physics',{step:()=>1});
 assert.equal(await platform.invokeActive('aiProviders','generate','hello'),'local:hello');
 assert.deepEqual(await platform.invokeActive('assetProviders','search','tree'),['tree']);
 assert.deepEqual(platform.list('libraries').map(x=>x.id),['library']);
 assert.equal(platform.snapshot().providers.services.items[0].id,'physics');
});
test('removes every contribution owned by a disabled add-on',()=>{
 const platform=new ExtensionPlatform({documentRef:null});
 platform.registerRenderer('addon_one','custom',{render(){}});
 platform.registerUI('addon_one','button','toolbar',{element:()=>({})});
 platform.setActive('renderers','custom');
 platform.removeOwner('addon_one');
 assert.equal(platform.list('renderers').length,0);
 assert.equal(platform.snapshot().ui.length,0);
 assert.equal(platform.resolveActive('renderers'),null);
});
test('rejects invalid UI contributions and provider contracts',()=>{
 const platform=new ExtensionPlatform({documentRef:null});
 assert.throws(()=>platform.registerUI('addon_one','unknown','item',{}),/Unsupported UI/);
 assert.throws(()=>platform.registerAIProvider('addon_one','bad',{}),/generate/);
 assert.throws(()=>platform.registerRenderer('addon_one','bad',{}),/render/);
});
test('delegates Python calls to the configured desktop runtime',async()=>{
 const calls=[];
 const platform=new ExtensionPlatform({documentRef:null,pythonRuntime:{run:async args=>(calls.push(args),{ok:true})}});
 assert.deepEqual(await platform.runPython('python_addon','main.py',{action:'inspect'}),{ok:true});
 assert.equal(calls[0].pluginId,'python_addon');
 await assert.rejects(platform.runPython('python_addon','../escape.py'),/relative/);
});
