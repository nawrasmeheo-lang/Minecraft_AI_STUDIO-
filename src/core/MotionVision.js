import {assessMotion} from './AnimationQuality.js';
export function inspectMotion(motion){
 const report=assessMotion(motion&&Array.isArray(motion.bones)?motion:{bones:[]});
 const messages={'invalid duration':'مدة الحركة غير صالحة','invalid track':'مسار مفصل غير صالح','duplicate track':'مفصل مكرر','invalid key':'إطار أو وضعية غير صالحة','angular jump':'قفزة زاوية كبيرة','empty motion':'لا توجد حركة'};
 return {...report,diagnostics:[...new Set(report.issues)].map(code=>({code,message:messages[code]||code})),local:true};
}
export function createVisionMonitor({inspect=inspectMotion,onReport=()=>{}}={}){
 let last=null,enabled=true;
 return {setEnabled(value){enabled=Boolean(value);},check(motion){if(!enabled||motion===last)return null;const report=inspect(motion);last=motion;onReport(report);return report;},reset(){last=null;}};
}
