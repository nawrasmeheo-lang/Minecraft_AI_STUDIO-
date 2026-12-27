import * as THREE from 'three';
import {TransformControls} from 'three/examples/jsm/controls/TransformControls.js';
import {SetTransformCommand} from './StudioState.js';
export function mountWorkspace({host,scene,camera,renderer,orbit,store,bus,draw,select,getSelected,refresh}){
 const modes=[['animation','التحريك'],['rig','الربط'],['face','الوجه'],['world','العالم'],['camera','الكاميرا'],['ai','المساعد'],['light','الإضاءة'],['project','المشروع']];
 const nav=document.createElement('nav');nav.className='workspace-tabs';nav.setAttribute('aria-label','مساحات العمل');
 const tools=document.createElement('div');tools.className='viewport-tools';host.parentElement.append(tools);
 const gizmo=new TransformControls(camera,renderer.domElement);const helper=gizmo.getHelper();scene.add(helper);gizmo.enabled=false;
 let before=null,dragging=false;const read=o=>({position:o.position.toArray(),rotation:o.rotation.toArray().slice(0,3),scale:o.scale.toArray()});
 const apply=(o,v)=>{o.position.fromArray(v.position);o.rotation.set(...v.rotation);o.scale.fromArray(v.scale);};
 gizmo.addEventListener('dragging-changed',e=>{dragging=e.value;orbit.enabled=!e.value;if(e.value&&gizmo.object)before=read(gizmo.object);});
 gizmo.addEventListener('objectChange',draw);
 gizmo.addEventListener('mouseUp',async()=>{const o=gizmo.object;if(!o||!before)return;const start=before,end=read(o);before=null;apply(o,start);if(JSON.stringify(start)!==JSON.stringify(end)){try{await bus.execute(new SetTransformCommand(o.uuid,end));refresh();}catch(e){apply(o,start);console.error(e);}}});
 function attach(o){if(!o||o.userData.transformLocked){gizmo.detach();gizmo.enabled=false;}else{if(!store.registry.objects.has(o.uuid))store.registry.register(o.uuid,o);gizmo.attach(o);gizmo.enabled=true;}draw();}
 function button(label,title,fn){const b=document.createElement('button');b.textContent=label;b.title=title;b.setAttribute('aria-label',title);b.onclick=fn;tools.append(b);return b;}
 const buttons={translate:button('↔','تحريك',()=>mode('translate')),rotate:button('↻','تدوير',()=>mode('rotate')),scale:button('□','تحجيم',()=>mode('scale'))};
 function mode(value){gizmo.setMode(value);for(const [key,b] of Object.entries(buttons))b.setAttribute('aria-pressed',String(key===value));}
 mode('translate');button('محلي/عالمي','تبديل المحاور المحلية والعالمية',()=>gizmo.setSpace(gizmo.space==='local'?'world':'local'));
 button('التقاط','تبديل التقاط الشبكة',()=>{const enabled=gizmo.translationSnap==null;gizmo.setTranslationSnap(enabled?.25:null);gizmo.setRotationSnap(enabled?Math.PI/12:null);});
 const quality=document.createElement('select');quality.setAttribute('aria-label','جودة العرض');for(const [id,label] of [['low','منخفضة'],['balanced','متوازنة'],['high','عالية']])quality.add(new Option(label,id));tools.append(quality);
 const profiles={low:.75,balanced:1,high:1.5};function setQuality(){renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,profiles[quality.value]));renderer.setSize(Math.max(1,host.clientWidth),Math.max(1,host.clientHeight),false);draw();try{localStorage.setItem('studio-quality',quality.value);}catch{}}
 try{quality.value=localStorage.getItem('studio-quality')||'low';}catch{}setQuality();quality.onchange=setQuality;
 for(const [id,label] of modes){const b=document.createElement('button');b.textContent=label;b.dataset.mode=id;b.setAttribute('aria-pressed','false');nav.append(b);b.onclick=()=>{for(const item of nav.children)item.setAttribute('aria-pressed',String(item===b));tools.dataset.workspace=id;host.parentElement.dataset.workspace=id;host.closest('.studio').dataset.mobilePanel=id==='project'?'scene':'tools';};}
 document.querySelector('.studio>header').after(nav);nav.firstElementChild.click();const panelToggle=document.createElement('button');panelToggle.textContent='المشهد / الأدوات';panelToggle.setAttribute('aria-label','تبديل لوحة المشهد والأدوات');panelToggle.onclick=()=>{const studio=host.closest('.studio');studio.dataset.mobilePanel=studio.dataset.mobilePanel==='scene'?'tools':'scene';panelToggle.setAttribute('aria-pressed',String(studio.dataset.mobilePanel==='scene'));panelToggle.textContent=studio.dataset.mobilePanel==='scene'?'إظهار الأدوات':'إظهار المشهد';};panelToggle.setAttribute('aria-pressed','false');panelToggle.textContent='إظهار المشهد';document.querySelector('.studio>header').append(panelToggle);
 const bounds=new THREE.Box3();button('تأطير','تركيز على المحدد',()=>{const o=getSelected();if(!o)return;bounds.setFromObject(o);if(bounds.isEmpty())return;const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());orbit.target.copy(center);camera.position.copy(center).add(new THREE.Vector3(1,1,1).normalize().multiplyScalar(Math.max(2,size.length())));orbit.update();draw();});
 button('الشبكة','إظهار أو إخفاء الشبكة',()=>{const grid=scene.children.find(o=>o.isGridHelper);if(grid)grid.visible=!grid.visible;draw();});
 const axis=new THREE.AxesHelper(1.5);scene.add(axis);button('المحاور','إظهار أو إخفاء المحاور',()=>{axis.visible=!axis.visible;draw();});
 function keyboard(e){if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.target.isContentEditable)return;if(e.key==='w')mode('translate');if(e.key==='e')mode('rotate');if(e.key==='r')mode('scale');if(e.key==='Escape'&&dragging&&before&&gizmo.object){apply(gizmo.object,before);gizmo.detach();attach(getSelected());before=null;draw();}if(e.ctrlKey&&e.key.toLowerCase()==='z'){e.preventDefault();(e.shiftKey?bus.redo():bus.undo()).then(refresh).catch(console.error);}}
 window.addEventListener('keydown',keyboard);
 return {attach,setCamera(next){gizmo.camera=next;gizmo.raycaster.camera=next;},get dragging(){return dragging;},dispose(){window.removeEventListener('keydown',keyboard);gizmo.dispose();scene.remove(helper,axis);axis.geometry.dispose();axis.material.dispose();nav.remove();tools.remove();}};
}
