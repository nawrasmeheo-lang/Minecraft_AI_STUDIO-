import * as THREE from 'three';
import {TransformControls} from 'three/examples/jsm/controls/TransformControls.js';
import {SetTransformCommand} from './StudioState.js';
import {createSceneEditingCommands} from './SceneEditingTools.js';

export function mountWorkspace({host,scene,root,camera,renderer,orbit,store,bus,draw,select,getSelected,refresh,selectObject=()=>{},onError=()=>{}}){
 const studio=host.closest('.studio');
 const nav=document.createElement('nav');nav.className='workspace-tabs';nav.setAttribute('aria-label','مساحات العمل');
 const tools=document.createElement('div');tools.className='viewport-tools';host.parentElement.append(tools);
 const modes=[['scene','المشهد'],['animation','التحريك'],['characters','الشخصيات والحركات'],['camera','الكاميرا']];
 const cameraShelf=document.createElement('div');cameraShelf.className='camera-shelf';cameraShelf.setAttribute('aria-label','زوايا الكاميرا');
 const cameraViews=[['perspective','منظور'],['front','أمامي'],['side','جانبي'],['top','علوي']];
 const viewButtons=[];
 for(const [id,label] of cameraViews){
  const b=document.createElement('button');b.textContent=label;b.type='button';b.setAttribute('aria-pressed','false');
  b.onclick=()=>{const target=orbit.target.clone(),distance=Math.max(4,camera.position.distanceTo(target));const offsets={perspective:new THREE.Vector3(1,.8,1).normalize(),front:new THREE.Vector3(0,0,1),side:new THREE.Vector3(1,0,0),top:new THREE.Vector3(0,1,0)};camera.position.copy(target).add(offsets[id].clone().multiplyScalar(distance));camera.up.copy(id==='top'?new THREE.Vector3(0,0,-1):new THREE.Vector3(0,1,0));camera.lookAt(target);orbit.update();draw();for(const [key,button] of viewButtons)button.setAttribute('aria-pressed',String(key===id));try{localStorage.setItem('studio-camera-view',id);}catch{};};
  cameraShelf.append(b);viewButtons.push([id,b]);
 }
 tools.after(cameraShelf);
 function setWorkspace(id){if(!modes.some(([key])=>key===id))id='scene';studio.dataset.workspace=id;for(const button of nav.children)button.setAttribute('aria-pressed',String(button.dataset.workspace===id));try{localStorage.setItem('studio-workspace',id);}catch{}}
 for(const [id,label] of modes){const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.workspace=id;b.setAttribute('aria-pressed','false');b.setAttribute('aria-keyshortcuts','Alt+'+(modes.findIndex(x=>x[0]===id)+1));b.onclick=()=>setWorkspace(id);nav.append(b);}
 studio.querySelector('header').after(nav);let savedWorkspace='scene';try{savedWorkspace=localStorage.getItem('studio-workspace')||'scene';}catch{}setWorkspace(savedWorkspace);
 const gizmo=new TransformControls(camera,renderer.domElement),helper=gizmo.getHelper();scene.add(helper);gizmo.enabled=false;
 let before=null,dragging=false;
 const read=o=>({position:o.position.toArray(),rotation:o.rotation.toArray().slice(0,3),scale:o.scale.toArray()});
 const apply=(o,v)=>{o.position.fromArray(v.position);o.rotation.set(...v.rotation);o.scale.fromArray(v.scale);};
 gizmo.addEventListener('dragging-changed',e=>{dragging=e.value;orbit.enabled=!e.value;if(e.value&&gizmo.object)before=read(gizmo.object);});
 gizmo.addEventListener('objectChange',draw);
 gizmo.addEventListener('mouseUp',async()=>{const o=gizmo.object;if(!o||!before)return;const start=before,end=read(o);before=null;apply(o,start);if(JSON.stringify(start)!==JSON.stringify(end)){try{await bus.execute(new SetTransformCommand(o.uuid,end));refresh();}catch(e){apply(o,start);console.error(e);onError(e);}}});
 function attach(o){if(!o||o===root||o.userData.transformLocked){gizmo.detach();gizmo.enabled=false;}else{if(!store.registry.objects.has(o.uuid))store.registry.register(o.uuid,o);gizmo.attach(o);gizmo.enabled=true;}draw();}
 function button(label,title,fn){const b=document.createElement('button');b.textContent=label;b.title=title;b.setAttribute('aria-label',title);b.type='button';b.onclick=fn;tools.append(b);return b;}
 const buttons={translate:button('↔','تحريك (W)',()=>mode('translate')),rotate:button('↻','تدوير (E)',()=>mode('rotate')),scale:button('□','تحجيم (R)',()=>mode('scale'))};
 function mode(value){gizmo.setMode(value);for(const [key,b] of Object.entries(buttons))b.setAttribute('aria-pressed',String(key===value));}
 mode('translate');
 button('محلي/عالمي','تبديل المحاور المحلية والعالمية',()=>gizmo.setSpace(gizmo.space==='local'?'world':'local'));
 let snapping=false;
 const snapButton=button('التقاط: متوقف','تبديل التقاط الشبكة',()=>{snapping=!snapping;gizmo.setTranslationSnap(snapping?.25:null);gizmo.setRotationSnap(snapping?Math.PI/12:null);snapButton.textContent='التقاط: '+(snapping?'مفعّل':'متوقف');snapButton.setAttribute('aria-pressed',String(snapping));});
 const sceneCommands=createSceneEditingCommands({root,registry:store.registry});
 const runSceneAction=async action=>{try{await action();refresh();draw();}catch(error){onError(error);}};
 const duplicateButton=button('نسخ المحدد','نسخ العنصر المحدد (Ctrl/Cmd+D)',()=>runSceneAction(async()=>{const selected=getSelected();if(!selected)throw new Error('اختر عنصراً أولاً');const copy=await bus.execute(sceneCommands.duplicate(selected));selectObject(copy);}));
 duplicateButton.setAttribute('aria-keyshortcuts','Control+D Meta+D');
 const deleteButton=button('حذف المحدد','حذف العنصر المحدد (Delete)',()=>runSceneAction(async()=>{const selected=getSelected();if(!selected)throw new Error('اختر عنصراً أولاً');await bus.execute(sceneCommands.remove(selected));selectObject(null);}));
 deleteButton.setAttribute('aria-keyshortcuts','Delete Backspace');
 const clearSelectionButton=button('إلغاء التحديد','إلغاء تحديد العنصر الحالي (Escape)',()=>selectObject(null));
 clearSelectionButton.setAttribute('aria-keyshortcuts','Escape');
 const parentButton=button('الأب','تحديد العنصر الأب ([)',()=>{const selected=getSelected();if(selected?.parent&&selected.parent!==root)selectObject(selected.parent);});
 parentButton.setAttribute('aria-keyshortcuts','[');
 const childButton=button('الابن','تحديد أول عنصر فرعي (])',()=>{const selected=getSelected();if(selected?.children?.length)selectObject(selected.children.find(child=>child.visible)??selected.children[0]);});
 childButton.setAttribute('aria-keyshortcuts',']');
 const lockButton=button('قفل التحويل','منع تحريك أو تدوير أو تحجيم العنصر المحدد',()=>runSceneAction(async()=>{const selected=getSelected();if(!selected)throw new Error('اختر عنصراً أولاً');await bus.execute(sceneCommands.setTransformLocked(selected));syncGizmoSelection();updateLockButton();}));
 function updateLockButton(){const locked=Boolean(getSelected()?.userData?.transformLocked);lockButton.textContent=locked?'فتح التحويل':'قفل التحويل';lockButton.setAttribute('aria-pressed',String(locked));}
 function syncGizmoSelection(){const selected=getSelected();let inside=false;for(let node=selected;node;node=node.parent)if(node===root){inside=true;break;}if(!selected||selected===root||!inside||selected.userData.transformLocked){gizmo.detach();gizmo.enabled=false;}else{if(gizmo.object!==selected)gizmo.attach(selected);gizmo.enabled=true;}updateLockButton();draw();}
 store.addEventListener('change',syncGizmoSelection);
 const quality=document.createElement('select');quality.setAttribute('aria-label','جودة العرض');quality.title='جودة العرض';for(const [id,label] of [['low','أداء'],['balanced','متوازن'],['high','تفاصيل']])quality.add(new Option(label,id));tools.append(quality);
 const profiles={low:.75,balanced:1,high:1.5};
 function setQuality(){renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,profiles[quality.value]));renderer.setSize(Math.max(1,host.clientWidth),Math.max(1,host.clientHeight),false);draw();try{localStorage.setItem('studio-quality',quality.value);}catch{}}
 try{quality.value=localStorage.getItem('studio-quality')||'balanced';}catch{quality.value='balanced';}setQuality();quality.onchange=setQuality;
 const bounds=new THREE.Box3(),sphere=new THREE.Sphere();
 function frameBounds(box){
  if(box.isEmpty())return false;bounds.copy(box);bounds.getBoundingSphere(sphere);const center=sphere.center,radius=Math.max(.5,sphere.radius);
  const direction=camera.position.clone().sub(orbit.target);if(direction.lengthSq()<1e-8)direction.set(1,.8,1);direction.normalize();
  const fov=THREE.MathUtils.degToRad(camera.fov||50),distance=(radius/Math.sin(fov/2))*1.2;
  orbit.target.copy(center);camera.position.copy(center).addScaledVector(direction,distance);
  camera.near=Math.max(.01,distance/1000);camera.far=Math.max(1000,distance*20);camera.updateProjectionMatrix();orbit.update();draw();return true;
 }
 function frameObject(object){if(!object)return false;const box=new THREE.Box3().setFromObject(object);return frameBounds(box);}
 function frameAll(){const box=new THREE.Box3();scene.traverse(object=>{if(object.isMesh||object.isInstancedMesh)box.expandByObject(object);});return frameBounds(box);}
 button('تأطير المحدد','تركيز الكاميرا على العنصر المحدد (F)',()=>frameObject(getSelected()));
 button('تأطير الكل','إظهار كامل محتوى المشهد',frameAll);
 let isolated=null;
 const isolateButton=button('عزل المحدد','إخفاء بقية العناصر مؤقتاً',()=>{
  if(isolated){for(const [object,visible] of isolated)if(object)object.visible=visible;isolated=null;isolateButton.textContent='عزل المحدد';isolateButton.setAttribute('aria-pressed','false');draw();return;}
  const selected=getSelected();if(!selected)return;
  const keep=new Set();for(let node=selected;node;node=node.parent)keep.add(node);selected.traverse(node=>keep.add(node));
  isolated=new Map();scene.traverse(object=>{if(object===scene||object===helper||object.isGridHelper||object.isAxesHelper)return;isolated.set(object,object.visible);if(!keep.has(object))object.visible=false;});
  isolateButton.textContent='إظهار الكل';isolateButton.setAttribute('aria-pressed','true');draw();
 });
 button('الشبكة','إظهار أو إخفاء الشبكة',()=>{const grid=scene.children.find(o=>o.isGridHelper);if(grid)grid.visible=!grid.visible;draw();});
 const axis=new THREE.AxesHelper(1.5);scene.add(axis);button('المحاور','إظهار أو إخفاء المحاور',()=>{axis.visible=!axis.visible;draw();});
 const presentationButton=button('عرض موسّع','إخفاء اللوحات والخط الزمني لتوسيع نافذة العرض',()=>{studio.dataset.presentation=String(studio.dataset.presentation!=='true');presentationButton.textContent=studio.dataset.presentation==='true'?'عودة للواجهة':'عرض موسّع';presentationButton.setAttribute('aria-pressed',studio.dataset.presentation);try{localStorage.setItem('studio-presentation',studio.dataset.presentation);}catch{}});
 function keyboard(e){
  if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.target.isContentEditable||e.target.closest?.('[contenteditable="true"]'))return;
  const key=e.key.toLowerCase();
  if(e.altKey&&['1','2','3','4'].includes(e.key)){e.preventDefault();setWorkspace(modes[Number(e.key)-1][0]);}
  if(key==='w')mode('translate');if(key==='e')mode('rotate');if(key==='r')mode('scale');
  if(key==='f'&&!e.altKey)frameObject(getSelected());
  if((e.ctrlKey||e.metaKey)&&key==='d'){e.preventDefault();runSceneAction(async()=>{const selected=getSelected();if(!selected)throw new Error('اختر عنصراً أولاً');const copy=await bus.execute(sceneCommands.duplicate(selected));selectObject(copy);});}
  if((e.key==='Delete'||e.key==='Backspace')&&!e.ctrlKey&&!e.metaKey&&!dragging){e.preventDefault();runSceneAction(async()=>{const selected=getSelected();if(!selected)throw new Error('اختر عنصراً أولاً');await bus.execute(sceneCommands.remove(selected));selectObject(null);});}
  if(e.key==='['){const selected=getSelected();if(selected?.parent&&selected.parent!==root)selectObject(selected.parent);}
  if(e.key===']'){const selected=getSelected();if(selected?.children?.length)selectObject(selected.children.find(child=>child.visible)??selected.children[0]);}
  if(e.key==='Escape'&&studio.dataset.presentation==='true'){studio.dataset.presentation='false';presentationButton.textContent='عرض موسّع';presentationButton.setAttribute('aria-pressed','false');try{localStorage.setItem('studio-presentation','false');}catch{}}
  else if(e.key==='Escape'&&dragging&&before&&gizmo.object){apply(gizmo.object,before);gizmo.detach();attach(getSelected());before=null;draw();}
  else if(e.key==='Escape'&&!dragging)selectObject(null);
  if((e.ctrlKey||e.metaKey)&&key==='z'){e.preventDefault();(e.shiftKey?bus.redo():bus.undo()).then(refresh).catch(console.error);}
 }
 try{const savedView=localStorage.getItem('studio-camera-view');if(cameraViews.some(([id])=>id===savedView))viewButtons.find(([id])=>id===savedView)?.[1].click();const savedPresentation=localStorage.getItem('studio-presentation');if(savedPresentation==='true')presentationButton.click();}catch{}
 window.addEventListener('keydown',keyboard);
 return {attach,setCamera(next){gizmo.camera=next;gizmo.raycaster.camera=next;},get dragging(){return dragging;},dispose(){window.removeEventListener('keydown',keyboard);store.removeEventListener('change',syncGizmoSelection);if(isolated)for(const [object,visible] of isolated)object.visible=visible;gizmo.dispose();scene.remove(helper,axis);axis.geometry.dispose();axis.material.dispose();nav.remove();cameraShelf.remove();tools.remove();}};
}
