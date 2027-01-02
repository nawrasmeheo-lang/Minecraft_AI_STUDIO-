import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {AddonPackageManager} from '../src/core/AddonPackageManager.js';

async function makePackage({manifest, files={'main.py':'print("{}")'}}={}) {
 const zip=new JSZip();
 zip.file('manifest.json',JSON.stringify(manifest||{id:'python_pack',name:'Python Pack',version:'1.0.0',capabilities:['python.run'],entry:'main.py'}));
 for(const [path,value] of Object.entries(files))zip.file(path,value);
 const blob=await zip.generateAsync({type:'nodebuffer'});
 return {size:blob.length,arrayBuffer:async()=>blob.buffer.slice(blob.byteOffset,blob.byteOffset+blob.byteLength)};
}
test('inspects and installs a validated Python ZIP package',async()=>{
 const calls=[],installed=[];
 const manager=new AddonPackageManager({invoke:async(name,args)=>calls.push({name,args}),addonManager:{get:()=>null,install:module=>installed.push(module),uninstall:async()=>{}}});
 const manifest=await manager.install(await makePackage());
 assert.equal(manifest.id,'python_pack');
 assert.equal(installed.length,1);
 assert.equal(installed[0].manifest.entry,'main.py');
 assert.equal(calls[0].name,'install_python_addon');
 assert.equal(calls[0].args.files['main.py'],'print("{}")');
});
test('rejects traversal paths and invalid Python entry declarations',async()=>{
 const manager=new AddonPackageManager({invoke:async()=>{},addonManager:{get:()=>null,install(){}}});
 await assert.rejects(manager.inspect(await makePackage({files:{'../escape.py':'pass'}})),/Unsafe archive path/);
 await assert.rejects(manager.inspect(await makePackage({manifest:{id:'python_pack',name:'Pack',version:'1.0.0',capabilities:['python.run'],entry:'../escape.py'}})),/safe relative/);
});
test('removes persisted files if registration fails',async()=>{
 const calls=[];
 const manager=new AddonPackageManager({invoke:async name=>calls.push(name),addonManager:{get:()=>null,install(){throw new Error('bad module')}}});
 await assert.rejects(manager.install(await makePackage()),/bad module/);
 assert.deepEqual(calls,['install_python_addon','remove_python_addon']);
});

test('restores persisted Python add-ons from the desktop package store',async()=>{
 const installed=[];
 const manifest={id:'python_saved',name:'Saved Python Tool',version:'1.0.0',capabilities:['python.run']};
 const manager=new AddonPackageManager({invoke:async name=>{assert.equal(name,'list_python_addons');return [manifest];},addonManager:{get:()=>null,install:module=>installed.push(module),uninstall:async()=>{}}});
 assert.deepEqual(await manager.restore(),['python_saved']);
 assert.equal(manager.owns('python_saved'),true);
 assert.equal(installed[0].manifest.id,'python_saved');
});

test('rejects original traversal names preserved by ZIP loaders',async()=>{
 const zip=new JSZip();
 zip.file('manifest.json',JSON.stringify({id:'python_path',name:'Path Test',version:'1.0.0',capabilities:['python.run'],entry:'main.py'}));
 zip.file('../outside.py','pass');
 zip.file('main.py','print("{}")');
 const blob=await zip.generateAsync({type:'nodebuffer'});
 const manager=new AddonPackageManager({invoke:async()=>{},addonManager:{get:()=>null,install(){}}});
 await assert.rejects(manager.inspect({size:blob.length,arrayBuffer:async()=>blob.buffer.slice(blob.byteOffset,blob.byteOffset+blob.byteLength)}),/Unsafe archive path/);
});
