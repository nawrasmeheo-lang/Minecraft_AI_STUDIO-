export function playbackFrame(elapsedFrames,durationFrames,loop=true){
 if(!Number.isFinite(elapsedFrames)||elapsedFrames<0||!Number.isSafeInteger(durationFrames)||durationFrames<0||durationFrames>36000)throw Error('Invalid playback time');
 const frame=Math.floor(elapsedFrames),span=durationFrames+1;
 return loop?frame%span:Math.min(durationFrames,frame);
}

export function normalizePlaybackRange(start,end,duration){
 if(![start,end,duration].every(Number.isSafeInteger)||duration<0||duration>36000||start<0||end<start||end>duration)throw Error('Invalid playback range');
 return {start,end};
}
export function playbackFrameInRange(elapsedFrames,start,end,mode='loop'){
 if(!Number.isFinite(elapsedFrames)||elapsedFrames<0||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<start||end>36000||!['loop','once','pingpong'].includes(mode))throw Error('Invalid playback range');
 const span=end-start;if(span===0)return start;
 const elapsed=Math.floor(elapsedFrames);
 if(mode==='once')return start+Math.min(span,elapsed);
 if(mode==='pingpong'){const period=span*2,p=elapsed%period;return start+(p<=span?p:period-p);}
 return start+(elapsed%(span+1));
}
export function adjacentKeyFrame(frame,keys,direction=1){
 if(!Number.isSafeInteger(frame)||frame<0||!Array.isArray(keys)||![-1,1].includes(direction))throw Error('Invalid key navigation');
 const frames=[...new Set(keys.map(k=>k?.frame).filter(v=>Number.isSafeInteger(v)&&v>=0))].sort((a,b)=>a-b);
 if(direction>0)return frames.find(v=>v>frame)??null;
 for(let i=frames.length-1;i>=0;i--)if(frames[i]<frame)return frames[i];
 return null;
}
