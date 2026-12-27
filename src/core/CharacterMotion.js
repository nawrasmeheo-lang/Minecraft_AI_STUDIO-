const key=(frame,rotation)=>({frame,rotation});
export function semanticMotion(action,start,end,fps,intensity=1,profile='biped'){
 if(!Number.isSafeInteger(start)||start<0||!['idle','walk','run','jump','wave'].includes(action)||!Number.isSafeInteger(end)||end<=start||!Number.isFinite(fps)||fps<=0||!Number.isFinite(intensity)||intensity<0||intensity>2||!['biped','quadruped'].includes(profile))throw Error('Invalid semantic motion');
 const roles=profile==='biped'?['leftArm','rightArm','leftLeg','rightLeg']:['frontLeft','frontRight','rearLeft','rearRight'];
 const tracks=new Map();const put=(role,frame,x,y=0,z=0)=>{if(!tracks.has(role))tracks.set(role,[]);const keys=tracks.get(role),value=key(frame,[x*intensity||0,y*intensity||0,z*intensity||0]);const index=keys.findIndex(k=>k.frame===frame);if(index>=0)keys[index]=value;else keys.push(value);};
 if(action==='idle')return roles.map(role=>({role,keys:[key(start,[0,0,0]),key(end,[0,0,0])]}));
 if(action==='jump'){const middle=start+Math.floor((end-start)/2);for(const r of roles){put(r,start,0);if(middle>start&&middle<end)put(r,middle,r.includes('Arm')?35:-25);put(r,end,0);}return [...tracks].map(([role,keys])=>({role,keys}));}
 const step=Math.min(end-start,Math.max(1,Math.round(fps/(action==='run'?8:4))));
 for(let f=start;f<=end;f+=step){const phase=(f-start)/step*(Math.PI/2);const amp=(action==='run'?42:25)*Math.sin(phase);roles.forEach((r,i)=>{if(action==='wave'){if(r==='rightArm')put(r,f,0,0,f===start||f===end?0:45+15*Math.sin(phase));}else put(r,f,amp*(i%2?1:-1)*(i<2?1:-1));});}
 roles.forEach(r=>{const keys=tracks.get(r);if(keys?.at(-1)?.frame!==end){const phase=(end-start)/step*(Math.PI/2);if(action==='wave'){if(r==='rightArm')put(r,end,0);}else {const i=roles.indexOf(r),amp=(action==='run'?42:25)*Math.sin(phase);put(r,end,amp*(i%2?1:-1)*(i<2?1:-1));}}});
 return [...tracks].map(([role,keys])=>({role,keys}));
}
export function mergeMotionTracks(tracks){const map=new Map();for(const t of tracks){if(!map.has(t.role))map.set(t.role,new Map());for(const k of t.keys)map.get(t.role).set(k.frame,{...k,rotation:[...k.rotation]});}return [...map].map(([role,keys])=>({role,keys:[...keys.values()].sort((a,b)=>a.frame-b.frame)}));}
