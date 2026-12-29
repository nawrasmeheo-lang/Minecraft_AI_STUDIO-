import * as THREE from 'three';
import {TransformControls} from 'three/examples/jsm/controls/TransformControls.js';
import {SetTransformCommand} from './StudioState.js';
export function mountWorkspace({host,scene,camera,renderer,orbit,store,bus,draw,select,getSelected,refresh}){
 const studio=host.closest('.studio');
 const nav=document.createElement('nav');nav.className='workspace-tabs';nav.setAttribute('aria-label','مساحات العمل');
 const tools=document.createElement('div');tools.className='viewport-tools';host.parentElement.append(tools);
 const modes=[['scene','المشهد'],['animation','التحريك'],['characters','الشخصيات والحركات'],['camera','الكاميرا']];
 const cameraShelf=document.createElement('div');cameraShelf.className='camera-shelf';cameraShelf.setAttribute('aria-label','زوايا الكاميرا');
 const cameraViews=[['perspective','منظور'],['front','أمامي'],['side','جانبي'],['top','علوي']];
 const viewButtons=[];
 for(const [id,label] of cameraViews){const b=document.createElement('button');b.textContent=label;b.type='button';b.setAttribute('aria-pressed',String(id==='perspective'));b.title='زاوية '+label;b.onclick=()=>{const target=orbit.target.clone();const distance=Math.max(4,camera.position.distanceTo(target));const offsets={perspective:new THREE.Vector3(1,0.8,1).normalize(),front:new THREE.Vector3(0,0,1),side:new THREE.Vector3(1,0,0),top:new THREE.Vector3(0,1,0)};camera.position.copy(target).add(offsets[id].clone().multiplyScalar(distance));camera.up.copy(id==='top'?new THREE.Vector3(0,0,-1):new THREE.Vector3(0,1,0));camera.lookAt(target);orbit.update();draw();for(const [key,button] of viewButtons)button.setAttribute('aria-pressed',String(key===id));};cameraShelf.append(b);viewButtons.push([id,b]);}
 tools.after(cameraShelf);
 function setWorkspace(id){studio.dataset.workspace=id;for(const button of nav.children)button.setAttribute('aria-pressed',String(button.dataset.workspace===id));}
 for(const [id,label] of modes){const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.workspace=id;b.setAttribute('aria-pressed','false');b.onclick=()=>setWorkspace(id);nav.append(b);}
 studio.querySelector('header').after(nav);setWorkspace('scene');
 const gizmo=new TransformControls(camera,renderer.domElement);const helper=gizmo.getHelper();scene.add(helper);gizmo.enabled=false;
 let before=null,dragging=false;const read=o=>({position:o.position.toArray(),rotation:o.rotation.toArray().slice(0,3),scale:o.scale.toArray()});
 const apply=(o,v)=>{o.position.fromArray(v.position);o.rotation.set(...v.rotation);o.scale.fromArray(v.scale);};
 gizmo.addEventListener('dragging-changed',e=>{dragging=e.value;orbit.enabled=!e.value;if(e.value&&gizmo.object)before=read(gizmo.object);});
 gizmo.addEventListener('objectChange',draw);
 gizmo.addEventListener('mouseUp',async()=>{const o=gizmo.object;if(!o||!before)return;const start=before,end=read(o);before=null;apply(o,start);if(JSON.stringify(start)!==JSON.stringify(end)){try{await bus.execute(new SetTransformCommand(o.uuid,end));refresh();}catch(e){apply(o,start);console.error(e);}}});
 function attach(o){if(!o||o.userData.transformLocked){gizmo.detach();gizmo.enabled=false;}else{if(!store.registry.objects.has(o.uuid))store.registry.register(o.uuid,o);gizmo.attach(o);gizmo.enabled=true;}draw();}
 function button(label,title,fn){const b=document.createElement('button');b.textContent=label;b.title=title;b.setAttribute('aria-label',title);b.onclick=fn;tools.append(b);return b;}
 const buttons={translate:button('↔','تحريك (W)',()=>mode('translate')),rotate:button('↻','تدوير (E)',()=>mode('rotate')),scale:button('□','تحجيم (R)',()=>mode('scale'))};
 function mode(value){gizmo.setMode(value);for(const [key,b] of Object.entries(buttons))b.setAttribute('aria-pressed',String(key===value));}
 mode('translate');button('محلي/عالمي','تبديل المحاور المحلية والعالمية',()=>gizmo.setSpace(gizmo.space==='local'?'world':'local'));
 button('التقاط','تبديل التقاط الشبكة',()=>{const enabled=gizmo.translationSnap==null;gizmo.setTranslationSnap(enabled?.25:null);gizmo.setRotationSnap(enabled?Math.PI/12:null);});
 const quality=document.createElement('select');quality.setAttribute('aria-label','جودة العرض');quality.title='جودة عرض المشهد — اختر ما يناسب أداء جهازك';for(const [id,label] of [['low','منخفضة'],['balanced','متوازنة'],['high','عالية']])quality.add(new Option(label,id));tools.append(quality);
 const profiles={low:.75,balanced:1,high:1.5};function setQuality(){renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,profiles[quality.value]));renderer.setSize(Math.max(1,host.clientWidth),Math.max(1,host.clientHeight),false);draw();try{localStorage.setItem('studio-quality',quality.value);}catch{}}
 try{quality.value=localStorage.getItem('studio-quality')||'balanced';}catch{quality.value='balanced';}if(!profiles[quality.value])quality.value='balanced';setQuality();quality.onchange=setQuality;
 const bounds=new THREE.Box3();button('تأطير','تركيز على المحدد',()=>{const o=getSelected();if(!o)return;bounds.setFromObject(o);if(bounds.isEmpty())return;const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());orbit.target.copy(center);camera.position.copy(center).add(new THREE.Vector3(1,1,1).normalize().multiplyScalar(Math.max(2,size.length())));orbit.update();draw();});
 button('الشبكة','إظهار أو إخفاء الشبكة',()=>{const grid=scene.children.find(o=>o.isGridHelper);if(grid)grid.visible=!grid.visible;draw();});
 const axis=new THREE.AxesHelper(1.5);scene.add(axis);button('المحاور','إظهار أو إخفاء المحاور',()=>{axis.visible=!axis.visible;draw();});
 function keyboard(e){if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.target.isContentEditable)return;if(e.key==='w')mode('translate');if(e.key==='e')mode('rotate');if(e.key==='r')mode('scale');if(e.key==='Escape'&&dragging&&before&&gizmo.object){apply(gizmo.object,before);gizmo.detach();attach(getSelected());before=null;draw();}if(e.ctrlKey&&e.key.toLowerCase()==='z'){e.preventDefault();(e.shiftKey?bus.redo():bus.undo()).then(refresh).catch(console.error);}}
 window.addEventListener('keydown',keyboard);
 return {attach,setCamera(next){gizmo.camera=next;gizmo.raycaster.camera=next;},get dragging(){return dragging;},dispose(){window.removeEventListener('keydown',keyboard);gizmo.dispose();scene.remove(helper,axis);axis.geometry.dispose();axis.material.dispose();nav.remove();cameraShelf.remove();tools.remove();}};
}
