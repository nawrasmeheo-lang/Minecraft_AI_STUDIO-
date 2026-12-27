export function installPanelResize(studio){
 const scene=studio.querySelector('.scene-panel'),inspector=studio.querySelector('.inspector-panel'),timeline=studio.querySelector('.timeline'),main=studio.querySelector('.editor-main');
 let left=scene.getBoundingClientRect().width||240,right=inspector.getBoundingClientRect().width||260,height=timeline.getBoundingClientRect().height||220;
 const handles=[];
 function mobile(){return matchMedia('(max-width:800px)').matches;}
 function apply(){if(mobile())return;studio.style.gridTemplateColumns=left+'px minmax(0,1fr) '+right+'px';main.style.gridTemplateRows=studio.dataset.timelineTop==='true'?height+'px minmax(0,1fr)':'minmax(0,1fr) '+height+'px';}
 const controls=document.createElement('div');controls.className='panel-layout-tools';
 function button(label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=()=>{fn();studio.style.gridTemplateColumns='';main.style.gridTemplateRows='';apply();window.dispatchEvent(new Event('resize'));};controls.append(b);}
 button('تبديل الجوانب',()=>{studio.dataset.swapSides=String(studio.dataset.swapSides!=='true');[left,right]=[right,left];});
 button('الخط الزمني أعلى/أسفل',()=>{studio.dataset.timelineTop=String(studio.dataset.timelineTop!=='true');});
 button('إعادة التخطيط',()=>{delete studio.dataset.swapSides;delete studio.dataset.timelineTop;left=240;right=260;height=220;});
 studio.querySelector('.timeline .transport').append(controls);
 for(const panel of [scene,inspector,timeline]){
 const h=document.createElement('div');h.className='panel-resize';h.setAttribute('aria-hidden','true');panel.append(h);let drag=null;
 function edge(){if(panel===timeline)return studio.dataset.timelineTop==='true'?'bottom':'top';const onLeft=(panel===scene)!==(studio.dataset.swapSides==='true');return onLeft?'right':'left';}
 function orient(){const e=edge();h.className='panel-resize panel-resize-'+e;return e;}
 orient();new MutationObserver(orient).observe(studio,{attributes:true,attributeFilter:['data-swap-sides','data-timeline-top']});
 h.addEventListener('pointerdown',e=>{if(e.button!==0||mobile())return;e.preventDefault();const side=orient(),vertical=panel===timeline;drag={id:e.pointerId,side,start:vertical?e.clientY:e.clientX,size:vertical?height:side==='right'?left:right};h.setPointerCapture(e.pointerId);});
 h.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const vertical=panel===timeline,point=vertical?e.clientY:e.clientX,sign=['right','bottom'].includes(drag.side)?1:-1;const v=Math.max(vertical?120:150,Math.min(vertical?600:500,drag.size+(point-drag.start)*sign));if(vertical)height=v;else if(drag.side==='right')left=v;else right=v;apply();window.dispatchEvent(new Event('resize'));});
 const finish=e=>{if(drag?.id===e.pointerId){drag=null;window.dispatchEvent(new Event('resize'));}};h.addEventListener('pointerup',finish);h.addEventListener('pointercancel',finish);handles.push(h);
 }
 return ()=>{handles.forEach(h=>h.remove());controls.remove();};
}
