import * as THREE from 'three';
export function mountSimpleModeler({host,getRoot,store,bus,refresh}) {
 const panel=document.createElement('details');const title=document.createElement('summary');title.textContent='نمذجة سريعة';panel.append(title);host.append(panel);
 const make=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;panel.append(e);return e;};
 const name=make('input');name.placeholder='اسم المجسم';name.value='مجسم جديد';
 const color=make('input');color.type='color';color.value='#90734c';
 const preset=make('select');for(const [v,t] of [['box','مكعب'],['table','طاولة'],['stall','كشك'],['bench','مقعد'],['crate','صندوق']]){const o=document.createElement('option');o.value=v;o.textContent=t;preset.append(o);}
 const message=make('span');message.setAttribute('role','status');
 const run=async(fn)=>{try{await fn();refresh();message.textContent='تم';}catch(e){message.textContent=String(e);}};
 let draft=null;
 const start=()=>{if(draft)return;draft=new THREE.Group();draft.name=name.value.trim()||'مجسم';getRoot().add(draft);};
 const add=(p,s)=>{start();const mesh=new THREE.Mesh(new THREE.BoxGeometry(...s),new THREE.MeshStandardMaterial({color:color.value}));mesh.position.set(...p);draft.add(mesh);};
 const button=(t,fn)=>{const b=make('button',t);b.type='button';b.onclick=()=>run(fn);return b;};
 button('إضافة شكل',()=>{start();const n=draft.children.length;const x=n%3,z=Math.floor(n/3)%3,y=Math.floor(n/9);const parts={box:[[[0,.5,0],[1,1,1]]],crate:[[[0,.5,0],[1,1,1]],[[0,1.05,0],[1.1,.1,1.1]]],table:[[[0,1,0],[2,.15,1]],...[-.8,.8].flatMap(x=>[-.4,.4].map(z=>[[x,.5,z],[.15,1,.15]]))],bench:[[[0,.5,0],[2,.15,.7]],[[0,1,.3],[2,.8,.12]],...[-.8,.8].map(x=>[[x,.25,0],[.15,.5,.6]])],stall:[[[0,.6,0],[2,.2,1.5]],[[0,2,0],[2.4,.15,1.8]],...[-.9,.9].flatMap(x=>[-.65,.65].map(z=>[[x,1.3,z],[.12,1.4,.12]]))]}[preset.value];for(const [p,s] of parts)add([p[0]+x,p[1]+y,p[2]+z],s);});
 button('إضافة مكعب',()=>{start();const n=draft.children.length;add([n%3,.5+Math.floor(n/3),0],[1,1,1]);});
 button('تراجع عن قطعة',()=>{const m=draft?.children.at(-1);if(!m)return;m.removeFromParent();m.geometry.dispose();m.material.dispose();});
 button('حفظ بالمشهد',async()=>{if(!draft?.children.length)throw Error('أضف قطعة أولاً');const obj=draft;obj.name=name.value.trim()||'مجسم';await bus.execute({type:'model:create',execute(){getRoot().add(obj);obj.traverse(o=>store.registry.register(o.uuid,o));refresh();},undo(){obj.removeFromParent();obj.traverse(o=>{if(store.registry.objects.get(o.uuid)===o)store.registry.objects.delete(o.uuid);});refresh();}});draft=null;});
 button('إلغاء',()=>{if(!draft)return;draft.removeFromParent();draft.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});draft=null;});
 return panel;
}
