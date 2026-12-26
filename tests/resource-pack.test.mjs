import {test} from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {AssetLibrary} from '../src/core/AssetLibrary.js';

async function archive(entries){const zip=new JSZip();for(const [path,value] of Object.entries(entries))zip.file(path,value);return zip.generateAsync({type:'uint8array'});}
const basePath='assets/minecraft/models/character/hero.mimodel';
test('opens two resource packs and indexes Mine-imator models and motions',async()=>{
 const base=await archive({[basePath]:'{"name":"hero","parts":[]}'});
 const extra=await archive({'assets/minecraft/models/character/villager.mimodel':'{"name":"villager","parts":[]}','assets/minecraft/models/character/walk.miframes':'{}','assets/minecraft/textures/entity/steve.png':'x','assets/minecraft/blockstates/oak_door.json':'{}'});
 const lib=await AssetLibrary.open(base,{additionalFiles:[extra]});
 try{
  assert.deepEqual(lib.list('character'),[basePath,'assets/minecraft/models/character/villager.mimodel']);
  assert.deepEqual(lib.list('motion'),['assets/minecraft/models/character/walk.miframes']);
  assert.equal(lib.list('texture').length,1);
  assert.equal(lib.list('blockstate').length,1);
  assert.equal(lib.inventory().archives,2);
 }finally{lib.dispose();}
});
test('deduplicates identical paths and keeps the primary archive on conflicts',async()=>{
 const path='assets/minecraft/models/character/hero.mimodel';
 const base=await archive({[path]:'{"name":"primary","parts":[]}'});
 const extra=await archive({[path]:'{"name":"secondary","parts":[]}','assets/minecraft/models/character/other.mimodel':'{"name":"other","parts":[]}'});
 const lib=await AssetLibrary.open(base,{additionalFiles:[extra]});
 try{
  assert.equal((await lib.json(path)).name,'primary');
  assert.equal(lib.inventory().conflicts.length,1);
  assert.equal(lib.list('character').length,2);
 }finally{lib.dispose();}
});
test('rejects unsafe archive paths',async()=>{
 const zip=new JSZip();zip.file('../escape.txt','bad');
 const data=await zip.generateAsync({type:'uint8array'});
 await assert.rejects(()=>AssetLibrary.open(data),/Unsafe archive path/);
});
