import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createLecxAdapter,blenderToStudio,studioToBlender} from '../src/core/LecxAdapter.js';
const load=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
test('original Lecx identifiers and hierarchy',()=>{const a=createLecxAdapter(load('lecx_rig.json'),load('lecx_rig_full.json'));assert.equal(a.bones.size,138);assert.equal(a.bones.get('L ITEM_Holder').parent,'L Arm Wrist');assert.equal(a.bones.get('Head').parent,'Torso');assert.equal(a.controls.root,'Master');assert.equal(a.properties.Eye_Size,1);});
test('Blender matrix conversion round trips',()=>{const f=load('lecx_rig_full.json');for(const b of f.rig.bones){const m=studioToBlender(blenderToStudio(b.matrix_local));for(let i=0;i<4;i++)for(let j=0;j<4;j++)assert.ok(Math.abs(m[i][j]-b.matrix_local[i][j])<1e-8);}});
