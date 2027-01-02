import {subdivideTriangles,moveTriangleComponent} from './MeshEditOps.js';
import * as THREE from 'three';
import {editPlanarFace,weldGeometry,extractPlanarFace,bevelPlanarFace} from './VoxelModelOps.js';
import {OBJExporter} from 'three/examples/jsm/exporters/OBJExporter.js';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {createModelPreset} from './ModelPresets.js';
export function mountSimpleModeler({host,getRoot,store,bus,refresh}) {
 const panel=document.createElement('details');const title=document.createElement('summary');title.textContent='نمذجة سريعة';panel.append(title);host.append(panel);
 const make=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;panel.append(e);return e;};
 const name=make('input');name.placeholder='اسم المجسم';name.value='مجسم جديد';
 const color=make('input');color.type='color';color.value='#90734c';
 const preset=make('select');for(const [v,t] of [['box','مكعب'],['table','طاولة'],['stall','كشك'],['bench','مقعد'],['crate','صندوق'],['sphere','كرة'],['cylinder','أسطوانة'],['stairs','درج'],['wall','جدار مع فتحة'],['roof','سقف جملوني'],['arch','قوس'],['pillar','عمود']]){const o=document.createElement('option');o.value=v;o.textContent=t;preset.append(o);}
 const dimensions={};
 for(const [key,label] of [['width','العرض'],['height','الارتفاع'],['depth','العمق']]){
  const field=make('label',label),input=document.createElement('input');input.type='number';input.min='0.1';input.max='64';input.step='0.1';input.value='2';input.title=label;input.setAttribute('aria-label',label);field.append(input);dimensions[key]=input;
 }
 const updateDimensionFields=()=>{const enabled=['box','sphere','cylinder','stairs','wall','roof','arch','pillar'].includes(preset.value);for(const input of Object.values(dimensions))input.disabled=!enabled;};
 preset.addEventListener('change',updateDimensionFields);updateDimensionFields();
 const message=make('span');message.setAttribute('role','status');
 const run=async(fn)=>{try{await fn();refresh();message.textContent='تم';}catch(e){message.textContent=String(e);}};
 const face=make('input');face.type='number';face.min='0';face.value='0';face.title='رقم مثلث الوجه';const amount=make('input');amount.type='number';amount.value='0.25';amount.step='0.05';amount.title='المقدار';
 let draft=null;const history=[];
 const start=()=>{if(draft)return;draft=new THREE.Group();draft.name=name.value.trim()||'مجسم';getRoot().add(draft);};
 const add=(p,s)=>{start();const mesh=new THREE.Mesh(new THREE.BoxGeometry(...s),new THREE.MeshStandardMaterial({color:color.value}));mesh.position.set(...p);draft.add(mesh);};
 const button=(t,fn)=>{const b=make('button',t);b.type='button';b.onclick=()=>run(fn);return b;};
 button('إضافة شكل',()=>{start();const n=draft.children.length;const x=n%3,z=Math.floor(n/3)%3,y=Math.floor(n/9);if(['box','sphere','cylinder','stairs','wall','roof','arch','pillar'].includes(preset.value)){const part=createModelPreset(THREE,preset.value==='box'?'cube':preset.value,{width:dimensions.width.valueAsNumber,height:dimensions.height.valueAsNumber,depth:dimensions.depth.valueAsNumber,color:color.value});part.position.set(x*3,y*2,z*3);draft.add(part);selectedMesh=part.children.find(child=>child.isMesh)||null;return;}const parts={box:[[[0,.5,0],[1,1,1]]],crate:[[[0,.5,0],[1,1,1]],[[0,1.05,0],[1.1,.1,1.1]]],table:[[[0,1,0],[2,.15,1]],...[-.8,.8].flatMap(x=>[-.4,.4].map(z=>[[x,.5,z],[.15,1,.15]]))],bench:[[[0,.5,0],[2,.15,.7]],[[0,1,.3],[2,.8,.12]],...[-.8,.8].map(x=>[[x,.25,0],[.15,.5,.6]])],stall:[[[0,.6,0],[2,.2,1.5]],[[0,2,0],[2.4,.15,1.8]],...[-.9,.9].flatMap(x=>[-.65,.65].map(z=>[[x,1.3,z],[.12,1.4,.12]]))]}[preset.value];for(const [p,s] of parts)add([p[0]+x,p[1]+y,p[2]+z],s);});
 button('إضافة مكعب',()=>{start();const n=draft.children.length;add([n%3,.5+Math.floor(n/3),0],[1,1,1]);});
 let selectedMesh=null;const canvas=document.querySelector('#app canvas');const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();canvas?.addEventListener('click',e=>{if(!draft)return;const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-((e.clientY-rect.top)/rect.height)*2+1);const camera=window.__studioModelCamera;if(!camera)return;ray.setFromCamera(pointer,camera);const hit=ray.intersectObject(draft,true)[0];if(hit?.object?.isMesh){selectedMesh=hit.object;face.value=hit.faceIndex;message.textContent='الوجه '+hit.faceIndex;}});
 const current=()=>{const m=selectedMesh||draft?.children.at(-1);if(!m?.isMesh)throw Error('أضف قطعة أولاً');return m;};const replaceGeometry=async(m,next)=>{const before=m.geometry;await bus.execute({type:'model:geometry',execute(){m.geometry=next;},undo(){m.geometry=before;}});};
 button('Extrude الوجه',async()=>{const m=draft?current():editable();await replaceGeometry(m,editPlanarFace(m.geometry,Number(face.value),{distance:Number(amount.value)}));});
 button('Inset الوجه',async()=>{const m=current();await replaceGeometry(m,editPlanarFace(m.geometry,Number(face.value),{inset:Number(amount.value)}));});
 button('Weld الرؤوس',async()=>{const m=current();await replaceGeometry(m,weldGeometry(m.geometry,Number(amount.value)));});
 button('Bevel الوجه',async()=>{const m=current();await replaceGeometry(m,bevelPlanarFace(m.geometry,Number(face.value),Number(amount.value)));});
 button('Extract الوجه',async()=>{const m=draft?current():editable(),result=extractPlanarFace(m.geometry,Number(face.value));const before=m.geometry;const part=new THREE.Mesh(result.extracted,m.material.clone());part.name=m.name+' extracted';await bus.execute({type:'model:extract',execute(){m.geometry=result.remaining;m.add(part);},undo(){part.removeFromParent();m.geometry=before;}});selectedMesh=part;});
 button('تراجع عن تعديل',()=>bus.undo());
 button('دمج القطع',()=>{if(!draft||draft.children.length<2)throw Error('أضف قطعتين');const group=new THREE.Group();group.name=name.value+' • merged';for(const m of [...draft.children])group.add(m);draft.add(group);});
 
 const mode=make('select');for(const [v,t] of [['object','Object Mode'],['face','Edit Mode • Faces']]){const o=document.createElement('option');o.value=v;o.textContent=t;mode.append(o);}
 const selected=()=>selectedMesh||store.registry.get([...store.selection][0]);
 const editable=()=>{const o=selected();if(!o?.isMesh||o.isSkinnedMesh)throw Error('حدد مجسماً عادياً قابلاً للتعديل');return o;};
 const objectCommand=async(type,apply,undo)=>bus.execute({type,execute:apply,undo});
 button('تكرار العنصر',async()=>{const o=selected();if(!o?.parent)throw Error('حدد عنصراً');const parent=o.parent,copy=o.clone(true);copy.traverse(n=>{if(n.geometry)n.geometry=n.geometry.clone();if(n.material)n.material=n.material.clone();});copy.position.x+=1;await objectCommand('model:duplicate',()=>{parent.add(copy);copy.traverse(n=>store.registry.register(n.uuid,n));},()=>{copy.removeFromParent();copy.traverse(n=>store.registry.objects.delete(n.uuid));});});
 button('Mirror X',async()=>{const m=editable(),before=m.geometry,next=before.clone();next.scale(-1,1,1);const pos=next.getAttribute('position');for(let i=0;i<pos.count;i+=3){for(const a of Object.values(next.attributes)){for(let c=0;c<a.itemSize;c++){const t=a.getComponent(i,c);a.setComponent(i,c,a.getComponent(i+1,c));a.setComponent(i+1,c,t);}}}next.computeVertexNormals();await replaceGeometry(m,next);});
 button('تطبيق اللون',async()=>{const m=editable(),before=m.material,after=before.clone();after.color?.set(color.value);await objectCommand('model:material',()=>{m.material=after;},()=>{m.material=before;});});
 const lightType=make('select');for(const v of ['ambient','directional','point']){const o=document.createElement('option');o.value=v;o.textContent=v;lightType.append(o);}
 button('إضافة إضاءة',async()=>{const light=lightType.value==='ambient'?new THREE.AmbientLight(color.value,.6):lightType.value==='directional'?new THREE.DirectionalLight(color.value,2):new THREE.PointLight(color.value,20);light.name='إضاءة '+lightType.value;light.position.set(3,5,3);const root=getRoot();await objectCommand('scene:light',()=>{root.add(light);store.registry.register(light.uuid,light);},()=>{light.removeFromParent();store.registry.objects.delete(light.uuid);});});

 
 const componentMode=make('select');for(const v of ['vertex','edge','face']){const o=document.createElement('option');o.value=v;o.textContent=v;componentMode.append(o);}
 const componentIndex=make('input');componentIndex.type='number';componentIndex.min='0';componentIndex.max='2';componentIndex.value='0';componentIndex.title='رقم المكون المحلي';
 const axes=['X','Y','Z'].map(axis=>{const e=make('input');e.type='number';e.step='0.1';e.value='0';e.title='إزاحة '+axis;return e;});
 button('تحريك المكون المحدد',async()=>{const m=editable();const delta=axes.map(e=>e.valueAsNumber);if(delta.some(v=>!Number.isFinite(v)))throw Error('إزاحة غير صالحة');await replaceGeometry(m,moveTriangleComponent(m.geometry,Number(face.value),componentMode.value,Number(componentIndex.value),delta));});
 button('Subdivision المثلثات',async()=>{const m=editable();await replaceGeometry(m,subdivideTriangles(m.geometry));});

 const download=(data,filename,type)=>{const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 button('تصدير OBJ',()=>{if(!draft)throw Error('لا يوجد مجسم');download(new OBJExporter().parse(draft),(name.value||'model')+'.obj','text/plain');});
 button('تصدير GLB',async()=>{if(!draft)throw Error('لا يوجد مجسم');const data=await new GLTFExporter().parseAsync(draft,{binary:true});download(data,(name.value||'model')+'.glb','model/gltf-binary');});
 button('تراجع عن قطعة',()=>{const m=draft?.children.at(-1);if(!m)return;if(selectedMesh&&(selectedMesh===m||m.getObjectById(selectedMesh.id)))selectedMesh=null;m.removeFromParent();m.traverse(o=>{o.geometry?.dispose();for(const material of [].concat(o.material||[]))material?.dispose();});});
 button('حفظ بالمشهد',async()=>{if(!draft?.children.length)throw Error('أضف قطعة أولاً');const obj=draft;obj.name=name.value.trim()||'مجسم';await bus.execute({type:'model:create',execute(){getRoot().add(obj);obj.traverse(o=>store.registry.register(o.uuid,o));refresh();},undo(){obj.removeFromParent();obj.traverse(o=>{if(store.registry.objects.get(o.uuid)===o)store.registry.objects.delete(o.uuid);});refresh();}});draft=null;selectedMesh=null;});
 button('إلغاء',()=>{if(!draft)return;draft.removeFromParent();draft.traverse(o=>{o.geometry?.dispose();for(const material of [].concat(o.material||[]))material?.dispose();});draft=null;selectedMesh=null;});
 return panel;
}
