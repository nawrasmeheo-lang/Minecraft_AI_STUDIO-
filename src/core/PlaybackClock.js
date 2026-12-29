export function playbackFrame(elapsedFrames,durationFrames,loop=true){
 if(!Number.isFinite(elapsedFrames)||elapsedFrames<0||!Number.isSafeInteger(durationFrames)||durationFrames<0||durationFrames>36000)throw Error('Invalid playback time');
 const frame=Math.floor(elapsedFrames),span=durationFrames+1;
 return loop?frame%span:Math.min(durationFrames,frame);
}
