import * as THREE from 'three';
import {snapshotCommand} from './StudioState.js';
export function installEditor({root,scene,host,camera,orbit,workspace,bus,draw,refresh,frame,setViewportCamera,onSelect}){
 let selected=new Set(),clipboard=null,activeCamera=camera,ortho=null;
 const bar=document.createElement('section');bar.className='editor-extra';bar.setAttribute('aria-label','Rig and viewport tools');host.append(bar);
 function button(label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=()=>Promise.resolve().then(fn).catch(e=>{b.title=e.message;console.error(e);});bar.append(b);return b;}
 function controls(){const a=[];root.traverse(o=>{if(o.isBone||o.userData.modelId)a.push(o);});return a;}
 function choose(o,add=false){if(!add)selected.clear();if(selected.has(o)&&add)selected.delete(o);else selected.add(o);workspace?.attach(o);onSelect?.(o);redraw();}
 const ray=new THREE.Raycaster(),point=new THREE.Vector2();
 function pick(e){if(!e.shiftKey&&!e.altKey)return;const rect=host.getBoundingClientRect();point.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);ray.setFromCamera(point,activeCamera);const hits=ray.intersectObjects(controls(),true);const o=hits.map(h=>{let n=h.object;while(n&&!controls().includes(n))n=n.parent;return n;}).find(Boolean);if(o){e.preventDefault();choose(o,e.shiftKey);}}
 host.addEventListener('pointerdown',pick,true);
 const helper=new THREE.Group();scene.add(helper);
 function bones(){helper.clear();for(const o of controls())if(o.parent){const a=new THREE.Vector3(),b=new THREE.Vector3();o.getWorldPosition(a);o.parent.getWorldPosition(b);if(a.distanceToSquared(b)>1e-8){const g=new THREE.BufferGeometry().setFromPoints([a,b]);const m=new THREE.LineBasicMaterial({color:selected.has(o)?0xffcc00:0x55ccff});helper.add(new THREE.Line(g,m));}}}
 function redraw(){for(const l of [...helper.children]){helper.remove(l);l.geometry.dispose();l.material.dispose();}bones();draw();}
 button('العظام',()=>{helper.visible=!helper.visible;redraw();});
 button('نسخ الوضع',()=>{clipboard=[...selected].map(o=>({name:o.name,p:o.position.toArray(),q:o.quaternion.toArray(),s:o.scale.toArray()}));});
 async function pose(type){const nodes=[...selected];if(!nodes.length)throw Error('اختر العظام أولاً');await bus.execute(snapshotCommand(type,nodes,()=>{for(const o of nodes){const c=clipboard?.find(v=>v.name===o.name);if(type==='reset'){o.position.set(0,0,0);o.quaternion.identity();o.scale.set(1,1,1);}else if(c){o.position.fromArray(c.p);o.quaternion.fromArray(c.q);o.scale.fromArray(c.s);if(type==='mirror'){o.position.x*=-1;o.quaternion.y*=-1;o.quaternion.z*=-1;}}}}));refresh();redraw();}
 button('لصق الوضع',()=>pose('paste'));button('عكس الوضع',()=>pose('mirror'));button('تصفير',()=>pose('reset'));
 button('مفتاح',()=>bus.execute(snapshotCommand('key', [...selected],()=>{for(const o of selected){o.userData.aiKeys??=[];const f=frame();o.userData.aiKeys=o.userData.aiKeys.filter(k=>k.frame!==f);o.userData.aiKeys.push({frame:f,position:o.position.toArray(),rotation:o.rotation.toArray().slice(0,3).map(v=>v*180/Math.PI)});}})).then(refresh));
 button('منظور/متعامدة',()=>{if(activeCamera===camera){ortho??=new THREE.OrthographicCamera(-5,5,5,-5,.1,1000);ortho.userData.viewHeight=10;ortho.position.copy(camera.position);ortho.quaternion.copy(camera.quaternion);activeCamera=ortho;}else{camera.position.copy(ortho.position);camera.quaternion.copy(ortho.quaternion);activeCamera=camera;}const aspect=Math.max(.01,host.clientWidth/Math.max(1,host.clientHeight));if(activeCamera===ortho){ortho.left=-5*aspect;ortho.right=5*aspect;ortho.updateProjectionMatrix();}setViewportCamera?.(activeCamera);if(!orbit)return;orbit.object=activeCamera;workspace?.setCamera?.(activeCamera);orbit.update();draw();});
 const panels=[...document.querySelectorAll('.studio>aside')];let prefs={};try{prefs=JSON.parse(localStorage.getItem('studio-panels-v1')||'{}');}catch{}const handles=[];
 panels.forEach((p,i)=>{p.style.minWidth='150px';p.style.maxWidth='45vw';if(prefs[i])p.style.width=prefs[i]+'px';const h=document.createElement('input');h.type='range';h.min='150';h.max='500';h.value=p.clientWidth||240;h.setAttribute('aria-label','حجم اللوحة '+(i+1));h.oninput=()=>{p.style.width=h.value+'px';prefs[i]=Number(h.value);try{localStorage.setItem('studio-panels-v1',JSON.stringify(prefs));}catch{}draw();};p.prepend(h);handles.push(h);});
 return {dispose(){host.removeEventListener('pointerdown',pick,true);bar.remove();handles.forEach(h=>h.remove());for(const l of helper.children){l.geometry.dispose();l.material.dispose();}scene.remove(helper);}};
}
export function instanceBlocks(THREE,objects){const groups=new Map(),result=[];for(const o of objects){if(!o.isMesh||!o.geometry||!o.material)continue;const key=o.geometry.uuid+':'+(Array.isArray(o.material)?o.material.map(m=>m.uuid).join(','):o.material.uuid);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(o);}for(const group of groups.values()){if(group.length<2)continue;const first=group[0],mesh=new THREE.InstancedMesh(first.geometry,first.material,group.length);mesh.name='Shared block instances';group.forEach((o,i)=>{o.updateMatrix();mesh.setMatrixAt(i,o.matrix);});mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();result.push(mesh);}return result;}

/** Partition renderable leaves into bounded world-space groups. Leaves keep their original
 * transforms and materials; moving the world root remains supported. */
export function chunkWorld(world,size=32){
 if(!Number.isFinite(size)||size<4)throw Error('Invalid chunk size');
 world.updateMatrixWorld(true);
 const groups=new Map(),leaves=[];
 world.traverse(o=>{if(o.isMesh&&o.parent===world)leaves.push(o);});
 for(const o of leaves){
  // Split large non-indexed static OBJ geometry into independently culled spatial meshes.
  const g=o.geometry,pos=g?.getAttribute('position');
  if(g&&!g.index&&pos&&pos.count>3000&&!g.groups.length&&!Object.keys(g.morphAttributes).length){
   const parts=new Map();const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
   for(let i=0;i+2<pos.count;i+=3){a.fromBufferAttribute(pos,i);b.fromBufferAttribute(pos,i+1);c.fromBufferAttribute(pos,i+2);const key=[a.x+b.x+c.x,a.y+b.y+c.y,a.z+b.z+c.z].map(n=>Math.floor(n/(3*size))).join(',');if(!parts.has(key))parts.set(key,[]);parts.get(key).push(i,i+1,i+2);}
   if(parts.size>1){for(const [key,indices] of parts){const ng=new THREE.BufferGeometry();for(const [name,attr] of Object.entries(g.attributes)){const values=new attr.array.constructor(indices.length*attr.itemSize);indices.forEach((source,j)=>{for(let k=0;k<attr.itemSize;k++)values[j*attr.itemSize+k]=attr.array[source*attr.itemSize+k];});ng.setAttribute(name,new THREE.BufferAttribute(values,attr.itemSize,attr.normalized));}ng.computeBoundingBox();ng.computeBoundingSphere();const mesh=new THREE.Mesh(ng,o.material);mesh.name=o.name+' '+key;mesh.matrix.copy(o.matrix);mesh.matrixAutoUpdate=o.matrixAutoUpdate;if(o.matrixAutoUpdate){mesh.position.copy(o.position);mesh.quaternion.copy(o.quaternion);mesh.scale.copy(o.scale);}world.add(mesh);leaves.push(mesh);}world.remove(o);g.dispose();continue;}
  }
  o.geometry.computeBoundingBox();const center=o.geometry.boundingBox?.getCenter(new THREE.Vector3());if(!center)continue;
  o.updateMatrix();center.applyMatrix4(o.matrix);
  const key=[center.x,center.y,center.z].map(n=>Math.floor(n/size)).join(',');
  let chunk=groups.get(key);if(!chunk){chunk=new THREE.Group();chunk.name='Chunk '+key;chunk.userData.chunk=true;groups.set(key,chunk);}
  o.removeFromParent();chunk.add(o);o.frustumCulled=true;
 }
 for(const chunk of groups.values()){world.add(chunk);chunk.frustumCulled=true;}
 world.userData.chunkCount=groups.size;return groups.size;
}

// Batch only direct, static meshes sharing exact geometry and material. Preserve source
// names in instance metadata; leave unique or animated meshes untouched.
export function optimizeInstances(world){
 const batches=new Map();let saved=0;
 world.traverse(parent=>{const groups=new Map();for(const o of [...parent.children]){
  if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh||!o.geometry||!o.material||o.children.length||Object.keys(o.userData).length||o.morphTargetInfluences||!o.visible||o.renderOrder!==0||o.layers.mask!==1||o.onBeforeRender!==THREE.Object3D.prototype.onBeforeRender||o.onAfterRender!==THREE.Object3D.prototype.onAfterRender||[].concat(o.material).some(m=>m.transparent)||o.castShadow||o.receiveShadow)continue;
  const key=o.geometry.uuid+':'+[].concat(o.material).map(m=>m.uuid).join(',');
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(o);
 }
 for(const group of groups.values()){if(group.length<2)continue;const first=group[0],mesh=new THREE.InstancedMesh(first.geometry,first.material,group.length);mesh.name='Shared block instances';mesh.userData.instanceNames=group.map(o=>o.name);mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;group.forEach((o,i)=>{o.updateMatrix();mesh.setMatrixAt(i,o.matrix);parent.remove(o);});mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingBox();mesh.computeBoundingSphere();parent.add(mesh);saved+=group.length-1;batches.set(mesh.uuid,group.length);}
 });world.userData.instancedDrawCallsSaved=saved;return saved;
}
