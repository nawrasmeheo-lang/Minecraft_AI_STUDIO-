import * as THREE from 'three';
// Canonical time: zero-based integer frames. Canonical rotation: local quaternion [x,y,z,w].
export const frameAt=(seconds,fps)=>{if(!Number.isFinite(seconds)||seconds<0||!Number.isFinite(fps)||fps<=0||!Number.isSafeInteger(Math.round(seconds*fps)))throw Error('Invalid time');return Math.round(seconds*fps);};
export function normalizeTrack(track){
 if(!track.id||!Array.isArray(track.keys))throw Error('Invalid track');
 let dimension;const keys=track.keys.map(k=>{if(!Number.isSafeInteger(k.frame)||k.frame<0||!Array.isArray(k.value)||!k.value.length||k.value.some(v=>!Number.isFinite(v))||(dimension!==undefined&&dimension!==k.value.length))throw Error('Invalid key');dimension=k.value.length;if(track.type==='quaternion'&&(dimension!==4||Math.hypot(...k.value)<1e-12))throw Error('Invalid quaternion');return {...k,value:track.type==='quaternion'?new THREE.Quaternion().fromArray(k.value).normalize().toArray():[...k.value]};}).sort((a,b)=>a.frame-b.frame);
 if(keys.some((k,i)=>i&&keys[i-1].frame===k.frame))throw Error('Duplicate frame');return {...track,keys};
}
export function evaluateTrack(track,frame){
 if(!Number.isFinite(frame))throw Error('Invalid evaluation frame');const keys=track.keys;if(!keys.length)return null;let lo=0,hi=keys.length;
 while(lo<hi){const m=(lo+hi)>>1;if(keys[m].frame<=frame)lo=m+1;else hi=m;}
 const a=keys[Math.max(0,lo-1)],b=keys[Math.min(keys.length-1,lo)];if(a===b||a.interpolation==='step')return [...a.value];
 let t=Math.max(0,Math.min(1,(frame-a.frame)/(b.frame-a.frame)));
 if(a.interpolation==='easeIn')t*=t;else if(a.interpolation==='easeOut')t=1-(1-t)*(1-t);else if(a.interpolation==='easeInOut')t=t*t*(3-2*t);
 if(track.type==='quaternion'){const q=new THREE.Quaternion().fromArray(a.value).normalize(),v=new THREE.Quaternion().fromArray(b.value).normalize();return q.slerp(v,t).normalize().toArray();}
 return a.value.map((v,i)=>v+(b.value[i]-v)*t);
}
export function editKeys(track,operation,selection,amount=0){
 if(!['delete','move','reverse'].includes(operation)||!Array.isArray(selection))throw Error('Invalid key operation');
 if(operation==='move'&&!Number.isSafeInteger(amount))throw Error('Invalid key offset');
 const source=normalizeTrack(track),ids=new Set(selection);
 if(ids.size!==selection.length||[...ids].some(frame=>!Number.isSafeInteger(frame)||!source.keys.some(key=>key.frame===frame)))throw Error('Invalid key selection');
 let keys=source.keys.filter(key=>operation!=='delete'||!ids.has(key.frame)).map(key=>({...key,frame:ids.has(key.frame)&&operation==='move'?key.frame+amount:key.frame}));
 if(operation==='reverse'){const selected=keys.filter(key=>ids.has(key.frame));if(selected.length){const start=selected[0].frame,end=selected.at(-1).frame;keys=keys.map(key=>ids.has(key.frame)?{...key,frame:start+(end-key.frame)}:key);}}
 if(operation==='move'&&keys.some(key=>!Number.isSafeInteger(key.frame)||key.frame<0))throw Error('Invalid key destination');
 return normalizeTrack({...source,keys});
}
export function captureRest(root){const map={};root.traverse(o=>{map[o.userData.modelId||o.uuid]={position:o.position.toArray(),quaternion:o.quaternion.toArray(),scale:o.scale.toArray(),name:o.name};});return map;}
export function verifiedRig(root,metadata){
 if(!metadata||typeof metadata.version!=='string'||!metadata.controls||typeof metadata.controls!=='object')throw Error('Versioned rig metadata required');
 const nodes=new Map();root.traverse(o=>{const id=o.userData.modelId||o.name;if(id){if(nodes.has(id))throw Error('Ambiguous rig identifier: '+id);nodes.set(id,o);}});
 const controls={};for(const [role,id] of Object.entries(metadata.controls)){if(typeof id!=='string'||!nodes.has(id))throw Error('Unverified control: '+role);controls[role]=nodes.get(id);}
 return {version:metadata.version,controls,rest:captureRest(root)};
}
export function attachChecked(object,parent,{keepWorld=true,offset=null,tolerance=1e-5}={}){
 if(!object||!parent||object===parent)throw Error('Invalid attachment');for(let n=parent;n;n=n.parent)if(n===object)throw Error('Attachment cycle');
 object.updateWorldMatrix(true,false);parent.updateWorldMatrix(true,false);
 if(Math.abs(parent.matrixWorld.determinant())<1e-12)throw Error('Singular parent transform');
 const oldParent=object.parent,oldIndex=oldParent?.children.indexOf(object)??-1,old={p:object.position.clone(),q:object.quaternion.clone(),s:object.scale.clone()},world=object.matrixWorld.clone();
 const restore=()=>{object.removeFromParent();if(oldParent){oldParent.add(object);if(oldIndex>=0){oldParent.children.splice(oldParent.children.indexOf(object),1);oldParent.children.splice(oldIndex,0,object);}}object.position.copy(old.p);object.quaternion.copy(old.q);object.scale.copy(old.s);object.updateMatrixWorld(true);};
 try{parent.add(object);if(keepWorld){const local=parent.matrixWorld.clone().invert().multiply(world);local.decompose(object.position,object.quaternion,object.scale);object.updateWorldMatrix(true,false);const a=world.elements,b=object.matrixWorld.elements;if(a.some((v,i)=>Math.abs(v-b[i])>tolerance*Math.max(1,Math.abs(v))))throw Error('Cannot preserve world transform without shear');}else if(offset){object.position.fromArray(offset.position||[0,0,0]);object.quaternion.fromArray(offset.quaternion||[0,0,0,1]).normalize();}object.updateMatrixWorld(true);}catch(e){restore();throw e;}
 return {undo:restore};
}
export function attachmentCommand(object,parent,options){let state;return {type:'attachment',execute(){state=attachChecked(object,parent,options);},undo(){state?.undo();}};}
export function solveVerifiedCCD(chain,target,{iterations=12,tolerance=.01,signal}={}){
 if(!Array.isArray(chain)||chain.length<2||chain.some((n,i)=>i&&n.parent!==chain[i-1]))throw Error('Explicit contiguous IK chain required');
 if(!target?.isVector3||![target.x,target.y,target.z].every(Number.isFinite))throw Error('Invalid target');if(!Number.isInteger(iterations)||iterations<1||!Number.isFinite(tolerance)||tolerance<=0)throw Error('Invalid IK options');if(signal?.aborted)throw Error('Cancelled');
 const end=chain.at(-1),v=new THREE.Vector3(),w=new THREE.Vector3(),jp=new THREE.Vector3(),ep=new THREE.Vector3(),parentWorld=new THREE.Quaternion(),parentInverse=new THREE.Quaternion(),delta=new THREE.Quaternion();end.updateWorldMatrix(true,false);let residual=end.getWorldPosition(ep).distanceTo(target);if(residual<=tolerance)return {converged:true,residual};
 for(let pass=0;pass<Math.min(32,Math.max(1,iterations));pass++){if(signal?.aborted)throw new Error('Cancelled');for(let i=chain.length-2;i>=0;i--){const j=chain[i];j.updateWorldMatrix(true,true);j.getWorldPosition(jp);end.getWorldPosition(ep);v.subVectors(ep,jp);w.subVectors(target,jp);if(v.lengthSq()<1e-12||w.lengthSq()<1e-12)continue;delta.setFromUnitVectors(v.normalize(),w.normalize());if(j.parent)j.parent.getWorldQuaternion(parentWorld);else parentWorld.identity();parentInverse.copy(parentWorld).invert();delta.premultiply(parentInverse).multiply(parentWorld);j.quaternion.premultiply(delta).normalize();j.updateWorldMatrix(true,true);}end.getWorldPosition(ep);residual=ep.distanceTo(target);if(residual<=tolerance)break;}
 return {converged:residual<=tolerance,residual};
}


/** Capture at contact, apply after each animated pose, release at toe-off. */
export function createFootPlant(chain,options={}){
 if(!Array.isArray(chain)||chain.length<2||chain.some((n,i)=>!n?.isObject3D||(i>0&&n.parent!==chain[i-1])))throw Error('Explicit contiguous foot chain required');
 let anchor=null;
 return {
  capture(){if(anchor)return anchor.clone();const next=new THREE.Vector3();chain.at(-1).updateWorldMatrix(true,false);chain.at(-1).getWorldPosition(next);anchor=next;return next.clone();},
  release(){anchor=null;},
  get active(){return anchor!==null;},
  apply(weight=1){
   if(!Number.isFinite(weight)||weight<0||weight>1)throw Error('Invalid plant weight');
   if(!anchor||weight===0)return {applied:false};
   const before=chain.map(n=>n.quaternion.clone()),end=chain.at(-1),position=new THREE.Vector3();
   try{
    end.updateWorldMatrix(true,false);end.getWorldPosition(position);
    const target=position.lerp(anchor,weight);
    const result=solveVerifiedCCD(chain,target,options);
    if(!result.converged){before.forEach((q,i)=>chain[i].quaternion.copy(q));chain[0].updateWorldMatrix(true,true);return {...result,applied:false};}return {...result,applied:true};
   }catch(error){before.forEach((q,i)=>chain[i].quaternion.copy(q));chain[0].updateWorldMatrix(true,true);throw error;}
  }
 };
}

export function validatedChain(adapter,root,names){if(!Array.isArray(names)||names.length<2)throw Error('Explicit chain required');const nodes=names.map(n=>adapter.resolve(root,n));for(let i=1;i<nodes.length;i++)if(nodes[i].parent!==nodes[i-1])throw Error('Chain does not follow verified hierarchy');return nodes;}
export function ikCommand(chain,target,options){let before;return {type:'ik',execute(){before??=chain.map(n=>n.quaternion.clone());const result=solveVerifiedCCD(chain,target,options);if(!Number.isFinite(result.residual))throw Error('IK failed');return result;},undo(){before?.forEach((q,i)=>chain[i].quaternion.copy(q));chain[0].updateWorldMatrix(true,true);}};}

/** Drive an explicit verified foot chain after the animated pose has been evaluated.
 * Phase is normalized to [0,1); stance is [contact,toeOff), including wrapped stance.
 */
export function createGaitFootController(chain,{contact=0,toeOff=.6,fade=.1,...options}={}){
 if(![contact,toeOff,fade].every(Number.isFinite)||contact<0||contact>=1||toeOff<0||toeOff>=1||contact===toeOff||fade<0||fade>.5)throw Error('Invalid gait phase');
 const plant=createFootPlant(chain,options);let lastPhase=null,lastCycle=null;
 const stance=(toeOff-contact+1)%1;
 return {
  update(phase,{enabled=true,weight=1}={}){
   if(!Number.isFinite(phase)||!Number.isFinite(weight)||weight<0||weight>1)throw Error('Invalid gait update');
   const cycle=Math.floor(phase-contact+1e-12);if((lastPhase!==null&&phase<lastPhase)||(lastCycle!==null&&cycle!==lastCycle))plant.release();lastPhase=phase;lastCycle=cycle;
   const p=((phase%1)+1)%1;let d=(p-contact+1)%1;if(1-d<1e-12)d=0;
   if(!enabled||weight===0||d+1e-12>=stance){plant.release();return {applied:false,active:false};}
   if(!plant.active)plant.capture();
   const blend=fade===0?1:Math.min(1,d/fade,(stance-d)/fade);
   return {...plant.apply(weight*blend),active:true};
  },
  reset(){plant.release();lastPhase=null;lastCycle=null;},
  get active(){return plant.active;}
 };
}

/** Build playback-only foot constraints from explicit model IDs; never infer rig bones. */
export function createMotionFootRuntime(root,definitions=[]){
 if(!root?.isObject3D||!Array.isArray(definitions))throw Error('Invalid gait definitions');const nodes=new Map();root.traverse(n=>{for(const id of [n.uuid,n.userData.modelId].filter(Boolean)){if(nodes.has(id)&&nodes.get(id)!==n)throw Error('Ambiguous gait node: '+id);nodes.set(id,n);}});
 const entries=definitions.map(d=>{
  if(!Array.isArray(d.chain)||!Number.isSafeInteger(d.start)||d.start<0||!Number.isSafeInteger(d.end)||d.end<=d.start||!Number.isFinite(d.cycles)||d.cycles<=0)throw Error('Invalid motion gait');
  if(new Set(d.chain).size!==d.chain.length)throw Error('Duplicate gait node');const chain=d.chain.map(id=>{const n=nodes.get(id);if(!n)throw Error('Unknown gait node: '+id);return n;});
  return {d,controller:createGaitFootController(chain,d)};
 });
 let last=null;
 return {reset(){entries.forEach(e=>e.controller.reset());last=null;},update(frame){
  if(!Number.isSafeInteger(frame)||frame<0)throw Error('Invalid gait frame');
  if(last!==null&&frame<last)entries.forEach(e=>e.controller.reset());
  last=frame;
  return entries.map(({d,controller})=>controller.update((frame-d.start)/(d.end-d.start)*d.cycles,{enabled:frame>=d.start&&frame<d.end}));
 }};
}
