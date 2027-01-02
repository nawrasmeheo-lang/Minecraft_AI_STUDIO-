const clone=value=>structuredClone(value);
const vector=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);
const wrapDelta=(a,b)=>((b-a+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;
function poseNodes(root){
 if(!root?.traverse)throw Error('حدد شخصية أو هيكلاً صالحاً');
 const nodes=[];
 root.traverse(node=>{
  if(node===root||node.isBone||node.userData?.modelId||node.userData?.controlType==='bone'){
   const path=[];let current=node;
   while(current!==root){const parent=current.parent;if(!parent)return;path.unshift(parent.children.indexOf(current));current=parent;}
   nodes.push({node,path,position:node.position.toArray(),rotation:node.rotation.toArray().slice(0,3),scale:node.scale.toArray()});
  }
 });
 if(!nodes.length)throw Error('لم يتم العثور على عظام أو أجزاء قابلة للتحكم');
 return nodes;
}
export function captureRigPose(root,name='Pose'){
 const clean=String(name).trim();if(!clean||clean.length>80)throw Error('اسم الوضعية غير صالح');
 return {version:1,name:clean,nodes:poseNodes(root).map(({path,position,rotation,scale,node})=>({path,id:node.userData?.modelId||node.name||'',position,rotation,scale}))};
}
export function resolveRigPose(root,pose){
 if(!pose||pose.version!==1||!Array.isArray(pose.nodes)||!pose.nodes.length)throw Error('ملف الوضعية غير صالح');
 return pose.nodes.map(entry=>{
  if(!Array.isArray(entry.path)||entry.path.some(i=>!Number.isSafeInteger(i)||i<0)||!vector(entry.position)||!vector(entry.rotation)||!vector(entry.scale))throw Error('بيانات عظمة غير صالحة');
  let node=root;for(const index of entry.path)node=node?.children?.[index];
  if(!node)throw Error('هيكل الشخصية لا يطابق الوضعية المحفوظة');
  if(entry.id&&node.userData?.modelId&&entry.id!==node.userData.modelId)throw Error('معرّف العظمة لا يطابق الهيكل المحفوظ');
  return {node,entry};
 });
}
export function applyRigPose(root,pose,factor=1){
 if(!Number.isFinite(factor)||factor<0||factor>1)throw Error('قيمة المزج يجب أن تكون بين صفر وواحد');
 const resolved=resolveRigPose(root,pose);
 for(const {node,entry} of resolved){
  node.position.fromArray(node.position.toArray().map((v,i)=>v+(entry.position[i]-v)*factor));
  node.rotation.set(...node.rotation.toArray().slice(0,3).map((v,i)=>v+wrapDelta(v,entry.rotation[i])*factor),node.rotation.order);
  node.scale.fromArray(node.scale.toArray().map((v,i)=>v+(entry.scale[i]-v)*factor));
  node.updateMatrix?.();
 }
 root.updateMatrixWorld?.(true);return resolved.map(x=>x.node);
}
export function isMinecraftSkinSize(width,height){
 return Number.isInteger(width)&&Number.isInteger(height)&&width>=64&&width%64===0&&height>=32&&height%32===0&&(width===height||width===height*2);
}
export function applyMinecraftSkin(root,texture){
 if(!root?.traverse||!texture?.isTexture)throw Error('الشخصية أو صورة السكين غير صالحة');
 const meshes=[];root.traverse(node=>{if(node.isMesh&&node.material)meshes.push(node);});
 if(!meshes.length)throw Error('الشخصية المحددة لا تحتوي على أسطح قابلة لتطبيق السكين');
 const replacements=[];
 try{
  for(const mesh of meshes){
   const old=Array.isArray(mesh.material)?mesh.material:[mesh.material];
   const next=old.map(material=>{const copy=material.clone();copy.map=texture;copy.transparent=true;copy.alphaTest=Math.max(copy.alphaTest||0,.1);copy.needsUpdate=true;return copy;});
   replacements.push({mesh,old:mesh.material,next:Array.isArray(mesh.material)?next:next[0]});
  }
  for(const item of replacements)item.mesh.material=item.next;
 }catch(error){for(const item of replacements)for(const material of [].concat(item.next||[]))material?.dispose();throw error;}
 const previous=root.userData.customSkinTexture;root.userData.customSkinTexture=texture;previous?.dispose?.();
 return meshes.length;
}
