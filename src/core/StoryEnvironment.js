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
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function structureBlocks(name,add,half,seed){
 const n=name.normalize('NFKC').toLowerCase();
 const stone=/castle|castle|fort|tower|wall|ruin|قلعه|برج|سور|حصن|اطلال/.test(n);
 const wood=/house|home|hut|village|بيت|منزل|كوخ|قرية/.test(n);
 const bridge=/bridge|جسر|قنطره/.test(n);
 const material=stone?'stone':wood?'oak_log':'cobblestone';
 const cx=Math.floor((noise(seed,name.length,seed)*2-1)*Math.max(1,half-3));
 const cz=Math.floor((noise(name.length,seed,seed+7)*2-1)*Math.max(1,half-3));
 if(bridge){for(let x=-3;x<=3;x++)add('oak_log',cx+x,1,cz);for(const x of [-3,3])for(let y=0;y<3;y++)add('oak_log',cx+x,y,cz);return;}
 const width=wood?5:7,height=wood?4:8;
 for(let x=-Math.floor(width/2);x<=Math.floor(width/2);x++)for(let z=-Math.floor(width/2);z<=Math.floor(width/2);z++){
  const edge=Math.abs(x)===Math.floor(width/2)||Math.abs(z)===Math.floor(width/2);
  if(edge)for(let y=0;y<height;y++)add(material,cx+x,y,cz+z);
 }
 if(wood){for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)add('oak_planks',cx+x,0,cz+z);}
 else for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)add('stone',cx+x,height,cz+z);
}
export function environmentLayout(input){
 const e=environmentFor(input),blocks=[],half=Math.floor(e.size/2);
 const add=(asset,x,y,z)=>{if(blocks.length<12000)blocks.push({asset,position:[e.origin[0]+x,e.origin[1]+y,e.origin[2]+z]});};
 const top=['beach','ocean','desert'].includes(e.type)?'sand':e.type==='snowy'?'snow_block':['city','cave'].includes(e.type)?'stone':'grass_block';
 for(let x=0;x<e.size;x++)for(let z=0;z<e.size;z++){
  const X=x-half,Z=z-half,n=noise(x,z,e.seed),distance=Math.sqrt(X*X+Z*Z);
  let h=0;
  if(e.terrain==='hills')h=Math.round(n*3);
  if(e.terrain==='mountains')h=Math.round(n*7);
  if(e.terrain==='valley')h=Math.round(clamp(distance/Math.max(1,half)*4,0,4));
  if(e.terrain==='islands')h=distance>half*.8?-2:Math.round((1-distance/Math.max(1,half))*3);
  if(e.type==='ocean'&&e.terrain==='islands'&&h<0)add('water',X,0,Z);
  else for(let y=0;y<=h;y++)add(y===h?top:(e.type==='city'||e.type==='cave'?'stone':'dirt'),X,y,Z);
  if(e.type==='beach'&&x>Math.floor(e.size*.55))add('water',X,0,Z);
  if(['forest','swamp'].includes(e.type)&&x%4===1&&z%4===1&&n>.35){for(let y=h+1;y<=h+4;y++)add('oak_log',X,y,Z);add('oak_leaves',X,h+5,Z);}\n  if(e.type==='snowy'&&x%5===2&&z%5===2&&n>.4){for(let y=h+1;y<=h+5;y++)add('spruce_log',X,y,Z);add('spruce_leaves',X,h+6,Z);}\n  if(e.type==='desert'&&x%7===2&&z%7===3&&n>.6)for(let y=1;y<=2;y++)add('cactus',X,y,Z);\n  if(e.type==='swamp'&&n>.78)add('water',X,0,Z);
  if(e.type==='plains'&&n>.985)add('oak_leaves',X,h+1,Z);
  if(e.type==='city'&&x%6===1&&z%6===1&&n>.3){for(let y=h+1;y<=h+2+Math.floor(n*4);y++)add('stone',X,y,Z);}
 }
 for(const [i,name] of e.structures.entries())structureBlocks(name,add,half,e.seed+i*31);\n if(e.type==='village'&&!e.structures.length)for(let i=0;i<4;i++)structureBlocks('village house',add,half,e.seed+i*47);
 for(const [i,detail] of e.details.entries()){
  const n=detail.normalize('NFKC').toLowerCase(),x=Math.floor((noise(i,e.seed,e.seed+13)*2-1)*Math.max(1,half-2)),z=Math.floor((noise(e.seed,i,e.seed+29)*2-1)*Math.max(1,half-2));
  if(/lamp|lantern|light|مصابيح|فوانيس|اضاءه/.test(n))add('glowstone',x,2,z);
  if(/flower|garden|زهور|حديقه|حدائق/.test(n))for(let j=-1;j<=1;j++)add('poppy',x+j,1,z);
  if(/fence|سياج|سور خشبي/.test(n))for(let j=-2;j<=2;j++)add('oak_fence',x+j,1,z);
  if(/road|path|طريق|ممر/.test(n))for(let j=-half;j<=half;j++)add('cobblestone',j,1,z);
  if(/rock|boulder|صخور|صخر/.test(n))for(let j=0;j<3;j++)add('stone',x+j,1,z);
  if(/moss|طحلب/.test(n))add('moss_block',x,1,z);
  if(/waterfall|river|stream|نهر|شلال|جدول/.test(n))for(let j=-2;j<=2;j++)add('water',x,0,z+j);
 }
 return blocks;
}
export function editEnvironment(plan,shotIndex,patch){
 if(!Number.isInteger(shotIndex)||!plan.shots?.[shotIndex])throw Error('Invalid shot');
 const next=structuredClone(plan);
 next.shots[shotIndex].environment=environmentFor({...next.shots[shotIndex].environment,...patch});
 return next;
}
