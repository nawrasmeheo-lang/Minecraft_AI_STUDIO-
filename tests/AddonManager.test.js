import test from 'node:test';
import assert from 'node:assert/strict';
import {AddonManager,createMCStudioAPI} from '../src/core/AddonManager.js';

function fixture(){
 const tracks=new Map(),events=[];
 const api=createMCStudioAPI({
  getBones:()=>[{id:'actor/torso',name:'Torso',position:[1,2,3],rotation:[0,0,0]}],
  getTimeline:()=>({addTrack:track=>{if(tracks.has(track.id))throw Error('duplicate track');tracks.set(track.id,track);},removeTrack:id=>tracks.delete(id),read:()=>[...tracks.values()]}),
  getDirector:()=>({generate:()=>events.push('generate')})
 });
 return {manager:new AddonManager(api,{appVersion:'1.2.0',lifecycleTimeout:100}),tracks,events};
}
const plugin=(overrides={})=>({manifest:{id:'test_plugin',name:'Test Plugin',version:'1.0.0',capabilities:['storage','timeline.write'],...overrides},register:async api=>{api.storage.set('count',1);api.timeline.addTrack({id:'test-track',keys:[]});return()=>api.timeline.removeTrack('test-track');},unregister:async()=>{}});

test('validates manifests and rejects duplicate identifiers',()=>{const {manager}=fixture();manager.register(plugin());assert.throws(()=>manager.register(plugin()),/already installed/);assert.throws(()=>manager.register(plugin({id:'Bad ID'})),/Invalid add-on id/);assert.throws(()=>manager.register(plugin({version:'latest'})),/semantic version/);});
test('requires explicit grants and exposes only granted capabilities',async()=>{const {manager,tracks}=fixture();manager.register(plugin());await assert.rejects(manager.enable('test_plugin'),/Permissions required/);manager.grant('test_plugin',['storage','timeline.write']);await manager.enable('test_plugin');assert.equal(manager.get('test_plugin').state,'enabled');assert.ok(tracks.has('test-track'));await manager.disable('test_plugin');assert.equal(tracks.size,0);});
test('cleans up partial activation and reports plugin errors',async()=>{const {manager}=fixture();manager.register({manifest:{id:'broken_plugin',version:'1.0.0'},register:async()=>{throw Error('boom');},unregister(){}});await assert.rejects(manager.enable('broken_plugin'),/boom/);assert.equal(manager.get('broken_plugin').state,'error');});
test('checks dependencies and version ranges before activation',async()=>{const {manager}=fixture();const basic=id=>({manifest:{id,version:'1.0.0'},register(){},unregister(){}});manager.register(basic('base_plugin'));manager.register({...basic('child_plugin'),manifest:{id:'child_plugin',version:'1.0.0',dependencies:{base_plugin:'^1.0.0'}}});await assert.rejects(manager.enable('child_plugin'),/Dependency is not enabled/);await manager.enable('base_plugin');await manager.enable('child_plugin');assert.equal(manager.get('child_plugin').state,'enabled');});
test('namespaces storage, events and commands per add-on',async()=>{const {manager}=fixture();let pluginApi;const module={manifest:{id:'tools_plugin',version:'1.0.0',capabilities:['storage','commands.register']},register:async api=>{pluginApi=api;api.storage.set('prefs',{theme:'dark'});api.commands.register('ping',value=>({pong:value}));api.events.on('hello',value=>api.storage.set('last-event',value));api.events.emit('hello','world');return()=>{};},unregister(){}};manager.register(module);manager.grant('tools_plugin',['storage','commands.register']);await manager.enable('tools_plugin');assert.deepEqual(manager.get('tools_plugin').missingPermissions,[]);assert.deepEqual(pluginApi.storage.get('prefs'),{theme:'dark'});assert.equal(pluginApi.storage.get('last-event'),'world');assert.deepEqual(await pluginApi.commands.execute('ping',7),{pong:7});await manager.uninstall('tools_plugin');assert.equal(manager.get('tools_plugin'),null);});
test('rejects unsupported capabilities and app versions',()=>{const {manager}=fixture();assert.throws(()=>manager.register(plugin({capabilities:['filesystem.root']})),/Unknown capability/);assert.throws(()=>manager.register(plugin({minAppVersion:'9.0.0'})),/requires app version/);});
test('revoking an active permission disables the add-on before removing access',async()=>{const {manager,tracks}=fixture();manager.register(plugin());manager.grant('test_plugin',['storage','timeline.write']);await manager.enable('test_plugin');assert.ok(tracks.has('test-track'));await manager.revoke('test_plugin','timeline.write');assert.equal(manager.get('test_plugin').state,'installed');assert.equal(tracks.size,0);assert.deepEqual(manager.get('test_plugin').missingPermissions,['timeline.write']);});
test('dispose shuts down every enabled add-on even when one cleanup fails',async()=>{const {manager}=fixture();let stopped=0;for(const id of ['first_plugin','second_plugin'])manager.register({manifest:{id,version:'1.0.0'},register:()=>()=>{stopped++;if(id==='second_plugin')throw Error('cleanup failed');},unregister(){}});await manager.enable('first_plugin');await manager.enable('second_plugin');await assert.rejects(manager.dispose(),/failed to shut down/);assert.equal(stopped,2);assert.equal(manager.get('first_plugin').state,'installed');});

test('rolls back resources when activation fails after making changes',async()=>{
 const {manager,tracks}=fixture();
 manager.register({manifest:{id:'partial_plugin',version:'1.0.0',capabilities:['timeline.write']},
  register:api=>{api.timeline.addTrack({id:'partial-track',keys:[]});throw Error('activation interrupted');},
  unregister:api=>api.timeline.removeTrack('partial-track')});
 manager.grant('partial_plugin','timeline.write');
 await assert.rejects(manager.enable('partial_plugin'),/activation interrupted/);
 assert.equal(tracks.has('partial-track'),false);
});

test('persists user-granted capabilities across manager restarts',()=>{
 const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key),get length(){return values.size;},key:index=>[...values.keys()][index]??null};
 const api=createMCStudioAPI({getBones:()=>[],getTimeline:()=>({}),getDirector:()=>({})});
 const first=new AddonManager(api,{storage});first.register(plugin());first.grant('test_plugin',['storage','timeline.write']);
 const second=new AddonManager(api,{storage});second.register(plugin());
 assert.deepEqual(second.missingPermissions('test_plugin'),[]);
});
