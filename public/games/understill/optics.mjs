import * as glsl from './light.mjs';
import { random } from './basin.mjs';

const unit=v=>v.map(i=>i/Math.hypot(...v));
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const atZero=[0,0,0];

function mesh(faces,bake) {
  const floats=[];
  let index=0;
  for(const {v,n,mat,arc,vault,detail} of faces) {
    const g=detail?bake.grids[0]:bake.grids[index++];
    const {x,y,width:w,height:h}=g;
    const width=Math.hypot(...v[0].map((a,j)=>a-v[1][j]));
    for(const i of [0,1,2,0,2,3]){
      const [X,Y,Z]=v[i], a=i===1||i===2?1:0, b=i>1?1:0;
      let tex=Math.abs(n[1])>.8?[X,Z]:Math.abs(n[0])>.8?[Z,Y]:[X,Y];
      let dir=n;
      if(arc) {
        const [r,start]=arc, sign=r<0?1:-1;
        const angle=(start+(sign>0?a:1-a)*width)/Math.abs(r);
        const f=r<0?-1:1;
        dir=[f*Math.cos(angle),0,f*Math.sin(angle)];
        tex=[start+(sign>0?a:1-a)*width,Y];
      }
      if(vault!==undefined) tex=[vault+a*width,Math.abs(n[0])>0||Math.abs(n[2])===0?Z:X];
      floats.push(...v[i],...dir,...tex,(x+w*a)/bake.width,(y+h*b)/bake.height,mat);
    }
  }
  return new Float32Array(floats);
}

export function optics(canvas) {
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
  if(!gl)throw Error('WebGL 2 unavailable');
  const T=gl.TEXTURE_2D,C=gl.TEXTURE_CUBE_MAP,F=gl.FRAMEBUFFER;
  const mips=gl.LINEAR_MIPMAP_LINEAR;
  function program(v,f){
    const id=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
      const s=gl.createShader(type);
      gl.shaderSource(s,src);gl.compileShader(s);gl.attachShader(id,s);gl.deleteShader(s);
    }
    gl.linkProgram(id);
    if(!gl.getProgramParameter(id,gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(id)+' '+gl.getAttachedShaders(id).map(s=>gl.getShaderInfoLog(s)).join(' '));
    const uniform={};
    for(let i=0;i<gl.getProgramParameter(id,gl.ACTIVE_UNIFORMS);i++){
      const u=gl.getActiveUniform(id,i), name=u.name.split('[')[0];
      uniform[name]={location:gl.getUniformLocation(id,name),type:u.type};
    }
    return values=>{
      gl.useProgram(id);
      let slot=0;
      for(const name in uniform) {
        if(values[name]===undefined)continue;
        const {type,location:t}=uniform[name], v=values[name];
        if(type===gl.FLOAT)gl.uniform1f(t,v);
        else if(type===gl.BOOL)gl.uniform1i(t,v);
        else if(type===gl.FLOAT_VEC2)gl.uniform2fv(t,v);
        else if(type===gl.FLOAT_VEC3)gl.uniform3fv(t,v);
        else if(type===gl.FLOAT_MAT3)gl.uniformMatrix3fv(t,false,v);
        else {
          gl.activeTexture(gl.TEXTURE0+slot);
          gl.bindTexture(type===gl.SAMPLER_CUBE?C:T,v);
          gl.uniform1i(t,slot++);
        }
      }
    };
  }
  const stone=program(glsl.stoneVertex,glsl.stonePixel),shadow=program(glsl.shadowVertex,glsl.shadowPixel);
  const screen=f=>program(glsl.screen,f);
  const sky=screen(glsl.skyPixel),waves=screen(glsl.wavePixel),focus=program(glsl.focusVertex,glsl.focusPixel);
  const pool=screen(glsl.poolPixel),print=screen(glsl.printPixel);
  function texture(w,h,{wrap=false,filter=gl.LINEAR,depth=false,data=null,cube=false}={}) {
    const t=gl.createTexture(), target=cube?C:T;
    gl.bindTexture(target,t);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,filter);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,filter===gl.NEAREST?filter:gl.LINEAR);
    for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
      gl.texParameteri(target,param,wrap?gl.REPEAT:gl.CLAMP_TO_EDGE);
    for(let j=0;j<(cube?6:1);j++)
      gl.texImage2D(cube?gl.TEXTURE_CUBE_MAP_POSITIVE_X+j:T,0,depth?gl.DEPTH_COMPONENT24:gl.RGBA8,
        w,h,0,depth?gl.DEPTH_COMPONENT:gl.RGBA,depth?gl.UNSIGNED_INT:gl.UNSIGNED_BYTE,data);
    if(filter===mips)gl.generateMipmap(target);
    return t;
  }
  function target(w,h,z=false,mip=false,wrap=false){
    const fb=gl.createFramebuffer();
    gl.bindFramebuffer(F,fb);
    const color=texture(w,h,{filter:mip?mips:gl.LINEAR,wrap});
    gl.framebufferTexture2D(F,gl.COLOR_ATTACHMENT0,T,color,0);
    const depth=z?texture(w,h,{filter:gl.NEAREST,depth:true}):null;
    if(z)gl.framebufferTexture2D(F,gl.DEPTH_ATTACHMENT,T,depth,0);
    return {fb,color,depth,w,h,drop(){gl.deleteFramebuffer(fb);gl.deleteTexture(color);gl.deleteTexture(depth);}};
  }
  function pass(t,depth=false){
    gl.bindFramebuffer(F,t?.fb??null);
    gl.viewport(0,0,t?.w??canvas.width,t?.h??canvas.height);
    if(depth){gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);}
    else gl.disable(gl.DEPTH_TEST);
  }
  function buffer(arr,sizes){
    const vao=gl.createVertexArray(),vbo=gl.createBuffer();
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW);
    const stride=sizes.reduce((a,b)=>a+b);
    let offset=0;
    sizes.forEach((s,i)=>{
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,s,gl.FLOAT,false,stride*4,offset*4);offset+=s;
    });
    return {draw(){gl.bindVertexArray(vao);gl.drawArrays(gl.TRIANGLES,0,arr.length/stride);},
      drop(){gl.deleteVertexArray(vao);gl.deleteBuffer(vbo);}};
  }
  function quad(fn,params){
    gl.bindVertexArray(null);fn(params);gl.drawArrays(gl.TRIANGLES,0,3);
  }
  const dice=random(168);
  const noiseMap=texture(256,256,{data:Uint8Array.from({length:256*256*4},()=>dice()*256),wrap:true,filter:mips});
  const wave=target(256,256,false,true,true),light=target(512,512,false,true,true);
  const grid=[];
  for(let y=-12;y<204;y++)for(let x=-12;x<204;x++){
    for(const i of [0,1,3,0,3,2])grid.push((x+(i&1))/192,(y+(i>>1))/192);
  }
  const receiver=buffer(new Float32Array(grid),[2]);
  function mip(t){gl.bindTexture(T,t.color);gl.generateMipmap(T);}
  function updateWater(clock) {
    pass(wave);quad(waves,{clock});mip(wave);
    pass(light);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    focus({waveMap:wave.color});receiver.draw();gl.disable(gl.BLEND);mip(light);
  }
  updateWater(0);
  const dummy=texture(1,1,{cube:true});
  const probeTarget=target(256,256,true);
  const common={noiseMap,waveMap:wave.color,focusMap:light.color};
  function upload({plan:p,model},bake) {
    const data=mesh(model.quads,bake), geom=buffer(data,[3,3,2,2,1]);
    const atlas=texture(bake.width,bake.height,{data:bake.texels});
    const L=unit(p.light),sx=unit(cross(L,[0,0,1])),sy=cross(L,sx);
    const resolution=2048,fb=gl.createFramebuffer(),shadowMap=texture(resolution,resolution,{depth:true});
    gl.texParameteri(T,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
    gl.bindFramebuffer(F,fb);gl.framebufferTexture2D(F,gl.DEPTH_ATTACHMENT,T,shadowMap,0);
    gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
    pass({fb,w:resolution,h:resolution},true);
    const centre=[0,p.h*.44,0],bounds=[p.w,p.h*.56,p.d];
    const fields={sun:p.sun,sky:p.sky,sx,sy,L,invRadius:1/Math.hypot(p.w+6,p.d+6,p.h),
      paint:model.paint.flat(),atlas,shadowMap,bounds,centre,water:p.water};
    shadow(fields);geom.draw();
    gl.deleteFramebuffer(fb);
    const roomMap=texture(256,256,{cube:true,filter:mips});
    const axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    for(let i=0;i<6;i++){
      const f=axes[i],u=i===2?[0,0,1]:i===3?[0,0,-1]:[0,-1,0];
      const params={...common,...fields,camera:[...cross(f,u),...u,...f],eye:centre,shift:atZero,lens:[1,1],mirror:false,probe:true,roomMap:dummy};
      gl.bindFramebuffer(F,probeTarget.fb);
      gl.framebufferTexture2D(F,gl.COLOR_ATTACHMENT0,gl.TEXTURE_CUBE_MAP_POSITIVE_X+i,roomMap,0);
      pass(probeTarget);quad(sky,params);
      pass(probeTarget,true);stone(params);geom.draw();
    }
    gl.framebufferTexture2D(F,gl.COLOR_ATTACHMENT0,T,probeTarget.color,0);
    gl.bindTexture(C,roomMap);gl.generateMipmap(C);
    return {fields:{...fields,roomMap},geom,drop(){
      geom.drop();for(const t of [atlas,roomMap,shadowMap])gl.deleteTexture(t);
    }};
  }
  let scene,reflection,hdr,last=-1;
  function render(room,neighbor,eye,yaw,pitch,clock,rings,quality,exposure) {
    const w=Math.max(2,Math.round(canvas.clientWidth*quality)),h=Math.max(2,Math.round(canvas.clientHeight*quality));
    if(!scene || w!==canvas.width || h!==canvas.height){
      canvas.width=w;canvas.height=h;
      scene?.drop();reflection?.drop();hdr?.drop();
      scene=target(w,h,true);reflection=target(Math.ceil(w*.67),Math.ceil(h*.67),true);
      hdr=target(w,h,false,true);
    }
    const {water,w:W,d:D}=room.plan;
    if(clock-last>1/45||clock<last){updateWater(clock);last=clock;}
    const v=Math.max(.655,.91/Math.sqrt(w/h)),lens=[v*w/h,v];
    const r=[Math.cos(yaw),0,Math.sin(yaw)],dir=[r[2]*Math.cos(pitch),Math.sin(pitch),-r[0]*Math.cos(pitch)];
    const camera=[...r,...cross(r,dir),...dir],pixel=[1/w,1/h];
    const frame={...common,eye,camera,clock,lens,pixel,water,probe:false,mirror:false,shift:atZero};
    function view(t,params){
      pass(t);
      const values={...room.gpu.fields,...params};
      quad(sky,values);
      pass(t,true);
      stone(values);room.gpu.geom.draw();
      if(neighbor) {
        stone({...neighbor.room.gpu.fields,...params,shift:neighbor.shift});
        neighbor.room.gpu.geom.draw();
      }
    }
    if(water>0)view(reflection,{...frame,mirror:true,eye:[eye[0],2*water-eye[1],eye[2]],camera:camera.map((a,i)=>i%3===1?-a:a)});
    view(scene,frame);
    pass(hdr);
    pool({...room.gpu.fields,...frame,rings,wetLimit:[W,D],film:scene.color,depthMap:scene.depth,reflection:reflection.color});
    gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3);
    mip(hdr);pass(null);quad(print,{hdr:hdr.color,pixel,exposure});
  }
  return {render,upload};
}
