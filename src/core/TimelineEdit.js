// Reversible editing of direct object keyframes.
export function moveDirectKey(keys,from,to){
 if(!Number.isInteger(to)||to<0||to>36000)throw Error('الإطار خارج النطاق');
 if(from===to)return structuredClone(keys);
 if(keys.some(k=>k.frame===to))throw Error('يوجد مفتاح في الإطار الهدف');
 if(!keys.some(k=>k.frame===from))throw Error('المفتاح غير موجود');
 return keys.map(k=>k.frame===from?{...k,frame:to}:structuredClone(k)).sort((a,b)=>a.frame-b.frame);
}
export function moveKeyCommand(object,from,to){const before=structuredClone(object.userData.aiKeys||[]),after=moveDirectKey(before,from,to);return {type:'timeline:move-key',execute(){object.userData.aiKeys=structuredClone(after);},undo(){object.userData.aiKeys=structuredClone(before);}};}
export function bindKeyDrag(mark,frame,duration,commit){
 let drag=null;
 mark.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.stopPropagation();drag={id:e.pointerId,x:e.clientX,rect:mark.parentElement.getBoundingClientRect(),target:frame,moved:false};mark.setPointerCapture(e.pointerId);});
 mark.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id||!drag.rect.width)return;if(Math.abs(e.clientX-drag.x)<4&&!drag.moved)return;drag.moved=true;drag.target=Math.max(0,Math.min(duration,Math.round(frame+(e.clientX-drag.x)/drag.rect.width*duration)));mark.style.left=(drag.target/Math.max(1,duration)*100)+'%';mark.title='Frame '+drag.target;});
 mark.addEventListener('pointerup',async e=>{if(!drag||e.pointerId!==drag.id)return;const d=drag;drag=null;if(d.moved){e.preventDefault();try{await commit(frame,d.target);}catch(error){mark.style.left=(frame/Math.max(1,duration)*100)+'%';mark.title='Frame '+frame;mark.dispatchEvent(new CustomEvent('timelineerror',{bubbles:true,detail:error.message}));}}});
 mark.addEventListener('pointercancel',()=>{if(drag){mark.style.left=(frame/Math.max(1,duration)*100)+'%';drag=null;}});
}
