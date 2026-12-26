import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import JSZip from 'jszip';

const archivePath=new URL('../../26.4.zip',import.meta.url);
test('inspect real Mine-imator model and motion schemas from 26.4.zip',async()=>{
 const zip=await JSZip.loadAsync(await fs.readFile(archivePath));
 const models=Object.values(zip.files).filter(f=>!f.dir&&f.name.endsWith('.mimodel'));
 const motions=Object.values(zip.files).filter(f=>!f.dir&&f.name.endsWith('.miframes'));
 assert.ok(models.length>0,'archive must contain Mine-imator models');
 assert.ok(motions.length>0,'archive must contain Mine-imator motion files');
 const read=async f=>JSON.parse(await f.async('string'));
 const model=await read(models[0]),motion=await read(motions[0]);
 const partKeys=new Set(),shapeTypes=new Set(),motionKeys=new Set();
 let parts=0,shapes=0;
 const walk=p=>{parts++;for(const k of Object.keys(p))partKeys.add(k);for(const s of p.shapes||[]){shapes++;shapeTypes.add(s.type||'unknown');}for(const c of p.parts||p.children||[])walk(c);};
 for(const p of model.parts||[])walk(p);
 for(const k of Object.keys(motion||{}))motionKeys.add(k);
 const sampleMotion=motions.find(f=>f.name.includes('loops/')&&f.name.endsWith('.miframes'));
 const sample=sampleMotion?await read(sampleMotion):motion;
 console.log('MINEIMATOR_SCHEMA',JSON.stringify({models:models.length,motions:motions.length,modelFile:models[0].name,modelKeys:Object.keys(model),parts,partKeys:[...partKeys],shapes,shapeTypes:[...shapeTypes],motionFile:motions[0].name,motionKeys:[...motionKeys],loopFile:sampleMotion?.name,loopKeys:Object.keys(sample||{}),loopPreview:JSON.stringify(sample).slice(0,1600)}));
 assert.ok(Array.isArray(model.parts),'model.parts must be an array');
 assert.ok(parts>0,'model must have articulated parts');
 assert.ok(Object.keys(motion||{}).length>0,'motion data must have a recognizable structure');
});
