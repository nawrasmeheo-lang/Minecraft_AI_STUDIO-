const finiteVector=(value,length)=>Array.isArray(value)&&value.length===length&&value.every(Number.isFinite);
const validKeys=(keys,duration)=>Array.isArray(keys)&&keys.length<=20000&&keys.every((key,index)=>key&&Number.isSafeInteger(key.frame)&&key.frame>=0&&key.frame<=duration&&(!index||key.frame>keys[index-1].frame)&&finiteVector(key.position,3)&&finiteVector(key.rotation,3));
export function validateProjectEnvelope(data){
 if(!data||typeof data!=='object'||![1,2].includes(data.version)||!Number.isSafeInteger(data.frame)||data.frame<0||data.frame>36000||!Number.isFinite(data.fps)||data.fps<=0||data.fps>240||!data.scene||typeof data.scene!=='object')throw Error('Invalid project or unsupported timeline');
 const editor=data.version===2?data.editor??null:null;
 if(editor&&(!editor.camera||!finiteVector(editor.camera.position,3)||!finiteVector(editor.camera.quaternion,4)||!Number.isFinite(editor.camera.zoom)||editor.camera.zoom<=0||(editor.target!==null&&editor.target!==undefined&&!finiteVector(editor.target,3))||(editor.selected!==null&&editor.selected!==undefined&&typeof editor.selected!=='string')))throw Error('Invalid editor state');
 const motion=data.motion;
 if(motion!==null&&motion!==undefined){
  if(!motion||typeof motion!=='object'||!Array.isArray(motion.bones)||motion.bones.length>512||!Number.isSafeInteger(motion.durationFrames)||motion.durationFrames<1||motion.durationFrames>36000||!Number.isFinite(motion.fps)||motion.fps<=0||motion.fps>240)throw Error('Invalid project animation');
  const ids=new Set();for(const track of motion.bones){if(!track||typeof track.id!=='string'||!track.id.trim()||ids.has(track.id)||!validKeys(track.keys,motion.durationFrames))throw Error('Invalid project animation track');ids.add(track.id);}
  if(motion.camera!==undefined&&motion.camera!==null&&(!motion.camera||!validKeys(motion.camera.keys,motion.durationFrames)))throw Error('Invalid project camera animation');
  if(motion.faces!==undefined&&(!Array.isArray(motion.faces)||motion.faces.length>512||motion.faces.some(face=>!face||typeof face.id!=='string'||!Array.isArray(face.keys)||face.keys.length>20000||face.keys.some((key,i)=>!key||!Number.isSafeInteger(key.frame)||key.frame<0||key.frame>motion.durationFrames||(i&&key.frame<=face.keys[i-1].frame)||!key.controls||typeof key.controls!=='object'))))throw Error('Invalid project face animation');
 }
 return {version:data.version,editor};
}
