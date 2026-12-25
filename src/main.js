import * as THREE from 'three';
import JSZip from 'jszip';
import { invoke } from '@tauri-apps/api/core';
const root=document.querySelector('#app');
const canvas=document.createElement('canvas');
root.append(canvas);
try {
 const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'low-power'});
 renderer.setPixelRatio(1);
 const scene=new THREE.Scene(); scene.background=new THREE.Color(0x202830);
 const camera=new THREE.PerspectiveCamera(50,1,0.1,100); camera.position.set(3,2,4); camera.lookAt(0,0,0);
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial({color:0x55bb77,wireframe:true})); scene.add(mesh);
 function draw(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.render(scene,camera);}
 window.addEventListener('resize',draw); draw();
} catch(e){root.textContent='WebGL unavailable: '+e.message;}
export { JSZip, invoke };
