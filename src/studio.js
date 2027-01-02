import {installPanelResize} from './core/PanelResize.js';
import {moveKeyCommand,bindKeyDrag,editDirectKeys,replaceKeysCommand,pasteDirectKeys,poseKeyCommand,sampleDirectField,upsertDirectKey,replaceTrackKeysCommand,pasteTrackKeys,reverseTrackKeys,setTrackKeyInterpolation} from './core/TimelineEdit.js';
import {renderSceneOutliner} from './core/SceneOutliner.js';
import {createAIModelTools} from './core/AIModelTools.js';
import {mountSimpleModeler} from './core/SimpleModeler.js';
import {createWorldCameraTools} from './core/WorldCameraTools.js';
import {createGateway} from './core/ToolGateway.js';
import {validatedChain,ikCommand,createMotionFootRuntime} from './core/AnimationKernel.js';
import {mountGraphEditor} from './core/GraphEditor.js';
import lecMeta from '../lecx_rig.json?raw';
import lecFull from '../lecx_rig_full.json?raw';
import {createLecxAdapter} from './core/LecxAdapter.js';
import {attachmentCommand,verifiedRig} from './core/AnimationKernel.js';
import {installEditor} from './core/EditorExtras.js';
import {ProjectStore,CommandBus,snapshotCommand,SetTransformCommand,sceneInsertionCommand} from './core/StudioState.js';
import {observeActor,solveCCD} from './core/CharacterControlTools.js';
import {SceneToolExecutor,runGeminiTools,runGeminiToolFallback} from './core/SceneToolExecutor.js';
import {inspectMotion} from './core/MotionVision.js';
import {inspectRenderedScene} from './core/VisualSceneInspector.js';
import {createMotionLearningStore,motionFeedbackHash} from './core/MotionLearning.js';
import {createMotionLibrary} from './core/MotionLibrary.js';
import {validateProjectEnvelope} from './core/ProjectFormat.js';
import {playbackFrame,playbackFrameInRange,adjacentKeyFrame} from './core/PlaybackClock.js';
import {blendPoseLayers,createAnimationTransition,createAnimationEventTrack,transitionWeight} from './core/AnimationMixer.js';
import {buildMotion,parseLocalMotionPlan,createFollowCameraTrack} from './core/MotionCreator.js';
import {compileOfflineMinute,offlineMinuteCommand} from './core/OfflineMinutePlanner.js';
import {generateLocalMotion,shouldUseLocalAnimation,localDirection} from './core/LocalDirector.js';
import {createTokenLedger,routeModels} from './core/AnimationAIRouter.js';
import {mountAssetWorkbench} from './core/AssetWorkbench.js';
import {applyMineImatorMotion} from './core/MineImatorMotion.js';
import * as THREE from 'three';
import {mountWorkspace} from './core/Workspace.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {importWorld} from './core/WorldImporter.js';
import {collectVoxelBlocks,encodeSchematic,decodeSchematic} from './core/MinecraftSchematic.js';
import {sculptVoxelTerrain,scatterVoxelDetails} from './core/WorldSculptor.js';
import {applyVoxelBuildTool,sampleVoxelBlock,createVoxelWorldEditCommand} from './core/VoxelBuildTools.js';
import {requestAIWorldPlan,requestAIWorldEdit} from './core/AIWorldCreator.js';
import {invoke} from '@tauri-apps/api/core';
import {parseMimodel,disposeModel} from './core/MimodelParser.js';
import {AIDirector,applyPose} from './core/AIDirector.js';
import {AddonManager,createMCStudioAPI} from './core/AddonManager.js';
import {ExtensionPlatform} from './core/ExtensionPlatform.js';
import {AddonPackageManager} from './core/AddonPackageManager.js';
import {mountExtensionAssetBrowser} from './core/ExtensionAssetBrowser.js';
import * as breathing from '../addons/idle_breathing.js';
import * as powerDemo from '../addons/studio_power_demo.js';
import {AssetLibrary,character,block,rigIndex,disposeAsset,terrain,actorRoots} from './core/AssetLibrary.js';
import {captureRigPose,resolveRigPose,applyRigPose,isMinecraftSkinSize,applyMinecraftSkin} from './core/PoseLibrary.js';
const $=s=>document.querySelector(s), status=(s,v)=>{const el=$(s);if(el)el.textContent=String(v);};
// Blender-style workspaces: one focused toolset at a time, with the same live scene underneath.
const studioRoot=$('.studio');
const workspaceTabs=[...document.querySelectorAll('[data-workspace-tab]')];
function activateWorkspace(name){
 if(!studioRoot||!workspaceTabs.some(tab=>tab.dataset.workspaceTab===name))return;
 studioRoot.dataset.workspace=name;
 for(const tab of workspaceTabs)tab.setAttribute('aria-pressed',String(tab.dataset.workspaceTab===name));
 status('#viewport-status','مساحة العمل: '+({scene:'المشهد',world:'العالم والبناء',characters:'الشخصيات والأصول',animation:'التحريك',camera:'الكاميرا',assistant:'مساعد الذكاء الاصطناعي'}[name]||name));
 window.dispatchEvent(new Event('resize'));
}
for(const tab of workspaceTabs)tab.addEventListener('click',()=>activateWorkspace(tab.dataset.workspaceTab));
activateWorkspace('scene');
const motionLearning=createMotionLearningStore();
window.addEventListener('error',event=>status('#ai-status','تعذر تشغيل الاستوديو: '+(event.error?.message||event.message||'خطأ غير معروف')));
window.addEventListener('unhandledrejection',event=>status('#ai-status','تعذر تنفيذ العملية: '+String(event.reason?.message||event.reason||'خطأ غير معروف')));
const scene=new THREE.Scene();scene.background=new THREE.Color(0x202830);
const camera=new THREE.PerspectiveCamera(50,1,.1,1000);camera.position.set(3,2,4);camera.lookAt(0,0,0);
const grid=new THREE.GridHelper(20,20);scene.add(grid);
const hemiLight=new THREE.HemisphereLight(0xffffff,0x46566a,1.5);scene.add(hemiLight);
const keyLight=new THREE.DirectionalLight(0xffffff,2);keyLight.position.set(4,8,6);scene.add(keyLight);
const sunVisual=new THREE.Mesh(new THREE.SphereGeometry(.85,12,8),new THREE.MeshBasicMaterial({color:0xffe1a1}));sunVisual.name='Cinematic Sun';sunVisual.visible=false;scene.add(sunVisual);
scene.fog=new THREE.Fog(0x202830,45,180);

window.__studioModelCamera=camera;let renderer,controls,viewportCamera=camera;const setViewportCamera=next=>{viewportCamera=next;window.__studioModelCamera=next;const w=Math.max(1,$('#app').clientWidth),h=Math.max(1,$('#app').clientHeight);if(next.isOrthographicCamera){const span=next.userData.viewHeight||10;next.left=-span*w/h/2;next.right=span*w/h/2;next.top=span/2;next.bottom=-span/2;}else next.aspect=w/h;next.updateProjectionMatrix();window.draw?.();};try{renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'low-power'});renderer.setPixelRatio(1);renderer.shadowMap.enabled=false;$('#app').prepend(renderer.domElement);controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=false;controls.addEventListener('change',()=>window.draw());const resize=()=>{const w=Math.max(1,$('#app').clientWidth),h=Math.max(1,$('#app').clientHeight);renderer.setSize(w,h,false);setViewportCamera(viewportCamera);};const observer=new ResizeObserver(resize);observer.observe($('#app'));resize();window.addEventListener('pagehide',()=>{observer.disconnect();grid.geometry.dispose();[].concat(grid.material).forEach(m=>m.dispose());controls.dispose();renderer.dispose();},{once:true});renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();status('#viewport-status','فُقد اتصال الرسوميات. أعد فتح التطبيق إذا لم تعد المعاينة.');});const perf=document.createElement('output');perf.setAttribute('aria-label','أداء العرض');Object.assign(perf.style,{position:'absolute',insetInlineStart:'8px',top:'8px',zIndex:'5',pointerEvents:'none',padding:'4px 8px',background:'#000b',color:'#fff',borderRadius:'4px',font:'12px monospace'});$('#app').append(perf);let pending=0,lastPerf=0;const samples=[];window.draw=()=>{if(pending)return;pending=requestAnimationFrame(now=>{pending=0;const start=performance.now();const customRenderer=window.__mcStudioExtensions?.activeRenderer();try{if(customRenderer?.render)customRenderer.render({scene,camera:viewportCamera,renderer,canvas:renderer.domElement,container:document.querySelector('#app'),THREE});else renderer.render(scene,viewportCamera);}catch(error){console.error('Extension renderer failed; using built-in renderer',error);renderer.render(scene,viewportCamera);}const elapsed=performance.now()-start;samples.push(elapsed);if(samples.length>60)samples.shift();if(now-lastPerf<250)return;lastPerf=now;const info=renderer.info.render,avg=samples.reduce((a,b)=>a+b,0)/samples.length;perf.textContent='المثلثات: '+info.triangles.toLocaleString('ar')+' | استدعاءات الرسم: '+info.calls.toLocaleString('ar')+' | زمن العرض CPU: '+avg.toFixed(1)+' ms | الذاكرة الهندسية: '+renderer.info.memory.geometries;});};renderer.domElement.addEventListener('webglcontextrestored',()=>{status('#viewport-status','تمت استعادة الرسوميات');window.draw();});}catch(e){status('#viewport-status','تعذر تشغيل المعاينة ثلاثية الأبعاد: '+String(e));window.draw=()=>{};}
const workbenchHost=document.createElement('div');workbenchHost.setAttribute('aria-label','مكتبة الشخصيات والحركات');workbenchHost.className='workbench-host';document.querySelector('.assets-panel').append(workbenchHost);let assetWorkbench=null;assetWorkbench=mountAssetWorkbench(workbenchHost,{onAdd:(model,assetMotion)=>{const actorId=crypto.randomUUID();model.userData.actorId=actorId;model.traverse(o=>{if(o.userData.modelId&&!o.userData.modelId.startsWith(actorId+'/'))o.userData.modelId=actorId+'/'+o.userData.modelId;});root.add(model);if(assetMotion){model.userData.localAssetMotion=assetMotion;model.userData.localAssetMotionName=assetMotion.name||'Imported motion';}refreshEditor();selectSceneObject(model);if(assetMotion){setFrame(0);status('#viewport-status','أُضيفت الشخصية والحركة المحلية إلى المشهد دون استهلاك توكنز.');}},onTexture:(texture,path)=>{if(!selectedObject){texture.dispose();throw Error('اختر مجسماً أو شخصية أولاً');}const meshes=[];if(selectedObject.isMesh)meshes.push(selectedObject);else selectedObject.traverse?.(o=>{if(o.isMesh)meshes.push(o);});if(!meshes.length){texture.dispose();throw Error('العنصر المحدد لا يحتوي على أسطح قابلة لتطبيق الخامة');}const replacements=[],previousMaterials=new Set();try{for(const mesh of meshes){const oldMaterials=Array.isArray(mesh.material)?mesh.material:[mesh.material];for(const old of oldMaterials)previousMaterials.add(old);const next=oldMaterials.map(old=>{const copy=old.clone();copy.map=texture;copy.transparent=true;copy.alphaTest=Math.max(copy.alphaTest||0,.1);copy.needsUpdate=true;return copy;});replacements.push({mesh,old:mesh.material,next:Array.isArray(mesh.material)?next:next[0]});}for(const item of replacements)item.mesh.material=item.next;const retainedMaterials=new Set(),retainedMaps=new Set();scene.traverse(o=>{for(const material of [].concat(o.material||[])){retainedMaterials.add(material);if(material.map)retainedMaps.add(material.map);}});for(const old of previousMaterials)if(!retainedMaterials.has(old))old.dispose();const previousTexture=selectedObject.userData.catalogTextureMap;if(previousTexture&&!retainedMaps.has(previousTexture))previousTexture.dispose();}catch(error){for(const item of replacements)for(const m of [].concat(item.next||[]))m?.dispose();texture.dispose();throw error;}selectedObject.userData.catalogTexture=path;selectedObject.userData.catalogTextureMap=texture;window.draw();status('#viewport-status','طُبقت الخامة على '+meshes.length+' سطحاً مع الحفاظ على خصائص المواد الأخرى.');}});
let root=new THREE.Group(),motion=null,playing=false,frame=0,raf=0,controller=null,scanId=null,folder='',loaded=false,storyEnvironmentPreview=[],generatedEnvironment=null;scene.add(root);
const dropSurface=$('#app');
const assetDropType='application/x-minecraft-asset';
dropSurface.addEventListener('dragover',event=>{if(!Array.from(event.dataTransfer?.types||[]).includes(assetDropType))return;event.preventDefault();event.dataTransfer.dropEffect='copy';});
dropSurface.addEventListener('drop',async event=>{const path=event.dataTransfer?.getData(assetDropType);if(!path)return;event.preventDefault();try{if(!renderer||!assetWorkbench)throw Error('المعاينة أو المكتبة غير جاهزة');const kind=event.dataTransfer.getData('application/x-minecraft-kind');const rect=renderer.domElement.getBoundingClientRect();if(!rect.width||!rect.height)throw Error('نافذة العرض غير جاهزة');const pointer=new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);const ray=new THREE.Raycaster();ray.setFromCamera(pointer,viewportCamera);if(kind==='texture'){const hit=ray.intersectObjects(root.children,true).find(item=>item.object.isMesh);if(hit)selectSceneObject(hit.object);await assetWorkbench.applyTexture(path);status('#viewport-status','طُبقت الخامة على السطح المحدد.');}else{const point=new THREE.Vector3();if(!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0),point))throw Error('لا يمكن تحديد موضع الإسقاط');await assetWorkbench.addAsset(path,point.toArray());status('#viewport-status','أُضيف الأصل إلى المشهد في موضع الإسقاط.');}window.draw();}catch(e){status('#viewport-status','تعذر تطبيق الأصل: '+e.message);}});

const projectStore=new ProjectStore();projectStore.changed=()=>{projectStore.revision++;projectStore.dispatchEvent(new Event('change'));window.draw();};const commandBus=new CommandBus(projectStore);
function applyFacePreview(actorId,keys,at){
 if(!keys?.length)return;let a=keys[0],b=keys[keys.length-1];for(let i=1;i<keys.length;i++)if(keys[i].frame>=at){a=keys[i-1];b=keys[i];break;}
 const t=Math.max(0,Math.min(1,(at-a.frame)/(b.frame-a.frame||1)));
 const aliases={blink:['blink'],smile:['smile'],mouthOpen:['mouthopen','mouth_open','jawopen','jaw_open'],browRaise:['browraise','brow_raise']};
 const actor=storyPreview.find(o=>o.userData.modelId===actorId);if(!actor)return;
 actor.traverse(o=>{if(!o.morphTargetDictionary||!o.morphTargetInfluences)return;for(const [semantic,names] of Object.entries(aliases)){const value=(a.controls[semantic]??0)+((b.controls[semantic]??0)-(a.controls[semantic]??0))*t;for(const [name,index] of Object.entries(o.morphTargetDictionary))if(names.includes(name.toLowerCase()))o.morphTargetInfluences[index]=value;}});
}
function timelineDuration(){let end=motion?.durationFrames??600;root.traverse(o=>{for(const k of o.userData.aiKeys||[])end=Math.max(end,k.frame);});return Math.min(36000,end);}
function evaluateDirectTrack(o,at){const keys=o.userData.aiKeys||[];const position=sampleDirectField(keys,'position',at),rotation=sampleDirectField(keys,'rotation',at);if(position)o.position.fromArray(position);if(rotation)o.rotation.set(...rotation.map(n=>n*Math.PI/180));}
const animationEventTracks=new WeakMap();
function sampleLayerField(keys,field,at,fallback){
 const valid=(keys||[]).filter(k=>Number.isSafeInteger(k.frame)&&Array.isArray(k[field])&&k[field].length===3&&k[field].every(Number.isFinite)).sort((a,b)=>a.frame-b.frame);
 if(!valid.length)return fallback;
 if(at<=valid[0].frame)return [...valid[0][field]];
 if(at>=valid[valid.length-1].frame)return [...valid[valid.length-1][field]];
 const index=valid.findIndex(k=>k.frame>=at),a=valid[index-1],b=valid[index],t=(at-a.frame)/(b.frame-a.frame);
 return a[field].map((v,i)=>{const end=b[field][i];if(field!=='rotation')return v+(end-v)*t;const d=((end-v+180)%360+360)%360-180;return v+d*t;});
}
function applyLayeredAnimation(object,at){
 const layers=object.userData.animationLayers;if(!Array.isArray(layers)||!layers.length)return;
 const id=object.uuid,rest=object.userData.animationRestPose;if(!rest)return;
 const evaluated=layers.map(layer=>{
  const source=layer.pose?.[id]||layer.pose||{},keys=layer.keys||[],pose={...source};
  for(const field of ['position','rotation','scale']){const sampled=sampleLayerField(keys,field,at,source[field]);if(sampled)pose[field]=sampled;}
  if(pose.rotation&&!pose.quaternion){const e=new THREE.Euler(...pose.rotation.map(v=>v*Math.PI/180),'XYZ');pose.quaternion=new THREE.Quaternion().setFromEuler(e).toArray();delete pose.rotation;}
  let weight=layer.weight;
  if(layer.transition){const t=transitionWeight(Math.max(0,at-layer.transition.start),layer.transition.duration,layer.transition.easing);weight=layer.transition.from+(layer.transition.to-layer.transition.from)*t;}
  return {...layer,weight,pose:{[id]:pose}};
 });
 const pose=blendPoseLayers(evaluated,{[id]:rest})[id];object.position.fromArray(pose.position);object.scale.fromArray(pose.scale);object.quaternion.fromArray(pose.quaternion);
 const events=animationEventTracks.get(object);if(events)for(const event of events.advance(at)){object.dispatchEvent({type:'animation-event',detail:structuredClone(event)});window.dispatchEvent(new CustomEvent('mcstudio-animation-event',{detail:{objectId:id,...structuredClone(event)}}));}
}
let footRuntime=null,footMotion=null;const setFrame=f=>{if(!Number.isFinite(f))throw Error('Invalid frame');frame=Math.max(0,Math.min(timelineDuration(),Math.floor(f)));projectStore.frame=frame;$('#frame').value=frame;$('#frame').max=timelineDuration();const ruler=$('.timeline-ruler-scale'),playhead=$('.timeline-playhead');if(ruler){ruler.setAttribute('aria-valuenow',String(frame));if(playhead)playhead.style.left=(frame/Math.max(1,timelineDuration())*100)+'%';}root.traverse(o=>{if(o.userData.localAssetMotion)applyMineImatorMotion(o,o.userData.localAssetMotion,frame);});if(motion){const map=new Map();root.traverse(o=>{map.set(o.uuid,o);if(o.userData.modelId)map.set(o.userData.modelId,o);});for(const t of motion.bones||[]){const o=map.get(t.id);if(o)applyPose(o,t,frame);}if(motion.camera?.keys?.length)applyPose(viewportCamera,motion.camera,frame);for(const face of motion.faces||[])applyFacePreview(face.id,face.keys,frame);}root.traverse(o=>{evaluateDirectTrack(o,frame);applyLayeredAnimation(o,frame);projectStore.applyLecxFace?.(o,frame);});const activeEnvironment=storyEnvironmentPreview.find(env=>frame>=env.start&&frame<env.end);for(const env of storyEnvironmentPreview)env.group.visible=env===activeEnvironment;const environment=activeEnvironment||generatedEnvironment;if(environment){const sky={day:0x87b6e8,sunset:0xd67c4a,night:0x101a35}[environment.timeOfDay]??0x87b6e8;const weather={clear:1,rain:.72,snow:.82,fog:.58,storm:.35}[environment.weather]??1;scene.background.set(sky);keyLight.intensity=2*weather;}else{scene.background.set(0x202830);keyLight.intensity=2;}root.updateMatrixWorld(true);if(playing&&motion?.gait?.length){try{if(footMotion!==motion){footRuntime=createMotionFootRuntime(root,motion.gait);footMotion=motion;}footRuntime.update(frame);}catch(error){footRuntime?.reset();footRuntime=null;footMotion=null;playing=false;status('#viewport-status','خطأ تثبيت القدم: '+error.message);}}else{footRuntime?.reset();footRuntime=null;footMotion=null;}root.traverse(o=>{if(o.userData.lecxRig===true){const report=lecAdapter.evaluateDrivers(o);o.userData.lecxDriverReport=report;}});window.draw();};
window.__mcStudioAnimation=Object.freeze({
 blendPoseLayers,createTransition:createAnimationTransition,createEventTrack:createAnimationEventTrack,transitionWeight,
 setLayers(object,layers){
  if(!object?.isObject3D||!Array.isArray(layers))throw Error('حدد عنصراً وثبت طبقات حركة صالحة');
  const rest={position:object.position.toArray(),scale:object.scale.toArray(),quaternion:object.quaternion.toArray()};
  const normalized=layers.map(layer=>({...layer,weight:layer.weight??1,pose:layer.pose??{}}));
  blendPoseLayers(normalized.map(layer=>({...layer,pose:{[object.uuid]:layer.pose?.[object.uuid]||layer.pose}})),{[object.uuid]:rest});
  object.userData.animationRestPose=rest;object.userData.animationLayers=normalized;setFrame(frame);return normalized.length;
 },
 setLayerWeight(object,id,weight,{duration=0,easing='smooth'}={}){
  if(!object?.isObject3D||!Number.isFinite(weight)||weight<0||weight>1||!Number.isFinite(duration)||duration<0)throw Error('إعداد وزن الطبقة غير صالح');
  const layer=object.userData.animationLayers?.find(item=>item.id===id);if(!layer)throw Error('طبقة الحركة غير موجودة');
  const current=layer.transition?layer.transition.from+(layer.transition.to-layer.transition.from)*transitionWeight(Math.max(0,frame-layer.transition.start),layer.transition.duration,layer.transition.easing):layer.weight;
  layer.transition={from:current,to:weight,start:frame,duration,easing};setFrame(frame);return true;
 },
 setEvents(object,events){if(!object?.isObject3D)throw Error('عنصر الحركة غير صالح');const track=createAnimationEventTrack(events);track.seek(frame);animationEventTracks.set(object,track);return events.length;},
 clear(object){if(!object?.isObject3D)return false;const rest=object.userData.animationRestPose;if(rest){object.position.fromArray(rest.position);object.scale.fromArray(rest.scale);object.quaternion.fromArray(rest.quaternion);}delete object.userData.animationRestPose;delete object.userData.animationLayers;animationEventTracks.delete(object);setFrame(frame);return true;}
});
const outlinerTools=document.createElement('div');outlinerTools.className='outliner-tools';const outlinerSearch=document.createElement('input');outlinerSearch.type='search';outlinerSearch.placeholder='بحث في عناصر المشهد…';outlinerSearch.setAttribute('aria-label','بحث في عناصر المشهد');const expandOutliner=document.createElement('button');expandOutliner.type='button';expandOutliner.textContent='توسيع الكل';const collapseOutliner=document.createElement('button');collapseOutliner.type='button';collapseOutliner.textContent='طي الكل';outlinerTools.append(outlinerSearch,expandOutliner,collapseOutliner);const outlinerCount=document.createElement('output');outlinerCount.className='outliner-result-count';outlinerCount.setAttribute('aria-live','polite');outlinerTools.append(outlinerCount);$('#scene-tree').before(outlinerTools);let outlinerExpandMode='root';function tree(){renderSceneOutliner($('#scene-tree'),root,{selected:selectedObject,select:selectSceneObject,draw:()=>window.draw()});const query=outlinerSearch.value.trim().toLocaleLowerCase();const items=[...$('#scene-tree').querySelectorAll('li')];items.forEach(item=>{item.hidden=Boolean(query)&&!item.textContent.toLocaleLowerCase().includes(query);});const details=[...$('#scene-tree').querySelectorAll('details')];details.forEach((item,index)=>{if(query)item.open=true;else if(outlinerExpandMode==='all')item.open=true;else if(outlinerExpandMode==='none')item.open=false;else if(index===0)item.open=true;});if(selectedObject){let ancestor=selectedObject;while(ancestor){const entry=details.find(item=>item.dataset.id===ancestor.uuid);if(entry)entry.open=true;ancestor=ancestor.parent;}}outlinerCount.textContent=query?(items.filter(item=>!item.hidden).length+' نتيجة'):(items.length+' عنصر');}outlinerSearch.addEventListener('input',tree);expandOutliner.onclick=()=>{outlinerExpandMode='all';tree();};collapseOutliner.onclick=()=>{outlinerExpandMode='none';tree();};
let playbackIn=0,playbackOut=null,playbackMode='loop';const playbackBounds=()=>({start:Math.min(playbackIn,timelineDuration()),end:Math.max(Math.min(playbackIn,timelineDuration()),Math.min(playbackOut??timelineDuration(),timelineDuration()))});const timelineSelection=new Map();let timelineClipboard=[],motionTimelineClipboard=[];function tracks(){const el=$('#timeline-tracks');el.replaceChildren();const duration=timelineDuration();const rows=new Map();const add=(id,keys,source)=>{if(!keys?.length)return;const entry=rows.get(id)||{id,keys:new Map(),sources:new Set()};entry.sources.add(source);for(const key of keys){const previous=entry.keys.get(key.frame)||{};entry.keys.set(key.frame,{...previous,...key});}rows.set(id,entry);};for(const t of motion?.bones||[])add(t.id,t.keys,'motion');add('Camera',motion?.camera?.keys,'motion');root.traverse(o=>add(o.userData.modelId||o.uuid,o.userData.aiKeys,'direct'));const ruler=document.createElement('div');ruler.className='timeline-ruler';const rulerLabel=document.createElement('span');rulerLabel.textContent='المسار / الإطار';const rulerScale=document.createElement('div');rulerScale.className='timeline-ruler-scale';for(let i=0;i<=4;i++){const tick=document.createElement('span');tick.textContent=String(Math.round(duration*i/4));tick.style.left=(i*25)+'%';rulerScale.append(tick);}rulerScale.setAttribute('role','slider');rulerScale.setAttribute('tabindex','0');rulerScale.setAttribute('aria-label','مؤشر خط الزمن');rulerScale.setAttribute('aria-valuemin','0');rulerScale.setAttribute('aria-valuemax',String(duration));rulerScale.setAttribute('aria-valuenow',String(frame));rulerScale.title='اسحب المؤشر للتنقل بين الإطارات';const scrub=event=>{const rect=rulerScale.getBoundingClientRect();if(rect.width)setFrame(Math.round(Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width))*duration));};rulerScale.addEventListener('pointerdown',event=>{rulerScale.setPointerCapture(event.pointerId);scrub(event);});rulerScale.addEventListener('pointermove',event=>{if(event.buttons&1)scrub(event);});rulerScale.addEventListener('keydown',event=>{if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();setFrame(frame+(event.key==='ArrowRight'?1:-1));}else if(event.key==='Home'){event.preventDefault();setFrame(0);}else if(event.key==='End'){event.preventDefault();setFrame(duration);}});const playhead=document.createElement('i');playhead.className='timeline-playhead';playhead.style.left=(frame/Math.max(1,duration)*100)+'%';rulerScale.append(playhead);ruler.append(rulerLabel,rulerScale);el.append(ruler);for(const entry of rows.values()){const row=document.createElement('div');row.className='track';const label=document.createElement('span');label.textContent=entry.id+' ('+[...entry.sources].join('+')+')';const keys=document.createElement('div');keys.className='keys';keys.style.setProperty('--playhead',(frame/Math.max(1,duration)*100)+'%');for(const k of [...entry.keys.values()].sort((a,b)=>a.frame-b.frame)){const mark=document.createElement('span');mark.className='key';mark.title='Frame '+k.frame;mark.style.left=(k.frame/Math.max(1,duration)*100)+'%';mark.setAttribute('role','button');mark.setAttribute('tabindex','0');mark.setAttribute('aria-label','الإطار '+k.frame);mark.onclick=e=>{if(e.shiftKey||e.ctrlKey||e.metaKey){const set=timelineSelection.get(entry.id)||new Set();set.has(k.frame)?set.delete(k.frame):set.add(k.frame);timelineSelection.set(entry.id,set);}else{timelineSelection.clear();timelineSelection.set(entry.id,new Set([k.frame]));}setFrame(k.frame);tracks();};if(timelineSelection.get(entry.id)?.has(k.frame)){mark.classList.add('selected');mark.setAttribute('aria-pressed','true');}mark.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();mark.click();}};if(entry.sources.size===1&&entry.sources.has('direct')){let object=null;root.traverse(o=>{if(o.uuid===entry.id||o.userData.modelId===entry.id)object=o;});if(object)bindKeyDrag(mark,k.frame,duration,async(from,to)=>{const selected=timelineSelection.get(entry.id);const frames=selected?.has(from)?[...selected]:[from];await commandBus.execute(replaceKeysCommand(object,editDirectKeys(object.userData.aiKeys,frames,{offset:to-from})));timelineSelection.clear();timelineSelection.set(entry.id,new Set(frames.map(f=>f+to-from)));setFrame(to);refreshEditor();});}else if(entry.sources.size===1&&entry.sources.has('motion')){const track=entry.id==='Camera'?motion?.camera:(motion?.bones||[]).find(item=>item.id===entry.id);if(track)bindKeyDrag(mark,k.frame,duration,async(from,to)=>{const selected=timelineSelection.get(entry.id);const frames=selected?.has(from)?[...selected]:[from];await commandBus.execute(replaceTrackKeysCommand(track,editDirectKeys(track.keys,frames,{offset:to-from})));timelineSelection.clear();timelineSelection.set(entry.id,new Set(frames.map(f=>f+to-from)));setFrame(to);refreshEditor();});else mark.title+=' — عرض فقط';}else mark.title+=' — عرض فقط';keys.append(mark);}keys.onclick=e=>{if(e.target!==keys)return;const rect=keys.getBoundingClientRect();if(rect.width)setFrame(Math.round((e.clientX-rect.left)/rect.width*duration));};row.append(label,keys);el.append(row);}for(const face of motion?.faces||[]){const row=document.createElement('div');row.className='track';row.textContent=face.id+' • Face: '+face.keys.map(k=>k.frame+' ['+Object.keys(k.controls).join(',')+']').join(' | ');el.append(row);}for(const shot of motion?.shots||[]){const button=document.createElement('button');button.textContent='Shot '+shot.index+' • '+shot.start+'–'+(shot.start+shot.frames);button.onclick=()=>setFrame(shot.start);el.append(button);}}

/* Cinematic camera controls: presets, keyframes and an orbit shot. */
const cameraShelf=document.createElement('section');
cameraShelf.className='cinematic-camera';
cameraShelf.setAttribute('aria-label','أدوات الكاميرا السينمائية');
cameraShelf.innerHTML=`
 <div class="cinematic-camera-heading"><strong>الكاميرا السينمائية</strong><span>لقطات ومسار حركة</span></div>
 <div class="cinematic-camera-presets">
  <button type="button" data-camera-shot="wide">لقطة واسعة</button>
  <button type="button" data-camera-shot="close">لقطة قريبة</button>
  <button type="button" data-camera-shot="top">لقطة علوية</button>
  <button type="button" data-camera-shot="selected">تأطير المحدد</button>
 </div>
 <div class="cinematic-camera-controls">
  <label>مجال الرؤية <input id="cinematic-fov" type="range" min="25" max="85" value="50"></label>
  <button id="cinematic-save-key" type="button">حفظ موضع الكاميرا عند الإطار</button>
  <button id="cinematic-orbit" type="button">إنشاء دوران سينمائي 360°</button>
  <button id="cinematic-clear" type="button">مسح مسار الكاميرا</button>
 </div>
 <output id="cinematic-camera-status" role="status" aria-live="polite">اختر لقطة أو حرّك الكاميرا ثم احفظ مفتاحاً في الخط الزمني.</output>`;
$('.viewport-heading').after(cameraShelf);
const cameraFocus=()=>{
 if(selectedObject){const box=new THREE.Box3().setFromObject(selectedObject);if(!box.isEmpty())return {center:box.getCenter(new THREE.Vector3()),size:box.getSize(new THREE.Vector3()).length()};}
 const box=new THREE.Box3().setFromObject(root);
 if(!box.isEmpty())return {center:box.getCenter(new THREE.Vector3()),size:box.getSize(new THREE.Vector3()).length()};
 return {center:controls?.target.clone()||new THREE.Vector3(),size:8};
};
const ensureCameraMotion=()=>{
 if(!motion)motion={fps:Number($('#fps').value)||24,durationFrames:600,bones:[],camera:{keys:[]}};
 if(!motion.camera)motion.camera={keys:[]};
 if(!Array.isArray(motion.camera.keys))motion.camera.keys=[];
 motion.durationFrames=Math.max(motion.durationFrames||0,600);
 $('#frame').max=timelineDuration();
 return motion.camera;
};
const cameraKey=(at=frame)=>{
 const track=ensureCameraMotion(),key={frame:at,position:viewportCamera.position.toArray(),rotation:viewportCamera.rotation.toArray().slice(0,3).map(v=>THREE.MathUtils.radToDeg(v))};
 track.keys=track.keys.filter(item=>item.frame!==at);track.keys.push(key);track.keys.sort((x,y)=>x.frame-y.frame);
 tracks();setFrame(at);
 cameraShelf.querySelector('#cinematic-camera-status').textContent='تم حفظ مفتاح الكاميرا عند الإطار '+at+'. اضغط تشغيل لمعاينة الحركة.';
};
const setCinematicShot=kind=>{
 const focus=cameraFocus(),center=focus.center,distance=Math.max(7,focus.size*1.55);
 if(kind==='selected'&&!selectedObject){cameraShelf.querySelector('#cinematic-camera-status').textContent='اختر عنصراً من المشهد أولاً.';return;}
 const offsets={wide:new THREE.Vector3(distance*.9,distance*.58,distance),close:new THREE.Vector3(distance*.34,distance*.2,distance*.48),top:new THREE.Vector3(.01,distance*1.35,.01),selected:new THREE.Vector3(distance*.42,distance*.3,distance*.55)};
 controls?.target.copy(center);viewportCamera.position.copy(center).add(offsets[kind]||offsets.wide);viewportCamera.lookAt(center);viewportCamera.updateProjectionMatrix();controls?.update();window.draw();cameraKey(frame);
};
cameraShelf.querySelectorAll('[data-camera-shot]').forEach(button=>button.addEventListener('click',()=>setCinematicShot(button.dataset.cameraShot)));
cameraShelf.querySelector('#cinematic-fov').addEventListener('input',event=>{if(!viewportCamera.isPerspectiveCamera)return;viewportCamera.fov=Number(event.target.value);viewportCamera.updateProjectionMatrix();window.draw();});
cameraShelf.querySelector('#cinematic-save-key').onclick=()=>cameraKey(frame);
cameraShelf.querySelector('#cinematic-orbit').onclick=()=>{
 const track=ensureCameraMotion(),focus=cameraFocus(),center=focus.center,radius=Math.max(7,focus.size*1.55),keys=[];
 controls?.target.copy(center);
 for(let i=0;i<=8;i++){
  const angle=i/8*Math.PI*2,position=new THREE.Vector3(center.x+Math.cos(angle)*radius,center.y+radius*.34,center.z+Math.sin(angle)*radius);
  const shot=new THREE.PerspectiveCamera(viewportCamera.fov,viewportCamera.aspect,viewportCamera.near,viewportCamera.far);shot.position.copy(position);shot.lookAt(center);
  keys.push({frame:Math.round(i/8*600),position:position.toArray(),rotation:shot.rotation.toArray().slice(0,3).map(v=>THREE.MathUtils.radToDeg(v))});
 }
 track.keys=keys;motion.durationFrames=Math.max(motion.durationFrames||0,600);$('#frame').max=timelineDuration();$('#fps').value=motion.fps||Number($('#fps').value)||24;
 tracks();setFrame(0);cameraShelf.querySelector('#cinematic-camera-status').textContent='تم إنشاء مسار دوران 360° خلال 600 إطار. اضغط تشغيل لمعاينة اللقطة.';
};
cameraShelf.querySelector('#cinematic-clear').onclick=()=>{
 if(motion?.camera)motion.camera.keys=[];tracks();setFrame(frame);
 cameraShelf.querySelector('#cinematic-camera-status').textContent='تم مسح مفاتيح الكاميرا؛ حركة الشخصيات لم تتغير.';
};

const settings=$('#settings');
const extraKeys=[2,3,4].map(slot=>{const input=document.createElement('input');input.type='password';input.autocomplete='off';input.placeholder='Gemini API key '+slot;$('#api-key').after(input);return {slot,input};});
async function geminiKeys(){const keys=[];for(let slot=1;slot<=4;slot++){const key=await invoke('load_api_key',{slot});if(key&&!keys.includes(key))keys.push(key);}return keys;}
const geminiModels=()=>[...new Set([$('#model').value,$('#model-2').value,$('#model-3').value].map(value=>value.trim()).filter(Boolean))].length?[...new Set([$('#model').value,$('#model-2').value,$('#model-3').value].map(value=>value.trim()).filter(Boolean))]:['gemini-3.8-flash'];

async function openSettings(){settings.showModal();try{const s=await invoke('load_settings');$('#blender').value=s.blender_path||'';loaded=!!s.blender_path;}catch(e){status('#settings-status',e);} }
$('#open-settings').onclick=openSettings;$('#open-plugins').onclick=()=>$('#plugins').showModal();
$('#settings-form').addEventListener('submit',async e=>{if(e.submitter?.value==='cancel'){e.preventDefault();settings.close();return;}e.preventDefault();try{if($('#api-key').value)await invoke('save_api_key',{apiKey:$('#api-key').value,slot:1});for(const {slot,input} of extraKeys){if(input.value)await invoke('save_api_key',{apiKey:input.value,slot});}await invoke('save_settings',{settings:{blender_path:$('#blender').value}});$('#api-key').value='';for(const {input} of extraKeys)input.value='';loaded=true;settings.close();}catch(err){status('#settings-status',err);}});
invoke('load_settings').then(s=>{loaded=!!s.blender_path;if(!loaded)status('#viewport-status','مرحباً — افتح مكتبة ZIP أو استورد شخصية للبدء. إعداد Blender اختياري الآن.');}).catch(e=>{status('#viewport-status',e);});
let scanGeneration=0,scanBusy=false;
async function page(){if(scanId==null||scanBusy)return;const id=scanId,generation=scanGeneration;scanBusy=true;$('#more').disabled=true;try{const p=await invoke('scan_page',{scanId:id,limit:100});if(generation!==scanGeneration||scanId!==id)return;for(const n of p.names){const li=document.createElement('li');li.textContent=n;$('#assets').append(li);}$('#more').hidden=p.done;if(p.done){scanId=null;await invoke('close_scan',{scanId:id}).catch(()=>{});}}finally{scanBusy=false;$('#more').disabled=false;}}
$('#scan').onclick=async()=>{const generation=++scanGeneration,old=scanId;scanId=null;$('#scan').disabled=true;$('#more').hidden=true;$('#assets').replaceChildren();try{if(old!=null)await invoke('close_scan',{scanId:old}).catch(()=>{});folder=$('#asset-folder').value.trim();if(!folder)throw Error('أدخل مسار مجلد الأصول أولاً');const id=await invoke('start_scan',{folder});if(generation!==scanGeneration){await invoke('close_scan',{scanId:id}).catch(()=>{});return;}scanId=id;await page();}catch(e){if(generation===scanGeneration)status('#viewport-status',e);}finally{if(generation===scanGeneration)$('#scan').disabled=false;}};
$('#more').onclick=()=>page().catch(e=>status('#viewport-status',e));
$('#settings-cancel').onclick=()=>settings.close();
const file=document.createElement('input');file.type='file';file.accept='.mimodel,application/json';file.hidden=true;document.body.append(file);const importButton=document.createElement('button');importButton.textContent='Import .mimodel';$('#scan').after(importButton);importButton.onclick=()=>file.click();
file.onchange=async()=>{const f=file.files[0];if(!f)return;try{if(f.size>32*1024*1024)throw Error('File exceeds 32 MB');const parsed=await parseMimodel(await f.text());const actorId=crypto.randomUUID();parsed.root.userData.actorId=actorId;parsed.root.traverse(o=>{if(o.userData.modelId)o.userData.modelId=actorId+'/'+o.userData.modelId;});root.add(parsed.root);motion=null;tracks();tree();setFrame(0);}catch(e){status('#viewport-status',e);}finally{file.value='';}};
let aiTokens=0,modelCursor=0;const tokenLedger=createTokenLedger();const sceneObjects=new Map();
const motionProvider=document.createElement('select');motionProvider.id='motion-provider';motionProvider.setAttribute('aria-label','مزود توليد الحركة');for(const [value,label] of [['auto','تلقائي: محلي ثم Gemini عند الحاجة'],['cloud','Gemini: استخدم الذكاء المرتبط'],['local','محلي فقط']]){const option=document.createElement('option');option.value=value;option.textContent=label;motionProvider.append(option);}$('#generate').before(motionProvider);
const motionLibrary=createMotionLibrary();
const motionShelf=document.createElement('section');motionShelf.className='motion-library';motionShelf.setAttribute('aria-label','مكتبة الحركات المحفوظة');
const motionName=document.createElement('input');motionName.type='text';motionName.maxLength=80;motionName.placeholder='اسم الحركة للحفظ';motionName.setAttribute('aria-label','اسم الحركة');
const saveGenerated=document.createElement('button');saveGenerated.type='button';saveGenerated.textContent='حفظ الحركة';
const motionPicker=document.createElement('select');motionPicker.setAttribute('aria-label','الحركات المحفوظة');
const restoreGenerated=document.createElement('button');restoreGenerated.type='button';restoreGenerated.textContent='استعادة';
const renameGenerated=document.createElement('button');renameGenerated.type='button';renameGenerated.textContent='إعادة تسمية';
const deleteGenerated=document.createElement('button');deleteGenerated.type='button';deleteGenerated.textContent='حذف';
const exportMotions=document.createElement('button');exportMotions.type='button';exportMotions.textContent='تصدير المكتبة';
const importMotions=document.createElement('button');importMotions.type='button';importMotions.textContent='استيراد مكتبة';
const motionImportFile=document.createElement('input');motionImportFile.type='file';motionImportFile.accept='.json,application/json';motionImportFile.hidden=true;
const refreshMotionShelf=(selectedId)=>{const entries=motionLibrary.list();motionPicker.replaceChildren();for(const entry of entries){const option=document.createElement('option');option.value=entry.id;option.textContent=entry.name;motionPicker.append(option);}if(selectedId&&entries.some(e=>e.id===selectedId))motionPicker.value=selectedId;const disabled=!entries.length;restoreGenerated.disabled=renameGenerated.disabled=deleteGenerated.disabled=exportMotions.disabled=disabled;};
refreshMotionShelf();motionShelf.append(motionName,saveGenerated,motionPicker,restoreGenerated,renameGenerated,deleteGenerated,exportMotions,importMotions,motionImportFile);$('#generate').after(motionShelf);
saveGenerated.onclick=()=>{try{if(!motion?.bones?.length)throw Error('لا توجد حركة لحفظها');const rig=rigIndex(root);const result=motionLibrary.save({name:motionName.value.trim()||$('#direction').value.trim()||'حركة '+(motionLibrary.list().length+1),data:motion,rigIds:rig.map(item=>item.id)});refreshMotionShelf(result.entry.id);motionName.value=result.entry.name;status('#ai-status',result.persisted?'حُفظت الحركة في مكتبة الحركات بشكل دائم.':'أُضيفت الحركة للجلسة، لكن تعذر حفظها في التخزين المحلي.');}catch(e){status('#ai-status',e.message);}};
restoreGenerated.onclick=()=>{const entry=motionLibrary.list().find(e=>e.id===motionPicker.value);if(!entry)return;const ids=new Set(rigIndex(root).map(o=>o.id));if(entry.data.bones.some(b=>!ids.has(b.id))){status('#ai-status','هذه الحركة مرتبطة بهيكل شخصية مختلف. أعد تحميل الشخصية الأصلية أولاً.');return;}motion=structuredClone(entry.data);$('#fps').value=motion.fps;tracks();setFrame(0);status('#ai-status','تمت استعادة الحركة: '+entry.name);};
renameGenerated.onclick=()=>{try{const entry=motionLibrary.list().find(e=>e.id===motionPicker.value);if(!entry)throw Error('اختر حركة أولاً');const result=motionLibrary.rename(entry.id,motionName.value);refreshMotionShelf(entry.id);status('#ai-status',result.persisted?'تم تحديث اسم الحركة.':'تم تحديث الاسم مؤقتاً؛ تعذر حفظه محلياً.');}catch(e){status('#ai-status',e.message);}};
deleteGenerated.onclick=()=>{const entry=motionLibrary.list().find(e=>e.id===motionPicker.value);if(!entry)return;if(!window.confirm('هل تريد حذف الحركة «'+entry.name+'» من المكتبة؟'))return;const result=motionLibrary.remove(entry.id);refreshMotionShelf();status('#ai-status',result.persisted?'حُذفت الحركة من المكتبة.':'حُذفت من الجلسة لكن تعذر تحديث التخزين المحلي.');};
exportMotions.onclick=()=>{try{const payload=motionLibrary.export();const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='minecraft-ai-studio-motion-library.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('#ai-status','تم تصدير مكتبة الحركات.');}catch(e){status('#ai-status','تعذر تصدير المكتبة: '+e.message);}};
importMotions.onclick=()=>motionImportFile.click();
motionImportFile.onchange=async()=>{const file=motionImportFile.files?.[0];if(!file)return;try{if(file.size>5*1024*1024)throw Error('حجم ملف المكتبة يتجاوز 5 ميغابايت');const result=motionLibrary.import(await file.text());refreshMotionShelf();status('#ai-status','تم استيراد '+result.imported+' حركة'+(result.persisted?' وحفظها محلياً.':'، لكن تعذر حفظها محلياً.'));}catch(e){status('#ai-status','تعذر استيراد المكتبة: '+e.message);}finally{motionImportFile.value='';}};
async function generateReviewed(director,prompt,signal){let previous=null;for(let attempt=0;attempt<3;attempt++){if(signal.aborted)throw new DOMException('Aborted','AbortError');const learned=motionLearning.profile();const diagnostics=[...(previous?inspectMotion(previous).diagnostics.slice(0,12):[]),{type:'persistent-user-feedback',samples:learned.samples,acceptanceRate:learned.acceptanceRate,commonIssues:learned.commonIssues,recommendation:learned.recommendation}];const next=await director.generate(root,prompt,signal,{previous,diagnostics});const report=inspectMotion(next);if(report.accepted)return next;previous=next;}throw Error('لم تنجح مراجعة الحركة بعد ثلاث محاولات؛ الحركة السابقة محفوظة.');}
$('#generate').onclick=async()=>{
 if(controller)return;const prompt=$('#direction').value.trim();if(!prompt){status('#ai-status','اكتب وصف الحركة أولاً.');$('#direction').focus();return;}
 const request=new AbortController();controller=request;const generate=$('#generate'),cancel=$('#cancel-ai'),output=$('#ai-status');
 generate.disabled=true;cancel.disabled=false;output.dataset.state='working';status('#ai-status','جارٍ توليد الحركة…');
 try{if(!rigIndex(root).length)throw Error('حمّل شخصية تحتوي على مفاصل أولاً من مكتبة الشخصيات.');const plan=parseLocalMotionPlan(prompt);const simple=motionProvider.value==='local'||(motionProvider.value==='auto'&&Boolean(plan));if(simple&&!plan)throw Error('الوصف غير مدعوم محلياً؛ اختر Gemini للوصف الحر.');const next=simple?buildMotion(rigIndex(root),plan,Number($('#fps').value)||24):extensionPlatform.resolveActive('aiProviders')?await extensionPlatform.invokeActive('aiProviders','generate',{prompt,signal:request.signal,rig:rigIndex(root).map(b=>({id:b.id,name:b.name})),fps:Number($('#fps').value)||24}):await generateReviewed(new AIDirector({getKey:async()=>{const keys=await geminiKeys();if(!keys.length)throw Error('أضف مفتاح Gemini من إعدادات الاتصال، أو استخدم أمراً محلياً بسيطاً.');return keys[modelCursor++%keys.length];},endpoint:$('#endpoint').value==='https://generativelanguage.googleapis.com/v1beta/models'?'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions':$('#endpoint').value,models:[$('#model').value,$('#model-2').value,$('#model-3').value]}),prompt,request.signal);if(request.signal.aborted)return;if(controller!==request)throw Error('لم يعد طلب الحركة نشطاً');if(!next?.bones?.length)throw Error('لم يُرجع الذكاء الصناعي مسارات حركة. جرّب وصفاً أوضح.');let vision=inspectMotion(next);if(!vision.accepted)throw Error('رفض الفحص المحلي الحركة: '+vision.diagnostics.map(d=>d.message).join('، '));const previous=motion,previousFrame=frame,previousFps=$('#fps').value,poses=[];root.traverse(o=>poses.push([o,o.position.clone(),o.rotation.clone(),o.scale.clone()]));playing=false;cancelAnimationFrame(raf);try{motion=next;$('#fps').value=next.fps;tracks();setFrame(0);}catch(error){motion=previous;$('#fps').value=previousFps;for(const [o,p,r,z] of poses){o.position.copy(p);o.rotation.copy(r);o.scale.copy(z);}try{tracks();setFrame(previousFrame);}catch{}throw error;}output.dataset.state='success';status('#ai-status',`تم تطبيق الحركة ${simple?'محلياً بدون توكنز':'عبر Gemini المرتبط'} — ${next.bones.length} مسار، ${next.durationFrames} إطار. اضغط تشغيل للمعاينة.`);}
 catch(e){if(request.signal.aborted||e?.name==='AbortError'){output.dataset.state='idle';status('#ai-status','أُلغي التوليد، والحركة السابقة محفوظة.');}else{output.dataset.state='error';status('#ai-status','تعذر توليد الحركة: '+(e?.message||String(e)));}}
 finally{if(controller===request)controller=null;generate.disabled=false;cancel.disabled=true;}
};
const toolActor=id=>{let found=null;root.traverse(o=>{if(o.userData.modelId===id||o.name===id)found=o;});if(!found)throw Error('Character not found: '+id);return found;};const aiAdapter={async observe(id,frame){return observeActor(toolActor(id),camera,frame);},async pose({actor,joint,rotation,frame}){const a=toolActor(actor);let node=null;a.traverse(o=>{if(o.name===joint||o.userData.modelId===joint)node=o;});if(!node)throw Error('Joint not found');node.rotation.set(...rotation.map(v=>v*Math.PI/180));node.userData.aiKeys=upsertDirectKey(node.userData.aiKeys||[],frame,{rotation:[...rotation]});window.draw();return observeActor(a,camera,frame);},async relative({actor,offset,frame}){const a=toolActor(actor);a.translateX(offset[0]);a.translateY(offset[1]);a.translateZ(offset[2]);a.userData.aiKeys=upsertDirectKey(a.userData.aiKeys||[],frame,{position:a.position.toArray()});window.draw();return observeActor(a,camera,frame);},async look({actor,target,frame}){const a=toolActor(actor);a.lookAt(...target);a.userData.aiKeys=upsertDirectKey(a.userData.aiKeys||[],frame,{rotation:a.rotation.toArray().slice(0,3).map(v=>v*180/Math.PI)});window.draw();return observeActor(a,camera,frame);},async reach({actor,joint,target,frame}){const a=toolActor(actor);let end=null;a.traverse(o=>{if(o.name===joint||o.userData.modelId===joint)end=o;});if(!end)throw Error('Joint not found');const chain=[end.parent?.parent,end.parent,end].filter(Boolean);const error=solveCCD(chain,new THREE.Vector3(...target));for(const node of chain){node.userData.aiKeys=upsertDirectKey(node.userData.aiKeys||[],frame,{rotation:node.rotation.toArray().slice(0,3).map(v=>v*180/Math.PI)});}window.draw();return {error,state:observeActor(a,camera,frame)};},async createBlock({asset,position,id}){if(sceneObjects.has(id))throw Error('Duplicate object');if(!library)throw Error('افتح مكتبة ZIP أولاً');const path=library.list('block').find(p=>p.split('/').pop().replace(/\.[^.]+$/,'')===asset);if(!path)throw Error('Block not found: '+asset);const obj=await block(library,path);try{obj.position.fromArray(position);obj.name=id;root.add(obj);sceneObjects.set(id,obj);tree();window.draw();}catch(error){obj.removeFromParent();if(sceneObjects.get(id)===obj)sceneObjects.delete(id);throw error;}},async cloneAxis({source,axis,count,step}){const original=sceneObjects.get(source);if(!original)throw Error('Source not found');const index={x:0,y:1,z:2}[axis],created=[];try{for(let i=1;i<=count;i++){const obj=original.clone(true),cloneId=source+'_'+crypto.randomUUID();obj.position.copy(original.position);obj.position.setComponent(index,obj.position.getComponent(index)+step*i);root.add(obj);sceneObjects.set(cloneId,obj);created.push({id:cloneId,obj});}tree();window.draw();}catch(error){for(const {id:cloneId,obj} of created){obj.removeFromParent();if(sceneObjects.get(cloneId)===obj)sceneObjects.delete(cloneId);}throw error;}},async moveCharacter({actor,position,frame}){const obj=toolActor(actor);obj.position.fromArray(position);obj.userData.aiKeys=upsertDirectKey(obj.userData.aiKeys||[],frame,{position:[...position],rotation:obj.rotation.toArray().slice(0,3).map(v=>v*180/Math.PI)});window.draw();},async rotateCharacter({actor,rotation,frame}){const obj=toolActor(actor);obj.rotation.set(...rotation.map(v=>v*Math.PI/180));obj.userData.aiKeys=upsertDirectKey(obj.userData.aiKeys||[],frame,{position:obj.position.toArray(),rotation:[...rotation]});window.draw();}};const commandAdapter={...aiAdapter,...createAIModelTools({root,store:projectStore,bus:commandBus,refresh:()=>refreshEditor()})};
for(const [method,actorField,includeChildren] of [['pose','actor',true],['relative','actor',false],['look','actor',false],['reach','actor',true],['moveCharacter','actor',false],['rotateCharacter','actor',false]]){
 commandAdapter[method]=async args=>{const actor=toolActor(args[actorField]);const nodes=[];if(includeChildren)actor.traverse(o=>nodes.push(o));else nodes.push(actor);const result=await commandBus.execute(snapshotCommand('ai:'+method,nodes,()=>aiAdapter[method](args)));refreshEditor();return result;};
}
for(const method of ['createBlock','cloneAxis'])commandAdapter[method]=async args=>{const result=await commandBus.execute(sceneInsertionCommand('ai:'+method,root,sceneObjects,()=>aiAdapter[method](args)));refreshEditor();return result;};
// Never infer a semantic IK chain from arbitrary ancestors.
commandAdapter.reach=async()=>{throw Error('Reach disabled: verified rig chain metadata required');};
function refreshEditor(){tree();tracks();if(typeof syncTransformChannels==='function')syncTransformChannels();window.draw();}
$('#timeline-tracks').addEventListener('timelineerror',e=>status('#viewport-status',e.detail));
mountSimpleModeler({host:document.querySelector('#scene-tree').parentElement,getRoot:()=>root,store:projectStore,bus:commandBus,refresh:refreshEditor});
function exportProject(){const data={version:2,fps:projectStore.fps,frame,scene:root.toJSON(),motion,editor:{selected:selectedObject?.uuid??null,camera:{position:viewportCamera.position.toArray(),quaternion:viewportCamera.quaternion.toArray(),zoom:viewportCamera.zoom},target:controls?.target.toArray()??null},story:projectStore.offlineStory??null};const blob=new Blob([JSON.stringify(data)],{type:'application/json'});const url=URL.createObjectURL(blob);try{const a=document.createElement('a');a.href=url;a.download='minecraft-ai-studio-project.json';a.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}}
async function importProject(file){const data=JSON.parse(await file.text());const {editor}=validateProjectEnvelope(data);const loaded=await new THREE.ObjectLoader().parseAsync(data.scene);const captureEditor=()=>({selected:selectedObject?.uuid??null,camera:{position:viewportCamera.position.toArray(),quaternion:viewportCamera.quaternion.toArray(),zoom:viewportCamera.zoom},target:controls?.target.toArray()??null});const oldChildren=[...root.children],oldMotion=motion,oldFrame=frame,oldFps=projectStore.fps,oldEditor=captureEditor(),oldStory=projectStore.offlineStory;let applied=false;const apply=(children,m,f,fps,view,story)=>{projectStore.selection.clear();selectedObject=null;workspace?.attach(null);status('#selected-object','اختر عنصراً من المشهد');$('#apply-transform').disabled=true;root.clear();for(const child of children)root.add(child);motion=m;projectStore.fps=fps;$('#fps').value=fps;sceneObjects.clear();projectStore.registry.objects.clear();root.traverse(node=>{projectStore.registry.register(node.uuid,node);if(node.parent===root&&node.name)sceneObjects.set(node.name,node);});projectStore.offlineStory=story??null;if(view?.camera){viewportCamera.position.fromArray(view.camera.position);viewportCamera.quaternion.fromArray(view.camera.quaternion);viewportCamera.zoom=view.camera.zoom;viewportCamera.updateProjectionMatrix();if(controls&&view.target)controls.target.fromArray(view.target);controls?.update();}if(view?.selected){let target=null;root.traverse(node=>{if(node.uuid===view.selected)target=node;});if(target)selectSceneObject(target);}setFrame(f);refreshEditor();};const children=[...loaded.children];await commandBus.execute({type:'project:import',execute(){apply(children,data.motion??null,data.frame,data.fps,editor,data.story);applied=true;},undo(){if(applied)apply(oldChildren,oldMotion,oldFrame,oldFps,oldEditor,oldStory);}});}
const saveProjectButton=document.createElement('button');saveProjectButton.textContent='حفظ المشروع';saveProjectButton.onclick=()=>{try{exportProject();status('#viewport-status','تم إنشاء ملف المشروع.');}catch(e){status('#viewport-status',e.message);}};
const loadProjectButton=document.createElement('button');loadProjectButton.textContent='فتح مشروع';const projectInput=document.createElement('input');projectInput.type='file';projectInput.accept='.json,application/json';projectInput.hidden=true;loadProjectButton.onclick=()=>projectInput.click();projectInput.onchange=async()=>{try{if(projectInput.files[0]){await importProject(projectInput.files[0]);status('#viewport-status','تم فتح المشروع.');}}catch(e){status('#viewport-status',e.message);}finally{projectInput.value='';}};document.querySelector('.studio>aside:last-of-type').append(saveProjectButton,loadProjectButton,projectInput);
const toolExecutor=new SceneToolExecutor(commandAdapter);
// Direct viewport selection and numeric editing use the same command bus as AI.
const inspector=document.createElement('section');inspector.innerHTML='<h2>التحكم المباشر</h2><p id="selected-object">اختر عنصراً من المشهد</p><label>X <input type="number" id="edit-x" step="0.1"></label><label>Y <input type="number" id="edit-y" step="0.1"></label><label>Z <input type="number" id="edit-z" step="0.1"></label><button id="apply-transform" disabled>تطبيق الموضع</button>';
const precisionDetails=document.createElement('details');precisionDetails.className='precision-controls';const precisionSummary=document.createElement('summary');precisionSummary.textContent='الضبط الرقمي الدقيق — اختياري';precisionDetails.append(precisionSummary,inspector);document.querySelector('#inspector').append(precisionDetails);
const objectMeta=document.createElement('div');objectMeta.className='inspector-object-meta';
const objectNameLabel=document.createElement('label');objectNameLabel.textContent='اسم العنصر';const objectNameInput=document.createElement('input');objectNameInput.type='text';objectNameInput.id='object-name';objectNameInput.placeholder='اسم العنصر';objectNameInput.disabled=true;objectNameLabel.append(objectNameInput);
const objectType=document.createElement('output');objectType.id='object-type';objectType.textContent='نوع العنصر: —';
const visibilityLabel=document.createElement('label');visibilityLabel.className='inspector-visibility';const visibilityInput=document.createElement('input');visibilityInput.type='checkbox';visibilityInput.id='object-visible';visibilityInput.checked=true;visibilityInput.disabled=true;visibilityLabel.append(visibilityInput,document.createTextNode('العنصر مرئي'));
objectMeta.append(objectNameLabel,objectType,visibilityLabel);document.querySelector('#inspector').prepend(objectMeta);
function inspectorPropertyCommand(object,key,value){const previous=object[key];let applied=false;const update=next=>{if(key==='name'&&object.parent===root){if(sceneObjects.get(object.name)===object)sceneObjects.delete(object.name);object.name=next;if(next)sceneObjects.set(next,object);}else object[key]=next;};return {type:'inspector-'+key,execute:async()=>{if(!root.getObjectByProperty('uuid',object.uuid))throw Error('العنصر لم يعد في المشهد');if(applied)update(value);else{update(value);applied=true;}},undo:async()=>update(previous)};}
objectNameInput.addEventListener('change',async()=>{if(!selectedObject)return;const name=objectNameInput.value.trim();if(!name){objectNameInput.value=selectedObject.name;return;}if(name!==selectedObject.name&&selectedObject.parent===root&&sceneObjects.has(name)&&sceneObjects.get(name)!==selectedObject){objectNameInput.value=selectedObject.name;status('#viewport-status','يوجد عنصر آخر بهذا الاسم؛ اختر اسماً مختلفاً.');return;}try{await commandBus.execute(inspectorPropertyCommand(selectedObject,'name',name));refreshEditor();}catch(error){objectNameInput.value=selectedObject.name;status('#viewport-status',error.message);}});
visibilityInput.addEventListener('change',async()=>{if(!selectedObject)return;try{await commandBus.execute(inspectorPropertyCommand(selectedObject,'visible',visibilityInput.checked));refreshEditor();}catch(error){visibilityInput.checked=selectedObject.visible;status('#viewport-status',error.message);}});

let selectedObject=null;const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
const posePanel=document.createElement('section');posePanel.className='lecx-pose-tools';posePanel.setAttribute('aria-label','مكتبة وضعيات العظام');
const poseHeading=document.createElement('h3');poseHeading.textContent='مكتبة وضعيات العظام';
const poseName=document.createElement('input');poseName.type='text';poseName.placeholder='اسم الوضعية';poseName.maxLength=80;poseName.setAttribute('aria-label','اسم الوضعية');
const poseSelect=document.createElement('select');poseSelect.setAttribute('aria-label','الوضعية المحفوظة');
const poseActions=document.createElement('div');poseActions.className='lecx-pose-actions';
const poseSave=document.createElement('button');poseSave.type='button';poseSave.textContent='حفظ الوضعية';
const poseApply=document.createElement('button');poseApply.type='button';poseApply.textContent='تطبيق';
const poseBlend=document.createElement('button');poseBlend.type='button';poseBlend.textContent='مزج الوضعية';
const poseDelete=document.createElement('button');poseDelete.type='button';poseDelete.textContent='حذف الوضعية';
const poseKey=document.createElement('button');poseKey.type='button';poseKey.textContent='إضافة Keyframes';
const blendLabel=document.createElement('label');blendLabel.textContent='نسبة المزج';
const blendRange=document.createElement('input');blendRange.type='range';blendRange.min='0';blendRange.max='100';blendRange.value='100';blendRange.setAttribute('aria-label','نسبة مزج الوضعية');blendLabel.append(blendRange);
const skinLabel=document.createElement('label');skinLabel.textContent='تغيير Minecraft Skin';
const skinInput=document.createElement('input');skinInput.type='file';skinInput.accept='image/png,.png';skinLabel.append(skinInput);
const poseStatus=document.createElement('output');poseStatus.setAttribute('role','status');poseStatus.setAttribute('aria-live','polite');
poseActions.append(poseSave,poseApply,poseBlend,poseDelete,poseKey);posePanel.append(poseHeading,poseName,poseSelect,blendLabel,poseActions,skinLabel,poseStatus);
document.querySelector('#inspector').append(posePanel);
const poseStorageKey='minecraft-ai-studio-rig-poses-v1';let poseLibrary=[];
try{const saved=JSON.parse(localStorage.getItem(poseStorageKey)||'[]');if(Array.isArray(saved))poseLibrary=saved.filter(p=>p&&typeof p.name==='string'&&p.version===1&&Array.isArray(p.nodes));}catch{poseLibrary=[];}
function persistPoseLibrary(){try{localStorage.setItem(poseStorageKey,JSON.stringify(poseLibrary));}catch(error){throw Error('تعذر حفظ مكتبة الوضعيات محلياً: '+error.message);}}
function refreshPoseSelect(selected=''){const previous=selected||poseSelect.value;poseSelect.replaceChildren();poseSelect.add(new Option('اختر وضعية محفوظة',''));for(const pose of poseLibrary)poseSelect.add(new Option(pose.name,pose.name));if(poseLibrary.some(p=>p.name===previous))poseSelect.value=previous;}
refreshPoseSelect();
function poseTarget(){if(!selectedObject)throw Error('اختر شخصية أولاً');if(!root.getObjectByProperty('uuid',selectedObject.uuid))throw Error('العنصر المحدد لم يعد في المشهد');let target=selectedObject;while(target.parent&&target.parent!==root)target=target.parent;return target;}
function chosenPose(){const pose=poseLibrary.find(item=>item.name===poseSelect.value);if(!pose)throw Error('اختر وضعية محفوظة');return pose;}
function runPose(factor){const target=poseTarget(),pose=chosenPose(),nodes=resolveRigPose(target,pose).map(item=>item.node);return commandBus.execute(snapshotCommand('rig:apply-pose',nodes,()=>applyRigPose(target,pose,factor))).then(()=>{refreshEditor();poseStatus.textContent=factor===1?'تم تطبيق الوضعية.':'تم مزج الوضعية بنسبة '+Math.round(factor*100)+'٪.';});}
poseSave.onclick=()=>{try{const target=poseTarget(),name=poseName.value.trim();if(!name)throw Error('اكتب اسم الوضعية');if(poseLibrary.some(p=>p.name===name))throw Error('اسم الوضعية مستخدم بالفعل');const pose=captureRigPose(target,name);poseLibrary.push(pose);persistPoseLibrary();refreshPoseSelect(name);poseStatus.textContent='تم حفظ '+pose.nodes.length+' جزءاً من الهيكل.';}catch(error){poseStatus.textContent=error.message;}};
poseApply.onclick=()=>runPose(1).catch(error=>poseStatus.textContent=error.message);
poseBlend.onclick=()=>runPose(Number(blendRange.value)/100).catch(error=>poseStatus.textContent=error.message);
poseDelete.onclick=()=>{try{const pose=chosenPose();poseLibrary=poseLibrary.filter(item=>item!==pose);persistPoseLibrary();refreshPoseSelect();poseStatus.textContent='تم حذف الوضعية المحفوظة.';}catch(error){poseStatus.textContent=error.message;}};
poseKey.onclick=async()=>{try{const target=poseTarget(),nodes=poseTargetNodes(target),at=Number($('#frame').value);if(!Number.isSafeInteger(at)||at<0||at>36000)throw Error('الإطار غير صالح');await commandBus.execute(snapshotCommand('rig:pose-keyframes',nodes,()=>{for(const node of nodes){const position=node.position.toArray(),rotation=node.rotation.toArray().slice(0,3).map(v=>v*180/Math.PI);node.userData.aiKeys=upsertDirectKey(node.userData.aiKeys||[],at,{position,rotation});}}));setFrame(at);refreshEditor();poseStatus.textContent='أضيفت مفاتيح '+nodes.length+' عظمة عند الإطار '+at+'.';}catch(error){poseStatus.textContent=error.message;}};
function poseTargetNodes(target){return resolveRigPose(target,captureRigPose(target,'Current')).map(item=>item.node);}
skinInput.onchange=async()=>{const file=skinInput.files?.[0];if(!file)return;let url=null,texture=null;try{if(file.size>8*1024*1024)throw Error('حجم السكين يتجاوز 8 ميغابايت');const bitmap=await createImageBitmap(file);const {width,height}=bitmap;bitmap.close();if(!isMinecraftSkinSize(width,height))throw Error('أبعاد السكين غير مدعومة. استخدم 64×64 أو 64×32 أو دقة مضاعفة.');const target=poseTarget();url=URL.createObjectURL(file);texture=await new THREE.TextureLoader().loadAsync(url);texture.magFilter=THREE.NearestFilter;texture.minFilter=THREE.NearestFilter;texture.generateMipmaps=false;texture.colorSpace=THREE.SRGBColorSpace;texture.needsUpdate=true;const count=applyMinecraftSkin(target,texture);texture=null;window.draw();poseStatus.textContent='تم تطبيق السكين على '+count+' سطحاً.';}catch(error){texture?.dispose();poseStatus.textContent=error.message;}finally{if(url)URL.revokeObjectURL(url);skinInput.value='';}};
const poseStyle=document.createElement('style');poseStyle.textContent='.lecx-pose-tools{display:grid;gap:7px;margin:10px 0;padding:10px;border:1px solid #3a4050;border-radius:8px;background:#171d28}.lecx-pose-tools h3{margin:0;color:#d8dff0;font-size:12px}.lecx-pose-tools label{display:grid;gap:5px;margin:0;color:#9da9bd;font-size:10px}.lecx-pose-tools input[type=range]{width:100%;accent-color:#a78bfa}.lecx-pose-tools input[type=file]{font-size:10px}.lecx-pose-actions{display:grid;grid-template-columns:1fr 1fr;gap:5px}.lecx-pose-tools button{min-height:30px;padding:5px 7px;border:1px solid #67558e;border-radius:6px;background:#29223a;color:#e7ddff;font-size:10px}.lecx-pose-tools output{color:#aab9ca;font-size:10px;line-height:1.5}';
document.head.append(poseStyle);

function selectSceneObject(object){if(!object){selectedObject=null;workspace?.attach(null);projectStore.selection.clear();projectStore.changed();status('#selected-object','لا يوجد عنصر محدد');objectNameInput.value='';objectNameInput.disabled=true;objectType.textContent='النوع: —';visibilityInput.checked=false;visibilityInput.disabled=true;for(const axis of ['x','y','z'])$('#edit-'+axis).value='';$('#apply-transform').disabled=true;syncTransformChannels();tree();window.draw();return;}selectedObject=object;workspace?.attach(object);const id=object.uuid;if(!projectStore.registry.objects.has(id))projectStore.registry.register(id,object);projectStore.select([id]);status('#selected-object',object.name||id);objectNameInput.value=object.name||'';objectNameInput.disabled=false;objectType.textContent='النوع: '+(object.type||'Object3D');visibilityInput.checked=object.visible;visibilityInput.disabled=false;for(const axis of ['x','y','z'])$('#edit-'+axis).value=object.position[axis];$('#apply-transform').disabled=false;syncTransformChannels();tree();window.draw();}
function selectViewportObject(event){if(!renderer)return;const rect=renderer.domElement.getBoundingClientRect();if(!rect.width||!rect.height)return;pointer.set((event.clientX-rect.left)/rect.width*2-1,-((event.clientY-rect.top)/rect.height)*2+1);raycaster.setFromCamera(pointer,viewportCamera);const hit=raycaster.intersectObjects(root.children,true)[0];if(!hit)return;if(generatedWorld&&activeVoxelTool){for(let node=hit.object;node;node=node.parent)if(node===generatedWorld)return;}let object=hit.object;while(object.parent&&object.parent!==root)object=object.parent;selectSceneObject(object);}
let workspace=null;let pointerStart=null;renderer?.domElement.addEventListener('pointerdown',e=>{pointerStart=[e.clientX,e.clientY];});renderer?.domElement.addEventListener('pointerup',e=>{if(!workspace?.dragging&&pointerStart&&Math.hypot(e.clientX-pointerStart[0],e.clientY-pointerStart[1])<4)selectViewportObject(e);pointerStart=null;});
if(renderer&&controls){try{workspace=mountWorkspace({host:$('#app'),scene,root,camera,renderer,orbit:controls,store:projectStore,bus:commandBus,draw:()=>window.draw(),select:selectViewportObject,getSelected:()=>selectedObject,selectObject:selectSceneObject,onError:error=>status('#viewport-status',error.message),refresh:refreshEditor});}catch(error){console.warn('Optional workspace unavailable',error);status('#viewport-status','تعذر تشغيل أدوات العرض: '+error.message);}}
$('#apply-transform').onclick=async()=>{if(!selectedObject)return;try{const fields=['x','y','z'].map(axis=>$('#edit-'+axis));if(fields.some(field=>field.value.trim()===''))throw Error('أدخل جميع الإحداثيات');const position=fields.map(field=>Number(field.value));if(!root.getObjectByProperty('uuid',selectedObject.uuid))throw Error('العنصر المحدد لم يعد في المشهد');await commandBus.execute(new SetTransformCommand(selectedObject.uuid,{position}));refreshEditor();}catch(e){status('#viewport-status',e.message);}};

// Additional transform channels use the same undoable command bus.
var transformChannels={rotation:{label:'الدوران °',factor:180/Math.PI},scale:{label:'الحجم',factor:1}};
for(const [channel,config] of Object.entries(transformChannels)){
 const group=document.createElement('fieldset');group.className='transform-channel';const legend=document.createElement('legend');legend.textContent=config.label;group.append(legend);
 for(let axis=0;axis<3;axis++){const label=document.createElement('label'),input=document.createElement('input');label.textContent=['X','Y','Z'][axis];input.type='number';input.step=channel==='scale'?'0.01':'1';input.disabled=true;input.dataset.transform=channel;input.dataset.axis=axis;label.append(input);group.append(label);input.onchange=async()=>{try{if(!selectedObject||!Number.isFinite(input.valueAsNumber))throw Error('قيمة غير صالحة');const object=selectedObject;const values=channel==='rotation'?object.rotation.toArray().slice(0,3):object.scale.toArray();values[axis]=input.valueAsNumber/config.factor;await commandBus.execute(new SetTransformCommand(object.uuid,{[channel]:values}));refreshEditor();}catch(e){status('#viewport-status',e.message);}};}
 inspector.append(group);
}
function syncTransformChannels(){for(const input of inspector.querySelectorAll('[data-transform]')){input.disabled=!selectedObject;if(!selectedObject){input.value='';continue;}const channel=input.dataset.transform,axis=Number(input.dataset.axis),factor=transformChannels?.[channel]?.factor??1;input.value=Number((selectedObject[channel].toArray()[axis]*factor).toFixed(4));}}
projectStore.addEventListener('change',syncTransformChannels);
let editorExtras=null;try{editorExtras=installEditor({root,scene,host:$('#app'),camera,orbit:controls,workspace,bus:commandBus,draw:()=>window.draw(),refresh:refreshEditor,frame:()=>frame,setViewportCamera,onSelect:o=>{selectedObject=o;if(o&&!projectStore.registry.objects.has(o.uuid))projectStore.registry.register(o.uuid,o);if(o)projectStore.select([o.uuid]);status('#selected-object',o?.name||o?.uuid||'');objectNameInput.value=o?.name||'';objectNameInput.disabled=!o;objectType.textContent='النوع: '+(o?.type||'—');visibilityInput.checked=o?.visible??false;visibilityInput.disabled=!o;if(o){for(const axis of ['x','y','z'])$('#edit-'+axis).value=o.position[axis];$('#apply-transform').disabled=false;}else $('#apply-transform').disabled=true;syncTransformChannels();tree();}});}catch(error){console.warn('Optional editor tools unavailable',error);status('#viewport-status','تعذر تشغيل الأدوات الإضافية: '+error.message);}

// Explicit parent selection avoids guessing Lecx bone or socket names.
let attachmentParent=null;
const markParent=document.createElement('button');markParent.textContent='تحديد أب المرفق';
markParent.onclick=()=>{attachmentParent=selectedObject;status('#viewport-status',attachmentParent?'أب المرفق: '+(attachmentParent.name||attachmentParent.uuid):'اختر أب المرفق أولاً');};
const attachButton=document.createElement('button');attachButton.textContent='إرفاق مع حفظ التحويل';
attachButton.onclick=async()=>{try{if(!selectedObject||!attachmentParent)throw Error('حدد الأب ثم العنصر');await commandBus.execute(attachmentCommand(selectedObject,attachmentParent,{keepWorld:true}));refreshEditor();}catch(e){status('#viewport-status',e.message);}};
projectStore.loadRigMetadata=(actor,metadata)=>verifiedRig(actor,metadata);
const lecAdapter=createLecxAdapter(JSON.parse(lecMeta),JSON.parse(lecFull));
projectStore.lecx=lecAdapter;
window.lecxAdapter=lecAdapter;
const socketSelect=document.createElement('select');for(const key of Object.keys(lecAdapter.attachments)){const option=document.createElement('option');option.value=key;option.textContent=key;socketSelect.append(option);}const socketButton=document.createElement('button');socketButton.textContent='تحديد مقبض Lecx';socketButton.onclick=()=>{try{if(!selectedObject)throw Error('اختر شخصية Lecx');attachmentParent=lecAdapter.socket(lecAdapter.actorFor(root,selectedObject),socketSelect.value);status('#viewport-status',attachmentParent.name);}catch(e){status('#viewport-status',e.message);}};document.querySelector('.studio>aside:last-of-type').append(socketSelect,socketButton);
const detachButton=document.createElement('button');detachButton.textContent='فصل مع حفظ التحويل';
detachButton.onclick=async()=>{try{if(!selectedObject)throw Error('اختر العنصر');await commandBus.execute(attachmentCommand(selectedObject,root,{keepWorld:true}));refreshEditor();}catch(e){status('#viewport-status',e.message);}};
document.querySelector('.studio>aside:last-of-type').append(markParent,attachButton,detachButton);
// Lecx semantic controls are exposed only after explicit versioned metadata validation.
const ikPanel=document.createElement('section'),ikNames=document.createElement('input'),ikTarget=document.createElement('input'),ikButton=document.createElement('button');ikNames.placeholder='عظام الجذر,عظام المفصل,عظام الطرف';ikTarget.placeholder='X,Y,Z';ikButton.textContent='حل IK';ikPanel.append(ikNames,ikTarget,ikButton);document.querySelector('.studio>aside:last-of-type').append(ikPanel);ikButton.onclick=async()=>{try{const actor=lecAdapter.actorFor(root,selectedObject),names=ikNames.value.split(',').map(x=>x.trim()).filter(Boolean),xyz=ikTarget.value.split(',').map(Number);if(xyz.length!==3||xyz.some(v=>!Number.isFinite(v)))throw Error('أدخل هدف XYZ صالح');const chain=validatedChain(lecAdapter,actor,names);const result=await commandBus.execute(ikCommand(chain,new THREE.Vector3(...xyz),{iterations:12,tolerance:.01}));refreshEditor();status('#viewport-status',result.converged?'تم الوصول':'الهدف خارج دقة الحل: '+result.residual.toFixed(4));}catch(e){status('#viewport-status',e.message);}};
const graphHost=document.createElement('section');const graphTitle=document.createElement('h3');graphTitle.textContent='Graph Editor';const graphChannel=document.createElement('select');for(const key of ['position','rotation','scale']){const option=document.createElement('option');option.value=key;option.textContent=key;graphChannel.append(option);}graphHost.append(graphTitle,graphChannel);document.querySelector('.studio>aside:last-of-type').append(graphHost);
graphChannel.onchange=()=>graphEditor.refresh();const graphEditor=mountGraphEditor(graphHost,{getFrame:()=>frame,getTrack:()=>{if(!selectedObject)return null;const key=graphChannel.value;return {id:selectedObject.uuid,keys:(selectedObject.userData.aiKeys||[]).filter(k=>Array.isArray(k[key])).map(k=>({frame:k.frame,value:k[key],interpolation:k.interpolation}))};},setTrack:async t=>{const o=selectedObject;if(!o||o.uuid!==t.id)throw Error('Selection changed');const key=graphChannel.value,before=structuredClone(o.userData.aiKeys||[]),after=before.map(k=>{const edited=t.keys.find(v=>v.frame===k.frame);return edited?{...k,[key]:edited.value}:k;});await commandBus.execute({type:'graph-edit',execute(){o.userData.aiKeys=structuredClone(after);},undo(){o.userData.aiKeys=structuredClone(before);}});setFrame(frame);refreshEditor();}});
projectStore.addEventListener('change',()=>graphEditor.refresh());graphHost.addEventListener('grapherror',e=>status('#viewport-status',e.detail));window.evaluateLecxDrivers=(actor)=>lecAdapter.evaluateDrivers(actor);
const facePanel=document.createElement('section');const faceTitle=document.createElement('h3');faceTitle.textContent='Lecx — خصائص أصلية';facePanel.append(faceTitle);
const faceFields=new Map();
for(const key of ['Eye_Size','Eye_position','Eye_Position','Pupil_Size','Eye_Highlight','Eyebrow_Movement','Mouth_Type','Mouth_Jaws','Emotion','Eye_Fullbone','IKFK']){
 const row=document.createElement('label');row.textContent=key;const field=document.createElement('input');field.type='number';field.step='any';field.value=String(lecAdapter.properties[key]);row.append(field);facePanel.append(row);faceFields.set(key,field);
 field.onchange=async()=>{try{if(!selectedObject)throw Error('اختر شخصية Lecx');const value=Number(field.value);const actor=lecAdapter.actorFor(root,selectedObject);await commandBus.execute(lecAdapter.propertyCommand(actor,key,value));setFrame(frame);refreshEditor();status('#viewport-status','تم حفظ الخاصية؛ معاينة قيود Blender غير مدعومة بعد');}catch(e){status('#viewport-status',e.message);}};
}
const faceKey=document.createElement('button');faceKey.textContent='مفتاح خصائص الوجه';faceKey.onclick=async()=>{try{if(!selectedObject)throw Error('اختر شخصية Lecx');const o=lecAdapter.actorFor(root,selectedObject),keys=[...o.userData.lecxFaceKeys||[]],values=Object.fromEntries([...faceFields].map(([k,v])=>[k,Number(v.value)]));const next=keys.filter(k=>k.frame!==frame);next.push({frame,values});next.sort((a,b)=>a.frame-b.frame);await commandBus.execute({type:'lecx-face-key',execute(){o.userData.lecxFaceKeys=next;},undo(){o.userData.lecxFaceKeys=keys;}});refreshEditor();}catch(e){status('#viewport-status',e.message);}};facePanel.append(faceKey);document.querySelector('.studio>aside:last-of-type').append(facePanel);
projectStore.applyLecxFace=(o,f)=>{const keys=o.userData.lecxFaceKeys;if(!keys?.length)return;let a=keys[0],b=keys.at(-1);for(let i=0;i<keys.length;i++){if(keys[i].frame<=f)a=keys[i];if(keys[i].frame>=f){b=keys[i];break;}}const t=a===b?0:Math.max(0,Math.min(1,(f-a.frame)/(b.frame-a.frame)));lecAdapter.initialize(o);for(const k of Object.keys(a.values))o.userData.lecxProperties[k]=a.values[k]+(b.values[k]-a.values[k])*t;};
const storyExportButton=document.createElement('button');storyExportButton.textContent='تصدير مخطط القصة JSON';$('#generate').after(storyExportButton);storyExportButton.onclick=()=>{try{const blob=new Blob([exportStoryPlan(projectStore.offlineStory)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='story-plan.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){status('#viewport-status',e.message);}};
const storyDialogue=document.createElement('output');storyDialogue.setAttribute('aria-live','polite');$('#viewport-status').after(storyDialogue);projectStore.addEventListener('change',()=>{storyDialogue.textContent=previewDialogue(projectStore.offlineStory,frame)?.text||'';});$('#frame').addEventListener('input',()=>{storyDialogue.textContent=previewDialogue(projectStore.offlineStory,frame)?.text||'';});
const undoButton=document.createElement('button');undoButton.textContent='تراجع';undoButton.onclick=()=>commandBus.undo().then(()=>{setFrame(frame);refreshEditor();}).catch(e=>status('#viewport-status',e.message));
const redoButton=document.createElement('button');redoButton.textContent='إعادة';redoButton.onclick=()=>commandBus.redo().then(()=>{setFrame(frame);refreshEditor();}).catch(e=>status('#viewport-status',e.message));
$('#stop').after(undoButton,redoButton);
const nativeEndpoint='https://generativelanguage.googleapis.com/v1beta/models';
let aiCommandMode='scene';
const toolButton=document.createElement('button');toolButton.textContent='مساعد المشهد والنمذجة (Gemini)';$('#generate').after(toolButton);
toolButton.onclick=async()=>{if(toolButton.disabled)return;toolButton.disabled=true;try{
 const keys=await geminiKeys();if(!keys.length)throw Error('API key required');
 const models=geminiModels();
 const ordered=$('#model-routing').value==='sequential'?routeModels(models,modelCursor++):routeModels(models);
 const rotated=keys.slice(modelCursor%keys.length).concat(keys.slice(0,modelCursor%keys.length));modelCursor++;
 const taskPrompt=aiCommandMode==='model'?'You are the 3D modeling assistant inside Minecraft AI Studio. Use model_create to create a mesh and model_edit to extrude, inset, bevel, weld or extract faces. Inspect existing objects first when editing. Prefer small, reversible changes. Do not modify characters, cameras or unrelated scene objects. User request: ':'You are the scene assistant inside Minecraft AI Studio. Inspect the current scene and selected actor first, then make only the requested incremental changes. Keep edits small and undoable. User request: ';
 const result=await runGeminiToolFallback({endpoint:nativeEndpoint,keys:rotated,models:ordered,prompt:taskPrompt+$('#direction').value,executor:{async execute(...args){try{return await toolExecutor.execute(...args);}finally{tracks();setFrame(frame);}}},allowedTools:aiCommandMode==='model'?['get_timeline_state','get_project_capabilities','get_scene_summary','inspect_object','find_object','get_world_position','get_character_direction','inspect_character','model_create','model_edit']:undefined,beforeExecute:async({name,args})=>window.confirm('يريد الذكاء الاصطناعي تنفيذ تغيير في المشهد.\n\nالعملية: '+name+'\nالمعاملات: '+JSON.stringify(args,null,2)+'\n\nهل توافق على تنفيذ هذا التغيير؟'),maxTokens:100000,onAttempt:({model})=>status('#viewport-status','Gemini: '+model),onUsage:u=>{const n=Number(u.totalTokenCount);if(tokenLedger.record(u.keyLabel,u.model,u))aiTokens+=n;status('#viewport-status','توكنز Gemini في الجلسة: '+aiTokens.toLocaleString());}});
 status('#viewport-status',result||'تم تنفيذ أوامر المشهد');
}catch(e){status('#viewport-status',e?.name==='UserDeclinedError'?'تم رفض التغيير المقترح؛ لم يُنفّذ هذا الأمر.':e.message);}finally{toolButton.disabled=false;}};
const visionButton=document.createElement('button');visionButton.textContent='فحص الحركة محلياً';visionButton.setAttribute('aria-describedby','ai-status');$('#generate').after(visionButton);visionButton.onclick=()=>{const report=inspectMotion(motion);status('#ai-status',report.accepted?'الفحص المحلي: '+report.keyCount+' مفتاح، أقصى تغير زاوي '+report.maxAngularStep.toFixed(1)+' درجة لكل إطار.':'الفحص المحلي: '+report.diagnostics.map(d=>d.message).join('، '));};
const visualSceneButton=document.createElement('button');visualSceneButton.type='button';visualSceneButton.textContent='فهم المشهد بصرياً (Gemini)';$('#generate').after(visualSceneButton);
visualSceneButton.onclick=async()=>{if(visualSceneButton.disabled)return;visualSceneButton.disabled=true;try{if(!renderer)throw Error('عارض المشهد غير متاح');window.draw();renderer.render(scene,viewportCamera);const imageDataUrl=renderer.domElement.toDataURL('image/jpeg',.78);const keys=await geminiKeys();if(!keys.length)throw Error('أضف مفتاح Gemini من إعدادات الاتصال');let objects=0,meshes=0;const types={};root.traverse(o=>{objects++;if(o.isMesh)meshes++;const kind=o.userData?.assetType||o.userData?.kind||'other';types[kind]=(types[kind]||0)+1;});const report=await inspectRenderedScene({imageDataUrl,sceneSummary:JSON.stringify({objects,meshes,frame,fps:Number($('#fps').value)||24,assetKinds:types,selected:selectedObject?.name||null}),apiKey:keys[modelCursor++%keys.length],model:$('#model').value||'gemini-3.8-flash'});const persisted=motionLearning.recordVision(report,motion?.bones?.length?motionFeedbackHash(motion):'scene');const lines=report.issues.map(i=>i.severity.toUpperCase()+': '+i.description+' → '+i.suggestion);status('#ai-status','الفحص البصري الحقيقي — تقييم '+report.score+'/100، ثقة '+Math.round(report.confidence*100)+'%: '+report.summary+(lines.length?' | '+lines.join(' | '):' | لم يرصد عيوباً واضحة في الإطار الحالي.'));visualSceneButton.dataset.score=String(report.score);visualSceneButton.title='Gemini image inspection; frame '+frame;learningStatus.textContent='حُفظت ملاحظات الرؤية للتعلم التالي: '+motionLearning.profile().visualSamples+' فحصاً'+(persisted?'':' (تعذر الحفظ)');}catch(e){status('#ai-status','تعذر الفحص البصري: '+(e?.message||String(e)));}finally{visualSceneButton.disabled=false;}};
const aiAssistantRunButton=$('#ai-assistant-run');
aiAssistantRunButton.onclick=()=>{
 const mode=$('#ai-task-mode').value,prompt=$('#direction').value.trim();
 if(mode!=='visual'&&!prompt){status('#ai-status','اكتب وصفاً للمهمة أولاً.');$('#direction').focus();return;}
 if(mode==='animation'){$('#generate').click();return;}
 if(mode==='story'){storyButton.click();return;}
 if(mode==='world'){worldBuilder.querySelector('#world-ai-prompt').value=prompt;worldBuilder.querySelector('#world-ai-generate').click();return;}
 if(mode==='world-edit'){worldBuilder.querySelector('#world-ai-prompt').value=prompt;const edit=worldBuilder.querySelector('#world-ai-update');if(edit.disabled){status('#ai-status','أنشئ أو استورد عالماً أولاً حتى تتمكن من تعديله.');return;}edit.click();return;}
 if(mode==='scene'||mode==='model'){aiCommandMode=mode;toolButton.click();return;}
 if(mode==='visual'){visualSceneButton.click();return;}
 status('#ai-status','نوع المهمة غير معروف.');
};
const feedbackGood=document.createElement('button');feedbackGood.type='button';feedbackGood.textContent='الحركة جيدة 👍';const feedbackBad=document.createElement('button');feedbackBad.type='button';feedbackBad.textContent='الحركة تحتاج إصلاح 👎';const learningStatus=document.createElement('output');learningStatus.setAttribute('aria-live','polite');
const recordMotionFeedback=rating=>{try{if(!motion?.bones?.length)throw Error('لا توجد حركة لتقييمها');const report=inspectMotion(motion);const result=motionLearning.record({rating,motionHash:motionFeedbackHash(motion),score:report.accepted?(rating==='good'?100:35):20,issues:report.issues,action:$('#direction').value.trim().slice(0,40)});const p=result.profile;learningStatus.textContent='تعلّم محلي: '+p.samples+' تقييمات، قبول '+(p.acceptanceRate??'—')+'%'+(result.persisted?' (محفوظ)':' (تعذر الحفظ)')+'. '+p.recommendation;status('#ai-status',learningStatus.textContent);}catch(e){status('#ai-status',e.message);}};
feedbackGood.onclick=()=>recordMotionFeedback('good');feedbackBad.onclick=()=>recordMotionFeedback('bad');$('#generate').after(feedbackGood,feedbackBad,learningStatus);

const manualPoseButton=document.createElement('button');
manualPoseButton.type='button';manualPoseButton.textContent='حفظ وضعية المفصل الحالية كمفتاح';
manualPoseButton.title='اختر مفصلاً وعدّل موضعه ودورانه ثم احفظه عند الإطار الحالي';
$('#generate').after(manualPoseButton);
manualPoseButton.onclick=async()=>{try{
 if(!selectedObject)throw Error('اختر مفصلاً من شجرة المشهد أولاً.');
 if(playing)throw Error('أوقف التشغيل قبل حفظ الوضعية.');
 const object=selectedObject;
 const key={frame,position:object.position.toArray(),rotation:[object.rotation.x,object.rotation.y,object.rotation.z].map(v=>THREE.MathUtils.radToDeg(v))};
 if(![...key.position,...key.rotation].every(Number.isFinite))throw Error('الوضعية غير صالحة.');
 const old=object.userData.aiKeys||[];
 const keys=[...old.filter(k=>k.frame!==frame),key].sort((a,b)=>a.frame-b.frame);
 await commandBus.execute(replaceKeysCommand(object,keys));tracks();setFrame(frame);
 status('#ai-status','حُفظت الوضعية يدوياً عند الإطار '+frame+'؛ يمكنك التراجع عنها.');
 }catch(e){status('#ai-status',e.message||String(e));}};
const followCameraButton=document.createElement('button');followCameraButton.type='button';followCameraButton.textContent='إنشاء كاميرا تتبع للحركة';followCameraButton.onclick=()=>{try{if(!motion?.bones?.length)throw Error('أنشئ حركة أولاً');const track=motion.bones.find(t=>{let actor=null;root.traverse(o=>{if(o.uuid===t.id)actor=o;});return actor&&t.keys?.[0]?.position;});if(!track)throw Error('لا يوجد مسار انتقال للشخصية');if(!motion.plan?.length){if(motion.camera?.keys?.length){setFrame(frame);status('#viewport-status','مسار كاميرا Gemini موجود بالفعل');return;}throw Error('Gemini لم يُرجع مسار كاميرا؛ أعد التوليد بوصف يطلب حركة الكاميرا.');}motion.camera=createFollowCameraTrack(motion.plan,track.keys[0].position);setFrame(frame);status('#viewport-status','تم إنشاء كاميرا تتبع للمعاينة');}catch(e){status('#viewport-status',e.message);}};$('#generate').after(followCameraButton);
const localButton=$('#local-ai-run');
localButton.onclick=()=>{
 if(controller)return;
 localButton.disabled=true;
 const output=$('#ai-status');
 try{
  const plan=parseLocalMotionPlan($('#direction').value);
  if(!plan)throw Error('الوصف غير مدعوم محلياً؛ اكتب مثلاً: يمشي 3 بلوك ثم يقفز.');
  const candidate=buildMotion(rigIndex(root),plan,Number($('#fps').value)||24);
  const report=inspectMotion(candidate);
  if(!report.accepted)throw Error(report.diagnostics.map(d=>d.message).join('، '));
  const previous=motion,previousFrame=frame,previousFps=$('#fps').value;
  try{motion=candidate;$('#fps').value=candidate.fps;tracks();setFrame(0);}
  catch(error){motion=previous;$('#fps').value=previousFps;tracks();setFrame(previousFrame);throw error;}
  output.dataset.state='success';
  status('#ai-status','الذكاء الصناعي المحلي: '+candidate.plan.length+' مراحل، '+candidate.durationFrames+' إطار، '+report.keyCount+' مفتاح — بدون توكنز. اضغط تشغيل.');
 }catch(error){output.dataset.state='error';status('#ai-status','الذكاء الصناعي المحلي: '+(error?.message||String(error)));}
 finally{localButton.disabled=false;}
};
import {planOfflineWorld,applyOfflineWorld} from './core/OfflineWorldBuilder.js';
const offlineBuildButton=document.createElement('button');offlineBuildButton.textContent='بناء محلي حسب الوصف';$('#generate').after(offlineBuildButton);
offlineBuildButton.onclick=async()=>{offlineBuildButton.disabled=true;try{const plan=planOfflineWorld($('#direction').value);if(!plan)throw Error('اكتب طلب بناء واضحاً');const result=await applyOfflineWorld(plan,{create_world_block:a=>window.studioToolGateway({name:'create_world_block',arguments:a})},{confirm:async p=>window.confirm('إنشاء '+p.blocks.length+' قطعة؟')});status('#viewport-status',result.cancelled?'أُلغي البناء':'تم إنشاء '+result.created+' قطعة'+(plan.assumptions.length?' — '+plan.assumptions.join('، '):''));}catch(e){status('#viewport-status',e.message+(e.createdIds?.length?'؛ أُنشئت قبل الخطأ: '+e.createdIds.length:''));}finally{offlineBuildButton.disabled=false;}};
const minuteButton=document.createElement('button');minuteButton.textContent='إنشاء مشهد دقيقة بدون إنترنت';$('#generate').after(minuteButton);minuteButton.onclick=async()=>{if(controller||minuteButton.disabled)return;const prompt=$('#direction').value.trim();if(!prompt){status('#ai-status','اكتب وصف مشهد يتضمن مدة دقيقة أولاً.');$('#direction').focus();return;}minuteButton.disabled=true;try{if(playing)throw Error('أوقف التشغيل قبل إنشاء المشهد.');const actors=actorRoots(root);const compiled=compileOfflineMinute(prompt,actors.map(a=>({id:a.uuid,position:a.position.toArray()})));await commandBus.execute(offlineMinuteCommand({compiled,actors,getMotion:()=>motion,setMotion:value=>{motion=value;},refresh:()=>{tracks();setFrame(0);}}));$('#fps').value=compiled.motion.fps;status('#ai-status','تم إنشاء مشهد دقيقة محلياً بدون اتصال أو توكنز. راجع الحركة ثم اضغط تشغيل.');}catch(e){status('#ai-status','تعذر إنشاء المشهد المحلي: '+(e?.message||String(e)));}finally{minuteButton.disabled=false;}};
$('#cancel-ai').onclick=()=>controller?.abort();const directionInput=$('#direction');const promptCount=document.createElement('output');promptCount.className='prompt-character-count';promptCount.setAttribute('aria-live','polite');const updatePromptCount=()=>{promptCount.textContent=directionInput.value.length+' حرف';};directionInput.parentElement.append(promptCount);directionInput.addEventListener('input',updatePromptCount);updatePromptCount();directionInput.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){event.preventDefault();$('#generate').click();}else if(event.key==='Escape'&&controller){event.preventDefault();$('#cancel-ai').click();}});$('#frame').oninput=e=>setFrame(Number(e.target.value));const haltPlayback=()=>{playing=false;if(raf)cancelAnimationFrame(raf);raf=0;footRuntime?.reset();footRuntime=null;footMotion=null;};$('#stop').onclick=()=>{haltPlayback();setFrame(playbackBounds().start);};
const playbackTools=document.createElement('div');playbackTools.className='playback-edit-tools';playbackTools.setAttribute('aria-label','أدوات التنقل ونطاق التشغيل');const makePlaybackButton=(label,title,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.title=title;b.setAttribute('aria-label',title);b.onclick=fn;playbackTools.append(b);return b;};const collectKeyFrames=()=>{const keys=[];for(const track of motion?.bones||[])keys.push(...(track.keys||[]));keys.push(...(motion?.camera?.keys||[]));root.traverse(o=>keys.push(...(o.userData.aiKeys||[])));return keys;};makePlaybackButton('◂|','الانتقال إلى المفتاح السابق',()=>{const target=adjacentKeyFrame(frame,collectKeyFrames(),-1);setFrame(target??Math.max(0,frame-1));});makePlaybackButton('|▸','الانتقال إلى المفتاح التالي',()=>{const target=adjacentKeyFrame(frame,collectKeyFrames(),1);setFrame(target??Math.min(timelineDuration(),frame+1));});makePlaybackButton('تعيين البداية','تعيين بداية نطاق التشغيل عند الإطار الحالي',()=>{playbackIn=frame;if(playbackOut!==null&&playbackOut<frame)playbackOut=frame;updatePlaybackRange();});makePlaybackButton('تعيين النهاية','تعيين نهاية نطاق التشغيل عند الإطار الحالي',()=>{playbackOut=frame<playbackIn?playbackIn:frame;updatePlaybackRange();});makePlaybackButton('مسح النطاق','إعادة نطاق التشغيل إلى كامل الحركة',()=>{playbackIn=0;playbackOut=null;updatePlaybackRange();});const playbackModeSelect=document.createElement('select');playbackModeSelect.setAttribute('aria-label','نمط تكرار الحركة');for(const [value,label] of [['loop','تكرار'],['once','مرة واحدة'],['pingpong','ذهاب وإياب']])playbackModeSelect.add(new Option(label,value));playbackModeSelect.value=playbackMode;playbackModeSelect.onchange=()=>{playbackMode=playbackModeSelect.value;updatePlaybackRange();};playbackTools.append(playbackModeSelect);const playbackRangeStatus=document.createElement('output');playbackRangeStatus.className='playback-range-status';playbackRangeStatus.setAttribute('aria-live','polite');playbackTools.append(playbackRangeStatus);$('#timeline-tracks').before(playbackTools);function updatePlaybackRange(){const {start,end}=playbackBounds();playbackIn=start;playbackOut=playbackOut===null?null:end;playbackRangeStatus.textContent='النطاق '+start+'–'+end+' • '+({loop:'تكرار',once:'مرة واحدة',pingpong:'ذهاب وإياب'}[playbackMode]);const ruler=$('.timeline-ruler-scale');if(ruler){ruler.style.setProperty('--range-start',(start/Math.max(1,timelineDuration())*100)+'%');ruler.style.setProperty('--range-end',(end/Math.max(1,timelineDuration())*100)+'%');}tracks();}updatePlaybackRange();const repeatLabel=document.createElement('label');const repeatPlayback=document.createElement('input');repeatPlayback.type='checkbox';repeatPlayback.checked=true;repeatLabel.append(repeatPlayback,document.createTextNode(' تكرار المعاينة'));$('#play').after(repeatLabel);const speedLabel=document.createElement('label');speedLabel.textContent=' سرعة التشغيل ';const playbackSpeed=document.createElement('select');playbackSpeed.setAttribute('aria-label','سرعة تشغيل الحركة');for(const value of ['0.25','0.5','1','1.5','2']){const option=document.createElement('option');option.value=value;option.textContent=value+'×';if(value==='1')option.selected=true;playbackSpeed.append(option);}speedLabel.append(playbackSpeed);$('#play').after(speedLabel);
const pauseButton=document.createElement('button');pauseButton.type='button';pauseButton.textContent='إيقاف مؤقت';pauseButton.onclick=()=>{if(!playing)return;haltPlayback();setFrame(frame);};$('#play').after(pauseButton);$('#play').onclick=()=>{if(playing)return;const fps=motion?.fps??(Number($('#fps').value)||24),{start:rangeStart,end:rangeEnd}=playbackBounds();if(!Number.isFinite(fps)||fps<=0||fps>240){status('#viewport-status','معدل الإطارات غير صالح.');return;}if(frame<rangeStart||frame>rangeEnd)setFrame(rangeStart);playing=true;const started=performance.now(),initial=Math.max(rangeStart,Math.min(rangeEnd,frame));function tick(now){if(!playing)return;const elapsed=initial-rangeStart+(now-started)*fps/1000*Number(playbackSpeed.value||1);setFrame(playbackFrameInRange(elapsed,rangeStart,rangeEnd,playbackMode));if(playbackMode==='once'&&elapsed>=rangeEnd-rangeStart){haltPlayback();setFrame(rangeEnd);return;}raf=requestAnimationFrame(tick);}raf=requestAnimationFrame(tick);};document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing){haltPlayback();setFrame(frame);}});document.addEventListener('keydown',event=>{if(/INPUT|TEXTAREA|SELECT/.test(event.target?.tagName)||event.target?.isContentEditable||event.target?.closest?.('[contenteditable="true"]'))return;if(event.code==='Space'){event.preventDefault();if(playing)pauseButton.click();else $('#play').click();}else if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();setFrame(frame+(event.key==='ArrowRight'?1:-1));}else if(event.key==='Home'){setFrame(0);}else if(event.key==='End'){setFrame(timelineDuration());}});tree();

const addonTracks=new Map();
const extensionPlatform=new ExtensionPlatform({pythonRuntime:{run:({pluginId,entry,input})=>invoke('run_python_plugin',{pluginId,entry,input})},appVersion:'0.1.0'});
window.__mcStudioExtensions=Object.freeze({snapshot:()=>extensionPlatform.snapshot(),activeRenderer:()=>extensionPlatform.resolveActive('renderers')?.value||null,generate:input=>extensionPlatform.invokeActive('aiProviders','generate',input),searchAssets:input=>extensionPlatform.invokeActive('assetProviders','search',input),searchLibraries:input=>extensionPlatform.invokeActive('libraries','search',input),runService:(id,method,...args)=>extensionPlatform.invoke('services',id,method,...args)});
const addonManager=new AddonManager(createMCStudioAPI({platform:extensionPlatform,
 getScene:()=>({list:()=>{const items=[];root.traverse(object=>{if(object!==root)items.push({id:object.uuid,name:object.name||object.userData.modelId||object.type,type:object.type});});return items;},add:object=>{root.add(object);tree();window.draw();return object.uuid;},remove:id=>{let target=null;root.traverse(object=>{if(object.uuid===id||object.userData.modelId===id)target=object;});if(!target||target===root)return false;target.removeFromParent();tree();window.draw();return true;}}),
 getAssets:()=>assetWorkbench,
 getBones:()=>{const result=[];root.traverse(object=>{if(object.userData.modelId)result.push({id:object.userData.modelId,name:object.name,position:object.position,rotation:object.rotation,scale:object.scale});});return result;},
 getTimeline:()=>({
  read:()=>motion?{fps:motion.fps,durationFrames:motion.durationFrames,tracks:(motion.bones||[]).map(track=>({id:track.id,keyCount:track.keys?.length||0}))}:{fps:24,durationFrames:0,tracks:[]},
  addTrack:track=>{if(!motion)motion={fps:24,durationFrames:48,bones:[],camera:{keys:[]}};if(motion.bones.some(existing=>existing.id===track.id))throw Error('Track already exists');const stored=structuredClone(track);motion.bones.push(stored);addonTracks.set(stored.id,stored);tracks();setFrame(frame);},
  removeTrack:id=>{if(!motion)return;const track=addonTracks.get(id);motion.bones=motion.bones.filter(existing=>existing!==track);addonTracks.delete(id);tracks();setFrame(frame);}
 }),
 getDirector:()=>({generate:()=>$('#generate').click()})
}),{appVersion:'0.1.0'});
const addonPackages=new AddonPackageManager({invoke,addonManager});
const extensionAssetHost=document.createElement('div');extensionAssetHost.className='extension-asset-host';workbenchHost.after(extensionAssetHost);
const extensionAssetBrowser=mountExtensionAssetBrowser(extensionAssetHost,{platform:extensionPlatform,onAdd:async object=>{root.add(object);tree();refreshEditor();selectSceneObject(object);window.draw();},status:message=>status('#viewport-status',message)});
const addonPackageInput=document.createElement('input');addonPackageInput.type='file';addonPackageInput.accept='.zip,application/zip';addonPackageInput.hidden=true;document.body.append(addonPackageInput);
const addonPackageButton=document.createElement('button');addonPackageButton.type='button';addonPackageButton.textContent='تثبيت حزمة إضافة ZIP';addonPackageButton.addEventListener('click',()=>addonPackageInput.click());
$('#plugins h2').after(addonPackageButton);
addonPackageInput.addEventListener('change',async()=>{const file=addonPackageInput.files?.[0];if(!file)return;addonPackageButton.disabled=true;try{const manifest=await addonPackages.install(file);status('#viewport-status','تم تثبيت '+manifest.name+'؛ راجع الصلاحيات ثم فعّل الإضافة.');renderAddonList();}catch(error){status('#viewport-status','تعذر تثبيت الحزمة: '+(error?.message||String(error)));}finally{addonPackageButton.disabled=false;addonPackageInput.value='';}});
const bundledAddons=new Map([['idle_breathing',breathing],['studio_power_demo',powerDemo]]);
addonManager.install(breathing);
const pluginList=$('#plugins ul');
const pluginSearch=document.createElement('input');
pluginSearch.type='search';pluginSearch.placeholder='ابحث عن إضافة بالاسم أو الوصف أو التصنيف…';
pluginSearch.setAttribute('aria-label','البحث في الإضافات');
const pluginSummary=document.createElement('output');
pluginSummary.setAttribute('aria-live','polite');
pluginSummary.className='addon-summary';
$('#plugins h2').after(pluginSearch,pluginSummary);
const providerPanel=document.createElement('section');providerPanel.className='addon-provider-panel';providerPanel.setAttribute('aria-label','محركات ومزوّدو الإضافات');pluginList.after(providerPanel);
const providerLabels={renderers:'محرك العرض',aiProviders:'مزوّد الذكاء الاصطناعي',assetProviders:'مزوّد الأصول',libraries:'مكتبة المحتوى',services:'الخدمات'};
let rendererActivationPending=false;function renderExtensionProviders(){providerPanel.replaceChildren();for(const [registry,label] of Object.entries(providerLabels)){const entries=extensionPlatform.list(registry);if(!entries.length)continue;const row=document.createElement('label');row.className='addon-provider-row';const caption=document.createElement('span');caption.textContent=label;const select=document.createElement('select');select.setAttribute('aria-label',label);const automatic=document.createElement('option');automatic.value='';automatic.textContent='تلقائي';select.append(automatic);for(const entry of entries){const option=document.createElement('option');option.value=entry.id;option.textContent=entry.id+' — '+entry.owner;select.append(option);}select.value=extensionPlatform.resolveActive(registry)?.id||'';if(registry==='renderers'&&!rendererActivationPending&&select.value&&!extensionPlatform.isProviderActivated(registry,select.value)){rendererActivationPending=true;extensionPlatform.activateProvider(registry,select.value,{scene,camera:viewportCamera,renderer,canvas:renderer.domElement,container:document.querySelector('#app'),THREE}).then(()=>window.draw()).catch(error=>status('#viewport-status','تعذر تهيئة محرك العرض: '+error.message)).finally(()=>{rendererActivationPending=false;});}select.onchange=async()=>{select.disabled=true;try{if(registry==='renderers')await extensionPlatform.activateProvider(registry,select.value||null,{scene,camera:viewportCamera,renderer,canvas:renderer.domElement,container:document.querySelector('#app'),THREE});else extensionPlatform.setActive(registry,select.value||null);status('#viewport-status','تم تغيير '+label+'.');window.draw();}catch(error){status('#viewport-status','تعذر تغيير '+label+': '+error.message);}finally{select.disabled=false;renderExtensionProviders();}};row.append(caption,select);providerPanel.append(row);}}
const capabilityLabels={
 'bones.read':'قراءة العظام','timeline.read':'قراءة خط الزمن','timeline.write':'تعديل خط الزمن',
 'director.run':'تشغيل المخرج','commands.register':'تسجيل أوامر','storage':'تخزين الإعدادات',
 'scene.read':'قراءة المشهد','scene.write':'تعديل المشهد','assets.read':'قراءة الأصول',
 'assets.write':'تعديل الأصول','network':'الاتصال بالشبكة',
 'ui.modify':'تعديل واجهة التطبيق','renderer.register':'إضافة محرك عرض','ai.provider':'إضافة مزوّد ذكاء اصطناعي',
 'assets.provider':'إضافة مزوّد أصول','library.register':'إضافة مكتبة أصول','service.register':'إضافة خدمة','python.run':'تشغيل Python'
};
function addonMatches(manifest,query){return !query||[manifest.name,manifest.description,manifest.category,manifest.author,manifest.id].some(value=>String(value||'').toLocaleLowerCase().includes(query));}
function renderAddonList(){
 const query=pluginSearch.value.trim().toLocaleLowerCase(),installed=addonManager.list(),installedIds=new Set(installed.map(item=>item.id));
 pluginList.replaceChildren();
 let shown=0;
 for(const item of installed.filter(entry=>addonMatches(entry,query))){
  shown++;
  const li=document.createElement('li');li.className='addon-card';
  const heading=document.createElement('div');heading.className='addon-card-heading';
  const title=document.createElement('strong');title.textContent=item.name+' · '+item.version;
  const state=document.createElement('span');state.className='addon-state';state.textContent=({installed:'مثبّت',enabling:'جارٍ التفعيل',enabled:'مفعّل',disabling:'جارٍ الإيقاف',error:'به خطأ'})[item.state]||item.state;
  heading.append(title,state);
  const description=document.createElement('p');description.textContent=item.description||'لا يوجد وصف.';
  const metadata=document.createElement('small');metadata.textContent='التصنيف: '+item.category+' · المطوّر: '+item.author;
  const permissions=document.createElement('details');permissions.className='addon-permissions';
  const permissionSummary=document.createElement('summary');permissionSummary.textContent='الصلاحيات ('+(item.capabilities.length-item.missingPermissions.length)+'/'+item.capabilities.length+' ممنوحة)';
  permissions.append(permissionSummary);
  for(const capability of item.capabilities){
   const permissionLabel=document.createElement('label');const permissionCheck=document.createElement('input');permissionCheck.type='checkbox';permissionCheck.checked=!item.missingPermissions.includes(capability);
   permissionLabel.append(permissionCheck,document.createTextNode(capabilityLabels[capability]||capability));
   permissionCheck.onchange=async()=>{permissionCheck.disabled=true;try{if(permissionCheck.checked){if(!window.confirm('السماح للإضافة بالصلاحية: '+(capabilityLabels[capability]||capability)+'؟'))throw Error('لم يتم منح الصلاحية.');addonManager.grant(item.id,capability);}else await addonManager.revoke(item.id,capability);}catch(error){status('#viewport-status','تعذر تحديث الصلاحية: '+(error?.message||String(error)));}renderAddonList();};
   permissions.append(permissionLabel);
  }
  if(!item.capabilities.length)permissions.append(document.createTextNode('لا تحتاج هذه الإضافة إلى صلاحيات.'));
  const label=document.createElement('label');label.className='addon-toggle';
  const check=document.createElement('input');check.type='checkbox';check.checked=item.state==='enabled';check.disabled=item.state==='enabling'||item.state==='disabling';
  label.append(check,document.createTextNode('تفعيل الإضافة'));
  check.onchange=async()=>{
   check.disabled=true;
   try{
    if(check.checked){
     const missing=addonManager.missingPermissions(item.id);
     if(missing.length&&!window.confirm('تطلب هذه الإضافة الصلاحيات التالية:\n'+missing.map(value=>'• '+(capabilityLabels[value]||value)).join('\n')+'\n\nهل تسمح بها؟'))throw Error('لم يتم منح الصلاحيات المطلوبة.');
     if(missing.length)addonManager.grant(item.id,missing);
     await addonManager.enable(item.id);
    }else await addonManager.disable(item.id);
   }catch(error){status('#viewport-status','تعذر تغيير حالة الإضافة: '+(error?.message||String(error)));}
   renderAddonList();
  };
  const remove=document.createElement('button');remove.type='button';remove.textContent='إزالة';
  remove.onclick=async()=>{if(!window.confirm('إزالة الإضافة «'+item.name+'» وإيقافها؟'))return;remove.disabled=true;try{if(addonPackages.owns(item.id))await addonPackages.uninstall(item.id);else await addonManager.uninstall(item.id);}catch(error){status('#viewport-status','تعذر إزالة الإضافة: '+(error?.message||String(error)));}renderAddonList();};
  li.append(heading,description,metadata,permissions,label,remove);
  if(item.error){const error=document.createElement('small');error.className='addon-error';error.textContent='آخر خطأ: '+item.error;li.append(error);}
  pluginList.append(li);
 }
 for(const [id,module] of bundledAddons){
  if(installedIds.has(id))continue;
  const manifest=module.manifest||module.bl_info;if(!addonMatches(manifest,query))continue;
  shown++;
  const li=document.createElement('li');li.className='addon-card';
  const heading=document.createElement('div');heading.className='addon-card-heading';
  const title=document.createElement('strong');title.textContent=manifest.name+' · '+(Array.isArray(manifest.version)?manifest.version.join('.'):manifest.version);
  const state=document.createElement('span');state.className='addon-state';state.textContent='متاحة للتثبيت';
  heading.append(title,state);
  const description=document.createElement('p');description.textContent=manifest.description||'';
  const install=document.createElement('button');install.type='button';install.textContent='تثبيت';
  install.onclick=()=>{try{addonManager.install(module);renderAddonList();}catch(error){status('#viewport-status','تعذر تثبيت الإضافة: '+(error?.message||String(error)));}};
  li.append(heading,description,install);pluginList.append(li);
 }
 if(!shown){const empty=document.createElement('li');empty.textContent='لا توجد إضافات تطابق البحث.';pluginList.append(empty);}
 const active=installed.filter(item=>item.state==='enabled').length;
 pluginSummary.textContent=installed.length+' مثبتة · '+active+' مفعّلة · '+bundledAddons.size+' في الكتالوج المحلي';
 renderExtensionProviders();
}
pluginSearch.addEventListener('input',renderAddonList);
let extensionUiCleanup=()=>{};
function refreshExtensionUI(){extensionUiCleanup();extensionUiCleanup=extensionPlatform.mountUI({button:'.header-actions',menu:'.header-actions',panel:'.inspector-panel',tab:'.inspector-panel',inspector:'#inspector'});}
extensionPlatform.on('ui:changed',refreshExtensionUI);
for(const eventName of ['addon:installed','addon:enabled','addon:disabled','addon:error','addon:permissions-changed','addon:uninstalled'])addonManager.events.on(eventName,()=>{renderAddonList();refreshExtensionUI();});
renderAddonList();
addonPackages.restore().then(()=>renderAddonList()).catch(error=>status('#viewport-status','تعذر استعادة إضافات Python: '+(error?.message||String(error))));

let library=null;
const pack=document.createElement('input');pack.type='file';pack.accept='.zip';pack.hidden=true;document.body.append(pack);
const packButton=document.createElement('button');packButton.textContent='Open Minecraft ZIP';$('#scan').after(packButton);
const kind=document.createElement('select');kind.innerHTML='<option value="character">Characters / animals</option><option value="block">Blocks / regions</option>';packButton.after(kind);
const search=document.createElement('input');search.placeholder='Search library';kind.after(search);
const list=document.createElement('div');search.after(list);
let assetRoot=null,entries=[];
let assetLoadGeneration=0;
function refreshAssets(){list.replaceChildren();for(const path of entries.filter(p=>p.toLowerCase().includes(search.value.toLowerCase())).slice(0,100)){const b=document.createElement('button');b.textContent=path.split('/').pop();list.append(b);b.onclick=async()=>{const generation=++assetLoadGeneration,source=library;let next;try{next=kind.value==='character'?await character(source,path):await block(source,path);if(generation!==assetLoadGeneration||source!==library){disposeAsset(next);return;}if(kind.value==='character'&&/lecx/i.test(path)){try{lecAdapter.resolve(next,'Master');lecAdapter.resolve(next,'Head');next.userData.lecxRig=true;lecAdapter.initialize(next);}catch(e){console.warn('Lecx rig unavailable',e);}}const actorId=next.userData.actorId||crypto.randomUUID();next.userData.actorId=actorId;next.traverse(o=>{if(o.userData.modelId)o.userData.modelId=actorId+'/'+o.userData.modelId;});assetRoot=next;root.add(next);tracks();tree();setFrame(0);status('#viewport-status','تم تحميل '+next.name+' • '+rigIndex(next).length+' جزء');}catch(e){status('#viewport-status',e);}};}}
packButton.onclick=()=>pack.click();pack.onchange=async()=>{const f=pack.files[0];if(!f)return;try{const next=await AssetLibrary.open(f);++assetLoadGeneration;const previous=library;library=next;previous?.dispose();entries=library.list(kind.value);refreshAssets();status('#viewport-status','Library: '+entries.length+' assets');}catch(e){status('#viewport-status',e);}finally{pack.value='';}};
kind.onchange=()=>{++assetLoadGeneration;if(library){entries=library.list(kind.value);refreshAssets();}};search.oninput=refreshAssets;
const region=document.createElement('button');region.textContent='Generate region';list.after(region);region.onclick=()=>{assetRoot=terrain(1,12);root.add(assetRoot);tree();window.draw();};


import {requestStoryWithRepair,inspectStory,compileStory} from './core/StoryDirector.js';
import {environmentFor,environmentLayout} from './core/StoryEnvironment.js';
import {planAIWorld} from './core/AIWorldCreator.js';
import blenderStoryScript from '../blender-bridge/story_import.py?raw';
import lecXAddonSource from '../blender-bridge/lecx_addon.py?raw';
const storyButton=document.createElement('button');storyButton.type='button';storyButton.textContent='إنشاء القصة بالذكاء الاصطناعي وتصديرها';$('#generate').after(storyButton);
let storyAbort=null, storyPreview=[];
function clearStoryPreview(){
 for(const o of storyPreview){root.remove(o);disposeAsset(o);}storyPreview=[];
 for(const env of storyEnvironmentPreview){root.remove(env.group);disposeAsset(env.group);}storyEnvironmentPreview=[];
}
function buildEnvironmentPreview(spec){
 const group=new THREE.Group();group.name=Array.isArray(spec)?'Edited world':'Environment '+spec.type;group.userData.storyEnvironment=true;
 const colors={grass_block:0x558b45,dirt:0x795548,sand:0xd9c28c,water:0x3975b5,stone:0x777777,oak_log:0x7a4b27,oak_leaves:0x3e7f37,oak_planks:0x9a7446,cobblestone:0x666a70,glowstone:0xf5cf62,poppy:0xc83d48,oak_fence:0x8a6138,moss_block:0x426d37,snow_block:0xf0f5fa,spruce_log:0x60452f,spruce_leaves:0x315b46,cactus:0x3b8b4b,coarse_dirt:0x795b3a,podzol:0x59432e,red_sand:0xb85b32,sandstone:0xd1b27b,mossy_cobblestone:0x596d52,stone_bricks:0x777777,bricks:0x9b5546,deepslate:0x45464b,cobbled_deepslate:0x505158,birch_log:0xc9b987,jungle_log:0x765334,acacia_log:0x9a5134,dark_oak_log:0x3e2c20,mangrove_log:0x70463f,cherry_log:0x5d4547,birch_leaves:0x7e9b4c,jungle_leaves:0x3c7637,acacia_leaves:0x6d8b45,dark_oak_leaves:0x354f2e,mangrove_leaves:0x4e714b,cherry_leaves:0xb56f8a,spruce_planks:0x72543c,birch_planks:0xd1bd85,jungle_planks:0x9a683f,acacia_planks:0xb56a47,dark_oak_planks:0x432d21,mangrove_planks:0x713d37,cherry_planks:0xe2a1ad,glass:0x9bc7d1,white_stained_glass:0xdfe7e9,sea_lantern:0xa8d9d2,lantern:0xe3a44d,torch:0xf3c75d,redstone_lamp:0xe6a64b,dandelion:0xe8ce48,mossy_stone_bricks:0x65745a,ice:0xa9dce8,packed_ice:0x83b8d8,blue_ice:0x6397d4,clay:0x9a9b9d,terracotta:0x9d5b45};
 // Spatial batches limit each GPU draw and allow Three.js frustum culling.
 const batches=new Map(),chunkSize=32;
 for(const item of (Array.isArray(spec)?spec:environmentLayout(spec))){
  const p=item.position,key=item.asset+'|'+p.map(v=>Math.floor(v/chunkSize)).join(',');
  let batch=batches.get(key);if(!batch){batch={asset:item.asset,positions:[]};batches.set(key,batch);}batch.positions.push(p);
 }
 const dummy=new THREE.Object3D(),geometry=new THREE.BoxGeometry(1,1,1),materials=new Map();
 for(const {asset,positions} of batches.values()){
  let material=materials.get(asset);if(!material){material=new THREE.MeshStandardMaterial({color:colors[asset]??0x888888,transparent:asset==='water',opacity:asset==='water'?.72:1});materials.set(asset,material);}
  const mesh=new THREE.InstancedMesh(geometry,material,positions.length);
  for(let i=0;i<positions.length;i++){dummy.position.fromArray(positions[i]);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);}
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.name=asset;mesh.userData.instanceCount=positions.length;group.add(mesh);
 }
 group.userData.instanceCount=[...batches.values()].reduce((n,b)=>n+b.positions.length,0);
 return group;
}
// Standalone procedural world builder.
const worldBuilder=document.createElement('section');worldBuilder.id='world-builder';worldBuilder.className='world-builder';
worldBuilder.innerHTML=`
 <div class="world-builder-heading"><strong>AI World Creator</strong><span>Prompt to world</span></div>
 <label>Describe your world<textarea id="world-ai-prompt" rows="3" maxlength="4000" placeholder="أنشئ غابة كثيفة وسط الجبال مع نهر وجسر وضباب وقت الغروب..."></textarea></label>
 <div class="world-image-tools"><button id="world-image-pick" type="button">Use reference image</button><button id="world-image-clear" type="button" disabled>Remove image</button><output id="world-image-status">No reference image</output></div>
 <div class="world-ai-actions"><button id="world-ai-generate" type="button">Build from AI description</button><button id="world-ai-update" type="button" disabled>Modify current world with AI</button><button id="world-ai-cancel" type="button" disabled>إلغاء طلب الذكاء</button></div>
 <div class="world-builder-heading"><strong>World & Environment</strong><span>Manual controls</span></div>
 <label>Biome<select id="world-biome"><option value="plains">Plains</option><option value="forest">Forest</option><option value="desert">Desert</option><option value="snowy">Snow</option><option value="beach">Beach</option><option value="ocean">Ocean islands</option><option value="swamp">Swamp</option><option value="village">Village</option><option value="city">City</option><option value="cave">Cave</option></select></label>
 <div class="world-builder-grid">
  <label>Terrain<select id="world-terrain"><option value="flat">Flat</option><option value="hills">Hills</option><option value="mountains">Mountains</option><option value="islands">Islands</option><option value="valley">Valley</option></select></label>
  <label>Weather<select id="world-weather"><option value="clear">Clear</option><option value="rain">Rain</option><option value="snow">Snow</option><option value="fog">Fog</option><option value="storm">Storm</option></select></label>
  <label>Time<select id="world-time"><option value="day">Day</option><option value="sunset">Sunset</option><option value="night">Night</option></select></label>
  <label>Size<select id="world-size"><option>16</option><option selected>24</option><option>32</option><option>40</option><option>48</option><option>64</option></select></label>
 </div>
 <label>Seed<input id="world-seed" type="number" min="0" max="2147483647" value="7"></label>
 <label>Structures<input id="world-structures" maxlength="400" placeholder="wooden bridge, ruined tower"></label>
 <label>Details<input id="world-details" maxlength="500" placeholder="lanterns, river, moss"></label>
 <div class="world-builder-actions"><button id="world-generate" type="button">Generate world</button><button id="world-clear" type="button">Clear generated</button><button id="world-export" type="button" disabled>Export .schem</button><button id="world-import" type="button">Import .schem</button></div>
 <details class="world-edit-tools"><summary>Terrain sculpt & details</summary>
  <div class="world-builder-grid">
   <label>Terrain tool<select id="world-sculpt-operation"><option value="raise">Raise</option><option value="lower">Lower</option><option value="flatten">Flatten</option><option value="smooth">Smooth</option><option value="paint">Paint surface</option></select></label>
   <label>Brush radius<input id="world-sculpt-radius" type="number" min="1" max="64" value="4"></label>
   <label>Strength / level<input id="world-sculpt-strength" type="number" min="1" max="16" value="1"></label>
   <label>Brush edge<select id="world-sculpt-falloff"><option value="constant">Hard edge</option><option value="linear">Linear fade</option><option value="smooth" selected>Soft smooth edge</option></select></label>
   <label>Surface material<select id="world-sculpt-material"><option value="grass_block">Grass</option><option value="sand">Sand</option><option value="stone">Stone</option><option value="snow_block">Snow</option><option value="moss_block">Moss</option></select></label>
   <label>Brush X<input id="world-sculpt-x" type="number" value="0"></label>
   <label>Brush Z<input id="world-sculpt-z" type="number" value="0"></label>
  </div>
  <button id="world-sculpt-apply" type="button" disabled>Apply terrain tool</button>
  <div class="world-builder-grid">
   <label>Scatter details<select id="world-scatter-kind"><option value="trees">Trees</option><option value="rocks">Rocks</option><option value="flowers">Flowers</option><option value="lanterns">Lanterns</option></select></label>
   <label>Count<input id="world-scatter-count" type="number" min="1" max="128" value="12"></label>
  </div>
  <button id="world-scatter-apply" type="button" disabled>Scatter details</button>
 </details>
 <details id="voxel-build-tools" class="voxel-build-tools" open>
  <summary>أدوات البناء والتصميم بالبلوكات</summary>
  <label>نوع البلوك<select id="voxel-block">
   <option value="grass_block">عشب</option><option value="dirt">تراب</option><option value="coarse_dirt">تراب خشن</option><option value="podzol">بودزول</option><option value="sand">رمل</option><option value="red_sand">رمل أحمر</option><option value="sandstone">حجر رملي</option><option value="stone">حجر</option><option value="cobblestone">حصى</option><option value="mossy_cobblestone">حصى مغطى بالطحلب</option><option value="stone_bricks">طوب حجري</option><option value="mossy_stone_bricks">طوب حجري طحلبي</option><option value="bricks">طوب</option><option value="deepslate">ديب سلايت</option><option value="cobbled_deepslate">ديب سلايت مرصوف</option><option value="moss_block">كتلة طحلب</option><option value="snow_block">ثلج</option><option value="clay">طين</option><option value="terracotta">تيراكوتا</option><option value="oak_log">جذع بلوط</option><option value="spruce_log">جذع تنوب</option><option value="birch_log">جذع بتولا</option><option value="jungle_log">جذع أدغال</option><option value="acacia_log">جذع أكاسيا</option><option value="dark_oak_log">جذع بلوط داكن</option><option value="mangrove_log">جذع مانغروف</option><option value="cherry_log">جذع كرز</option><option value="oak_leaves">أوراق بلوط</option><option value="spruce_leaves">أوراق تنوب</option><option value="birch_leaves">أوراق بتولا</option><option value="jungle_leaves">أوراق أدغال</option><option value="acacia_leaves">أوراق أكاسيا</option><option value="dark_oak_leaves">أوراق بلوط داكن</option><option value="mangrove_leaves">أوراق مانغروف</option><option value="cherry_leaves">أوراق كرز</option><option value="oak_planks">ألواح بلوط</option><option value="spruce_planks">ألواح تنوب</option><option value="birch_planks">ألواح بتولا</option><option value="jungle_planks">ألواح أدغال</option><option value="acacia_planks">ألواح أكاسيا</option><option value="dark_oak_planks">ألواح بلوط داكن</option><option value="mangrove_planks">ألواح مانغروف</option><option value="cherry_planks">ألواح كرز</option><option value="glass">زجاج</option><option value="white_stained_glass">زجاج أبيض</option><option value="water">ماء</option><option value="glowstone">حجر مضيء</option><option value="sea_lantern">فانوس بحري</option><option value="lantern">فانوس</option><option value="torch">مشعل</option><option value="redstone_lamp">مصباح ريدستون</option><option value="poppy">خشخاش</option><option value="dandelion">هندباء</option><option value="oak_fence">سياج بلوط</option><option value="ice">جليد</option><option value="packed_ice">جليد مضغوط</option><option value="blue_ice">جليد أزرق</option><option value="cactus">صبار</option>
  </select></label>
  <div class="voxel-tool-buttons" role="group" aria-label="أدوات البناء">
   <button type="button" data-voxel-tool="place" aria-pressed="true">وضع بلوك</button>
   <button type="button" data-voxel-tool="erase" aria-pressed="false">إزالة</button>
   <button type="button" data-voxel-tool="sample" aria-pressed="false">التقاط النوع</button>
   <button type="button" data-voxel-tool="line" aria-pressed="false">خط مستقيم</button>
   <button type="button" data-voxel-tool="box" aria-pressed="false">ملء صندوق</button>
  </div>
  <p id="voxel-build-status" role="status" aria-live="polite">اختر أداة ثم انقر على بلوك في نافذة العالم.</p>
  <button id="voxel-build-cancel" type="button" disabled>إلغاء العملية الحالية</button>
 </details>
 <p id="world-builder-status" role="status" aria-live="polite">Choose a biome and generate a world.</p>`;
document.querySelector('.assets-panel').append(worldBuilder);

/* Cinematic sky, sun and lighting controls. Kept lightweight for integrated GPUs. */
const skyPanel=document.createElement('section');skyPanel.className='cinematic-sky';
skyPanel.innerHTML=`
 <div class="world-builder-heading"><strong>Sun · Sky · Lighting</strong><span>Environment studio</span></div>
 <div class="world-builder-grid">
  <label>Sky preset<select id="sky-preset"><option value="day">Clear day</option><option value="sunrise">Sunrise</option><option value="sunset">Golden sunset</option><option value="bluehour">Blue hour</option><option value="night">Night</option><option value="overcast">Overcast</option></select></label>
  <label>Weather<select id="sky-weather"><option value="clear">Clear</option><option value="cloudy">Cloudy</option><option value="fog">Fog</option><option value="storm">Storm</option></select></label>
 </div>
 <label>Sun direction <input id="sky-sun-angle" type="range" min="0" max="359" value="225"></label>
 <label>Sun height <input id="sky-sun-height" type="range" min="-10" max="80" value="42"></label>
 <div class="world-builder-grid">
  <label>Sun intensity <input id="sky-sun-power" type="range" min="0" max="4" step=".1" value="2"></label>
  <label>Ambient light <input id="sky-ambient" type="range" min="0" max="3" step=".1" value="1.5"></label>
 </div>
 <label>Fog distance <input id="sky-fog-distance" type="range" min="20" max="400" step="5" value="180"></label>
 <div class="cinematic-sky-actions"><button id="sky-apply" type="button">Apply environment</button><button id="sky-reset" type="button">Reset lighting</button></div>
 <output id="sky-status" role="status" aria-live="polite">Lighting controls ready. Choose a sky preset.</output>`;
worldBuilder.after(skyPanel);
const skyPresets={
 day:{sky:0x87b9e8,ground:0x52634c,sun:0xffffff,hemi:0xffffff,sunPower:2,ambient:1.5,angle:225,height:42,fog:0x87b9e8,fogDistance:180},
 sunrise:{sky:0xf2a878,ground:0x584b49,sun:0xffc18b,hemi:0xffd4ae,sunPower:1.35,ambient:1.1,angle:100,height:8,fog:0xe7a98d,fogDistance:125},
 sunset:{sky:0xe58c68,ground:0x493d42,sun:0xffad72,hemi:0xffc09b,sunPower:1.2,ambient:.9,angle:255,height:5,fog:0xd78b72,fogDistance:115},
 bluehour:{sky:0x334d78,ground:0x252d43,sun:0x91a9dc,hemi:0x9eb6e6,sunPower:.45,ambient:.65,angle:270,height:-2,fog:0x405477,fogDistance:95},
 night:{sky:0x101a32,ground:0x111827,sun:0x8295c7,hemi:0x7185b7,sunPower:.12,ambient:.32,angle:270,height:-8,fog:0x17233d,fogDistance:85},
 overcast:{sky:0x87939f,ground:0x48535a,sun:0xc8d2dc,hemi:0xd0d8e2,sunPower:.65,ambient:1.35,angle:225,height:35,fog:0x87939f,fogDistance:100}
};
function applySkySettings(){
 const id=skyPanel.querySelector('#sky-preset').value,p=skyPresets[id]||skyPresets.day,weather=skyPanel.querySelector('#sky-weather').value;
 const angle=Number(skyPanel.querySelector('#sky-sun-angle').value)*Math.PI/180,height=Number(skyPanel.querySelector('#sky-sun-height').value);
 const sunPower=Number(skyPanel.querySelector('#sky-sun-power').value),ambient=Number(skyPanel.querySelector('#sky-ambient').value),fogDistance=Number(skyPanel.querySelector('#sky-fog-distance').value);
 const horizontal=Math.cos(height*Math.PI/180)*18;
 keyLight.position.set(Math.cos(angle)*horizontal,Math.sin(height*Math.PI/180)*18,Math.sin(angle)*horizontal);
 keyLight.color.setHex(p.sun);keyLight.intensity=sunPower;
 hemiLight.color.setHex(p.hemi);hemiLight.groundColor.setHex(p.ground);hemiLight.intensity=ambient;
 scene.background.setHex(p.sky);scene.fog.color.setHex(weather==='fog'||weather==='storm'?0x87919c:p.fog);
 scene.fog.near=Math.max(5,fogDistance*.22);scene.fog.far=weather==='clear'?fogDistance:fogDistance*.62;
 keyLight.visible=sunPower>0.01;sunVisual.position.copy(keyLight.position).normalize().multiplyScalar(70);sunVisual.material.color.setHex(p.sun);sunVisual.visible=height>-4&&sunPower>.02;window.draw();
 skyPanel.querySelector('#sky-status').textContent='Applied '+id+' · '+weather+' · sun '+sunPower.toFixed(1)+' · ambient '+ambient.toFixed(1);
}
skyPanel.querySelector('#sky-preset').addEventListener('change',()=>{
 const p=skyPresets[skyPanel.querySelector('#sky-preset').value];if(!p)return;
 for(const [id,value] of [['sky-sun-angle',p.angle],['sky-sun-height',p.height],['sky-sun-power',p.sunPower],['sky-ambient',p.ambient],['sky-fog-distance',p.fogDistance]])skyPanel.querySelector('#'+id).value=value;
 applySkySettings();
});
skyPanel.querySelector('#sky-apply').onclick=applySkySettings;
skyPanel.querySelector('#sky-reset').onclick=()=>{
 skyPanel.querySelector('#sky-preset').value='day';skyPanel.querySelector('#sky-weather').value='clear';
 const p=skyPresets.day;for(const [id,value] of [['sky-sun-angle',p.angle],['sky-sun-height',p.height],['sky-sun-power',p.sunPower],['sky-ambient',p.ambient],['sky-fog-distance',p.fogDistance]])skyPanel.querySelector('#'+id).value=value;
 applySkySettings();
};
for(const id of ['sky-weather','sky-sun-angle','sky-sun-height','sky-sun-power','sky-ambient','sky-fog-distance'])skyPanel.querySelector('#'+id).addEventListener('change',applySkySettings);

let generatedWorld=null,generatedWorldSpec=null;
const worldValue=id=>worldBuilder.querySelector('#'+id).value;
let activeVoxelTool='place',pendingVoxelStart=null;
const voxelToolNames={place:'وضع بلوك',erase:'إزالة',sample:'التقاط النوع',line:'خط مستقيم',box:'ملء صندوق'};
const voxelBuildStatus=worldBuilder.querySelector('#voxel-build-status');
const voxelToolButtons=[...worldBuilder.querySelectorAll('[data-voxel-tool]')];
const voxelCancelButton=worldBuilder.querySelector('#voxel-build-cancel');
function cancelVoxelBuild(message='تم إلغاء العملية الحالية.'){
 pendingVoxelStart=null;voxelCancelButton.disabled=true;voxelBuildStatus.textContent=message;
}
function setVoxelTool(tool){
 if(!['place','erase','sample','line','box'].includes(tool))return;
 activeVoxelTool=tool;cancelVoxelBuild('الأداة النشطة: '+voxelToolNames[tool]);
 for(const button of voxelToolButtons)button.setAttribute('aria-pressed',String(button.dataset.voxelTool===tool));
}
for(const button of voxelToolButtons)button.addEventListener('click',()=>setVoxelTool(button.dataset.voxelTool));
voxelCancelButton.addEventListener('click',()=>cancelVoxelBuild());
function replaceGeneratedWorldBlocks(blocks,label='Voxel edit'){
 cancelVoxelBuild('تم تحديث العالم؛ ألغيت العملية المعلقة.');
 const next=buildEnvironmentPreview(blocks);
 next.name=label;next.userData.generatedWorld=true;
 const previous=generatedWorld;
 try{root.add(next);}catch(error){disposeAsset(next);throw error;}
 generatedWorld=next;
 if(previous){root.remove(previous);disposeAsset(previous);}
 generatedWorldSpec=null;generatedEnvironment=null;
 worldBuilder.querySelector('#world-ai-update').disabled=true;
 worldBuilder.querySelector('#world-export').disabled=false;
 worldBuilder.querySelector('#world-sculpt-apply').disabled=false;
 worldBuilder.querySelector('#world-scatter-apply').disabled=false;
 setFrame(frame);tree();window.draw();
 worldBuilder.querySelector('#world-builder-status').textContent=label+' · '+blocks.length.toLocaleString()+' blocks';
 return next;
}
async function executeVoxelEdit(nextBlocks,label){
 if(!generatedWorld)throw Error('أنشئ عالماً أو استورد مخطط Sponge أولاً.');
 const command=createVoxelWorldEditCommand({
  getBlocks:()=>collectVoxelBlocks(generatedWorld),
  nextBlocks,
  label,
  setBlocks:(blocks,description)=>replaceGeneratedWorldBlocks(blocks,description)
 });
 return commandBus.execute(command);
}
function voxelHit(event){
 if(!generatedWorld||!renderer?.domElement)return null;
 const rect=renderer.domElement.getBoundingClientRect();
 if(!rect.width||!rect.height)return null;
 const pointer=new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
 const ray=new THREE.Raycaster();ray.setFromCamera(pointer,viewportCamera);
 const hit=ray.intersectObject(generatedWorld,true).find(item=>item.object.isInstancedMesh&&Number.isInteger(item.instanceId)&&item.face);
 if(!hit)return null;
 const matrix=new THREE.Matrix4();hit.object.getMatrixAt(hit.instanceId,matrix);matrix.premultiply(hit.object.matrixWorld);
 const position=new THREE.Vector3().setFromMatrixPosition(matrix).round();
 const normal=hit.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).round();
 return {position:position.toArray(),adjacent:position.add(normal).toArray(),asset:hit.object.name};
}
async function handleVoxelBuildClick(event){
 if(event.button!==0||event.defaultPrevented||workspace?.dragging||!generatedWorld)return;
 if(event.altKey||event.ctrlKey||event.metaKey)return;
 const hit=voxelHit(event);if(!hit){voxelBuildStatus.textContent='انقر على بلوك داخل العالم أولاً.';return;}
 try{
  if(activeVoxelTool==='sample'){
   const asset=sampleVoxelBlock(collectVoxelBlocks(generatedWorld),hit.position);
   if(asset){worldBuilder.querySelector('#voxel-block').value=asset;voxelBuildStatus.textContent='تم التقاط البلوك: '+asset;}
   else voxelBuildStatus.textContent='تعذر التقاط نوع البلوك.';
   return;
  }
  if(activeVoxelTool==='place'){
   const next=applyVoxelBuildTool(collectVoxelBlocks(generatedWorld),{tool:'place',from:hit.adjacent,asset:worldValue('voxel-block')});
   await executeVoxelEdit(next,'وضع بلوك');voxelBuildStatus.textContent='تم وضع بلوك '+worldValue('voxel-block')+' عند '+hit.adjacent.join(', ');return;
  }
  if(activeVoxelTool==='erase'){
   const next=applyVoxelBuildTool(collectVoxelBlocks(generatedWorld),{tool:'erase',from:hit.position});
   await executeVoxelEdit(next,'إزالة بلوك');voxelBuildStatus.textContent='تمت إزالة بلوك عند '+hit.position.join(', ');return;
  }
  if(!pendingVoxelStart){
   pendingVoxelStart=hit.adjacent;voxelCancelButton.disabled=false;
   voxelBuildStatus.textContent='تم تحديد النقطة الأولى '+pendingVoxelStart.join(', ')+' — انقر لتحديد النقطة الثانية.';
   return;
  }
  const from=pendingVoxelStart;pendingVoxelStart=null;voxelCancelButton.disabled=true;
  const next=applyVoxelBuildTool(collectVoxelBlocks(generatedWorld),{tool:activeVoxelTool,from,to:hit.adjacent,asset:worldValue('voxel-block')});
  await executeVoxelEdit(next,activeVoxelTool==='line'?'بناء خط من البلوكات':'ملء مساحة بالبلوكات');voxelBuildStatus.textContent='تم تنفيذ أداة البناء '+voxelToolNames[activeVoxelTool]+' من '+from.join(', ')+' إلى '+hit.adjacent.join(', ');
 }catch(error){cancelVoxelBuild('تعذر تنفيذ البناء: '+error.message);}
}
renderer?.domElement?.addEventListener('click',handleVoxelBuildClick);
const cancelVoxelKey=event=>{if(event.key==='Escape'&&pendingVoxelStart){event.preventDefault();event.stopPropagation();cancelVoxelBuild();}};
window.addEventListener('keydown',cancelVoxelKey,true);

let selectedWorldImage=null,worldAIRequest=null;const worldAICancelButton=worldBuilder.querySelector('#world-ai-cancel');worldAICancelButton.onclick=()=>{if(worldAIRequest){worldAIRequest.abort();worldAICancelButton.disabled=true;worldBuilder.querySelector('#world-builder-status').textContent='جارٍ إلغاء طلب الذكاء الاصطناعي…';}};const worldImageInput=document.createElement('input');worldImageInput.type='file';worldImageInput.accept='image/png,image/jpeg,image/webp';worldImageInput.hidden=true;worldBuilder.append(worldImageInput);
worldBuilder.querySelector('#world-image-pick').onclick=()=>worldImageInput.click();
worldBuilder.querySelector('#world-image-clear').onclick=()=>{selectedWorldImage=null;worldImageInput.value='';worldBuilder.querySelector('#world-image-status').textContent='No reference image';worldBuilder.querySelector('#world-image-clear').disabled=true;};
worldImageInput.onchange=()=>{const file=worldImageInput.files?.[0];if(!file)return;if(file.size>12*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){worldImageInput.value='';worldBuilder.querySelector('#world-image-status').textContent='Use PNG, JPEG or WebP up to 12 MB.';return;}selectedWorldImage=file;worldBuilder.querySelector('#world-image-status').textContent=file.name+' · '+Math.ceil(file.size/1024)+' KB';worldBuilder.querySelector('#world-image-clear').disabled=false;};
const schematicInput=document.createElement('input');schematicInput.type='file';schematicInput.accept='.schem,application/gzip';schematicInput.hidden=true;worldBuilder.append(schematicInput);
worldBuilder.querySelector('#world-import').onclick=()=>schematicInput.click();
schematicInput.onchange=async()=>{
 const file=schematicInput.files?.[0];if(!file)return;cancelVoxelBuild('تم استيراد عالم جديد؛ ألغيت العملية المعلقة.');const button=worldBuilder.querySelector('#world-import');button.disabled=true;
 try{
  const blocks=await decodeSchematic(file),next=buildEnvironmentPreview(blocks);
  if(generatedWorld){root.remove(generatedWorld);disposeAsset(generatedWorld);}
  generatedWorld=next;generatedEnvironment=null;generatedWorldSpec=null;worldBuilder.querySelector('#world-ai-update').disabled=true;generatedWorld.name='Imported Sponge schematic';generatedWorld.userData.generatedWorld=true;root.add(generatedWorld);
  worldBuilder.querySelector('#world-export').disabled=false;worldBuilder.querySelector('#world-sculpt-apply').disabled=false;worldBuilder.querySelector('#world-scatter-apply').disabled=false;
  setFrame(frame);tree();worldBuilder.querySelector('#world-builder-status').textContent='Imported '+file.name+' · '+blocks.length.toLocaleString()+' blocks';
 }catch(error){worldBuilder.querySelector('#world-builder-status').textContent=error.message;status('#viewport-status',error.message);}
 finally{button.disabled=false;schematicInput.value='';}
};
worldBuilder.querySelector('#world-ai-update').onclick=async()=>{
 const button=worldBuilder.querySelector('#world-ai-update');if(!generatedWorldSpec||worldAIRequest)return;
 const request=new AbortController();worldAIRequest=request;worldAICancelButton.disabled=false;button.disabled=true;const original=button.textContent;button.textContent='Updating…';
 try{
  const keys=await geminiKeys();if(request.signal.aborted)throw request.signal.reason||new DOMException('Aborted','AbortError');if(!keys.length)throw Error('AI world editing needs a saved Gemini API key in Settings.');
  const plan=await requestAIWorldEdit(worldValue('world-ai-prompt'),generatedWorldSpec,{apiKeys:keys,models:geminiModels(),image:selectedWorldImage,signal:request.signal,onAttempt:({attempt,total,model})=>worldBuilder.querySelector('#world-builder-status').textContent='Gemini '+model+' · attempt '+attempt+'/'+total});
  if(request.signal.aborted)throw request.signal.reason||new DOMException('Aborted','AbortError');
  const spec=plan.spec;
  for(const [id,value] of [['world-biome',spec.type],['world-terrain',spec.terrain],['world-weather',spec.weather],['world-time',spec.timeOfDay],['world-size',String(spec.size)],['world-seed',String(spec.seed)],['world-structures',spec.structures.join(', ')],['world-details',spec.details.join(', ')]])worldBuilder.querySelector('#'+id).value=value;
  worldBuilder.querySelector('#world-generate').click();
  worldBuilder.querySelector('#world-builder-status').textContent='Gemini AI edit · '+worldBuilder.querySelector('#world-builder-status').textContent;
 }catch(error){const message=error?.name==='AbortError'?'أُلغي طلب تعديل العالم؛ بقي العالم الحالي دون تغيير.':error.message;worldBuilder.querySelector('#world-builder-status').textContent=message;status('#viewport-status',message);}
 finally{if(worldAIRequest===request)worldAIRequest=null;worldAICancelButton.disabled=true;button.disabled=!generatedWorldSpec;button.textContent=original;}
};
worldBuilder.querySelector('#world-ai-generate').onclick=async()=>{
 const button=worldBuilder.querySelector('#world-ai-generate');if(worldAIRequest)return;
 const request=new AbortController();worldAIRequest=request;worldAICancelButton.disabled=false;button.disabled=true;const original=button.textContent;button.textContent='Generating…';
 try{
  const prompt=worldValue('world-ai-prompt'),options={seed:Number(worldValue('world-seed')),size:Number(worldValue('world-size'))};let plan,mode='local';
  const keys=await geminiKeys();if(request.signal.aborted)throw request.signal.reason||new DOMException('Aborted','AbortError');
  if(keys.length){
   try{plan=await requestAIWorldPlan(prompt,{...options,image:selectedWorldImage,apiKeys:keys,models:geminiModels(),signal:request.signal,onAttempt:({attempt,total,model})=>worldBuilder.querySelector('#world-builder-status').textContent='Gemini '+model+' · attempt '+attempt+'/'+total});mode=selectedWorldImage?'Gemini AI · image guided':'Gemini AI';}
   catch(error){if(error?.name==='AbortError'||selectedWorldImage)throw error;plan=planAIWorld(prompt,options);mode='Local fallback — Gemini unavailable: '+error.message;}
  }else{if(selectedWorldImage)throw Error('Image-to-world needs a saved Gemini API key. Add it in Settings.');plan=planAIWorld(prompt,options);mode='Local planner — add a Gemini API key in Settings for generative AI.';}
  if(request.signal.aborted)throw request.signal.reason||new DOMException('Aborted','AbortError');
  const spec=plan.spec;
  for(const [id,value] of [['world-biome',spec.type],['world-terrain',spec.terrain],['world-weather',spec.weather],['world-time',spec.timeOfDay],['world-size',String(spec.size)],['world-seed',String(spec.seed)],['world-structures',spec.structures.join(', ')],['world-details',spec.details.join(', ')]])worldBuilder.querySelector('#'+id).value=value;
  worldBuilder.querySelector('#world-generate').click();
  worldBuilder.querySelector('#world-builder-status').textContent=mode+' · '+worldBuilder.querySelector('#world-builder-status').textContent;
 }catch(error){const message=error?.name==='AbortError'?'أُلغي طلب إنشاء العالم؛ بقي العالم الحالي دون تغيير.':error.message;worldBuilder.querySelector('#world-builder-status').textContent=message;status('#viewport-status',message);}
 finally{if(worldAIRequest===request)worldAIRequest=null;worldAICancelButton.disabled=true;button.disabled=false;button.textContent=original;}
};
worldBuilder.querySelector('#world-biome').addEventListener('change',()=>{
 const biome=worldValue('world-biome'),terrainField=worldBuilder.querySelector('#world-terrain');
 if(biome==='ocean')terrainField.value='islands';else if(biome==='cave')terrainField.value='valley';
});
worldBuilder.querySelector('#world-generate').onclick=()=>{
 cancelVoxelBuild('تم إنشاء عالم جديد؛ ألغيت العملية المعلقة.');
 const button=worldBuilder.querySelector('#world-generate');button.disabled=true;
 try{
  const spec=environmentFor({type:worldValue('world-biome'),size:Number(worldValue('world-size')),seed:Number(worldValue('world-seed')),terrain:worldValue('world-terrain'),weather:worldValue('world-weather'),timeOfDay:worldValue('world-time'),structures:worldValue('world-structures').split(',').map(v=>v.trim()).filter(Boolean),details:worldValue('world-details').split(',').map(v=>v.trim()).filter(Boolean)});
  const next=buildEnvironmentPreview(spec);
  if(generatedWorld){root.remove(generatedWorld);disposeAsset(generatedWorld);}
  generatedWorld=next;generatedEnvironment=spec;generatedWorldSpec=spec;worldBuilder.querySelector('#world-ai-update').disabled=false;generatedWorld.name='Generated '+spec.type+' world';generatedWorld.userData.generatedWorld=true;root.add(generatedWorld);worldBuilder.querySelector('#world-export').disabled=false;worldBuilder.querySelector('#world-sculpt-apply').disabled=false;worldBuilder.querySelector('#world-scatter-apply').disabled=false;
  setFrame(frame);tree();
  worldBuilder.querySelector('#world-builder-status').textContent='Generated '+spec.type+' · '+spec.size+'×'+spec.size+' · seed '+spec.seed+' · '+generatedWorld.userData.instanceCount.toLocaleString()+' blocks';
  status('#viewport-status','World generated: '+spec.type);
 }catch(error){worldBuilder.querySelector('#world-builder-status').textContent=error.message;status('#viewport-status',error.message);}
 finally{button.disabled=false;}
};
worldBuilder.querySelector('#world-sculpt-apply').onclick=async()=>{
 if(!generatedWorld)return;const button=worldBuilder.querySelector('#world-sculpt-apply');button.disabled=true;
 try{
  const blocks=collectVoxelBlocks(generatedWorld),nextBlocks=sculptVoxelTerrain(blocks,{operation:worldValue('world-sculpt-operation'),center:[Number(worldValue('world-sculpt-x')),Number(worldValue('world-sculpt-z'))],radius:Number(worldValue('world-sculpt-radius')),strength:Number(worldValue('world-sculpt-strength')),material:worldValue('world-sculpt-material'),falloff:worldValue('world-sculpt-falloff')});
  await executeVoxelEdit(nextBlocks,'تعديل التضاريس');
 }catch(error){worldBuilder.querySelector('#world-builder-status').textContent=error.message;}
 finally{button.disabled=false;}
};
worldBuilder.querySelector('#world-scatter-apply').onclick=async()=>{
 if(!generatedWorld)return;const button=worldBuilder.querySelector('#world-scatter-apply');button.disabled=true;
 try{
  const blocks=collectVoxelBlocks(generatedWorld),nextBlocks=scatterVoxelDetails(blocks,{kind:worldValue('world-scatter-kind'),count:Number(worldValue('world-scatter-count')),seed:Number(worldValue('world-seed')),area:Number(worldValue('world-size'))});
  await executeVoxelEdit(nextBlocks,'إضافة تفاصيل إلى العالم');
 }catch(error){worldBuilder.querySelector('#world-builder-status').textContent=error.message;}
 finally{button.disabled=false;}
};
worldBuilder.querySelector('#world-export').onclick=async()=>{
 const button=worldBuilder.querySelector('#world-export');if(!generatedWorld)return;button.disabled=true;
 try{
  const blocks=collectVoxelBlocks(generatedWorld),blob=await encodeSchematic(blocks);
  const url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download='minecraft-ai-studio-world.schem';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
  worldBuilder.querySelector('#world-builder-status').textContent='Exported '+blocks.length.toLocaleString()+' blocks as Sponge .schem.';
 }catch(error){worldBuilder.querySelector('#world-builder-status').textContent=error.message;status('#viewport-status',error.message);}
 finally{button.disabled=false;}
};
worldBuilder.querySelector('#world-clear').onclick=()=>{
 cancelVoxelBuild('تم مسح العالم؛ ألغيت العملية المعلقة.');
 if(generatedWorld){root.remove(generatedWorld);disposeAsset(generatedWorld);generatedWorld=null;generatedEnvironment=null;generatedWorldSpec=null;worldBuilder.querySelector('#world-ai-update').disabled=true;worldBuilder.querySelector('#world-export').disabled=true;worldBuilder.querySelector('#world-sculpt-apply').disabled=true;worldBuilder.querySelector('#world-scatter-apply').disabled=true;setFrame(frame);tree();}
 worldBuilder.querySelector('#world-builder-status').textContent='Generated world cleared.';
};
async function previewStory(plan){
 const staged=[],stagedEnvironments=[];
 try{
  for(const a of plan.actors){
   const obj=await character(library,a.asset);obj.userData.modelId=a.id;obj.name=a.id;
   obj.traverse(part=>{if(part!==obj&&part.userData.modelId)part.userData.modelId=a.id+'/'+part.userData.modelId;});
   staged.push(obj);
  }
  for(const b of plan.blocks||[]){
   const obj=await block(library,b.asset);
   obj.position.fromArray(b.position||[0,0,0]);
   if(Array.isArray(b.scale)&&b.scale.length===3&&b.scale.every(Number.isFinite))obj.scale.fromArray(b.scale);
   obj.name=b.id||b.asset;
   obj.userData.storyBlock=true;
   obj.userData.modelId='story-block/'+(b.id||staged.length);
   staged.push(obj);
  }
  for(const env of plan.environments||[])stagedEnvironments.push({group:buildEnvironmentPreview(env),start:env.start,end:env.end,weather:env.weather,timeOfDay:env.timeOfDay});
 }catch(e){for(const o of staged)disposeAsset(o);for(const env of stagedEnvironments)disposeAsset(env.group);throw e;}
 clearStoryPreview();storyPreview=staged;storyEnvironmentPreview=stagedEnvironments;for(const o of staged)root.add(o);for(const env of stagedEnvironments){root.add(env.group);env.group.visible=false;}
 const bones=[];for(const a of plan.actors){bones.push({id:a.id,keys:a.keys});for(const b of a.bones)bones.push({id:a.id+'/'+b.id,keys:b.keys});}
 motion={fps:plan.fps,durationFrames:plan.frames,bones,camera:{keys:plan.camera},faces:plan.actors.map(a=>({id:a.id,keys:a.face})),shots:plan.shots};
 $('#fps').value=motion.fps;$('#frame').max=motion.durationFrames;tracks();tree();setFrame(0);
}
storyButton.onclick=async()=>{
 if(storyAbort)return;
 storyAbort=new AbortController();storyButton.disabled=true;
 try{
  const direction=$('#direction').value.trim();
  if(!direction)throw Error('اكتب القصة أو وصف المشاهد أولاً.');
  if(!library)throw Error('افتح حزمة Minecraft ZIP أولاً حتى يستطيع المخرج استخدام الشخصيات والكتل.');
  status('#ai-status','جارٍ تجهيز القصة والتحقق من مفتاح Gemini…');
  const keys=await geminiKeys();
  if(!keys.length)throw Error('لم أجد مفتاح Gemini محفوظاً. افتح الإعدادات، أدخل المفتاح، واضغط حفظ الإعدادات.');
  const endpoint=$('#endpoint').value.trim()||nativeEndpoint;
  const model=geminiModels()[0];
  const catalog=[...library.list('character'),...library.list('block')];
  if(!catalog.length)throw Error('حزمة Minecraft المفتوحة لا تحتوي على شخصيات أو كتل مدعومة.');
  status('#ai-status','تم العثور على مفتاح Gemini. جارٍ إرسال القصة إلى '+model+'…');
  const plan=await requestStoryWithRepair({endpoint,model,models:geminiModels(),keys,direction,catalog,signal:storyAbort.signal,onAttempt:({attempt,total,model:activeModel})=>status('#ai-status','Gemini '+activeModel+' — محاولة '+attempt+'/'+total+'…')});
  const report=inspectStory(plan,catalog);
  if(report.issues.length){const summary=report.issues.slice(0,8).map(issue=>issue.kind+': '+(issue.asset||issue.reason)).join('، ');throw Error('فشل فحص الخطة: '+summary);}
  status('#ai-status','فحص ناجح — '+report.shots+' لقطات، '+report.frames+' إطاراً. جارٍ بناء المشهد…');
  const result=await compileStory(plan,library,blenderStoryScript,{signal:storyAbort.signal,lecxAddon:lecXAddonSource});
  await previewStory(result.plan);
  const url=URL.createObjectURL(result.blob);const a=document.createElement('a');a.href=url;a.download='minecraft-story.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  status('#ai-status','Timeline: '+result.plan.shots.length+' shots, '+result.plan.frames+' frames, '+result.plan.actors.length+' actors. ZIP ready.');
 }catch(e){status('#ai-status','تعذر إنشاء القصة: '+(e?.message||String(e)));}finally{storyAbort=null;storyButton.disabled=false;}
};
$('#cancel-ai').addEventListener('click',()=>storyAbort?.abort());

const worldInput=document.createElement('input');worldInput.type='file';worldInput.multiple=true;worldInput.setAttribute('webkitdirectory','');worldInput.hidden=true;document.body.append(worldInput);
const worldButton=document.createElement('button');worldButton.textContent='Import Mineways world';$('#scan').after(worldButton);worldButton.onclick=()=>worldInput.click();
let activeWorld=null;
worldInput.onchange=async()=>{try{status('#viewport-status','Reading world…');const result=await importWorld([...worldInput.files]);if(activeWorld){root.remove(activeWorld);disposeAsset(activeWorld);}activeWorld=result.world;root.add(activeWorld);const center=result.box.getCenter(new THREE.Vector3()),size=result.box.getSize(new THREE.Vector3()),distance=Math.max(size.x,size.y,size.z,1);controls?.target.copy(center);camera.position.copy(center).add(new THREE.Vector3(distance,distance*.65,distance));camera.far=Math.max(1000,distance*20);camera.updateProjectionMatrix();controls?.update();tree();window.draw();status('#viewport-status',result.missing||'World loaded: '+activeWorld.name);}catch(e){status('#viewport-status',e);}finally{worldInput.value='';}};

window.studioToolGateway=createGateway({store:projectStore,bus:commandBus,setFrame,getFrame:()=>frame,worldTools:createWorldCameraTools({root,registry:projectStore.registry,bus:commandBus,refresh:refreshEditor})});
for(const name of ['get_timeline_state','get_scene_summary','inspect_object','get_world_position','get_character_direction','find_object'])commandAdapter[name]=a=>window.studioToolGateway({name,arguments:a});
commandAdapter.create_world_block=a=>window.studioToolGateway({name:'create_world_block',arguments:a});
commandAdapter.create_camera=a=>window.studioToolGateway({name:'create_camera',arguments:a});
commandAdapter.move_camera=a=>window.studioToolGateway({name:'move_camera',arguments:a});

// Initial hierarchy is rendered after all editor controls have been initialized.
tree();


const timelineTools=document.createElement('div');timelineTools.className='timeline-edit-tools';$('#timeline-tracks').before(timelineTools);
function timelineObject(){const id=[...timelineSelection.keys()][0];let object=null;root.traverse(o=>{if(o.uuid===id||o.userData.modelId===id)object=o;});return object;}
function timelineButton(label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=async()=>{try{await fn();refreshEditor();}catch(e){status('#viewport-status',e.message);}};timelineTools.append(b);}
timelineButton('إضافة مفتاح الوضعية',async()=>{if(!selectedObject)throw Error('حدد عنصراً أو عظماً');await commandBus.execute(poseKeyCommand(selectedObject,Number($('#frame').value)));setFrame(Number($('#frame').value));});
timelineButton('نسخ',()=>{const o=timelineObject(),frames=timelineSelection.get([...timelineSelection.keys()][0]);if(!o||!frames?.size)throw Error('حدد مفاتيح مسار مباشر');timelineClipboard=structuredClone(o.userData.aiKeys.filter(k=>frames.has(k.frame)));});
timelineButton('لصق عند الإطار',async()=>{const o=timelineObject()||selectedObject;if(!o)throw Error('حدد العنصر الهدف');await commandBus.execute(replaceKeysCommand(o,pasteDirectKeys(o.userData.aiKeys||[],timelineClipboard,Number($('#frame').value))));});
function selectedMotionTrack(){const id=[...timelineSelection.keys()][0];return id==='Camera'?motion?.camera:(motion?.bones||[]).find(track=>track.id===id);}
timelineButton('نسخ مفاتيح الحركة',()=>{const track=selectedMotionTrack(),frames=timelineSelection.get([...timelineSelection.keys()][0]);if(!track||!frames?.size)throw Error('حدد مفاتيح مسار حركة أو كاميرا');motionTimelineClipboard=structuredClone(track.keys.filter(key=>frames.has(key.frame)));if(!motionTimelineClipboard.length)throw Error('لا توجد مفاتيح محددة');});
timelineButton('لصق مفاتيح الحركة',async()=>{const track=selectedMotionTrack();if(!track)throw Error('حدد مسار الحركة أو الكاميرا الهدف');const keys=pasteTrackKeys(track.keys,motionTimelineClipboard,Number($('#frame').value));await commandBus.execute(replaceTrackKeysCommand(track,keys));timelineSelection.clear();tracks();setFrame(Number($('#frame').value));});
timelineButton('استيفاء خطي',async()=>{const track=selectedMotionTrack(),frames=timelineSelection.get([...timelineSelection.keys()][0]);if(!track||!frames?.size)throw Error('حدد مفاتيح مسار الحركة أولاً');await commandBus.execute(replaceTrackKeysCommand(track,setTrackKeyInterpolation(track.keys,[...frames],'linear')));tracks();setFrame(frame);});
timelineButton('تنعيم المفاتيح',async()=>{const track=selectedMotionTrack(),frames=timelineSelection.get([...timelineSelection.keys()][0]);if(!track||!frames?.size)throw Error('حدد مفاتيح مسار الحركة أولاً');await commandBus.execute(replaceTrackKeysCommand(track,setTrackKeyInterpolation(track.keys,[...frames],'easeInOut')));tracks();setFrame(frame);});
timelineButton('تثبيت القيمة',async()=>{const track=selectedMotionTrack(),frames=timelineSelection.get([...timelineSelection.keys()][0]);if(!track||!frames?.size)throw Error('حدد مفاتيح مسار الحركة أولاً');await commandBus.execute(replaceTrackKeysCommand(track,setTrackKeyInterpolation(track.keys,[...frames],'step')));tracks();setFrame(frame);});
timelineButton('عكس المفاتيح المحددة',async()=>{const track=selectedMotionTrack(),frames=timelineSelection.get([...timelineSelection.keys()][0]);if(!track||!frames?.size)throw Error('حدد مفاتيح مسار الحركة أولاً');await commandBus.execute(replaceTrackKeysCommand(track,reverseTrackKeys(track.keys,[...frames])));tracks();setFrame(frame);});
timelineButton('حذف مفاتيح الحركة',async()=>{const track=selectedMotionTrack(),frames=timelineSelection.get([...timelineSelection.keys()][0]);if(!track||!frames?.size)throw Error('حدد مفاتيح مسار الحركة أولاً');await commandBus.execute(replaceTrackKeysCommand(track,track.keys.filter(key=>!frames.has(key.frame))));timelineSelection.clear();tracks();setFrame(frame);});
timelineButton('حذف المفاتيح',async()=>{const o=timelineObject(),frames=timelineSelection.get([...timelineSelection.keys()][0]);if(!o||!frames?.size)throw Error('حدد مفاتيح مسار مباشر');await commandBus.execute(replaceKeysCommand(o,o.userData.aiKeys.filter(k=>!frames.has(k.frame))));timelineSelection.clear();});
timelineButton('إلغاء التحديد',()=>timelineSelection.clear());

try{installPanelResize(document.querySelector('.studio'));}catch(error){console.warn('Panel resize unavailable',error);}
window.__studioReady=true;
