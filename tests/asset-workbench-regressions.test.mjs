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

test('catalog dropdown changes keep the matching card selected',async()=>{
 const source=await readFile(new URL('../src/core/AssetWorkbench.js',import.meta.url),'utf8');
 assert.match(source,/motions\.addEventListener\('change',renderCards\)/);
 assert.match(source,/button\.setAttribute\('aria-pressed',String\(\(catalogKind==='character'\?models\.value:catalogKind==='motion'\?motions\.value:''\)===option\.value\)\)/);
});
test('texture previews are bounded and ignore stale catalog generations',async()=>{
 const source=await readFile(new URL('../src/core/AssetWorkbench.js',import.meta.url),'utf8');
 assert.match(source,/canvas\.width=88;canvas\.height=88/);
 assert.match(source,/generation===cardGeneration&&source===library/);
});
test('the workbench shows its model preview and library diagnostics',async()=>{
 const css=await readFile(new URL('../src/styles.css',import.meta.url),'utf8');
 assert.match(css,/\.asset-workbench \.asset-preview\{display:block!important/);
 assert.match(css,/\.asset-workbench pre\{display:block!important/);
});
test('texture application disposes replaced materials only when no scene mesh still uses them',async()=>{
 const source=await readFile(new URL('../src/studio.js',import.meta.url),'utf8');
 assert.match(source,/const retainedMaterials=new Set\(\),retainedMaps=new Set\(\)/);
 assert.match(source,/if\(!retainedMaterials\.has\(old\)\)old\.dispose\(\)/);
 assert.match(source,/if\(previousTexture&&!retainedMaps\.has\(previousTexture\)\)previousTexture\.dispose\(\)/);
});
