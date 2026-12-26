// Compact resource vocabulary; never inspect model bodies or textures during selection.
const words=s=>String(s).toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu,' ').split(/\s+/).filter(Boolean);
const stem=p=>p.split('/').pop().replace(/\.[^.]+$/,'');
export function directorAssets(paths,direction='',{limit=80,required=[]}={}){
 if(!Array.isArray(paths)||!Number.isInteger(limit)||limit<1||limit>256||!Array.isArray(required))throw Error('Invalid director catalog');
 const counts=new Map();for(const p of paths){if(typeof p!=='string')throw Error('Invalid asset path');const n=stem(p).toLowerCase();counts.set(n,(counts.get(n)||0)+1);}
 const terms=new Set(words(direction));const entries=paths.map(p=>{const n=stem(p),tokens=words(n.replace(/[_-]/g,' '));const score=tokens.reduce((s,t)=>s+(terms.has(t)?4:0),0)+(terms.has(n.toLowerCase())?10:0);return {p,n,score};});
 const selected=entries.filter(e=>required.includes(e.p));if(selected.length!==new Set(required).size)throw Error('Required resource missing');if(selected.length>limit)throw Error('Too many required resources');
 const used=new Set(selected.map(e=>e.p));entries.sort((a,b)=>b.score-a.score||a.p.localeCompare(b.p));for(const e of entries){if(selected.length>=limit)break;if(e.score>0&&!used.has(e.p)){selected.push(e);used.add(e.p);}}
 // Fill only when no semantic matches exist; do not send thousands of unrelated names.
 if(!selected.length)for(const e of entries.slice(0,Math.min(limit,24)))selected.push(e);
 const names=new Map();for(const e of selected){const n=e.n.toLowerCase();if(counts.get(n)===1)names.set(n,e.p);}
 return {paths:selected.map(e=>e.p),names:[...names.keys()],resolve(name){const p=names.get(String(name).toLowerCase());if(!p)throw Error('Resource not selected or ambiguous: '+name);return p;}};
}
export function compactCatalog(catalog,direction,limit=80){
 if(!Array.isArray(catalog))throw Error('Invalid catalog');
 // Existing callers may provide names instead of paths.
 const result=directorAssets(catalog,direction,{limit});return result.names;
}
