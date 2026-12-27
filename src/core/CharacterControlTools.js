const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const frame=n=>Number.isInteger(n)&&n>=0&&n<=36000;
export function observeActor(actor,camera,frameNumber=0){
 actor.updateWorldMatrix(true,true);camera.updateWorldMatrix(true,false);
 const p=actor.getWorldPosition(actor.position.clone()),q=actor.getWorldQuaternion(actor.quaternion.clone()),forward=actor.getWorldDirection(p.clone());
 const joints=[];actor.traverse(o=>{if(o.isBone||o.userData.modelId){const w=o.getWorldPosition(p.clone());joints.push({id:o.userData.modelId||o.name,name:o.name,position:w.toArray().map(n=>+n.toFixed(3)),rotation:o.rotation.toArray().slice(0,3).map(n=>+(n*180/Math.PI).toFixed(2))});}});
 return {frame:frameNumber,position:p.toArray(),rotation:actor.rotation.toArray().slice(0,3).map(n=>n*180/Math.PI),forward:forward.toArray(),camera:{position:camera.position.toArray(),direction:camera.getWorldDirection(p.clone()).toArray()},joints:joints.slice(0,160)};
}
export function characterTools(adapter){return {
 inspect_character:{schema:{actor:{type:'string'},frame:{type:'integer'}},run:async a=>{if(typeof a.actor!=='string'||!a.actor.trim()||!frame(a.frame))throw Error('Invalid inspection request');return adapter.observe(a.actor,a.frame);}},
 pose_joint:{schema:{actor:{type:'string'},joint:{type:'string'},rotation:{type:'array',items:{type:'number'}},frame:{type:'integer'}},run:async a=>{if(!vec(a.rotation)||!frame(a.frame))throw Error('Invalid pose');return adapter.pose(a);}},
 move_relative:{schema:{actor:{type:'string'},offset:{type:'array',items:{type:'number'}},frame:{type:'integer'}},run:async a=>{if(!vec(a.offset)||!frame(a.frame))throw Error('Invalid movement');return adapter.relative(a);}},
 look_at:{schema:{actor:{type:'string'},target:{type:'array',items:{type:'number'}},frame:{type:'integer'}},run:async a=>{if(!vec(a.target)||!frame(a.frame))throw Error('Invalid target');return adapter.look(a);}},
 reach_target:{schema:{actor:{type:'string'},joint:{type:'string'},target:{type:'array',items:{type:'number'}},frame:{type:'integer'}},run:async a=>{if(!vec(a.target)||!frame(a.frame))throw Error('Invalid target');return adapter.reach(a);}}
};}
export function solveCCD(chain,target,{iterations=12,tolerance=.02}={}){
 const THREE=Array.isArray(chain)?chain[0]?.position?.constructor:null;if(!Array.isArray(chain)||chain.length<2||chain.some(node=>!node?.position||!node?.quaternion||typeof node.updateWorldMatrix!=='function')||!target||typeof target.clone!=='function'||![target.x,target.y,target.z].every(Number.isFinite)||!Number.isInteger(iterations)||iterations<1||iterations>100||!Number.isFinite(tolerance)||tolerance<=0||tolerance>10||!THREE)throw Error('IK chain or solver options unavailable');
 const end=chain[chain.length-1];for(let i=0;i<iterations;i++){for(let j=chain.length-2;j>=0;j--){const joint=chain[j];joint.updateWorldMatrix(true,true);const origin=joint.getWorldPosition(joint.position.clone()),tip=end.getWorldPosition(origin.clone()).sub(origin),goal=target.clone().sub(origin);if(tip.lengthSq()<1e-10||goal.lengthSq()<1e-10)continue;const delta=joint.quaternion.clone().setFromUnitVectors(tip.normalize(),goal.normalize());const parentQ=joint.parent?.getWorldQuaternion(delta.clone())||delta.clone().identity();joint.quaternion.premultiply(parentQ.clone().invert().multiply(delta).multiply(parentQ));joint.updateWorldMatrix(true,true);}if(end.getWorldPosition(end.position.clone()).distanceTo(target)<tolerance)break;}
 return end.getWorldPosition(end.position.clone()).distanceTo(target);
}
