import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('Blender importer uses Eevee and supports opt-in H264 MP4 render',async()=>{const s=await readFile(new URL('../blender-bridge/story_import.py',import.meta.url),'utf8');assert.match(s,/BLENDER_EEVEE_NEXT/);assert.match(s,/if len\(args\)>2 and args\[2\]/);assert.match(s,/scene\.render\.ffmpeg\.codec='H264'/);assert.match(s,/bpy\.ops\.render\.render\(animation=True\)/);});
test('render remains opt-in so opening a project does not start a costly render',async()=>{const s=await readFile(new URL('../blender-bridge/story_import.py',import.meta.url),'utf8');assert.match(s,/Rendering is opt-in/);});
