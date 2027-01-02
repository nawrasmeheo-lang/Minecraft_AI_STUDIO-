import {environmentFor} from './StoryEnvironment.js';

const normalize=value=>value.normalize('NFKC').toLowerCase()
 .replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/[ًٌٍَُِّْ]/g,'')
 .replace(/[،؛]/g,' ').replace(/\s+/g,' ').trim();
const contains=(text,words)=>words.some(word=>text.includes(word));
const biomes=[
 ['ocean',['محيط','بحر','جزر','جزيره','ocean','island']],
 ['desert',['صحراء','رمال','واحه','desert','sand']],
 ['snowy',['ثلج','جليد','ثلجي','ثلجيه','snow','ice','frozen']],
 ['swamp',['مستنقع','مستنقعات','swamp','marsh']],
 ['cave',['كهف','كهوف','مغاره','cave','cavern','underground']],
 ['city',['مدينه','مدينة','ناطحات','شوارع','city','skyscraper']],
 ['village',['قريه','قرية','قرى','منازل ريفيه','village']],
 ['beach',['شاطئ','شاطي','ساحل','beach','coast']],
 ['forest',['غابه','غابة','غابات','اشجار','اشجار كثيفه','forest','woods']],
 ['plains',['سهل','سهول','مروج','حدائق','plains','meadow']]
];
const terrains=[
 ['mountains',['جبال','جبل','قمم','مرتفعات','mountain','peaks']],
 ['hills',['تلال','هضاب','مرتفعات صغيره','hills']],
 ['islands',['جزر','جزيره','islands']],
 ['valley',['وادي','وديان','واد','valley']],
 ['flat',['مسطح','مستو','مسطحه','flat']]
];
const weather=[
 ['storm',['عاصفه','عاصفة','رعد','برق','storm','thunder']],
 ['rain',['مطر','ممطر','امطار','rain','rainy']],
 ['snow',['ثلج','تساقط الثلج','snowfall']],
 ['fog',['ضباب','ضبابي','fog','mist']],
 ['clear',['صحو','مشمس','clear','sunny']]
];
const time=[
 ['night',['ليل','ليلا','ليلي','night']],
 ['sunset',['غروب','مغرب','شروق','sunset','sunrise']],
 ['day',['نهار','نهارا','صباح','day']]
];
const pick=(text,table,fallback)=>table.find(([value,words])=>contains(text,words))?.[0]??fallback;
export function planAIWorld(prompt,{seed=7,size=32}={}){
 if(typeof prompt!=='string'||!prompt.trim()||prompt.length>4000)throw Error('اكتب وصفاً للعالم (حتى 4000 حرف).');
 const text=normalize(prompt);
 let type=pick(text,biomes,'plains');
 if(type==='plains'&&contains(text,['غابه','غابة','اشجار','forest']))type='forest';
 if(type==='plains'&&contains(text,['ثلج','snow']))type='snowy';
 const villageRequested=contains(text,['قريه','قرية','قريه','village']);
 if(type==='village'&&contains(text,['غابه','غابة','اشجار','forest']))type='forest';
 const terrain=pick(text,terrains,type==='ocean'?'islands':type==='mountains'?'mountains':type==='cave'?'valley':'hills');
 const climate=pick(text,weather,'clear');
 const timeOfDay=pick(text,time,'day');
 const sizeMatch=text.match(/(?:حجم|مساحه|مساحة|size)\s*(\d{1,3})/);
 const resolvedSize=sizeMatch?Number(sizeMatch[1]):size;
 if(!Number.isInteger(resolvedSize)||resolvedSize<4||resolvedSize>64)throw Error('حجم العالم يجب أن يكون بين 4 و64.');
 const seedMatch=text.match(/(?:seed|بذره|بذرة)\s*(\d+)/);
 const resolvedSeed=seedMatch?Number(seedMatch[1]):seed;
 const structures=[];
 const add=(pattern,name)=>{if(contains(text,pattern)&&!structures.includes(name))structures.push(name);};
 add(['قلعه','قلعة','castle'],'castle');add(['برج','tower'],'tower');add(['جسر','bridge'],'bridge');
 add(['بيت','منزل','كوخ','house','hut'],'house');add(['معبد','temple'],'temple');add(['سور','جدار','wall'],'wall');add(['طاحونه','طاحونة','windmill'],'windmill');add(['مسجد','mosque'],'mosque');add(['مناره','منارة','lighthouse'],'lighthouse');
 if(villageRequested&&type==='forest'&&!structures.includes('house'))structures.push('house');
 const details=[];
 const detail=(pattern,name)=>{if(contains(text,pattern))details.push(name);};
 detail(['نهر','انهار','river','stream'],'river');detail(['شلال','waterfall'],'waterfall');
 detail(['بحيره','بحيرة','lake','واحه','واحة','oasis'],'lake');detail(['نخيل','نخله','palm'],'palm');detail(['فوانيس','فانوس','lantern'],'lanterns');
 detail(['زهور','ازهار','flower','garden','حديقه','حديقة'],'flowers');
 detail(['طحلب','moss'],'moss');detail(['طريق','شارع','road','path'],'road');
 detail(['صخور','صخر','rocks','boulders'],'rocks');detail(['سياج','سور خشبي','fence'],'fence');
 if(type==='forest'&&!details.includes('river')&&contains(text,['نهر','river']))details.push('river');
 const spec=environmentFor({type,size:resolvedSize,seed:resolvedSeed,terrain,weather:climate,timeOfDay,structures,details,description:prompt.slice(0,600)});
 return {spec,prompt:prompt.trim(),summary:`عالم ${type} · تضاريس ${terrain} · ${climate} · ${timeOfDay} · ${resolvedSize}×${resolvedSize}`,assumptions:[...(sizeMatch?[]:['الحجم الافتراضي '+resolvedSize]),...(seedMatch?[]:['البذرة الافتراضية '+resolvedSeed])]};
}

const worldSchema={
 type:'OBJECT',
 properties:{
  type:{type:'STRING',enum:['beach','ocean','city','forest','cave','plains','desert','snowy','swamp','village']},
  terrain:{type:'STRING',enum:['flat','hills','mountains','islands','valley']},
  weather:{type:'STRING',enum:['clear','rain','snow','fog','storm']},
  timeOfDay:{type:'STRING',enum:['day','sunset','night']},
  size:{type:'INTEGER'},
  seed:{type:'INTEGER'},
  structures:{type:'ARRAY',items:{type:'STRING'}},
  details:{type:'ARRAY',items:{type:'STRING'}}
 },
 required:['type','terrain','weather','timeOfDay','size','seed','structures','details']
};
import {runGeminiWithFallback} from './AIRequestRouter.js';
export async function requestAIWorldPlan(prompt,{apiKey,apiKeys,model='gemini-3.8-flash',models,seed=7,size=32,image=null,fetchImpl=fetch,signal,onAttempt}={}){
 if(typeof prompt!=='string'||!prompt.trim()||prompt.length>4000)throw Error('اكتب وصفاً للعالم (حتى 4000 حرف).');
 const keys=apiKeys??(typeof apiKey==='string'?[apiKey]:[]);
 const candidates=models??[model];
 if(!Array.isArray(candidates)||!candidates.length||candidates.some(value=>typeof value!=='string'||! /^[a-zA-Z0-9._-]{1,100}$/.test(value.trim())))throw Error('اسم نموذج Gemini غير صالح.');
 if(!Array.isArray(keys)||!keys.some(value=>typeof value==='string'&&value.trim()))throw Error('أضف مفتاح Gemini من الإعدادات لاستخدام التخطيط التوليدي.');
 const parts=[{text:'Design a Minecraft-style voxel world from this user description. Return only the requested JSON. Preserve the user intent; infer biome, terrain, weather, time, size, structures and details. If an image is attached, use it as the visual reference for the world layout and atmosphere. Do not invent unsupported block identifiers. Choose at most 8 structures and 12 details, each a short simple English phrase. World size must be an integer from 4 to 64. Seed must be an integer from 0 to 2147483647.\\nUser description: '+prompt}];
 if(image){if(!(image instanceof Blob)||image.size<1||image.size>12*1024*1024||!['image/png','image/jpeg','image/webp'].includes(image.type))throw Error('ارفع صورة PNG أو JPEG أو WebP بحجم لا يتجاوز 12 MB.');const bytes=new Uint8Array(await image.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));parts.push({inlineData:{mimeType:image.type,data:btoa(binary)}});}
 return runGeminiWithFallback({keys,models:candidates,signal,onAttempt,request:async({key,model:chosenModel,signal:requestSignal})=>{
  const endpoint='https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(chosenModel)+':generateContent';
  const response=await fetchImpl(endpoint,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},signal:requestSignal,body:JSON.stringify({
   contents:[{role:'user',parts}],
   generationConfig:{temperature:.25,maxOutputTokens:700,responseMimeType:'application/json',responseSchema:worldSchema}
  })});
  if(!response.ok){let detail='';try{const raw=await response.text();if(raw&&raw.length<12000){const parsed=JSON.parse(raw);detail=parsed?.error?.message||'';}}catch{}const error=Error('Gemini HTTP '+response.status+(detail?': '+detail:''));error.status=response.status;throw error;}
  const payload=await response.json();
  const raw=payload?.candidates?.[0]?.content?.parts?.filter(part=>typeof part?.text==='string').map(part=>part.text).join('');
  if(!raw)throw Error('لم يرجع Gemini مخطط عالم صالحاً.');
  let parsed;try{parsed=JSON.parse(raw);}catch{throw Error('رد Gemini ليس JSON صالحاً.');}
  const allowed=new Set(['type','terrain','weather','timeOfDay','size','seed','structures','details']);
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||Object.keys(parsed).some(key=>!allowed.has(key)))throw Error('مخطط Gemini يحتوي حقولاً غير مسموحة.');
  if(!Array.isArray(parsed.structures)||parsed.structures.length>8||!Array.isArray(parsed.details)||parsed.details.length>12)throw Error('عدد المنشآت أو التفاصيل يتجاوز الحد.');
  const spec=environmentFor({...parsed,origin:[0,0,0],description:prompt.slice(0,600)});
  return {spec,prompt:prompt.trim(),summary:'Gemini AI · '+spec.type+' · '+spec.terrain+' · '+spec.weather+' · '+spec.timeOfDay+' · '+spec.size+'×'+spec.size,assumptions:[]};
 }});
}
export async function requestAIWorldEdit(prompt,currentSpec,options={}){
 const current=environmentFor(currentSpec);
 if(typeof prompt!=='string'||!prompt.trim()||prompt.length>3600)throw Error('اكتب التعديلات المطلوبة (حتى 3600 حرف).');
 const context='You are editing an existing voxel world. Current world settings: '+JSON.stringify({type:current.type,terrain:current.terrain,weather:current.weather,timeOfDay:current.timeOfDay,size:current.size,seed:current.seed,structures:current.structures,details:current.details})+'. Apply only the user requested changes and preserve every current setting and existing feature not explicitly changed. Return a complete updated world plan. User changes: '+prompt;
 return requestAIWorldPlan(context,{...options,seed:current.seed,size:current.size});
}
