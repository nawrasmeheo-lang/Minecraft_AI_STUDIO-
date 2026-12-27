export function installPanelResize(studio){
 const scene=studio.querySelector('.scene-panel'),inspector=studio.querySelector('.inspector-panel'),timeline=studio.querySelector('.timeline'),main=studio.querySelector('.editor-main');
 const media=matchMedia('(max-width:800px)');let left=scene.getBoundingClientRect().width||240,right=inspector.getBoundingClientRect().width||260,height=timeline.getBoundingClientRect().height||220;
 const handles=[],observers=[],cleanups=[];
 const mobile=()=>media.matches;
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 function apply(){
  if(mobile()){studio.style.removeProperty('grid-template-columns');main.style.removeProperty('grid-template-rows');return;}
  const available=Math.max(300,studio.clientWidth-240),total=left+right;
  const scale=Math.min(1,available/total);
  studio.style.gridTemplateColumns=left*scale+'px minmax(0,1fr) '+right*scale+'px';
  const maxHeight=Math.max(120,main.clientHeight-160);
  height=clamp(height,120,maxHeight);
  main.style.gridTemplateRows=studio.dataset.timelineTop==='true'?height+'px minmax(0,1fr)':'minmax(0,1fr) '+height+'px';
 }
 function resize(){apply();window.dispatchEvent(new Event('resize'));}
 const controls=document.createElement('div');controls.className='panel-layout-tools';
 function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{fn();resize();};controls.append(b);}
 button('تبديل الجوانب',()=>{studio.dataset.swapSides=String(studio.dataset.swapSides!=='true');[left,right]=[right,left];});
 button('الخط الزمني أعلى/أسفل',()=>{studio.dataset.timelineTop=String(studio.dataset.timelineTop!=='true');});
 button('إعادة التخطيط',()=>{delete studio.dataset.swapSides;delete studio.dataset.timelineTop;left=240;right=260;height=220;});
 timeline.querySelector('.transport').append(controls);
 for(const panel of [scene,inspector,timeline]){
  const h=document.createElement('div');h.className='panel-resize';h.tabIndex=0;h.setAttribute('role','separator');h.setAttribute('aria-label',panel===timeline?'تغيير ارتفاع الخط الزمني':panel===scene?'تغيير عرض المشهد':'تغيير عرض الخصائص');panel.append(h);let drag=null;
  function edge(){if(panel===timeline)return studio.dataset.timelineTop==='true'?'bottom':'top';const onLeft=(panel===scene)!==(studio.dataset.swapSides==='true');return onLeft?'right':'left';}
  function orient(){const e=edge();h.className='panel-resize panel-resize-'+e;h.setAttribute('aria-orientation',panel===timeline?'horizontal':'vertical');h.setAttribute('aria-valuemin',String(panel===timeline?120:150));h.setAttribute('aria-valuemax',String(panel===timeline?Math.max(120,main.clientHeight-160):500));h.setAttribute('aria-valuenow',String(Math.round(panel===timeline?height:e==='right'?left:right)));return e;}
  function change(side,delta){const vertical=panel===timeline,sign=['right','bottom'].includes(side)?1:-1;if(vertical)height=clamp(height+delta,120,Math.max(120,main.clientHeight-160));else if(side==='right')left=clamp(left+delta,150,500);else right=clamp(right+delta,150,500);resize();orient();}
  orient();const observer=new MutationObserver(orient);observer.observe(studio,{attributes:true,attributeFilter:['data-swap-sides','data-timeline-top']});observers.push(observer);
  h.addEventListener('pointerdown',e=>{if(e.button!==0||mobile())return;e.preventDefault();const side=orient(),vertical=panel===timeline;drag={id:e.pointerId,side,last:vertical?e.clientY:e.clientX};h.setPointerCapture(e.pointerId);});
  h.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const point=panel===timeline?e.clientY:e.clientX;change(drag.side,point-drag.last);drag.last=point;});
  const finish=e=>{if(drag?.id===e.pointerId)drag=null;};h.addEventListener('pointerup',finish);h.addEventListener('pointercancel',finish);h.addEventListener('lostpointercapture',finish);
  h.addEventListener('keydown',e=>{const side=orient(),vertical=panel===timeline;const delta=vertical?(e.key==='ArrowDown'?10:e.key==='ArrowUp'?-10:0):(e.key==='ArrowRight'?10:e.key==='ArrowLeft'?-10:0);if(delta){e.preventDefault();change(side,delta);}});
  handles.push(h);
 }
 media.addEventListener('change',resize);cleanups.push(()=>media.removeEventListener('change',resize));
 const observer=new ResizeObserver(()=>{apply();handles.forEach(h=>h.setAttribute('aria-valuenow',String(Math.round(h.closest('.timeline')?height:h.parentElement.getBoundingClientRect().width))));});observer.observe(studio);cleanups.push(()=>observer.disconnect());apply();
 return ()=>{cleanups.forEach(fn=>fn());observers.forEach(o=>o.disconnect());handles.forEach(h=>h.remove());controls.remove();studio.style.removeProperty('grid-template-columns');main.style.removeProperty('grid-template-rows');};
}
