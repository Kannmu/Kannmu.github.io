import { vertex, fragment, present } from './shaders.js';

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', {alpha:false, antialias:false, depth:false, stencil:false, powerPreference:'low-power'});
  if (!gl) throw Error('WebGL2');
  const owned = [], keep = (kind, obj) => (owned.push([kind, obj]), obj);
  function dispose() { for (const [kind,obj] of owned.splice(0).reverse()) gl[`delete${kind}`](obj); }
  function program(frag) {
    const prog = keep('Program', gl.createProgram());
    for (const [type, source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,frag]]) {
      const s = keep('Shader',gl.createShader(type)); gl.shaderSource(s, source); gl.compileShader(s);
      if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(prog,s);
    }
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
    return {prog, u:Object.fromEntries(Array.from({length:gl.getProgramParameter(prog,gl.ACTIVE_UNIFORMS)},(_,i)=>{const {name}=gl.getActiveUniform(prog,i);return [name,gl.getUniformLocation(prog,name)];}))};
  }
  function target(w,h) {
    const tex=gl.createTexture(), fb=gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D,tex); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h); gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
    const drop=()=>{gl.deleteFramebuffer(fb);gl.deleteTexture(tex);};
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){drop();throw Error('Framebuffer');}
    return {tex,fb,drop};
  }
  let scene,up; try { scene=program(fragment);up=program(present); } catch(e){dispose();throw e;}
  const jitter=[[0,-.17],[-.25,.17],[.25,-.39],[-.375,-.06],[.125,.28],[-.125,-.28],[.375,.06],[-.4375,.39]];
  let targets=[],iw=0,ih=0,frame=0,last=0;
  function pass(fb, viewport, full, offset, st, prev, history, j){
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,...viewport);gl.useProgram(scene.prog);const {u}=scene;
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,prev);gl.uniform1i(u.uPrev,0);
    gl.uniform2f(u.uSize,...full);gl.uniform2f(u.uOffset,...offset);gl.uniform2f(u.uJitter,...j);gl.uniform3f(u.uSun,...st.sun);
    for(const [key,value] of [['uTime',st.time],['uAngle',st.angle],['uWeather',st.weather],['uRain',st.rain?1:0],['uCaustics',st.caustics?1:0],['uDay',st.day],['uNight',st.night],['uPhase',st.phase],['uHistory',history]])gl.uniform1f(u[key],value);
    gl.uniform1i(u.uScene,st.scene);gl.drawArrays(gl.TRIANGLES,0,3);
  }
  function draw(st,w,h,eco,reset){
    // Limit presentation pixels on large Retina displays, independent of export size.
    const scale=Math.min(window.devicePixelRatio||1,2,1920/Math.max(w,h),Math.sqrt(2304000/(w*h)));
    const W=Math.max(2,Math.round(w*scale)),H=Math.max(2,Math.round(h*scale));
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
    const k=eco?.75:1, x=Math.max(2,Math.round(W*k)),y=Math.max(2,Math.round(H*k));
    if(iw!==x||ih!==y){targets.forEach(t=>t.drop());targets=[];iw=x;ih=y;targets.push(target(x,y),target(x,y));reset=true;}
    if(reset)frame=0;const next=1-last;
    pass(targets[next].fb,[x,y],[x,y],[0,0],st,targets[last].tex,frame?.78:0,frame?jitter[frame%8]:[0,0]);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H);gl.useProgram(up.prog);gl.bindTexture(gl.TEXTURE_2D,targets[next].tex);gl.uniform1i(up.u.uImage,0);gl.uniform2f(up.u.uDest,W,H);gl.drawArrays(gl.TRIANGLES,0,3);
    last=next;frame++;
  }
  async function capture(st, signal, progress){
    const W=3840,H=2160,S=384;const out=document.createElement('canvas');out.width=W;out.height=H;const ctx=out.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas');
    const tile=target(S,S);const bytes=new Uint8Array(S*S*4);let done=0;const count=Math.ceil(W/S)*Math.ceil(H/S);
    try {for(let y=0;y<H;y+=S){for(let x=0;x<W;x+=S){
      if(signal.aborted||gl.isContextLost())throw Error('Interrupted');const w=Math.min(S,W-x),h=Math.min(S,H-y);
      pass(tile.fb,[w,h],[W,H],[x,y],st,targets[last]?.tex??null,0,[0,0]);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      const pixels=ctx.createImageData(w,h);for(let r=0;r<h;r++){pixels.data.set(bytes.subarray((h-1-r)*w*4,(h-r)*w*4),r*w*4);}for(let a=3;a<pixels.data.length;a+=4)pixels.data[a]=255;
      ctx.putImageData(pixels,x,H-y-h);progress(++done/count);await new Promise(r=>setTimeout(r,0));
    }}return await new Promise((resolve,reject)=>out.toBlob(b=>b?resolve(b):reject(Error('PNG')),'image/png'));}
    finally{tile.drop();gl.bindFramebuffer(gl.FRAMEBUFFER,null);out.width=out.height=1;}
  }
  return {draw,capture,dispose(){targets.forEach(t=>t.drop());dispose();}};
}
