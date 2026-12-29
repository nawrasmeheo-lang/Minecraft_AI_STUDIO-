const SYSTEM='You are a visual quality inspector for a 3D Minecraft animation editor. Inspect the supplied rendered screenshot, not just metadata. Return ONLY JSON: {"summary":"...","score":0,"issues":[{"severity":"low|medium|high","category":"clipping|floating|missing_asset|overlap|camera|lighting|pose|texture|other","description":"...","suggestion":"..."}],"visibleActors":[],"cameraAssessment":"...","confidence":0}. Report only defects actually visible; distinguish uncertainty and never infer hidden geometry.';
const finite=n=>typeof n==='number'&&Number.isFinite(n);
export function validateVisionReport(value){
 const x=typeof value==='string'?JSON.parse(value):value;
 if(!x||typeof x!=='object'||Array.isArray(x)||typeof x.summary!=='string'||!finite(x.score)||x.score<0||x.score>100||!Array.isArray(x.issues)||x.issues.length>30||!Array.isArray(x.visibleActors)||typeof x.cameraAssessment!=='string'||!finite(x.confidence)||x.confidence<0||x.confidence>1)throw Error('Invalid visual inspection response');
 const allowed=new Set(['low','medium','high']),categories=new Set(['clipping','floating','missing_asset','overlap','camera','lighting','pose','texture','other']);
 const issues=x.issues.map(i=>{if(!i||!allowed.has(i.severity)||!categories.has(i.category)||typeof i.description!=='string'||typeof i.suggestion!=='string'||i.description.length>500||i.suggestion.length>500)throw Error('Invalid visual issue');return {...i};});
 return {summary:x.summary.slice(0,1000),score:x.score,issues,visibleActors:x.visibleActors.filter(v=>typeof v==='string').slice(0,64),cameraAssessment:x.cameraAssessment.slice(0,500),confidence:x.confidence,source:'gemini-image'};
}
export async function inspectRenderedScene({imageDataUrl,sceneSummary='',apiKey,model='gemini-2.0-flash',fetchImpl=fetch,signal}){
 if(typeof imageDataUrl!=='string'||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(imageDataUrl))throw Error('A rendered image is required');
 if(typeof apiKey!=='string'||!apiKey.trim())throw Error('Gemini API key required');
 if(typeof model!=='string'||!/^[A-Za-z0-9._-]{1,100}$/.test(model))throw Error('Invalid vision model');
 const [meta,data]=imageDataUrl.split(',');
 const mimeType=meta.slice(5,meta.indexOf(';'));
 const response=await fetchImpl('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':apiKey},body:JSON.stringify({systemInstruction:{parts:[{text:SYSTEM}]},contents:[{role:'user',parts:[{text:'Inspect this actual rendered frame. Scene metadata (context only): '+String(sceneSummary).slice(0,6000)},{inlineData:{mimeType,data}}]}],generationConfig:{temperature:0,responseMimeType:'application/json',maxOutputTokens:3000}}),signal});
 if(!response.ok){try{await response.body?.cancel?.();}catch{}throw Error('Gemini vision HTTP '+response.status);}
 const payload=await response.json(),parts=payload?.candidates?.[0]?.content?.parts;
 const answer=Array.isArray(parts)?parts.map(p=>p.text||'').join(''):'';if(!answer)throw Error('Gemini vision returned no visual assessment');
 return validateVisionReport(answer);
}
