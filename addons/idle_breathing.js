export const manifest={
 id:'idle_breathing',name:'Idle Breathing',version:'1.0.0',author:'MC Studio',
 description:'Creates a subtle looping breathing animation on the selected character torso.',
 category:'Animation',minAppVersion:'0.1.0',capabilities:['bones.read','timeline.write'],dependencies:{}
};
export const bl_info=manifest;
export async function register(api){
 const bones=api.bones.list();
 const bone=bones.find(item=>/body|chest|torso/i.test(item.name||item.id));
 if(!bone)throw Error('No torso bone found');
 const p=bone.position||[0,0,0],r=bone.rotation||[0,0,0],degrees=r.map(value=>value*180/Math.PI);
 const track={id:bone.id,keys:[0,12,24].map((frame,index)=>({frame,position:[p[0],p[1]+(index===1?.15:0),p[2]],rotation:[degrees[0]+(index===1?2:0),degrees[1],degrees[2]]}))};
 api.timeline.addTrack(track);
 return ()=>api.timeline.removeTrack(track.id);
}
export async function unregister(){}
