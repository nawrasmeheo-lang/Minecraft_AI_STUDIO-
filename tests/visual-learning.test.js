import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectRenderedScene,validateVisionReport} from '../src/core/VisualSceneInspector.js';
import {createMotionLearningStore,motionFeedbackHash} from '../src/core/MotionLearning.js';

test('visual inspector sends the actual rendered image to Gemini and validates visual findings',async()=>{
 let request;
 const fetchImpl=async(url,options)=>{request={url,options};return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({summary:'الشخصية ظاهرة',score:82,issues:[{severity:'medium',category:'camera',description:'الشخصية بعيدة',suggestion:'قرّب الكاميرا'}],visibleActors:['hero'],cameraAssessment:'واضحة',confidence:.9})}]}}]})};};
 const report=await inspectRenderedScene({imageDataUrl:'data:image/jpeg;base64,QUJD',sceneSummary:'frame 12',apiKey:'test-key',fetchImpl});
 assert.equal(report.score,82);
 assert.equal(report.issues[0].category,'camera');
 assert.equal(request.options.headers['x-goog-api-key'],'test-key');
 const body=JSON.parse(request.options.body);
 assert.equal(body.contents[0].parts[1].inlineData.data,'QUJD');
 assert.equal(body.contents[0].parts[1].inlineData.mimeType,'image/jpeg');
});

test('visual inspector rejects missing image and malformed model reports',async()=>{
 await assert.rejects(()=>inspectRenderedScene({imageDataUrl:'',apiKey:'x'}),/rendered image/);
 assert.throws(()=>validateVisionReport({summary:'x',score:101,issues:[],visibleActors:[],cameraAssessment:'x',confidence:1}));
});

test('motion feedback persists bounded ratings and returns a learned preference profile',()=>{
 const data=new Map();
 const storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};
 const store=createMotionLearningStore(storage);
 const motion={fps:24,durationFrames:24,bones:[{id:'root',keys:[{frame:0,position:[0,0,0],rotation:[0,0,0]}]}]};
 const hash=motionFeedbackHash(motion);
 assert.equal(hash,motionFeedbackHash(structuredClone(motion)));
 store.record({rating:'good',motionHash:hash,score:100,issues:[],action:'walk'});
 store.record({rating:'bad',motionHash:hash,score:20,issues:['angular jump'],action:'run'});
 const restored=createMotionLearningStore(storage).profile();
 assert.equal(restored.samples,2);
 assert.equal(restored.counts.good,1);
 assert.equal(restored.counts.bad,1);
 assert.equal(restored.commonIssues[0].issue,'angular jump');
 assert.ok(restored.confidence>0);
});

test('visual findings are retained and exposed to the next generation profile',()=>{
 const data=new Map();
 const storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};
 const store=createMotionLearningStore(storage);
 store.recordVision({score:42,issues:[{category:'floating',severity:'high',description:'The feet visibly float'}]},'motion-a');
 const profile=createMotionLearningStore(storage).profile();
 assert.equal(profile.visualSamples,1);
 assert.equal(profile.commonVisualIssues[0].category,'floating');
});
