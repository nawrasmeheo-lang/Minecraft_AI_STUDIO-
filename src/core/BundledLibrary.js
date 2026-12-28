import JSZip from 'jszip';
// Original procedural fallback assets, packaged in memory as the same ZIP format as imports.
export async function createBundledLibrary(){
 const zip=new JSZip(),base='assets/minecraft/models/character/';
 const texture='studio_fallback';
 zip.file('assets/minecraft/textures/studio_fallback.png','iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aWQAAAAASUVORK5CYII=',{base64:true});
 const part=(name,from,to,position=[0,0,0])=>({name,position,shapes:[{type:'block',from,to,uv:[0,0]}]});
 const model=(name,slim=false)=>({name,texture,texture_size:[64,64],parts:[{name:'Body',shapes:[{type:'block',from:[-4,0,-2],to:[4,12,2],uv:[0,0]}],children:[
 part('Head',[-4,0,-4],[4,8,4],[0,12,0]),part('LeftArm',[-(slim?3:4),-12,-2],[0,0,2],[4,12,0]),part('RightArm',[0,-12,-2],[slim?3:4,0,2],[-4,12,0]),part('LeftLeg',[-2,-12,-2],[2,0,2],[2,0,0]),part('RightLeg',[-2,-12,-2],[2,0,2],[-2,0,0])
 ]}]});
 zip.file(base+'studio-classic.mimodel',JSON.stringify(model('Studio Classic')));
 zip.file(base+'studio-slim.mimodel',JSON.stringify(model('Studio Slim',true)));
 const motion=(name,keys)=>({name,length:48,tempo:24,keyframes:keys.map(([frame,part_name,rotation])=>({frame,part_name,rotation}))});
 zip.file(base+'studio-idle.miframes',JSON.stringify(motion('Idle',[[0,'Body',[0,0,0]],[48,'Body',[0,0,0]]])));
 zip.file(base+'studio-step.miframes',JSON.stringify(motion('Step',[[0,'LeftLeg',[25,0,0]],[24,'LeftLeg',[-25,0,0]],[48,'LeftLeg',[25,0,0]],[0,'RightLeg',[-25,0,0]],[24,'RightLeg',[25,0,0]],[48,'RightLeg',[-25,0,0]]])));
 return zip.generateAsync({type:'blob'});
}
