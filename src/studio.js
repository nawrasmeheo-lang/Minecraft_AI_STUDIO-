import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {invoke} from '@tauri-apps/api/core';
import {parseMimodel,disposeModel} from './core/MimodelParser.js';
import {AIDirector,applyPose} from './core/AIDirector.js';
import {AddonManager,createMCStudioAPI} from './core/AddonManager.js';
import * as breathing from '../addons/idle_breathing.js';
import {AssetLibrary,character,block,rigIndex,disposeAsset,terrain} from './core/AssetLibrary.js';
const $=s=>document.querySelector(s), status=(s,v)=>{$(s).textContent=String(v);};
const scene=new THREE.Scene();scene.background=new THREE.Color(0x202830);
const camera=new THREE.PerspectiveCamera(50,1,.1,1000);camera.position.set(3,2,4);camera.lookAt(0,0,0);
const grid=new THREE.GridHelper(40,40);scene.add(grid);scene.add(new THREE.HemisphereLight(0xffffff,0x59636d,2));const sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(6,10,5);scene.add(sun);
let renderer,orbit,transform;try{renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));$('#app').append(renderer.domElement);orbit=new OrbitControls(camera,renderer.domElement);orbit.enableDamping=true;orbit.target.set(0,.7,0);transform=new TransformControls(camera,renderer.domElement);scene.add(transform.getHelper());transform.addEventListener('dragging-changed',e=>orbit.enabled=!e.value);transform.addEventListener('objectChange',()=>window.draw());const resize=()=>{const w=Math.max(1,$('#app').clientWidth),h=Math.max(1,$('#app').clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.render(scene,camera);};const observer=new ResizeObserver(resize);observer.observe($('#app'));resize();window.addEventListener('pagehide',()=>{observer.disconnect();grid.geometry.dispose();[].concat(grid.material).forEach(m=>m.dispose());transform.dispose();orbit.dispose();renderer.dispose();},{once:true});window.draw=()=>{orbit?.update();renderer.render(scene,camera);};const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();let down=null;renderer.domElement.addEventListener('pointerdown',e=>down={x:e.clientX,y:e.clientY});renderer.domElement.addEventListener('pointerup',e=>{if(!down||transform.dragging||Math.hypot(e.clientX-down.x,e.clientY-down.y)>5){down=null;return;}down=null;const r=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(pointer,camera);let o=ray.intersectObjects(root.children,true)[0]?.object;while(o&&o.parent!==root)o=o.parent;if(o){transform.attach(o);status('#viewport-status','Selected: '+(o.name||'Minecraft object'));}else{transform.detach();status('#viewport-status','Nothing selected');}window.draw();});$('#mode-move').onclick=()=>transform.setMode('translate');$('#mode-rotate').onclick=()=>transform.setMode('rotate');$('#mode-scale').onclick=()=>transform.setMode('scale');window.addEventListener('keydown',e=>{if(e.target.matches('input,textarea,select'))return;if(e.key.toLowerCase()==='w')transform.setMode('translate');if(e.key.toLowerCase()==='e')transform.setMode('rotate');if(e.key.toLowerCase()==='r')transform.setMode('scale');if(e.key==='Escape'){transform.detach();window.draw();}});}catch(e){status('#viewport-status',e.message);window.draw=()=>{};}
let root=new THREE.Group(),motion=null,playing=false,frame=0,raf=0,controller=null,scanId=null,folder='',loaded=false;scene.add(root);
const setFrame=f=>{frame=Math.max(0,Math.min(motion?.durationFrames??600,Math.floor(f)));$('#frame').value=frame;if(motion){const map=new Map();root.traverse(o=>{if(o.userData.modelId)map.set(o.userData.modelId,o);});for(const t of motion.bones){const o=map.get(t.id);if(o)applyPose(o,t,frame);}if(motion.camera.keys.length)applyPose(camera,motion.camera,frame);}window.draw();};
function tree(){const el=$('#scene-tree');el.replaceChildren();function add(o,parent){const li=document.createElement('li');li.textContent=o.name||'Scene';parent.append(li);if(o.children.length){const ul=document.createElement('ul');li.append(ul);o.children.forEach(c=>add(c,ul));}}add(root,el);}
function tracks(){const el=$('#timeline-tracks');el.replaceChildren();if(!motion)return;for(const t of [...motion.bones,{id:'Camera',keys:motion.camera.keys}]){const row=document.createElement('div');row.className='track';const name=document.createElement('span');name.textContent=t.id;const keys=document.createElement('div');keys.className='keys';for(const k of t.keys){const mark=document.createElement('span');mark.className='key';mark.title='Frame '+k.frame;mark.style.marginLeft=(k.frame/Math.max(1,motion.durationFrames)*85)+'%';keys.append(mark);}row.append(name,keys);el.append(row);}}
const settings=$('#settings');
async function openSettings(){settings.showModal();try{const s=await invoke('load_settings');$('#blender').value=s.blender_path||'';$('#endpoint').value=s.ai_endpoint||'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';$('#model').value=s.ai_model||'gemini-2.0-flash';const key=await invoke('load_api_key');$('#api-key').value=key||'';status('#settings-status',key?'Saved API key is available.':'No API key saved.');loaded=true;}catch(e){status('#settings-status',e);} }
$('#open-settings').onclick=openSettings;$('#open-plugins').onclick=()=>$('#plugins').showModal();
$('#settings-form').addEventListener('submit',async e=>{if(e.submitter?.value==='cancel')return;e.preventDefault();try{if($('#api-key').value)await invoke('save_api_key',{apiKey:$('#api-key').value});await invoke('save_settings',{settings:{blender_path:$('#blender').value,ai_endpoint:$('#endpoint').value.trim(),ai_model:$('#model').value.trim()}});$('#api-key').value='';loaded=true;settings.close();}catch(err){status('#settings-status',err);}});
try{const s=await invoke('load_settings');loaded=!!s.blender_path;}catch(e){status('#viewport-status',e);}if(!loaded)await openSettings();
async function page(){if(scanId==null)return;const p=await invoke('scan_page',{scanId,limit:100});for(const n of p.names){const li=document.createElement('li');li.textContent=n;$('#assets').append(li);}$('#more').hidden=p.done;if(p.done)scanId=null;}
$('#scan').onclick=async()=>{try{if(scanId!=null)await invoke('close_scan',{scanId});scanId=null;folder=$('#asset-folder').value;$('#assets').replaceChildren();scanId=await invoke('start_scan',{folder});await page();}catch(e){status('#viewport-status',e);}};
$('#more').onclick=()=>page().catch(e=>status('#viewport-status',e));
const file=document.createElement('input');file.type='file';file.accept='.mimodel,application/json';file.hidden=true;document.body.append(file);const importButton=document.createElement('button');importButton.textContent='Import .mimodel';$('#scan').after(importButton);importButton.onclick=()=>file.click();
file.onchange=async()=>{const f=file.files[0];if(!f)return;try{if(f.size>32*1024*1024)throw Error('File exceeds 32 MB');const parsed=await parseMimodel(await f.text());const actorId=crypto.randomUUID();parsed.root.traverse(o=>{if(o.userData.modelId)o.userData.modelId=actorId+'/'+o.userData.modelId;});root.add(parsed.root);motion=null;tracks();tree();setFrame(0);}catch(e){status('#viewport-status',e);}finally{file.value='';}};
$('#generate').onclick=async()=>{if(controller)return;controller=new AbortController();try{const director=new AIDirector({getKey:()=>invoke('load_api_key'),endpoint:$('#endpoint').value.trim(),model:$('#model').value.trim()});motion=await director.generate(root,$('#direction').value,controller.signal);$('#fps').value=motion.fps;tracks();setFrame(0);status('#ai-status','Motion applied.');}catch(e){status('#ai-status',e);}finally{controller=null;}};
$('#cancel-ai').onclick=()=>controller?.abort();$('#frame').onchange=e=>setFrame(Number(e.target.value));$('#stop').onclick=()=>{playing=false;cancelAnimationFrame(raf);setFrame(0);};
$('#play').onclick=()=>{if(playing||!motion)return;playing=true;const start=performance.now(),initial=frame;function tick(now){if(!playing)return;setFrame(Math.min(motion.durationFrames,initial+(now-start)*motion.fps/1000));if(frame>=motion.durationFrames){playing=false;return;}raf=requestAnimationFrame(tick);}raf=requestAnimationFrame(tick);};tree();

const addonTracks=new Map();const addonManager=new AddonManager(createMCStudioAPI({getBones:()=>{const a=[];root.traverse(o=>{if(o.userData.modelId)a.push({id:o.userData.modelId,name:o.name,position:o.position,rotation:o.rotation});});return a;},getTimeline:()=>({addTrack:t=>{if(!motion)motion={fps:24,durationFrames:48,bones:[],camera:{keys:[]}};if(motion.bones.some(b=>b.id===t.id))throw Error('Track already exists');motion.bones.push(t);addonTracks.set(t.id,t);tracks();setFrame(frame);},removeTrack:id=>{if(!motion)return;const t=addonTracks.get(id);motion.bones=motion.bones.filter(b=>b!==t);addonTracks.delete(id);tracks();}}),getDirector:()=>({generate:()=>$('#generate').click()})}));addonManager.register(breathing);const pluginList=$('#plugins ul');pluginList.replaceChildren();for(const item of addonManager.list()){const li=document.createElement('li');const label=document.createElement('label');const check=document.createElement('input');check.type='checkbox';label.append(check,document.createTextNode(item.name));li.append(label);pluginList.append(li);check.onchange=async()=>{check.disabled=true;try{if(check.checked)await addonManager.enable(item.id);else await addonManager.disable(item.id);}catch(e){check.checked=false;status('#viewport-status',e);}finally{check.disabled=false;}};}

let library=null;
const pack=document.createElement('input');pack.type='file';pack.accept='.zip';pack.hidden=true;document.body.append(pack);
const packButton=document.createElement('button');packButton.textContent='Open Minecraft ZIP';$('#scan').after(packButton);
const kind=document.createElement('select');kind.innerHTML='<option value="character">Characters / animals</option><option value="block">Blocks / regions</option>';packButton.after(kind);
const search=document.createElement('input');search.placeholder='Search library';kind.after(search);
const list=document.createElement('div');search.after(list);
let assetRoot=null,entries=[];
function refreshAssets(){list.replaceChildren();for(const path of entries.filter(p=>p.toLowerCase().includes(search.value.toLowerCase())).slice(0,100)){const b=document.createElement('button');b.textContent=path.split('/').pop();list.append(b);b.onclick=async()=>{try{const next=kind.value==='character'?await character(library,path):await block(library,path);const actorId=crypto.randomUUID();next.userData.actorId=actorId;next.traverse(o=>{if(o.userData.modelId)o.userData.modelId=actorId+'/'+o.userData.modelId;});assetRoot=next;root.add(next);motion=null;tracks();tree();setFrame(0);status('#viewport-status','Loaded '+next.name+' • '+rigIndex(next).length+' parts');}catch(e){status('#viewport-status',e);}};}}
packButton.onclick=()=>pack.click();pack.onchange=async()=>{const f=pack.files[0];if(!f)return;try{const next=await AssetLibrary.open(f);library=next;entries=library.list(kind.value);refreshAssets();status('#viewport-status','Library: '+entries.length+' assets');}catch(e){status('#viewport-status',e);}finally{pack.value='';}};
kind.onchange=()=>{if(library){entries=library.list(kind.value);refreshAssets();}};search.oninput=refreshAssets;
const region=document.createElement('button');region.textContent='Generate region';list.after(region);region.onclick=()=>{assetRoot=terrain(1,12);root.add(assetRoot);tree();window.draw();};


import {requestStory,compileStory} from './core/StoryDirector.js';
import blenderStoryScript from '../blender-bridge/story_import.py?raw';
const storyButton=document.createElement('button');storyButton.textContent='Create story ZIP for Blender';$('#generate').after(storyButton);
let storyAbort=null;
storyButton.onclick=async()=>{
 if(storyAbort)return;
 storyAbort=new AbortController();storyButton.disabled=true;
 try{
  if(!library)throw Error('Open Minecraft ZIP first');
  status('#ai-status','Planning story…');
  const catalog=[...library.list('character'),...library.list('block')].map(p=>p.split('/').pop().replace(/\.[^.]+$/,''));
  const plan=await requestStory({endpoint:$('#endpoint').value,model:$('#model').value,key:await invoke('load_api_key'),direction:$('#direction').value,catalog,signal:storyAbort.signal});
  status('#ai-status','Compiling '+plan.shots.length+' shots…');
  const result=await compileStory(plan,library,blenderStoryScript,{signal:storyAbort.signal});
  const url=URL.createObjectURL(result.blob);const a=document.createElement('a');a.href=url;a.download='minecraft-story.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  status('#ai-status','ZIP ready: '+result.plan.frames+' frames, '+result.plan.actors.length+' actors.');
 }catch(e){status('#ai-status',String(e));}finally{storyAbort=null;storyButton.disabled=false;}
};
$('#cancel-ai').addEventListener('click',()=>storyAbort?.abort());
