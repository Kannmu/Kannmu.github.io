const RAD=Math.PI/180;
export const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export function sunPosition(date,latitude,longitude,hour=null,utcOffsetMinutes){
  // Fractional-year approximation: local civil time -> solar time, declination and hour angle.
  const local=utcOffsetMinutes===undefined, clock=local?date:new Date(date.getTime()+utcOffsetMinutes*60000);
  const Y=local?clock.getFullYear():clock.getUTCFullYear(), month=local?clock.getMonth():clock.getUTCMonth(), day=local?clock.getDate():clock.getUTCDate();
  const ordinal=1+(Date.UTC(Y,month,day)-Date.UTC(Y,0,1))/86400000;
  const civil=hour??(local?clock.getHours()+clock.getMinutes()/60+clock.getSeconds()/3600:clock.getUTCHours()+clock.getUTCMinutes()/60+clock.getUTCSeconds()/3600);
  const offset=local?date.getTimezoneOffset():-utcOffsetMinutes;
  const a=2*Math.PI/(new Date(Date.UTC(Y,1,29)).getUTCDate()===29?366:365)*(ordinal-1+(civil-12)/24);
  const decl=.006918-.399912*Math.cos(a)+.070257*Math.sin(a)-.006758*Math.cos(2*a)+.000907*Math.sin(2*a)-.002697*Math.cos(3*a)+.00148*Math.sin(3*a);
  const eq=229.18*(.000075+.001868*Math.cos(a)-.032077*Math.sin(a)-.014615*Math.cos(2*a)-.040849*Math.sin(2*a));
  const t=(civil+ (hour===null?(eq+4*longitude+offset)/60:0)-12)*15*RAD,b=latitude*RAD;
  const east=-Math.cos(decl)*Math.sin(t),height=Math.sin(b)*Math.sin(decl)+Math.cos(b)*Math.cos(decl)*Math.cos(t),north=Math.cos(b)*Math.sin(decl)-Math.sin(b)*Math.cos(decl)*Math.cos(t);
  const night=clamp((.04-height)/.19,0,1);
  return {sun:[east,Math.max(.06,Math.abs(height)),north], day:clamp(height,0,1),night};
}
export function soundStudio(){
  let ctx,air,filter,source,ambience=false,idle=0,bowlUntil=0;
  function release(){clearTimeout(idle);if(!ambience&&ctx?.state==='running')idle=setTimeout(()=>{if(!ambience&&ctx.state==='running')ctx.suspend().catch(()=>{});},Math.max(800,bowlUntil-performance.now()+100));}
  async function unlock(){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Audio');if(!ctx){ctx=new AC();air=ctx.createGain();air.gain.value=0;air.connect(ctx.destination);filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=550;filter.Q.value=.4;filter.connect(air);const len=Math.round(ctx.sampleRate*3),buf=ctx.createBuffer(1,len,ctx.sampleRate),v=buf.getChannelData(0);let last=0;for(let i=0;i<len;i++){last=.975*last+.025*(Math.random()*2-1);v[i]=last*3;}source=ctx.createBufferSource();source.buffer=buf;source.loop=true;source.connect(filter);source.start();}if(ctx.state!=='running')await ctx.resume();release();}
  async function setAir(value,weather){ambience=value;if(!ctx)return;if(value){await ctx.resume();if(!ambience)return;}air.gain.setTargetAtTime(value?.13:0,ctx.currentTime,.18);filter.frequency.setTargetAtTime(340+1000*weather,ctx.currentTime,.35);release();}
  function bell(){if(!ctx||ctx.state!=='running')return;bowlUntil=performance.now()+3900;release();for(const [freq,amp,decay] of [[196,.125,3.8],[395,.066,2.4],[538,.035,1.8],[837,.018,1.1]]){const osc=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime;osc.frequency.value=freq;gain.gain.setValueAtTime(.00001,now);gain.gain.exponentialRampToValueAtTime(amp,now+.03);gain.gain.exponentialRampToValueAtTime(.00001,now+decay);osc.connect(gain);gain.connect(ctx.destination);osc.onended=()=>{osc.disconnect();gain.disconnect();};osc.start();osc.stop(now+decay+.02);}}
  return {unlock,setAir,bell,sleep(){clearTimeout(idle);ambience=false;if(ctx&&ctx.state==='running')ctx.suspend().catch(()=>{});},dispose(){clearTimeout(idle);source?.stop();ctx?.close().catch(()=>{});}};
}
