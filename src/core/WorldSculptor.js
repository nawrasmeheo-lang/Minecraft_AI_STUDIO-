const SOLID=new Set(['grass_block','dirt','sand','stone','cobblestone','snow_block','moss_block']);
const MATERIALS=new Set(['grass_block','sand','stone','snow_block','moss_block']);
const key=(x,z)=>x+','+z;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function sculptVoxelTerrain(input,{operation,center=[0,0],radius=4,strength=1,material='grass_block',falloff='constant'}={}){
 if(!Array.isArray(input)||!input.length||input.length>32000)throw Error('World data is empty or too large.');
 if(!['raise','lower','flatten','smooth','paint'].includes(operation))throw Error('Unknown terrain operation.');
 if(!Array.isArray(center)||center.length!==2||!center.every(Number.isFinite)||!Number.isInteger(radius)||radius<1||radius>64||!Number.isInteger(strength)||strength<1||strength>16)throw Error('Invalid terrain brush settings.');
 if(operation==='paint'&&!MATERIALS.has(material))throw Error('Unsupported terrain material.');
 if(!['constant','linear','smooth'].includes(falloff))throw Error('Unknown brush falloff.');
 const columns=new Map();
 for(const block of input){if(!block||!Array.isArray(block.position)||block.position.length!==3||!block.position.every(Number.isFinite)||typeof block.asset!=='string')throw Error('Invalid world block.');const [x,y,z]=block.position,k=key(x,z);if(!columns.has(k))columns.set(k,[]);columns.get(k).push({...block,position:[x,y,z]});}
 const surface=new Map();
 for(const [k,blocks] of columns){const ground=blocks.filter(b=>SOLID.has(b.asset));if(ground.length)surface.set(k,Math.max(...ground.map(b=>b.position[1])));}
 const [cx,cz]=center,distance=(x,z)=>Math.hypot(x-cx,z-cz),inside=(x,z)=>distance(x,z)<=radius;
 const weightAt=(x,z)=>{const t=clamp(distance(x,z)/radius,0,1);if(falloff==='linear')return 1-t;if(falloff==='smooth')return 1-(t*t*(3-2*t));return 1;};
 const target=new Map();
 for(const [k,height] of surface){const [x,z]=k.split(',').map(Number);if(!inside(x,z))continue;let delta=0;
  if(operation==='raise')delta=Math.round(strength*weightAt(x,z));
  if(operation==='lower')delta=-Math.round(strength*weightAt(x,z));
  if(operation==='flatten')delta=Math.round(clamp(strength-height,-16,16)*weightAt(x,z));
  if(operation==='smooth'){let total=0,count=0;for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){const h=surface.get(key(x+dx,z+dz));if(h!==undefined){total+=h;count++;}}delta=Math.round(clamp(Math.round(total/Math.max(1,count))-height,-strength,strength)*weightAt(x,z));}
  target.set(k,{delta,paint:operation==='paint'});
 }
 const result=[];
 for(const block of input){const [x,y,z]=block.position,edit=target.get(key(x,z));if(!edit){result.push(block);continue;}
  if(edit.paint&&SOLID.has(block.asset)&&y===surface.get(key(x,z)))result.push({...block,asset:material});
  else if(!edit.paint&&SOLID.has(block.asset))result.push({...block,position:[x,y+edit.delta,z]});
  else result.push(block);
 }
 return result;
}
export function scatterVoxelDetails(input,{kind='trees',count=12,seed=7,area=24}={}){
 if(!Array.isArray(input)||input.length>32000||!['trees','rocks','flowers','lanterns'].includes(kind)||!Number.isInteger(count)||count<1||count>128||!Number.isInteger(seed)||seed<0||seed>2147483647||!Number.isInteger(area)||area<4||area>64)throw Error('Invalid detail scatter settings.');
 const blocks=[...input],added=new Set(),surface=new Map(),half=Math.floor(area/2);for(const block of input)if(SOLID.has(block.asset)){const k=key(block.position[0],block.position[2]),old=surface.get(k);if(old===undefined||block.position[1]>old)surface.set(k,block.position[1]);}
 const random=i=>{let n=Math.imul(seed+i*374761393,668265263);n=Math.imul(n^(n>>>13),1274126177);return (n^(n>>>16))>>>0;};
 for(let i=0;i<count&&blocks.length<32000;i++){
  const x=(random(i)%area)-half,z=(random(i+count)%area)-half,k=key(x,z);if(added.has(k))continue;added.add(k);
  const y=surface.get(k)??0;
  if(kind==='trees'){for(let h=1;h<=4;h++)blocks.push({asset:'oak_log',position:[x,y+h,z]});for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)blocks.push({asset:'oak_leaves',position:[x+dx,y+4+Math.max(0,1-Math.abs(dx)-Math.abs(dz)),z+dz]});}
  if(kind==='rocks')for(let h=1;h<=2;h++)blocks.push({asset:'stone',position:[x,y+h,z]});
  if(kind==='flowers')blocks.push({asset:'poppy',position:[x,y+1,z]});
  if(kind==='lanterns')blocks.push({asset:'glowstone',position:[x,y+2,z]});
 }
 return blocks;
}
