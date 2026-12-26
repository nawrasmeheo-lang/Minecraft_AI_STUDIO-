const normalize=s=>s.normalize('NFKC').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه');
const finite=n=>Number.isFinite(n)&&Math.abs(n)<=128;
export function planOfflineWorld(text){
 if(typeof text!=='string'||!text.trim()||text.length>4000)throw Error('طلب بناء غير صالح');
 const n=normalize(text),build=/ابن|بناء|اصنع|اعمل|ضع|انشئ/.test(n);if(!build)return null;
 const sizeMatch=n.match(/(?:حجم|ابعاد)\s*(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)/i);
 const size=sizeMatch?sizeMatch.slice(1).map(Number):[2,2,2];if(!size.every(x=>finite(x)&&x>0))throw Error('أبعاد غير صالحة');
 const countMatch=n.match(/(?:عدد|كرر)\s*(\d+)/),count=countMatch?Number(countMatch[1]):1;if(count<1||count>100)throw Error('عدد القطع يتجاوز 100');
 const stepMatch=n.match(/(?:تباعد|مسافه)\s*(\d+(?:\.\d+)?)/),step=stepMatch?Number(stepMatch[1]):size[0];if(!finite(step)||step<0)throw Error('تباعد غير صالح');
 const colors=[['(?:احمر|حمر)','#b83b3b'],['(?:ازرق|زرق)','#3978b8'],['(?:اخضر|خضر)','#4c8b4c'],['اسود','#252525'],['ابيض','#eeeeee'],['بني','#79563a']];const color=colors.find(([word])=>new RegExp(word+'(?:[اوي]|ين)?(?:ات)?').test(n))?.[1]||'#8b6a46';
 const axis=/يسار|يمين/.test(n)?0:/فوق|اعلى/.test(n)?1:2;const sign=/يسار|خلف/.test(n)?-1:1;
 const blocks=[];for(let i=0;i<count;i++){const position=[0,0,0];position[axis]=i*step*sign;blocks.push({position,size:[...size],color});}
 return {blocks,assumptions:sizeMatch?[]:['لم تحدد الأبعاد؛ استخدمت 2×2×2'],unsupported:/جزيره|مدينه|قلعه|قصر|حصان|شخصيه|سفينه|منزل|بيت|شجره|جبل|نهر|بحر/.test(n)?['المبنى المعقد يحتاج مخططاً وأصولاً؛ لم أعتبره منجزاً']:[]};
}
export async function applyOfflineWorld(plan,worldTools,{confirm=async()=>false}={}){
 if(!plan||!Array.isArray(plan.blocks)||!plan.blocks.length||plan.blocks.length>100)throw Error('خطة بناء غير صالحة');
 if(plan.unsupported?.length)throw Error(plan.unsupported.join('؛ '));
 if(!await confirm(plan))return {created:0,cancelled:true};
 const ids=[];try{for(const block of plan.blocks){const result=await worldTools.create_world_block(block);ids.push(result.id);}}catch(error){error.createdIds=ids;throw error;}
 return {created:ids.length,ids,cancelled:false};
}
