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
