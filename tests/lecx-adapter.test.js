import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createLecxAdapter,blenderToStudio,studioToBlender} from '../src/core/LecxAdapter.js';
const load=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
test('original Lecx identifiers and hierarchy',()=>{const a=createLecxAdapter(load('lecx_rig.json'),load('lecx_rig_full.json'));assert.equal(a.bones.size,138);assert.equal(a.bones.get('L ITEM_Holder').parent,'L Arm Wrist');assert.equal(a.bones.get('Head').parent,'Torso');assert.equal(a.controls.root,'Master');assert.equal(a.properties.Eye_Size,1);});
test('Blender matrix conversion round trips',()=>{const f=load('lecx_rig_full.json');for(const b of f.rig.bones){const m=studioToBlender(blenderToStudio(b.matrix_local));for(let i=0;i<4;i++)for(let j=0;j<4;j++)assert.ok(Math.abs(m[i][j]-b.matrix_local[i][j])<1e-8);}});

test('property edits preserve unrelated values and undo',()=>{const a=createLecxAdapter(load('lecx_rig.json'),load('lecx_rig_full.json'));const root={userData:{}};a.initialize(root);const before=root.userData.lecxProperties.Pupil_Size;const cmd=a.propertyCommand(root,'Eye_Size',2);cmd.execute();assert.equal(root.userData.lecxProperties.Eye_Size,2);assert.equal(root.userData.lecxProperties.Pupil_Size,before);cmd.undo();assert.equal(root.userData.lecxProperties.Eye_Size,a.properties.Eye_Size);assert.throws(()=>a.setProperty(root,'invented',1));});

test('accepts actual export schema versions and rejects unsupported versions',()=>{const metadata=load('lecx_rig.json'),full=load('lecx_rig_full.json');assert.equal(metadata.schema_version,2);assert.equal(full.schema_version,1);assert.doesNotThrow(()=>createLecxAdapter(metadata,full));assert.throws(()=>createLecxAdapter(metadata,{...full,schema_version:99}),/Unsupported Lecx metadata/);});
