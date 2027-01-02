// Reversible editing of direct object keyframes.
export function moveDirectKey(keys,from,to){
 if(!Array.isArray(keys)||!Number.isSafeInteger(from)||from<0||from>36000||!Number.isSafeInteger(to)||to<0||to>36000)throw Error('الإطار خارج النطاق');
 const frames=keys.map(key=>key?.frame);
 if(keys.some(key=>!key||typeof key!=='object'||Array.isArray(key))||frames.some(frame=>!Number.isSafeInteger(frame)||frame<0||frame>36000)||new Set(frames).size!==frames.length)throw Error('مسار المفاتيح غير صالح');
 if(from===to)return structuredClone(keys);
 if(frames.includes(to))throw Error('يوجد مفتاح في الإطار الهدف');
 if(!frames.includes(from))throw Error('المفتاح غير موجود');
 return keys.map(key=>key.frame===from?{...structuredClone(key),frame:to}:structuredClone(key)).sort((a,b)=>a.frame-b.frame);
}
export function moveKeyCommand(object,from,to){const before=structuredClone(object.userData.aiKeys||[]),after=moveDirectKey(before,from,to);return {type:'timeline:move-key',execute(){object.userData.aiKeys=structuredClone(after);},undo(){object.userData.aiKeys=structuredClone(before);}};}
export function bindKeyDrag(mark,frame,duration,commit){
 let drag=null;
 mark.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.stopPropagation();drag={id:e.pointerId,x:e.clientX,rect:mark.parentElement.getBoundingClientRect(),target:frame,moved:false};mark.setPointerCapture(e.pointerId);});
 mark.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id||!drag.rect.width)return;if(Math.abs(e.clientX-drag.x)<4&&!drag.moved)return;drag.moved=true;drag.target=Math.max(0,Math.min(duration,Math.round(frame+(e.clientX-drag.x)/drag.rect.width*duration)));mark.style.left=(drag.target/Math.max(1,duration)*100)+'%';mark.title='Frame '+drag.target;});
 mark.addEventListener('pointerup',async e=>{if(!drag||e.pointerId!==drag.id)return;const d=drag;drag=null;if(d.moved){e.preventDefault();try{await commit(frame,d.target);}catch(error){mark.style.left=(frame/Math.max(1,duration)*100)+'%';mark.title='Frame '+frame;mark.dispatchEvent(new CustomEvent('timelineerror',{bubbles:true,detail:error.message}));}}});
 mark.addEventListener('pointercancel',()=>{if(drag){mark.style.left=(frame/Math.max(1,duration)*100)+'%';drag=null;}});
}

export function editDirectKeys(keys,frames,{offset=0,copy=false}={}){
 if(!Array.isArray(keys)||!Array.isArray(frames)||!Number.isSafeInteger(offset))throw Error('الإزاحة غير صالحة');
 const sourceFrames=keys.map(key=>key?.frame);
 if(keys.some(key=>!key||typeof key!=='object'||Array.isArray(key))||sourceFrames.some(frame=>!Number.isSafeInteger(frame)||frame<0||frame>36000)||new Set(sourceFrames).size!==sourceFrames.length)throw Error('مسار المفاتيح غير صالح');
 const chosen=new Set(frames);
 if(!chosen.size||chosen.size!==frames.length||[...chosen].some(frame=>!Number.isSafeInteger(frame)||!sourceFrames.includes(frame)))throw Error('المفاتيح غير موجودة أو مكررة');
 const selected=keys.filter(key=>chosen.has(key.frame));
 const occupied=new Set(keys.filter(key=>copy||!chosen.has(key.frame)).map(key=>key.frame));
 const moved=selected.map(key=>{const frame=key.frame+offset;if(!Number.isSafeInteger(frame)||frame<0||frame>36000||occupied.has(frame))throw Error('إطار هدف غير صالح أو مشغول');return {...structuredClone(key),frame};});
 return [...keys.filter(key=>copy||!chosen.has(key.frame)).map(key=>structuredClone(key)),...moved].sort((a,b)=>a.frame-b.frame);
}
export function replaceKeysCommand(object,after){
 if(!object?.userData||!Array.isArray(after))throw Error('مسار العنصر غير صالح');
 const frames=after.map(key=>key?.frame);
 if(after.some(key=>!key||typeof key!=='object'||Array.isArray(key))||frames.some(frame=>!Number.isSafeInteger(frame)||frame<0||frame>36000)||new Set(frames).size!==frames.length)throw Error('مفاتيح العنصر غير صالحة');
 const before=structuredClone(object.userData.aiKeys||[]),next=structuredClone(after);
 return {type:'timeline:edit-keys',execute(){object.userData.aiKeys=structuredClone(next);},undo(){object.userData.aiKeys=structuredClone(before);}};
}
export function pasteDirectKeys(keys,clipboard,target){
 if(!Array.isArray(keys)||!Array.isArray(clipboard)||!clipboard.length||!Number.isSafeInteger(target)||target<0||target>36000)throw Error('لا توجد مفاتيح للّصق');
 const existing=keys.map(key=>key?.frame),source=clipboard.map(key=>key?.frame);
 if(keys.some(key=>!key||typeof key!=='object'||Array.isArray(key))||existing.some(frame=>!Number.isSafeInteger(frame)||frame<0||frame>36000)||new Set(existing).size!==existing.length)throw Error('المسار الهدف غير صالح');
 if(clipboard.some(key=>!key||typeof key!=='object'||Array.isArray(key))||source.some(frame=>!Number.isSafeInteger(frame)||frame<0||frame>36000)||new Set(source).size!==source.length)throw Error('مفاتيح النسخ غير صالحة');
 const start=Math.min(...source),occupied=new Set(existing),destinations=new Set();
 const added=clipboard.map(key=>{const frame=target+key.frame-start;if(!Number.isSafeInteger(frame)||frame<0||frame>36000||occupied.has(frame)||destinations.has(frame))throw Error('إطار هدف غير صالح أو مشغول');destinations.add(frame);return {...structuredClone(key),frame};});
 return [...structuredClone(keys),...added].sort((a,b)=>a.frame-b.frame);
}

export function insertPoseKey(keys,frame,pose){
 if(!Array.isArray(keys)||!Number.isSafeInteger(frame)||frame<0||frame>36000||!pose||!Array.isArray(pose.position)||pose.position.length!==3||!pose.position.every(Number.isFinite)||!Array.isArray(pose.rotation)||pose.rotation.length!==3||!pose.rotation.every(Number.isFinite))throw Error('وضعية المفتاح غير صالحة');
 const next=keys.filter(key=>key?.frame!==frame).map(key=>structuredClone(key));
 if(next.some(key=>!key||!Number.isSafeInteger(key.frame)||key.frame<0||key.frame>36000)||new Set(next.map(key=>key.frame)).size!==next.length)throw Error('مسار المفاتيح غير صالح');
 next.push({frame,position:[...pose.position],rotation:[...pose.rotation]});return next.sort((a,b)=>a.frame-b.frame);
}
export function poseKeyCommand(object,frame){const before=structuredClone(object.userData.aiKeys||[]);const pose={position:object.position.toArray(),rotation:object.rotation.toArray().slice(0,3).map(v=>v*180/Math.PI)};const after=insertPoseKey(before,frame,pose);return {type:'animation:pose-key',execute(){object.userData.aiKeys=structuredClone(after);},undo(){object.userData.aiKeys=structuredClone(before);}};}

export function sampleDirectField(keys,field,frame){
 if(!Array.isArray(keys)||!Number.isFinite(frame)||!['position','rotation'].includes(field))return null;const byFrame=new Map();for(const key of keys)if(key&&Number.isSafeInteger(key.frame)&&key.frame>=0&&Array.isArray(key[field])&&key[field].length===3&&key[field].every(Number.isFinite))byFrame.set(key.frame,key);const list=[...byFrame.values()].sort((a,b)=>a.frame-b.frame);if(!list.length)return null;
 if(frame<=list[0].frame)return [...list[0][field]];
 if(frame>=list[list.length-1].frame)return [...list[list.length-1][field]];
 const right=list.findIndex(k=>k.frame>=frame),a=list[right-1],b=list[right],t=(frame-a.frame)/(b.frame-a.frame);
 return a[field].map((v,i)=>{const end=b[field][i];if(field!=='rotation')return v+(end-v)*t;const delta=((end-v+180)%360+360)%360-180;return v+delta*t;});
}

export function upsertDirectKey(keys,frame,patch){
 if(!Array.isArray(keys)||!Number.isSafeInteger(frame)||frame<0||frame>36000||!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('مفتاح حركة غير صالح');
 for(const field of ['position','rotation'])if(Object.hasOwn(patch,field)&&(!Array.isArray(patch[field])||patch[field].length!==3||!patch[field].every(Number.isFinite)))throw Error('قيمة مفتاح غير صالحة: '+field);
 const map=new Map();for(const key of keys){if(!key||!Number.isSafeInteger(key.frame)||key.frame<0||key.frame>36000)throw Error('إطار موجود غير صالح');map.set(key.frame,structuredClone(key));}
 const previous=map.get(frame)||{frame};map.set(frame,{...previous,...structuredClone(patch),frame});return [...map.values()].sort((a,b)=>a.frame-b.frame);
}

/** Reversible key editing for imported motion/camera tracks. */
export function replaceTrackKeysCommand(track, after) {
 if (!track || !Array.isArray(track.keys) || !Array.isArray(after)) throw Error('مسار حركة غير صالح');
 const before = structuredClone(track.keys);
 const next = structuredClone(after);
 const frames = next.map(key => key?.frame);
 if (frames.some(frame => !Number.isSafeInteger(frame) || frame < 0 || frame > 36000) || new Set(frames).size !== frames.length) throw Error('مفاتيح المسار غير صالحة');
 next.sort((a,b)=>a.frame-b.frame);
 return {
  type:'timeline:edit-motion-keys',
  execute(){track.keys=structuredClone(next);},
  undo(){track.keys=structuredClone(before);}
 };
}

/** Paste a copied motion-track segment at a target frame, preserving key metadata. */
export function pasteTrackKeys(keys, clipboard, target) {
 if (!Array.isArray(keys) || !Array.isArray(clipboard) || !clipboard.length || !Number.isSafeInteger(target) || target < 0 || target > 36000) throw Error('لا توجد مفاتيح صالحة للصق');
 const start = Math.min(...clipboard.map(key => key.frame));
 const occupied = new Set(keys.map(key => key.frame));
 const added = clipboard.map(key => {
  const frame = target + key.frame - start;
  if (!Number.isSafeInteger(key.frame) || frame < 0 || frame > 36000 || occupied.has(frame)) throw Error('إطار هدف غير صالح أو مشغول');
  return { ...structuredClone(key), frame };
 });
 return [...structuredClone(keys), ...added].sort((a,b)=>a.frame-b.frame);
}

/** Reverse the timing of selected keys inside their selected frame interval. */
export function reverseTrackKeys(keys, frames) {
 if (!Array.isArray(keys) || !Array.isArray(frames) || !frames.length) throw Error('حدد مفاتيح لعكسها');
 const selected = new Set(frames);
 const chosen = keys.filter(key => selected.has(key.frame));
 if (chosen.length !== selected.size) throw Error('بعض المفاتيح المحددة غير موجودة');
 const start = Math.min(...chosen.map(key => key.frame));
 const end = Math.max(...chosen.map(key => key.frame));
 const reversed = keys.map(key => selected.has(key.frame) ? { ...structuredClone(key), frame: start + end - key.frame } : structuredClone(key));
 return reversed.sort((a,b)=>a.frame-b.frame);
}


/** Change interpolation for explicitly selected imported motion keys. */
export function setTrackKeyInterpolation(keys, frames, interpolation) {
 const allowed = new Set(['linear','step','easeIn','easeOut','easeInOut']);
 if (!Array.isArray(keys) || !Array.isArray(frames) || !frames.length || !allowed.has(interpolation)) throw Error('إعداد الاستيفاء غير صالح');
 const selected = new Set(frames);
 if (selected.size !== frames.length || keys.filter(key => selected.has(key.frame)).length !== selected.size) throw Error('بعض المفاتيح المحددة غير موجودة');
 return keys.map(key => selected.has(key.frame) ? { ...structuredClone(key), interpolation } : structuredClone(key)).sort((a,b)=>a.frame-b.frame);
}
