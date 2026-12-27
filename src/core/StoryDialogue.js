// Text-timed viseme approximation. Audio/phoneme timestamps can replace these keys later.
function visemeFor(character){
 const c=character.toLocaleLowerCase();
 if(/[بمپbpm]/u.test(c))return {mouthOpen:0.02,mouthPress:0.9};
 if(/[وؤُuow]/u.test(c))return {mouthOpen:0.32,mouthRound:0.9};
 if(/[ييئِiey]/u.test(c))return {mouthOpen:0.28,mouthWide:0.85};
 if(/[ااأإآعحخهَae]/u.test(c))return {mouthOpen:0.82,mouthWide:0.12};
 if(/[قكغخ]/u.test(c))return {mouthOpen:0.48};
 return {mouthOpen:0.2};
}
export function dialogueTracks(plan){
 const tracks=[];let offset=0;
 for(const shot of plan.shots){
  const frames=Math.max(1,Math.round(shot.seconds*plan.fps));
  const ids=new Set(shot.actors.map(a=>a.id));
  for(const line of shot.dialogue||[]){
   if(!line||!ids.has(line.actor)||typeof line.text!=='string'||!line.text.trim()||line.text.length>500||!Number.isFinite(line.start)||!Number.isFinite(line.end)||line.start<0||line.end>shot.seconds||line.start>=line.end)throw Error('Invalid dialogue');
   const text=line.text.trim().replace(/\s+/gu,' ');
   const start=offset+Math.floor(line.start*plan.fps);
   const end=Math.min(offset+frames,offset+Math.ceil(line.end*plan.fps));
   const chars=[...text].filter(c=>!/\s/u.test(c));
   const keys=[{frame:start,value:0,controls:{mouthOpen:0,mouthRound:0,mouthWide:0,mouthPress:0}}];
   for(let i=0;i<chars.length;i++){
    const a=start+Math.floor((end-start)*i/chars.length);
    const b=start+Math.floor((end-start)*(i+1)/chars.length);
    const controls=visemeFor(chars[i]);
    if(b>a)keys.push({frame:a,value:controls.mouthOpen??0,controls},{frame:Math.max(a,b-1),value:controls.mouthOpen??0,controls});
   }
   keys.push({frame:end,value:0,controls:{mouthOpen:0,mouthRound:0,mouthWide:0,mouthPress:0}});
   const unique=[...new Map(keys.map(k=>[k.frame,k])).values()].sort((a,b)=>a.frame-b.frame);
   tracks.push({actor:line.actor,text:line.text,start,end,keys:unique});
  }
  offset+=frames;
 }
 return tracks;
}
export function attachDialogue(plan){
 const tracks=dialogueTracks(plan),copy=structuredClone(plan);let offset=0;
 for(const shot of copy.shots){
  const frames=Math.max(1,Math.round(shot.seconds*copy.fps));
  for(const track of tracks){
   if(track.start<offset||track.start>=offset+frames)continue;
   const actor=shot.actors.find(a=>a.id===track.actor);
   if(actor)actor.face=[...(actor.face||[]),...track.keys.map(k=>({time:Math.min(1,(k.frame-offset)/frames),controls:k.controls}))];
  }
  offset+=frames;
 }
 return copy;
}
