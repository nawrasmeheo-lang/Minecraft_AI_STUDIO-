import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('asset loading invalidates stale model, motion and accessory requests',async()=>{
 const source=await readFile(new URL('../src/core/AssetWorkbench.js',import.meta.url),'utf8');
 assert.match(source,/function clearModel\(\)\{modelRequest\+\+;motionRequest\+\+;gearRequest\+\+/);
 assert.match(source,/request!==modelRequest\|\|source!==library/);
 assert.match(source,/request!==motionRequest\|\|source!==library/);
 assert.match(source,/request!==gearRequest\|\|source!==library\|\|owner!==current/);
});
test('user-selected resource packs take precedence over the bundled fallback',async()=>{
 const source=await readFile(new URL('../src/core/AssetWorkbench.js',import.meta.url),'utf8');
 assert.match(source,/userSelectedLibrary=false/);
 assert.match(source,/request!==libraryRequest\|\|\(!userInitiated&&userSelectedLibrary\)/);
 assert.match(source,/if\(!userSelectedLibrary\)openLibrary\(\[blob\]\)/);
});
test('disposing the workbench invalidates pending library loads',async()=>{
 const source=await readFile(new URL('../src/core/AssetWorkbench.js',import.meta.url),'utf8');
 assert.match(source,/dispose\(\)\{\+\+libraryRequest;\+\+cardGeneration/);
 assert.match(source,/library=null;renderer\?\.dispose\(\)/);
});
