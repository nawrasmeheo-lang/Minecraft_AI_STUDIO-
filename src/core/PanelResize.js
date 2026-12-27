export function installPanelResize(studio){
 const handles=[];
 const specs=[
 {panel:studio.querySelector('.scene-panel'),side:'right',axis:'x',sign:1,min:150,max:600,apply:v=>studio.style.gridTemplateColumns=v+'px minmax(0,1fr) var(--inspector-width, 260px)'},
 {panel:studio.querySelector('.inspector-panel'),side:'left',axis:'x',sign:-1,min:180,max:600,apply:v=>{studio.style.setProperty('--inspector-width',v+'px');const first=studio.querySelector('.scene-panel').getBoundingClientRect().width;studio.style.gridTemplateColumns=first+'px minmax(0,1fr) '+v+'px';}},
 {panel:studio.querySelector('.timeline'),side:'top',axis:'y',sign:-1,min:120,max:600,apply:v=>studio.querySelector('.editor-main').style.gridTemplateRows='minmax(0,1fr) '+v+'px'}
 ];
 for(const spec of specs){if(!spec.panel)continue;const h=document.createElement('div');h.className='panel-resize panel-resize-'+spec.side;h.setAttribute('aria-hidden','true');spec.panel.append(h);let drag=null;
 h.addEventListener('pointerdown',e=>{if(e.button!==0||matchMedia('(max-width:800px)').matches)return;e.preventDefault();const rect=spec.panel.getBoundingClientRect();drag={id:e.pointerId,start:spec.axis==='x'?e.clientX:e.clientY,size:spec.axis==='x'?rect.width:rect.height};h.setPointerCapture(e.pointerId);});
 h.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const point=spec.axis==='x'?e.clientX:e.clientY;const v=Math.max(spec.min,Math.min(spec.max,drag.size+(point-drag.start)*spec.sign));spec.apply(v);});
 const finish=e=>{if(drag?.id===e.pointerId){drag=null;window.dispatchEvent(new Event('resize'));}};h.addEventListener('pointerup',finish);h.addEventListener('pointercancel',finish);handles.push(h);
 }
 return ()=>handles.forEach(h=>h.remove());
}
