const key=(frame,rotation)=>({frame,rotation});
export function semanticMotion(action,start,end,fps,intensity=1,profile='biped'){
 if(!Number.isSafeInteger(start)||start<0||!['idle','walk','run','jump','wave'].includes(action)||!Number.isSafeInteger(end)||end<=start||!Number.isFinite(fps)||fps<=0||!Number.isFinite(intensity)||intensity<0||intensity>2||!['biped','quadruped'].includes(profile))throw Error('Invalid semantic motion');
 const roles=profile==='biped'?['leftArm','rightArm','leftLeg','rightLeg']:['frontLeft','frontRight','rearLeft','rearRight'];
 const tracks=new Map();const put=(role,frame,x,y=0,z=0)=>{if(!tracks.has(role))tracks.set(role,[]);const keys=tracks.get(role),value=key(frame,[x*intensity||0,y*intensity||0,z*intensity||0]);const index=keys.findIndex(k=>k.frame===frame);if(index>=0)keys[index]=value;else keys.push(value);};
 if(action==='idle')return roles.map(role=>({role,keys:[key(start,[0,0,0]),key(end,[0,0,0])]}));
 if(action==='jump'){const middle=start+Math.floor((end-start)/2);for(const r of roles){put(r,start,0);if(middle>start&&middle<end)put(r,middle,r.includes('Arm')?35:-25);put(r,end,0);}return [...tracks].map(([role,keys])=>({role,keys}));}
 const duration=end-start,frequency=action==='run'?8:4;
 const cycles=Math.max(1,Math.min(Math.floor(duration/4)||1,Math.round(duration*frequency/(4*fps))));
 const intervals=Math.min(duration,4096,Math.max(1,cycles*4));
 for(let n=0;n<=intervals;n++){
  const offset=Math.round(duration*(n/intervals)),f=start+offset;
  const phase=2*Math.PI*cycles*n/intervals;
  const edge=Math.min(1,n/2,(intervals-n)/2);const envelope=edge*edge*(3-2*edge);
  const amp=(action==='run'?42:25)*Math.sin(phase)*envelope;
  roles.forEach((r,i)=>{
   if(action==='wave'){if(r==='rightArm')put(r,f,0,0,(45+15*Math.sin(phase))*envelope);}
   else put(r,f,amp*(i%2?1:-1)*(i<2?1:-1));
  });
 }
 return [...tracks].map(([role,keys])=>({role,keys}));
}
export function mergeMotionTracks(tracks){const map=new Map();for(const t of tracks){if(!map.has(t.role))map.set(t.role,new Map());for(const k of t.keys)map.get(t.role).set(k.frame,{...k,rotation:[...k.rotation]});}return [...map].map(([role,keys])=>({role,keys:[...keys.values()].sort((a,b)=>a.frame-b.frame)}));}
