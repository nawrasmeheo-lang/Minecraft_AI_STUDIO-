import * as THREE from 'three';
import {editPlanarFace,weldGeometry,extractPlanarFace,bevelPlanarFace} from './VoxelModelOps.js';
import {OBJExporter} from 'three/examples/jsm/exporters/OBJExporter.js';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
export function mountSimpleModeler({host,getRoot,store,bus,refresh}) {
 const panel=document.createElement('details');const title=document.createElement('summary');title.textContent='نمذجة سريعة';panel.append(title);host.append(panel);
 const make=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;panel.append(e);return e;};
 const name=make('input');name.placeholder='اسم المجسم';name.value='مجسم جديد';
 const color=make('input');color.type='color';color.value='#90734c';
 const preset=make('select');for(const [v,t] of [['box','مكعب'],['table','طاولة'],['stall','كشك'],['bench','مقعد'],['crate','صندوق']]){const o=document.createElement('option');o.value=v;o.textContent=t;preset.append(o);}
 const message=make('span');message.setAttribute('role','status');
 const run=async(fn)=>{try{await fn();refresh();message.textContent='تم';}catch(e){message.textContent=String(e);}};
 const face=make('input');face.type='number';face.min='0';face.value='0';face.title='رقم مثلث الوجه';const amount=make('input');amount.type='number';amount.value='0.25';amount.step='0.05';amount.title='المقدار';
 let draft=null;const history=[];
 const start=()=>{if(draft)return;draft=new THREE.Group();draft.name=name.value.trim()||'مجسم';getRoot().add(draft);};
 const add=(p,s)=>{start();const mesh=new THREE.Mesh(new THREE.BoxGeometry(...s),new THREE.MeshStandardMaterial({color:color.value}));mesh.position.set(...p);draft.add(mesh);};
 const button=(t,fn)=>{const b=make('button',t);b.type='button';b.onclick=()=>run(fn);return b;};
 button('إضافة شكل',()=>{start();const n=draft.children.length;const x=n%3,z=Math.floor(n/3)%3,y=Math.floor(n/9);const parts={box:[[[0,.5,0],[1,1,1]]],crate:[[[0,.5,0],[1,1,1]],[[0,1.05,0],[1.1,.1,1.1]]],table:[[[0,1,0],[2,.15,1]],...[-.8,.8].flatMap(x=>[-.4,.4].map(z=>[[x,.5,z],[.15,1,.15]]))],bench:[[[0,.5,0],[2,.15,.7]],[[0,1,.3],[2,.8,.12]],...[-.8,.8].map(x=>[[x,.25,0],[.15,.5,.6]])],stall:[[[0,.6,0],[2,.2,1.5]],[[0,2,0],[2.4,.15,1.8]],...[-.9,.9].flatMap(x=>[-.65,.65].map(z=>[[x,1.3,z],[.12,1.4,.12]]))]}[preset.value];for(const [p,s] of parts)add([p[0]+x,p[1]+y,p[2]+z],s);});
 button('إضافة مكعب',()=>{start();const n=draft.children.length;add([n%3,.5+Math.floor(n/3),0],[1,1,1]);});
 let selectedMesh=null;const canvas=document.querySelector('#app canvas');const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();canvas?.addEventListener('click',e=>{if(!draft)return;const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-((e.clientY-rect.top)/rect.height)*2+1);const camera=window.__studioModelCamera;if(!camera)return;ray.setFromCamera(pointer,camera);const hit=ray.intersectObject(draft,true)[0];if(hit?.object?.isMesh){selectedMesh=hit.object;face.value=hit.faceIndex;message.textContent='الوجه '+hit.faceIndex;}});
 const current=()=>{const m=selectedMesh||draft?.children.at(-1);if(!m?.isMesh)throw Error('أضف قطعة أولاً');return m;};const replaceGeometry=(m,next)=>{history.push({m,g:m.geometry});m.geometry=next;};
 button('Extrude الوجه',()=>{const m=current();replaceGeometry(m,editPlanarFace(m.geometry,Number(face.value),{distance:Number(amount.value)}));});
 button('Inset الوجه',()=>{const m=current();replaceGeometry(m,editPlanarFace(m.geometry,Number(face.value),{inset:Number(amount.value)}));});
 button('Weld الرؤوس',()=>{const m=current();replaceGeometry(m,weldGeometry(m.geometry,Number(amount.value)));});
 button('Bevel الوجه',()=>{const m=current();replaceGeometry(m,bevelPlanarFace(m.geometry,Number(face.value),Number(amount.value)));});
 button('Extract الوجه',()=>{const m=current(),result=extractPlanarFace(m.geometry,Number(face.value));replaceGeometry(m,result.remaining);const part=new THREE.Mesh(result.extracted,m.material.clone());part.name=m.name+' extracted';m.add(part);history.push({part});selectedMesh=part;});
 button('تراجع عن تعديل',()=>{const h=history.pop();if(!h)return;if(h.part){const parent=h.part.parent;h.part.removeFromParent();h.part.geometry.dispose();h.part.material.dispose();selectedMesh=parent;}else{h.m.geometry.dispose();h.m.geometry=h.g;selectedMesh=h.m;}});
 button('دمج القطع',()=>{if(!draft||draft.children.length<2)throw Error('أضف قطعتين');const group=new THREE.Group();group.name=name.value+' • merged';for(const m of [...draft.children])group.add(m);draft.add(group);});
 const download=(data,filename,type)=>{const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 button('تصدير OBJ',()=>{if(!draft)throw Error('لا يوجد مجسم');download(new OBJExporter().parse(draft),(name.value||'model')+'.obj','text/plain');});
 button('تصدير GLB',async()=>{if(!draft)throw Error('لا يوجد مجسم');const data=await new GLTFExporter().parseAsync(draft,{binary:true});download(data,(name.value||'model')+'.glb','model/gltf-binary');});
 button('تراجع عن قطعة',()=>{const m=draft?.children.at(-1);if(!m)return;m.removeFromParent();m.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});});
 button('حفظ بالمشهد',async()=>{if(!draft?.children.length)throw Error('أضف قطعة أولاً');const obj=draft;obj.name=name.value.trim()||'مجسم';await bus.execute({type:'model:create',execute(){getRoot().add(obj);obj.traverse(o=>store.registry.register(o.uuid,o));refresh();},undo(){obj.removeFromParent();obj.traverse(o=>{if(store.registry.objects.get(o.uuid)===o)store.registry.objects.delete(o.uuid);});refresh();}});draft=null;selectedMesh=null;});
 button('إلغاء',()=>{if(!draft)return;draft.removeFromParent();draft.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});draft=null;});
 return panel;
}
