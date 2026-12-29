const types=['beach','ocean','city','forest','cave','plains','desert','snowy','swamp','village','custom'];
const terrains=['flat','hills','mountains','islands','valley'];
const weatherTypes=['clear','rain','snow','fog','storm'];
const times=['day','sunset','night'];
const cleanList=(value,label,maxItems,maxLength)=>{
 if(value===undefined)return [];
 if(!Array.isArray(value)||value.length>maxItems||value.some(v=>typeof v!=='string'||!v.trim()||v.length>maxLength))throw Error('Invalid '+label);
 return value.map(v=>v.trim());
};
export function environmentFor(input){
 if(!input||!types.includes(input.type))throw Error('Unknown environment type');
 const origin=input.origin??[0,0,0],size=input.size??16,seed=input.seed??1;
 if(!Array.isArray(origin)||origin.length!==3||origin.some(n=>!Number.isFinite(n)||Math.abs(n)>100000))throw Error('Invalid environment origin');
 if(!Number.isInteger(size)||size<4||size>64||!Number.isInteger(seed)||seed<0||seed>2147483647)throw Error('Invalid environment size or seed');
 const custom=input.custom??'',description=input.description??'';
 if(typeof custom!=='string'||custom.length>120||(input.type==='custom'&&!custom.trim()))throw Error('Invalid custom environment');
 if(typeof description!=='string'||description.length>600)throw Error('Invalid environment description');
 const terrain=input.terrain??(input.type==='ocean'?'islands':input.type==='cave'?'valley':'flat');
 const weather=input.weather??'clear',timeOfDay=input.timeOfDay??'day';
 if(!terrains.includes(terrain)||!weatherTypes.includes(weather)||!times.includes(timeOfDay))throw Error('Invalid environment atmosphere');
 const structures=cleanList(input.structures,'structures',16,80),details=cleanList(input.details,'details',24,100);
 if(input.useLibrary!==undefined&&typeof input.useLibrary!=='boolean')throw Error('Invalid library option');
 return {type:input.type,origin:[...origin],size,seed,custom,description,terrain,weather,timeOfDay,structures,details,useLibrary:input.useLibrary??true};
}
function noise(x,z,seed){let n=Math.imul(x,374761393)+Math.imul(z,668265263)+Math.imul(seed,144269);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;}
function smoothNoise(x,z,seed){const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz;const fade=t=>t*t*(3-2*t),lerp=(a,b,t)=>a+(b-a)*t;const a=lerp(noise(ix,iz,seed),noise(ix+1,iz,seed),fade(fx)),b=lerp(noise(ix,iz+1,seed),noise(ix+1,iz+1,seed),fade(fx));return lerp(a,b,fade(fz));}
function fractal(x,z,seed){return smoothNoise(x*.22,z*.22,seed)*.55+smoothNoise(x*.49,z*.49,seed+17)*.3+smoothNoise(x*.93,z*.93,seed+43)*.15;}
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function structureBlocks(name,add,half,seed,surfaceAt=()=>0){
 const n=name.normalize('NFKC').toLowerCase();
 const stone=/castle|castle|fort|tower|wall|ruin|قلعه|برج|سور|حصن|اطلال/.test(n);
 const wood=/house|home|hut|village|بيت|منزل|كوخ|قرية/.test(n);
 const bridge=/bridge|جسر|قنطره/.test(n);
 const material=stone?'stone':wood?'oak_log':'cobblestone';
 const cx=Math.floor((noise(seed,name.length,seed)*2-1)*Math.max(1,half-3));
 const cz=Math.floor((noise(name.length,seed,seed+7)*2-1)*Math.max(1,half-3));
 const baseY=Math.max(0,surfaceAt(cx,cz));
 if(bridge){for(let x=-3;x<=3;x++)add('oak_log',cx+x,baseY+1,cz);for(const x of [-3,3])for(let y=0;y<3;y++)add('oak_log',cx+x,baseY+y,cz);return;}
 const width=wood?5:7,height=wood?4:8;
 for(let x=-Math.floor(width/2);x<=Math.floor(width/2);x++)for(let z=-Math.floor(width/2);z<=Math.floor(width/2);z++){
  const edge=Math.abs(x)===Math.floor(width/2)||Math.abs(z)===Math.floor(width/2);
  if(edge)for(let y=0;y<height;y++)add(material,cx+x,baseY+y,cz+z);
 }
 if(wood){for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)add('oak_planks',cx+x,baseY,cz+z);}
 else for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)add('stone',cx+x,baseY+height,cz+z);
}
export function environmentLayout(input){
 const e=environmentFor(input),blocks=[],half=Math.floor(e.size/2);
 const add=(asset,x,y,z)=>{if(blocks.length<32000)blocks.push({asset,position:[e.origin[0]+x,e.origin[1]+y,e.origin[2]+z]});};
 const top=['beach','ocean','desert'].includes(e.type)?'sand':e.type==='snowy'?'snow_block':['city','cave'].includes(e.type)?'stone':e.type==='swamp'?'grass_block':'grass_block';
 const hasRiver=e.details.some(d=>/river|stream|waterfall|نهر|شلال|جدول/.test(d.normalize('NFKC').toLowerCase()));
 const hasLake=e.details.some(d=>/lake|بحيره|بحيرة/.test(d.normalize('NFKC').toLowerCase()));
 const lakeX=Math.floor((noise(e.seed,3,e.seed+61)*2-1)*half*.45),lakeZ=Math.floor((noise(7,e.seed,e.seed+89)*2-1)*half*.45);
 const lakeRadius=Math.max(2,Math.floor(e.size*.12));
 const heightAt=(x,z)=>{
  const n=fractal(x+half,z+half,e.seed),distance=Math.sqrt(x*x+z*z);
  if(e.terrain==='flat')return 0;
  if(e.terrain==='hills')return Math.round(n*4);
  if(e.terrain==='mountains')return Math.round(n*9);
  if(e.terrain==='valley')return Math.round(clamp(distance/Math.max(1,half)*5+n,0,6));
  if(e.terrain==='islands')return distance>half*.86?-2:Math.round((1-distance/Math.max(1,half))*5+n*2);
  return 0;
 };
 for(let x=0;x<e.size;x++)for(let z=0;z<e.size;z++){
  const X=x-half,Z=z-half,n=fractal(x,z,e.seed),distance=Math.sqrt(X*X+Z*Z);
  let h=heightAt(X,Z);
  const riverZ=Math.round(Math.sin((X+e.seed)*.19)*half*.28+Math.cos((X-e.seed)*.07)*half*.08);
  const inRiver=hasRiver&&Math.abs(Z-riverZ)<=1;
  const inLake=hasLake&&Math.hypot(X-lakeX,Z-lakeZ)<lakeRadius;
  if(inRiver||inLake)h=Math.min(h,0);
  if(e.type==='ocean'&&e.terrain==='islands'&&h<0){add('sand',X,-1,Z);add('water',X,0,Z);add('water',X,1,Z);}
  else{
   const depth=e.type==='city'||e.type==='cave'?'stone':'dirt';
   for(let y=0;y<=Math.max(0,h);y++)add(y===Math.max(0,h)?top:depth,X,y,Z);
   if(e.type==='beach'&&x>Math.floor(e.size*.55))for(let y=0;y<2;y++)add('water',X,y,Z);
   if(inRiver||inLake){add('water',X,h+1,Z);add('water',X,h+2,Z);}
   if(e.type==='swamp'&&n>.76)add('water',X,1,Z);
  }
  const treeChance=e.type==='forest'?.46:e.type==='swamp'?.2:e.type==='plains'?.035:e.type==='village'?.06:0;
  if(treeChance&&x%2===0&&z%2===0&&n>1-treeChance){
   const trunk=e.type==='snowy'?'spruce_log':'oak_log',leaves=e.type==='snowy'?'spruce_leaves':'oak_leaves',treeHeight=e.type==='snowy'?5:3+Math.floor(noise(x,z,e.seed+101)*2);
   for(let y=1;y<=treeHeight;y++)add(trunk,X,h+y,Z);
   for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)if(Math.abs(dx)+Math.abs(dz)<4&&noise(x+dx,z+dz,e.seed+131)>.16)add(leaves,X+dx,h+treeHeight+Math.max(0,1-Math.floor((Math.abs(dx)+Math.abs(dz))/3)),Z+dz);
  }
  if(e.type==='snowy'&&x%6===2&&z%6===2&&n>.62){for(let y=1;y<=5;y++)add('spruce_log',X,h+y,Z);add('spruce_leaves',X,h+6,Z);}
  if(e.type==='desert'&&x%6===2&&z%6===3&&n>.67)for(let y=1;y<=2+Math.floor(n*2);y++)add('cactus',X,h+y,Z);
  if(e.type==='plains'&&n>.94&&x%3===0&&z%3===0)add('poppy',X,h+1,Z);
  if(e.type==='city'&&x%6===1&&z%6===1&&n>.3){const floors=2+Math.floor(n*5);for(let y=1;y<=floors;y++)add('stone',X,h+y,Z);}
  if(e.type==='cave'){
   const chamber=Math.abs(X)<half*.55&&Math.abs(Z)<half*.48;
   if(chamber){for(let y=5;y<=6;y++)add('stone',X,y,Z);if((x+z)%7===0)add('stone',X,3,Z);if((x*3+z)%11===0)add('glowstone',X,1,Z);}
   if(Math.abs(X)===half-1||Math.abs(Z)===half-1)for(let y=1;y<=5;y++)add('stone',X,y,Z);
  }
 }
 for(const [i,name] of e.structures.entries())structureBlocks(name,add,half,e.seed+i*31,heightAt);
 if(e.type==='village'&&!e.structures.length)for(let i=0;i<4;i++)structureBlocks('village house',add,half,e.seed+i*47,heightAt);
 for(const [i,detail] of e.details.entries()){
  const n=detail.normalize('NFKC').toLowerCase(),x=Math.floor((noise(i,e.seed,e.seed+13)*2-1)*Math.max(1,half-2)),z=Math.floor((noise(e.seed,i,e.seed+29)*2-1)*Math.max(1,half-2)),h=Math.max(0,heightAt(x,z));
  if(/lamp|lantern|light|مصابيح|فوانيس|اضاءه/.test(n))add('glowstone',x,h+2,z);
  if(/flower|garden|زهور|حديقه|حدائق/.test(n))for(let j=-1;j<=1;j++)add('poppy',x+j,h+1,z);
  if(/fence|سياج|سور خشبي/.test(n))for(let j=-2;j<=2;j++)add('oak_fence',x+j,h+1,z);
  if(/road|path|طريق|ممر/.test(n))for(let j=-half;j<=half;j++)add('cobblestone',j,h+1,z);
  if(/rock|boulder|صخور|صخر/.test(n))for(let j=0;j<3;j++)add('stone',x+j,h+1,z);
  if(/moss|طحلب/.test(n))add('moss_block',x,h+1,z);
  if(/palm|نخيل|نخله/.test(n)){for(let j=1;j<=5;j++)add('oak_log',x,h+j,z);for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)if(Math.abs(dx)+Math.abs(dz)<=3)add('oak_leaves',x+dx,h+5,z+dz);}
  if(/waterfall|river|stream|نهر|شلال|جدول/.test(n))for(let j=-2;j<=2;j++)for(let y=0;y<3;y++)add('water',x,y,z+j);
 }
 return blocks;
}
export function editEnvironment(plan,shotIndex,patch){
 if(!Number.isInteger(shotIndex)||!plan.shots?.[shotIndex])throw Error('Invalid shot');
 const next=structuredClone(plan);
 next.shots[shotIndex].environment=environmentFor({...next.shots[shotIndex].environment,...patch});
 return next;
}
