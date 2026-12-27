import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('studio bundles original addon and importer registers it',async()=>{
 const studio=await read('src/studio.js'), director=await read('src/core/StoryDirector.js'), importer=await read('blender-bridge/story_import.py');
 assert.match(studio,/lecx_addon\.py\?raw/);
 assert.match(director,/blender_addons\/lecx_addon\.py/);
 assert.match(importer,/load_bundled_lecx\(z\)/);
 assert.match(importer,/module\.register\(\)/);
});
test('original pose helpers are used and take precedence',async()=>{
 const importer=await read('blender-bridge/story_import.py');
 for(const fn of ['capture_bone_transform','apply_bone_transform','insert_bone_keyframes'])assert.ok(importer.includes('addon.'+fn));
 assert.match(importer,/commonpath/);
 assert.match(importer,/if not rig_config\[actor\['id'\]\]\.get\('pose_cues'\)/);
});
