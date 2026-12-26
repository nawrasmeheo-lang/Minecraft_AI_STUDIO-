import * as THREE from 'three';
import {LOW_MEMORY,scanPageSize,yieldToUI} from './core/Performance.js';
import { invoke } from '@tauri-apps/api/core';

const root = document.querySelector('#app');
const canvas = document.createElement('canvas');
root.append(canvas);
try {
 const renderer = new THREE.WebGLRenderer({canvas, antialias:false, powerPreference:'low-power'});
 renderer.setPixelRatio(LOW_MEMORY.pixelRatio);
 const scene = new THREE.Scene();
 scene.background = new THREE.Color(0x202830);
 const camera = new THREE.PerspectiveCamera(50,1,0.1,100);
 camera.position.set(3,2,4); camera.lookAt(0,0,0);
 const geometry = new THREE.BoxGeometry();
 const material = new THREE.MeshBasicMaterial({color:0x55bb77,wireframe:true});
 scene.add(new THREE.Mesh(geometry,material));
 function draw() {
  const w = Math.max(1,root.clientWidth), h = Math.max(1,root.clientHeight);
  renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix(); renderer.render(scene,camera);
 }
 const observer = new ResizeObserver(draw);
 observer.observe(root); draw();
 window.addEventListener('pagehide',()=>{observer.disconnect();geometry.dispose();material.dispose();renderer.dispose();},{once:true});
} catch(e) { root.textContent='WebGL unavailable: '+e.message; }
export async function scanModels(folder, onPage, {signal,pageSize=LOW_MEMORY.maxScanPage}={}) {
 const id=await invoke('start_scan',{folder});
 try { for (;;) { if(signal?.aborted)throw new DOMException('Aborted','AbortError');const page=await invoke('scan_page',{scanId:id,limit:scanPageSize(pageSize)}); await onPage(page.names); if(page.done) break;await yieldToUI(signal); } }
 finally { await invoke('close_scan',{scanId:id}); }
}
export async function createProjectArchive(files) {
 const {default:JSZip}=await import('jszip');
 const zip=new JSZip();
 for(const [name,content] of Object.entries(files)) zip.file(name,content);
 return zip.generateAsync({type:'blob',compression:'STORE'});
}
export {invoke};

import {createStoryWorkspace,validatePlan} from './core/StoryDirector.js';
import {attachDialogue} from './core/StoryDialogue.js';
const initial={fps:24,shots:[{seconds:4,actors:[],blocks:[],camera:[],dialogue:[]}]};
let workspace=createStoryWorkspace(initial),selected=0;
const panel=document.createElement('section');panel.dir='rtl';panel.setAttribute('aria-label','محرر القصة');root.append(panel);
const status=document.createElement('p'),list=document.createElement('div'),editor=document.createElement('textarea'),toolbar=document.createElement('div');
editor.rows=14;editor.setAttribute('aria-label','بيانات المشهد JSON');panel.append(toolbar,list,editor,status);
let timer;
function show(message=''){const p=workspace.read();selected=Math.min(selected,p.shots.length-1);list.replaceChildren();p.shots.forEach((shot,i)=>{const b=document.createElement('button');b.textContent='مشهد '+(i+1)+' — '+shot.seconds+'ث';b.disabled=i===selected;b.onclick=()=>{selected=i;show();};list.append(b);});editor.value=JSON.stringify(p.shots[selected],null,2);status.textContent=message||p.shots.length+' مشهد';}
async function save(){try{const {store}=await import('@tauri-apps/plugin-store');const disk=await store.load('story-autosave.json',{autoSave:false,defaults:{}});await disk.set('plan',workspace.read());await disk.save();status.textContent='تم الحفظ على القرص';}catch(e){status.textContent='تعذر الحفظ: '+e.message;}}
function schedule(){clearTimeout(timer);timer=setTimeout(save,700);}
function action(label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=()=>{try{fn();show();schedule();}catch(e){status.textContent=e.message;}};toolbar.append(b);}
action('تطبيق المشهد',()=>{const shot=JSON.parse(editor.value);const plan=workspace.read();plan.shots[selected]=shot;validatePlan(plan);attachDialogue(plan);workspace.replaceShot(selected,shot);});
action('إضافة',()=>{workspace.insertShot(selected+1,{seconds:4,actors:[],blocks:[],camera:[],dialogue:[]});selected++;});
action('نسخ',()=>{workspace.duplicateShot(selected);selected++;});
action('حذف',()=>{workspace.removeShot(selected);selected=Math.max(0,selected-1);});
action('للأعلى',()=>{workspace.moveShot(selected,selected-1);selected--;});
action('للأسفل',()=>{workspace.moveShot(selected,selected+1);selected++;});
action('تراجع',()=>workspace.undo());action('إعادة',()=>workspace.redo());action('حفظ الآن',()=>save());
action('حوار مثال',()=>{const p=workspace.read(),shot=p.shots[selected];if(!shot.actors.length)throw Error('أضف شخصية أولاً');shot.dialogue=[...(shot.dialogue||[]),{actor:shot.actors[0].id,text:'مرحبا',start:0,end:Math.min(2,shot.seconds)}];attachDialogue(p);workspace.replaceShot(selected,shot);});
try{const {store}=await import('@tauri-apps/plugin-store');const disk=await store.load('story-autosave.json',{autoSave:false,defaults:{}});const saved=await disk.get('plan');if(saved)workspace=createStoryWorkspace(validatePlan(saved));show(saved?'استعيدت القصة المحفوظة':'');}catch(e){show('تعذر استعادة الحفظ: '+e.message);}
