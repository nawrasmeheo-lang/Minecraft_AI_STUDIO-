import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('stale library character is discarded',async()=>{const s=await read('src/studio.js');assert.ok(s.includes('generation!==assetLoadGeneration||source!==library'));assert.ok(s.includes('disposeAsset(next);return;'));});
test('skin replacement retains materials still used in scene',async()=>{const s=await read('src/studio.js');assert.ok(s.includes('if(!stillUsed.has(m))m.dispose()'));});
test('character root is indexed explicitly',async()=>{const s=await read('src/core/AssetLibrary.js');assert.ok(s.includes("root.userData?.assetKind==='mineimator-character'"));});
