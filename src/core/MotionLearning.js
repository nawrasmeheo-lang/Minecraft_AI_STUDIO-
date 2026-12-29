const STORAGE_KEY='minecraft-ai-studio:motion-learning:v1';
const LIMIT=200;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function normalizeMotionFeedback(entry){
 if(!entry||!['good','bad','mixed'].includes(entry.rating)||typeof entry.motionHash!=='string'||!entry.motionHash||entry.motionHash.length>128||!Number.isFinite(entry.score)||entry.score<0||entry.score>100||!Array.isArray(entry.issues)||entry.issues.length>20)throw Error('Invalid motion feedback');
 return {rating:entry.rating,motionHash:entry.motionHash,score:entry.score,issues:entry.issues.filter(x=>typeof x==='string').slice(0,20),action:typeof entry.action==='string'?entry.action.slice(0,40):'unknown',at:Number.isFinite(entry.at)?entry.at:Date.now()};
}
export function createMotionLearningStore(storage=globalThis.localStorage){
 let entries=[];try{const saved=JSON.parse(storage?.getItem(STORAGE_KEY)||'[]');if(Array.isArray(saved))entries=saved.slice(-LIMIT).map(normalizeMotionFeedback);}catch{}
 const persist=()=>{try{storage?.setItem(STORAGE_KEY,JSON.stringify(entries.slice(-LIMIT)));return true;}catch{return false;}};
 return {
  record(value){const entry=normalizeMotionFeedback(value);entries.push(entry);if(entries.length>LIMIT)entries=entries.slice(-LIMIT);return {entry,persisted:persist(),profile:this.profile()};},
  profile(){const counts={good:0,bad:0,mixed:0},issueCounts={};for(const e of entries){counts[e.rating]++;for(const issue of e.issues)issueCounts[issue]=(issueCounts[issue]||0)+1;}const total=entries.length;return {samples:total,counts,commonIssues:Object.entries(issueCounts).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([issue,count])=>({issue,count})),acceptanceRate:total?Math.round((counts.good+counts.mixed*.5)/total*100):null,confidence:clamp(total/20,0,1),recommendation:total<5?'اجمع مزيداً من تقييمات الحركات قبل تعديل أسلوب التوليد.':counts.bad>counts.good?'خفّض شدة الحركة وراجع الانتقالات التي تكررت فيها الملاحظات.':'حافظ على النمط المقبول وواصل تقييم النتائج.'};},
  export(){return entries.map(e=>({...e}));},
  clear(){entries=[];persist();}
 };
}
export function motionFeedbackHash(motion){
 const raw=JSON.stringify({fps:motion?.fps,durationFrames:motion?.durationFrames,bones:(motion?.bones||[]).map(b=>({id:b.id,keys:b.keys}))});
 let h=2166136261;for(let i=0;i<raw.length;i++){h^=raw.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0');
}
