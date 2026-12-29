const key=(frame,rotation)=>({frame,rotation});
// Normalized half-cycle poses; left leg leads, right leg opposes it.
export const BIPED_GAIT_POSES=Object.freeze([
 Object.freeze({name:'contact',phase:0,leg:28,arm:-24,hipY:0,hipTurn:5,chestTurn:-7}),
 Object.freeze({name:'down',phase:.25,leg:12,arm:-18,hipY:-.12,hipTurn:3,chestTurn:-4}),
 Object.freeze({name:'passing',phase:.5,leg:0,arm:0,hipY:.03,hipTurn:0,chestTurn:0}),
 Object.freeze({name:'up',phase:.75,leg:-12,arm:18,hipY:.08,hipTurn:-3,chestTurn:4}),
 Object.freeze({name:'contact',phase:1,leg:-28,arm:24,hipY:0,hipTurn:-5,chestTurn:7})
]);
export function sampleBipedGait(phase,intensity=1){
 if(!Number.isFinite(phase)||!Number.isFinite(intensity)||intensity<0||intensity>2)throw Error('Invalid gait sample');
 const p=((phase%1)+1)%1,half=p<.5?p*2:(p-.5)*2,sign=p<.5?1:-1;
 let i=0;while(i<BIPED_GAIT_POSES.length-2&&BIPED_GAIT_POSES[i+1].phase<half)i++;
 const a=BIPED_GAIT_POSES[i],b=BIPED_GAIT_POSES[i+1],u=(half-a.phase)/(b.phase-a.phase),t=u*u*(3-2*u);
 const mix=k=>(a[k]+(b[k]-a[k])*t)*intensity;
 return {leg:mix('leg')*sign,arm:mix('arm')*sign,hipY:mix('hipY'),hipTurn:mix('hipTurn')*sign,chestTurn:mix('chestTurn')*sign};
}
export function semanticMotion(action,start,end,fps,intensity=1,profile='biped'){
 if(!Number.isSafeInteger(start)||start<0||!['idle','walk','run','jump','wave','turn','sit','fall'].includes(action)||!Number.isSafeInteger(end)||end<=start||!Number.isFinite(fps)||fps<=0||!Number.isFinite(intensity)||intensity<0||intensity>2||!['biped','quadruped'].includes(profile))throw Error('Invalid semantic motion');
 const roles=profile==='biped'?['leftArm','rightArm','leftLeg','rightLeg']:['frontLeft','frontRight','rearLeft','rearRight'];
 const tracks=new Map();const put=(role,frame,x,y=0,z=0)=>{if(!tracks.has(role))tracks.set(role,[]);const keys=tracks.get(role),value=key(frame,[x*intensity||0,y*intensity||0,z*intensity||0]);const index=keys.findIndex(k=>k.frame===frame);if(index>=0)keys[index]=value;else keys.push(value);};
 if(action==='idle')return roles.map(role=>({role,keys:[key(start,[0,0,0]),key(end,[0,0,0])]}));
 if(['turn','sit','fall'].includes(action)){const mid=start+Math.max(1,Math.floor((end-start)/2));for(const r of roles){put(r,start,0);if(mid<end)put(r,mid,action==='sit'&&r.includes('Leg')?-80:action==='fall'&&r.includes('Arm')?70:0,0,action==='fall'?45:0);put(r,end,action==='sit'&&r.includes('Leg')?-80:action==='fall'&&r.includes('Arm')?70:0,0,action==='fall'?80:0);}return [...tracks].map(([role,keys])=>({role,keys}));}
 if(action==='jump'){const middle=start+Math.floor((end-start)/2);for(const r of roles){put(r,start,0);if(middle>start&&middle<end)put(r,middle,r.includes('Arm')?35:-25);put(r,end,0);}return [...tracks].map(([role,keys])=>({role,keys}));}
 const duration=end-start,frequency=action==='run'?8:4;
 const cycles=Math.max(1,Math.min(Math.floor(duration/4)||1,Math.round(duration*frequency/(4*fps))));
 const intervals=duration/fps<Number.EPSILON?1:Math.min(duration,4096,Math.max(1,cycles*4));
 for(let n=0;n<=intervals;n++){
  const offset=Math.round(duration*(n/intervals)),f=start+offset;
  const phase=2*Math.PI*cycles*n/intervals;
  const edge=Math.min(1,n/2,(intervals-n)/2);const envelope=edge*edge*(3-2*edge);
  const amp=(action==='run'?42:25)*Math.sin(phase)*envelope;
  roles.forEach((r,i)=>{
   if(action==='wave'){if(r==='rightArm')put(r,f,0,0,(45+15*Math.sin(phase))*envelope);}
   else if(profile==='biped'){const pose=sampleBipedGait(cycles*n/intervals,1);const scale=(action==='run'?1.5:1)*envelope;const limb=i<2?pose.arm:pose.leg;put(r,f,limb*(i%2?-1:1)*scale,0,(i%2?-1:1)*pose.chestTurn*envelope);}else put(r,f,amp*(i%2?1:-1)*(i<2?1:-1));
  });
 }
 return [...tracks].map(([role,keys])=>({role,keys}));
}
export function semanticBodyMotion(action,start,end,fps,intensity=1){
 if(!Number.isSafeInteger(start)||start<0||!Number.isSafeInteger(end)||end<=start||!Number.isFinite(fps)||fps<=0||!Number.isFinite(intensity)||intensity<0||intensity>2)throw Error('Invalid body motion');
 if(['jump','sit','fall'].includes(action)){const peak=(action==='jump'?0.7:action==='sit'?-0.5:-0.4)*intensity;const frames=[start,start+Math.floor((end-start)/2),end].filter((v,i,a)=>i===0||v!==a[i-1]);return [{role:'chest',keys:frames.map((frame,i)=>({frame,position:[0,action==='jump'&&i===1?peak:action!=='jump'&&i>0?peak:0,0],rotation:[0,0,action==='fall'&&i>0?80*intensity:0]}))}];}if(!['walk','run'].includes(action))return [];
 const duration=end-start,frequency=action==='run'?8:4,cycles=Math.max(1,Math.min(Math.floor(duration/4)||1,Math.round(duration*frequency/(4*fps)))),steps=duration/fps<Number.EPSILON?1:Math.min(duration,4096,cycles*4),tracks=[{role:'hips',keys:[]},{role:'chest',keys:[]}];
 for(let n=0;n<=steps;n++){const frame=start+Math.round(duration*n/steps),edge=Math.min(1,n/2,(steps-n)/2),weight=edge*edge*(3-2*edge),p=sampleBipedGait(cycles*n/steps,intensity),run=action==='run'?1.5:1;tracks[0].keys.push({frame,position:[0,p.hipY*weight,0],rotation:[0,p.hipTurn*weight,0]});tracks[1].keys.push({frame,position:[0,0,0],rotation:[(action==='run'?12:2)*intensity*weight,p.chestTurn*weight*run,0]});}return tracks;
}
export function mergeMotionTracks(tracks){const map=new Map();for(const t of tracks){if(!map.has(t.role))map.set(t.role,new Map());for(const k of t.keys)map.get(t.role).set(k.frame,{...k,rotation:[...k.rotation]});}return [...map].map(([role,keys])=>({role,keys:[...keys.values()].sort((a,b)=>a.frame-b.frame)}));}
