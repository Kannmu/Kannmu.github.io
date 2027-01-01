// Offline WebCodecs encoder. All timestamps are integer microseconds. No
// captureStream or real-time recording, including on a background tab.
export async function encodeWebM({mux,pcm,width,height,draw,progress,signal}) {
  const {Muxer,ArrayBufferTarget}=await import(mux);
  const frameRate=25, count=Math.ceil(pcm.length/1920);
  const video={codec:'vp8',width,height,framerate:frameRate,bitrate:1800000};
  const audio={codec:'opus',numberOfChannels:1,sampleRate:48000,bitrate:96000};
  if(!(await VideoEncoder.isConfigSupported(video)).supported || !(await AudioEncoder.isConfigSupported(audio)).supported) throw Error('WebCodecs');
  const target=new ArrayBufferTarget();
  const writer=new Muxer({target,video:{codec:'V_VP8',width,height,frameRate},audio:{...audio,codec:'A_OPUS'},firstTimestampBehavior:'offset'});
  let failure, written=0;
  const error=e=>{failure=e;};
  const v=new VideoEncoder({output(chunk,meta){writer.addVideoChunk(chunk,meta);written++;},error});
  const a=new AudioEncoder({output(chunk,meta){writer.addAudioChunk(chunk,meta);},error});
  try {
    v.configure(video);a.configure(audio);
    for(let i=0;i<count;i++) {
      signal?.throwIfAborted();
      if(failure) throw failure;
      const timestamp=40000*i;
      const pixels=new VideoFrame(draw(i/frameRate),{timestamp,duration:40000});
      try {v.encode(pixels,{keyFrame:i%50===0});} finally {pixels.close();}
      const data=pcm.subarray(i*1920,(i+1)*1920);
      const samples=new AudioData({format:'f32',sampleRate:48000,numberOfChannels:1,numberOfFrames:data.length,timestamp,data});
      try {a.encode(samples);} finally {samples.close();}
      // Flushing Opus mid-stream inserts padding; wait for backpressure instead.
      while(v.encodeQueueSize>6 || a.encodeQueueSize>12) {
        if(failure) throw failure;
        await new Promise(resolve=>setTimeout(resolve,4));
      }
      progress?.(i+1,count);
    }
    await Promise.all([v.flush(),a.flush()]);
    if(failure || written!==count) throw failure || Error('Incomplete video');
    writer.finalize();
    return new Blob([target.buffer],{type:'video/webm'});
  } finally {
    if(v.state!=='closed') v.close();
    if(a.state!=='closed') a.close();
  }
}
