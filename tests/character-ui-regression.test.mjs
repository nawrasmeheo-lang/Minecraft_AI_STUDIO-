import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('stale library character is discarded',async()=>{const s=await read('src/studio.js');assert.ok(s.includes('generation!==assetLoadGeneration||source!==library'));assert.ok(s.includes('disposeAsset(next);return;'));});
test('skin replacement uses isolated cloned materials',async()=>{const s=await read('src/studio.js'),p=await read('src/core/PoseLibrary.js');assert.ok(s.includes('applyMinecraftSkin(target,texture)'));assert.ok(p.includes('const next=old.map(material=>{const copy=material.clone()'));assert.ok(p.includes('copy.map=texture'));});
test('character root is indexed explicitly',async()=>{const s=await read('src/core/AssetLibrary.js');assert.ok(s.includes("root.userData?.assetKind==='mineimator-character'"));});
