export function dialogueTracks(plan){
 const tracks=[];let offset=0;
 for(const shot of plan.shots){const frames=Math.max(1,Math.round(shot.seconds*plan.fps));const ids=new Set(shot.actors.map(a=>a.id));
 for(const line of shot.dialogue||[]){if(!line||!ids.has(line.actor)||typeof line.text!=='string'||!line.text.trim()||line.text.length>500||!Number.isFinite(line.start)||!Number.isFinite(line.end)||line.start<0||line.end>shot.seconds||line.start>=line.end)throw Error('Invalid dialogue');
 const words=line.text.trim().split(/\s+/);const start=offset+Math.floor(line.start*plan.fps),end=Math.min(offset+frames,offset+Math.ceil(line.end*plan.fps));const keys=[];
 const vowels=/[aeiouyаеёиоуыэюяاأإآوي]/i;
 for(let i=0;i<words.length;i++){const a=start+Math.floor((end-start)*i/words.length),b=start+Math.floor((end-start)*(i+1)/words.length);for(let f=a;f<b;f+=3){keys.push({frame:f,value:vowels.test(words[i][Math.floor((f-a)/3)%words[i].length])?.75:.4});}keys.push({frame:Math.max(a,b-1),value:0});}
 keys.push({frame:start,value:0},{frame:end,value:0});const unique=[...new Map(keys.map(k=>[k.frame,k])).values()].sort((a,b)=>a.frame-b.frame);tracks.push({actor:line.actor,text:line.text,start,end,keys:unique});}offset+=frames;}
 return tracks;
}
export function attachDialogue(plan){const tracks=dialogueTracks(plan);const copy=structuredClone(plan);let offset=0;for(const shot of copy.shots){const frames=Math.max(1,Math.round(shot.seconds*copy.fps));for(const track of tracks){if(track.start<offset||track.start>=offset+frames)continue;const actor=shot.actors.find(a=>a.id===track.actor);actor.face=[...(actor.face||[]),...track.keys.map(k=>({time:Math.min(1,(k.frame-offset)/frames),controls:{mouthOpen:k.value}}))];}offset+=frames;}return copy;}
