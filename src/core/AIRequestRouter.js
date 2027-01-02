const uniqueStrings=values=>[...new Set(values.filter(value=>typeof value==='string').map(value=>value.trim()).filter(Boolean))];
const abortError=signal=>{
 if(signal?.reason instanceof Error)return signal.reason;
 const error=new Error('AI request aborted');error.name='AbortError';return error;
};
export function isRetryableAIError(error){
 if(!error||error.name==='AbortError')return false;
 const status=Number(error.status??error.statusCode??error.response?.status);
 if(Number.isInteger(status))return [408,409,425,429,500,502,503,504].includes(status);
 return error instanceof TypeError||['ECONNRESET','ECONNREFUSED','ETIMEDOUT','EAI_AGAIN'].includes(error.code);
}
export async function runGeminiWithFallback({
 keys,models,request,signal,onAttempt=()=>{},shouldRetry=isRetryableAIError
}={}){
 if(!Array.isArray(keys)||!Array.isArray(models)||typeof request!=='function'||typeof shouldRetry!=='function')throw Error('AI request requires key and model arrays and a request function');
 const safeKeys=uniqueStrings(keys),safeModels=uniqueStrings(models);
 if(!safeKeys.length||!safeModels.length)throw Error('At least one Gemini API key and model are required');
 const total=safeKeys.length*safeModels.length;let attempt=0,lastError=null;
 for(let keyIndex=0;keyIndex<safeKeys.length;keyIndex++){
  for(const model of safeModels){
   if(signal?.aborted)throw abortError(signal);
   attempt++;
   onAttempt({attempt,total,keyIndex:keyIndex+1,model});
   try{
    const result=await request({key:safeKeys[keyIndex],model,signal});
    if(signal?.aborted)throw abortError(signal);
    return result;
   }catch(error){
    if(signal?.aborted||error?.name==='AbortError')throw signal?.aborted?abortError(signal):error;
    lastError=error;
    if(attempt>=total||!shouldRetry(error,{attempt,total,keyIndex:keyIndex+1,model}))throw error;
   }
  }
 }
 throw lastError||Error('No Gemini request candidate was available');
}
