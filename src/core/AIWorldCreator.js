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
 const terrain=pick(text,terrains,type==='ocean'?'islands':type==='mountains'?'mountains':type==='cave'?'valley':'hills');
 const climate=pick(text,weather,'clear');
 const timeOfDay=pick(text,time,'day');
 const sizeMatch=text.match(/(?:حجم|مساحه|مساحة|size)\s*(\d{1,2})/);
 const resolvedSize=sizeMatch?Number(sizeMatch[1]):size;
 if(!Number.isInteger(resolvedSize)||resolvedSize<4||resolvedSize>64)throw Error('حجم العالم يجب أن يكون بين 4 و64.');
 const seedMatch=text.match(/(?:seed|بذره|بذرة)\s*(\d+)/);
 const resolvedSeed=seedMatch?Number(seedMatch[1]):seed;
 const structures=[];
 const add=(pattern,name)=>{if(contains(text,pattern)&&!structures.includes(name))structures.push(name);};
 add(['قلعه','قلعة','castle'],'castle');add(['برج','tower'],'tower');add(['جسر','bridge'],'bridge');
 add(['بيت','منزل','كوخ','house','hut'],'house');add(['معبد','temple'],'temple');add(['سور','جدار','wall'],'wall');
 const details=[];
 const detail=(pattern,name)=>{if(contains(text,pattern))details.push(name);};
 detail(['نهر','انهار','river','stream'],'river');detail(['شلال','waterfall'],'waterfall');
 detail(['بحيره','بحيرة','lake'],'lake');detail(['فوانيس','فانوس','lantern'],'lanterns');
 detail(['زهور','ازهار','flower','garden','حديقه','حديقة'],'flowers');
 detail(['طحلب','moss'],'moss');detail(['طريق','شارع','road','path'],'road');
 detail(['صخور','صخر','rocks','boulders'],'rocks');detail(['سياج','سور خشبي','fence'],'fence');
 if(type==='forest'&&!details.includes('river')&&contains(text,['نهر','river']))details.push('river');
 const spec=environmentFor({type,size:resolvedSize,seed:resolvedSeed,terrain,weather:climate,timeOfDay,structures,details,description:prompt.slice(0,600)});
 return {spec,prompt:prompt.trim(),summary:`عالم ${type} · تضاريس ${terrain} · ${climate} · ${timeOfDay} · ${resolvedSize}×${resolvedSize}`,assumptions:[...(sizeMatch?[]:['الحجم الافتراضي '+resolvedSize]),...(seedMatch?[]:['البذرة الافتراضية '+resolvedSeed])]};
}
