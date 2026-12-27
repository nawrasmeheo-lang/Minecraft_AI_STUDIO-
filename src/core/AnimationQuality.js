export function assessMotion(motion,{maxStep=90}={}){
 if(!motion||!Array.isArray(motion.bones)||!Number.isFinite(maxStep)||maxStep<=0)throw Error('Invalid quality input');
 const issues=[];if(!Number.isInteger(motion.durationFrames)||motion.durationFrames<1||motion.durationFrames>600)issues.push('invalid duration');let count=0,maxObserved=0,ids=new Set();
 for(const bone of motion.bones){
  if(!bone||typeof bone.id!=='string'||!bone.id.trim()||!Array.isArray(bone.keys)||!bone.keys.length){issues.push('invalid track');continue;}
  if(ids.has(bone.id))issues.push('duplicate track');ids.add(bone.id);
  let prev=null;for(const key of bone.keys){
   if(!key||!Number.isInteger(key.frame)||key.frame<0||(Number.isInteger(motion.durationFrames)&&key.frame>motion.durationFrames)||!Array.isArray(key.position)||key.position.length!==3||!key.position.every(Number.isFinite)||!Array.isArray(key.rotation)||key.rotation.length!==3||!key.rotation.every(Number.isFinite)||(prev&&key.frame<=prev.frame)){issues.push('invalid key');prev=null;continue;}
   count++;if(prev){const delta=Math.max(...key.rotation.map((v,i)=>Math.abs(((v-prev.rotation[i]+180)%360+360)%360-180)));const perFrame=delta/(key.frame-prev.frame);maxObserved=Math.max(maxObserved,perFrame);if(perFrame>maxStep)issues.push('angular jump');}prev=key;
  }
 }
 if(!count)issues.push('empty motion');
 return {accepted:issues.length===0,keyCount:count,maxAngularStep:maxObserved,issues};
}
