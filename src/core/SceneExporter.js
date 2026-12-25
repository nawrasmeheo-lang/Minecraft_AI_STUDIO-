const safe=n=>String(n).replace(/[^a-zA-Z0-9_.-]/g,'_');
export async function exportScene({scene,camera,motion,models=[],fps=24}, {signal}={}){
 const {default:JSZip}=await import('jszip');const zip=new JSZip();const manifest={version:1,fps,objects:[],camera:{position:camera.position.toArray(),rotation:camera.rotation.toArray().slice(0,3)},motion:motion||null,models:[]};
 scene.updateMatrixWorld(true);let i=0;scene.traverse(o=>{if(!o.isMesh&&!o.isLight)return;manifest.objects.push({id:o.uuid,name:o.name,type:o.type,matrix:o.matrixWorld.toArray(),visible:o.visible,color:o.color?.getHex?.()??o.material?.color?.getHex?.()??0xffffff,intensity:o.intensity??1,material:o.material?{name:o.material.name,opacity:o.material.opacity}:null});i++;});
 for(const model of models){if(signal?.aborted)throw new DOMException('Aborted','AbortError');if(!(model.blob instanceof Blob))throw Error('Model blob required');const path='models/'+safe(model.name)+'.glb';if(zip.file(path))throw Error('Duplicate model path');zip.file(path,model.blob);manifest.models.push({path,name:model.name});}
 zip.file('scene.json',JSON.stringify(manifest));return zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:3},streamFiles:true});
}
