export function renderSceneOutliner(host,root,{selected,select,draw}){
 const expanded=new Set();
 host.querySelectorAll('details[open]').forEach(d=>expanded.add(d.dataset.id));
 host.replaceChildren();
 function node(object,parent,depth=0){
  const li=document.createElement('li');li.className='outliner-node';
  const details=document.createElement('details');details.dataset.id=object.uuid;
  details.open=depth===0||expanded.has(object.uuid);
  const summary=document.createElement('summary');
  const choose=document.createElement('button');choose.type='button';choose.className='outliner-select';choose.textContent=object.name||object.type||'Scene';choose.setAttribute('aria-pressed',String(object===selected));choose.onclick=e=>{e.preventDefault();select(object);};
  const visibility=document.createElement('button');visibility.type='button';visibility.className='outliner-visibility';visibility.textContent=object.visible?'◉':'○';visibility.setAttribute('aria-label',object.visible?'إخفاء العنصر':'إظهار العنصر');visibility.onclick=e=>{e.preventDefault();object.visible=!object.visible;visibility.textContent=object.visible?'◉':'○';visibility.setAttribute('aria-label',object.visible?'إخفاء العنصر':'إظهار العنصر');draw();};
  if(object.children.length){summary.append(choose,visibility);details.append(summary);const list=document.createElement('ul');object.children.forEach(child=>node(child,list,depth+1));details.append(list);li.append(details);}
  else{li.classList.add('outliner-leaf');li.append(choose,visibility);}
  parent.append(li);
 }
 node(root,host);
}
