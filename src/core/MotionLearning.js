// Local feedback and visual QA findings are reused as bounded context for later AI motion requests.
const STORAGE_KEY='minecraft-ai-studio:motion-learning:v1';
const VISION_KEY='minecraft-ai-studio:vision-learning:v1';
const LIMIT=200;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function normalizeMotionFeedback(entry){
 if(!entry||!['good','bad','mixed'].includes(entry.rating)||typeof entry.motionHash!=='string'||!entry.motionHash||entry.motionHash.length>128||!Number.isFinite(entry.score)||entry.score<0||entry.score>100||!Array.isArray(entry.issues)||entry.issues.length>20)throw Error('Invalid motion feedback');
 return {rating:entry.rating,motionHash:entry.motionHash,score:entry.score,issues:entry.issues.filter(x=>typeof x==='string').slice(0,20),action:typeof entry.action==='string'?entry.action.slice(0,40):'unknown',at:Number.isFinite(entry.at)?entry.at:Date.now()};
}
export function createMotionLearningStore(storage){
 if(storage===undefined){try{storage=globalThis.localStorage;}catch{storage=null;}}
 let entries=[],visionEntries=[];try{const saved=JSON.parse(storage?.getItem(STORAGE_KEY)||'[]');if(Array.isArray(saved))entries=saved.slice(-LIMIT).map(normalizeMotionFeedback);}catch{}
 try{const saved=JSON.parse(storage?.getItem(VISION_KEY)||'[]');if(Array.isArray(saved))visionEntries=saved.filter(x=>x&&typeof x.category==='string'&&typeof x.description==='string').slice(-LIMIT);}catch{}
 const persist=()=>{try{storage?.setItem(STORAGE_KEY,JSON.stringify(entries.slice(-LIMIT)));return true;}catch{return false;}};
 return {
  record(value){const entry=normalizeMotionFeedback(value);entries.push(entry);if(entries.length>LIMIT)entries=entries.slice(-LIMIT);return {entry,persisted:persist(),profile:this.profile()};},
  recordVision(report,motionHash='scene'){if(!report||!Array.isArray(report.issues))throw Error('Invalid visual report');for(const issue of report.issues.slice(0,20)){if(!issue||typeof issue.category!=='string'||typeof issue.description!=='string')continue;visionEntries.push({category:issue.category,description:issue.description.slice(0,240),severity:issue.severity,score:report.score,motionHash:String(motionHash).slice(0,128),at:Date.now()});}if(visionEntries.length>LIMIT)visionEntries=visionEntries.slice(-LIMIT);try{storage?.setItem(VISION_KEY,JSON.stringify(visionEntries));return true;}catch{return false;}},
  profile(){const counts={good:0,bad:0,mixed:0},issueCounts={},visualCounts={};for(const e of entries){counts[e.rating]++;for(const issue of e.issues)issueCounts[issue]=(issueCounts[issue]||0)+1;}for(const e of visionEntries)visualCounts[e.category]=(visualCounts[e.category]||0)+1;const total=entries.length;return {samples:total,counts,commonIssues:Object.entries(issueCounts).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([issue,count])=>({issue,count})),visualSamples:visionEntries.length,commonVisualIssues:Object.entries(visualCounts).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([category,count])=>({category,count})),acceptanceRate:total?Math.round((counts.good+counts.mixed*.5)/total*100):null,confidence:clamp((total+visionEntries.length)/30,0,1),recommendation:total<5&&visionEntries.length<5?'اجمع مزيداً من تقييمات الحركات والفحوص البصرية قبل تعديل أسلوب التوليد.':counts.bad>counts.good?'خفّض شدة الحركة وراجع الانتقالات التي تكررت فيها الملاحظات.':'حافظ على النمط المقبول وواصل تقييم النتائج.'};},
  export(){return entries.map(e=>({...e}));},
  clear(){entries=[];visionEntries=[];persist();try{storage?.setItem(VISION_KEY,'[]');}catch{}}
 };
}
export function motionFeedbackHash(motion){
 const raw=JSON.stringify({fps:motion?.fps,durationFrames:motion?.durationFrames,bones:(motion?.bones||[]).map(b=>({id:b.id,keys:b.keys}))});
 let h=2166136261;for(let i=0;i<raw.length;i++){h^=raw.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0');
}
