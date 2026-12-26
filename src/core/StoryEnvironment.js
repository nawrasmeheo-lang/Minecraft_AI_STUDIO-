const types=['beach','ocean','city','forest','cave','plains','custom'];
export function environmentFor(input){
 if(!input||!types.includes(input.type))throw Error('Unknown environment type');
 const origin=input.origin??[0,0,0],size=input.size??16,seed=input.seed??1;
 if(!Array.isArray(origin)||origin.length!==3||origin.some(n=>!Number.isFinite(n)||Math.abs(n)>100000))throw Error('Invalid environment origin');
 if(!Number.isInteger(size)||size<4||size>64||!Number.isInteger(seed)||seed<0||seed>2147483647)throw Error('Invalid environment size or seed');
 const custom=input.custom??'';if(typeof custom!=='string'||custom.length>120||(input.type==='custom'&&!custom.trim()))throw Error('Invalid custom environment');
 if(input.useLibrary!==undefined&&typeof input.useLibrary!=='boolean')throw Error('Invalid library option');return {type:input.type,origin:[...origin],size,seed,custom,useLibrary:input.useLibrary??false};
}
function noise(x,z,seed){let n=Math.imul(x,374761393)+Math.imul(z,668265263)+Math.imul(seed,144269);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;}
export function environmentLayout(input){
 const e=environmentFor(input),blocks=[];const add=(asset,x,y,z)=>blocks.push({asset,position:[e.origin[0]+x,e.origin[1]+y,e.origin[2]+z]});
 const half=Math.floor(e.size/2);
 for(let x=0;x<e.size;x++)for(let z=0;z<e.size;z++){
 const X=x-half,Z=z-half,n=noise(x,z,e.seed);
 if(e.type==='beach'){const shore=Math.floor(e.size*.55);add(x<shore?'sand':'water',X,0,Z);if(x===shore&&n>.86)add('sand',X,1,Z);}
 if(e.type==='ocean'){add('water',X,0,Z);}
 if(e.type==='plains'){add('grass_block',X,0,Z);if(n>.97)add('oak_leaves',X,1,Z);}
 if(e.type==='forest'){add('grass_block',X,0,Z);if(x%4===1&&z%4===1&&n>.35){for(let y=1;y<=4;y++)add('oak_log',X,y,Z);add('oak_leaves',X,5,Z);}}
 if(e.type==='city'){add('stone',X,0,Z);if(x%6===1&&z%6===1&&n>.3){const h=2+Math.floor(n*5);for(let y=1;y<=h;y++)add('stone',X,y,Z);}}
 if(e.type==='cave'){add('stone',X,-1,Z);add('stone',X,6,Z);if(x===0||z===0||x===e.size-1||z===e.size-1)for(let y=0;y<6;y++)add('stone',X,y,Z);}
 }
 return blocks;
}
export function editEnvironment(plan,shotIndex,patch){if(!Number.isInteger(shotIndex)||!plan.shots?.[shotIndex])throw Error('Invalid shot');const next=structuredClone(plan);next.shots[shotIndex].environment=environmentFor({...next.shots[shotIndex].environment,...patch});return next;}
