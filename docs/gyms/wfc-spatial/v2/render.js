import {DIR, PITCH, LEVEL, ROOM, LANE} from './world.js';

// Every instance is a closed unit cube under an affine transform. Shear only
// the vertical coordinate to obtain parallel ramp decks, walls and soffits.
const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 corner; layout(location=1) in vec3 face;
layout(location=2) in vec3 center; layout(location=3) in vec3 size;
layout(location=4) in vec2 slope; layout(location=5) in vec3 material;
uniform vec3 eye; uniform mat3 basis; uniform vec4 lens;
out vec3 worldPos; out vec3 worldNormal; out vec3 viewNormal; out float depth;
out vec3 local; flat out vec3 mat;
void main(){vec3 p=corner*size; p.y+=dot(slope,p.xz);worldPos=center+p;
worldNormal=normalize(vec3(face.x-slope.x*face.y,face.y,face.z-slope.y*face.y));
viewNormal=basis*worldNormal;vec3 v=basis*(worldPos-eye);depth=-v.z;
gl_Position=vec4(v.x*lens.x,v.y*lens.y,v.z*lens.z+lens.w,-v.z);mat=material;local=corner;}`;
const fragment = `#version 300 es
precision highp float; precision highp int;
in vec3 worldPos,worldNormal,viewNormal,local;in float depth;flat in vec3 mat;
uniform int pass,preset;uniform vec2 range;uniform vec3 lightDir;out vec4 color;
const vec3 pal[9]=vec3[](vec3(.76,.73,.66),vec3(.47,.63,.66),vec3(.86,.86,.79),vec3(.76,.49,.24),vec3(.25,.39,.45),vec3(.79,.57,.31),vec3(.22,.37,.33),vec3(.45,.29,.27),vec3(.16,.19,.19));
const vec3 marks[5]=vec3[](vec3(.79,.28,.19),vec3(.14,.47,.62),vec3(.94,.65,.12),vec3(.46,.35,.68),vec3(.18,.56,.39));
void main(){int kind=int(mat.x);int id=int(mat.y);if(pass==1){int n=int(round(clamp((depth-range.x)/(range.y-range.x),0.,1.)*65535.));color=vec4(float(n>>8)/255.,float(n&255)/255.,0.,1.);return;}
if(pass==2){color=vec4(normalize(viewNormal)*.5+.5,1);return;}if(pass==3){color=vec4(float(id&255),float((id>>8)&255),float((id>>16)&255),255.)/255.;return;}
vec3 base=pal[kind-1];if(kind==7)base=marks[int(mat.z)%5];if(preset==1)base=vec3(kind==1?.87:kind==3?.94:.92);
if(preset==2 && kind<=4){vec3 axis=abs(worldNormal);vec2 uv=axis.y>.6?worldPos.xz:(axis.x>.6?worldPos.zy:worldPos.xy);vec2 line=abs(fract(uv+.5)-.5)/max(fwidth(uv),vec2(.0001));base*=mix(.63,1.,clamp(min(line.x,line.y),0.,1.));}
float light=.70+.28*max(0.,dot(worldNormal,lightDir));float ao=1.-.08*smoothstep(.32,.49,min(max(abs(local.x),abs(local.z)),.5));color=vec4(base*light*ao,1);}`;
const digits=['111101101101111','010110010010111','111001111100111','111001111001111','101101111001001','111100111001111','111100111101111','111001010010010','111101111101111','111101111001111'];
export const colors=['vermillion','blue','amber','violet','green'];
export const shapes=['single bar','double bar','triple bar'];
function boxMesh(){const v=[];for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
  for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){const p=[0,0,0],n=[0,0,0];p[axis]=sign*.5;p[(axis+1)%3]=a*.5;p[(axis+2)%3]=b*.5;n[axis]=sign;v.push(...p,...n);}}
  return new Float32Array(v);}
export function markID(n,w,d,h){
  const cx=Math.floor(n.x/w),cz=Math.floor(n.z/d),a=cx>=0?2*cx:-2*cx-1,b=cz>=0?2*cz:-2*cz-1;
  const serial=(a+b)*(a+b+1)/2+b;
  return 32+serial*w*d*h+Number(n.label.split('/').at(-1));
}
export const featureID = 7; // identical semantic material for every set of white posts
const H=2.8,T=.10;
export function geometry(w,c,active=null,onRoom){
  const data=[];
  const box=(x,y,z,dx,dy,dz,kind,id=kind,tint=0,sx=0,sz=0)=>data.push(x,y,z,dx,dy,dz,sx,sz,kind,id,tint);
  for(const n of w.nodes.values()){
    if(active && c.extent==='unbounded') {
      const cx=Math.floor(n.x/c.grid[0]),cz=Math.floor(n.z/c.grid[1]);
      if(cx!==Math.floor(active.x/c.grid[0]) || cz!==Math.floor(active.z/c.grid[1])) {
        // Only the active chunk and its visible seam neighbours participate.
        // A replay must not draw chunks discovered later in the run.
        if(!active.links.some(id=>{if(!id)return false;const [x,,z]=id.split(',').map(Number);return Math.floor(x/c.grid[0])===cx && Math.floor(z/c.grid[1])===cz;}))continue;
      }
    }
    const first=data.length/11,x=n.x*PITCH,y=n.y*LEVEL,z=n.z*PITCH;
    // The north-west light well repeats through aligned decks. A waist-high
    // sill and two jambs keep the opening out of the navigable room.
    const well=.70;
    for(const [cy,kind] of [[y-T/2,1],[y+H+T/2,3]]){
      box(x+well/2,cy,z,2*ROOM-well,T,2*ROOM,kind);
      box(x-ROOM+well/2,cy,z+well/2,well,T,2*ROOM-well,kind);
    }
    box(x-ROOM+well,y+.42,z-ROOM+well/2,.08,.84,well,5);
    box(x-ROOM+well/2,y+.42,z-ROOM+well,well,.84,.08,5);
    if(n.variant%5===0)box(x+1.16,y+H/2,z-1.18,.42,H,.42,6);
    for(let dir=0;dir<4;dir++){
      const [dx,dz]=DIR[dir],tx=dz,tz=-dx;
      const wall=(across,outward,cy,width,height,thick,kind,sx=0,sz=0)=>box(x+dx*outward+tx*across,cy,z+dz*outward+tz*across,dx?thick:width,height,dx?width:thick,kind,kind,0,sx,sz);
      const edge=n.links[dir],win=!edge && (n.variant>>>dir)%3===0;
      for(const sign of [-1,1])wall(sign*(ROOM+LANE)/2,ROOM+T/2,y+H/2,ROOM-LANE,H,T,2);
      if(!edge){if(win){wall(0,ROOM+T/2,y+.48,LANE*2,.96,T,2);wall(0,ROOM+T/2,y+H-.32,LANE*2,.64,T,2);}else wall(0,ROOM+T/2,y+H/2,LANE*2,H,T,2);continue;}
      wall(0,ROOM+T/2,y+H-.13,2*LANE,.26,T,5);
      // Each room owns exactly its half of the adjoining tunnel.
      const ny=Number(edge.split(',')[1]), rise=(ny-n.y)*LEVEL, span=PITCH/2-ROOM, mid=ROOM+span/2, sy=y+rise/4;
      const sx=dx*rise/(span*2),sz=dz*rise/(span*2);
      wall(0,mid,sy-T/2,2*LANE,T,span,rise?4:1,sx,sz);
      wall(0,mid,sy+H+T/2,2*LANE,T,span,3,sx,sz);
      for(const side of [-1,1])wall(side*(LANE+T/2),mid,sy+H/2,T,H,span,2,sx,sz);
    }
    if(n.feature){
      // Same .92 m pocket as the coloured markers. One, two or three white
      // posts distinguish checkpoints without letters, numbers or semantic tint.
      const px=x-1.13,pz=z+1.13;
      box(px,y+.06,pz,.92,.12,.92,6,featureID);
      for(let j=0;j<n.feature;j++)box(px+(j-(n.feature-1)/2)*.28,y+.91,pz,n.feature===1?.44:.20,1.58,.44,6,featureID);
    }else if(n.mark && c.preset!=='neutral'){
      const id=markID(n,...c.grid),label=String(id-32),color=n.variant%5,bars=1+(n.variant>>>8)%3;
      const px=x-1.13,pz=z+1.13;
      box(px,y+.55,pz,.23,1.1,.23,6,id);box(px,y+1.43,pz,.92,.65,.92,7,id,color);
      for(let j=0;j<bars;j++)box(px+(j-(bars-1)/2)*.20,y+1.87,pz,.13,.24,.23,7,id,color);
      const unit=Math.min(.115,.80/(label.length*4-1));
      for(let f=0;f<4;f++){
        const [dx,dz]=DIR[f],tx=-dz,tz=dx;
        for(let j=0;j<label.length;j++)for(let k=0;k<15;k++)if(digits[label[j]][k]==='1'){
          const off=((label.length*4-2)/2-(j*4+k%3))*unit;
          box(px+dx*.464+tx*off,y+1.43+(2-Math.floor(k/3))*unit,pz+dz*.464+tz*off,dx?.008:unit,unit,dz?.008:unit,8,id);
        }
      }
    }
    onRoom?.(n,first,data.length/11);
  }
  return new Float32Array(data);
}

// Bounding boxes for consecutive runs of rooms. Room boxes include the
// entire incoming/outgoing half-ramp, the ceiling and the outside wall.
function batchesFor(world,config,active){
  const batches=[];
  let last;
  const instances=geometry(world,config,active,(room,start,end)=>{
    const group=`${Math.floor(room.x/3)},${room.y},${room.z}`;
    const x=room.x*PITCH,y=room.y*LEVEL+1.4,z=room.z*PITCH;
    if(last?.group!==group){
      last={group,start,end,x0:x-3.02,x1:x+3.02,y,z}; batches.push(last);
    }else{
      last.end=end; last.x0=Math.min(last.x0,x-3.02); last.x1=Math.max(last.x1,x+3.02);
    }
  });
  for(const batch of batches){batch.x=(batch.x0+batch.x1)*.5;batch.rx=(batch.x1-batch.x0)*.5;}
  return {instances,batches};
}
function inFrustum(b,eye,planes){
  const x=b.x-eye[0],y=b.y-eye[1],z=b.z-eye[2];
  return planes.every(([a,c,d,w,r])=>a*x+c*y+d*z+w+Math.abs(a)*b.rx+r>=-.002);
}
function clipPlanes(sy,cy,sp,cp,xScale,yScale,near,far){
  // Match exactly the shader's camera basis and -z depth convention.
  const f=[sy*cp,sp,-cy*cp],right=[cy,0,sy],up=[-sy*sp,cp,cy*sp];
  const plane=(p,w)=>[...p,w,Math.abs(p[1])*3.35+Math.abs(p[2])*3.02];
  return [plane(f,-near),plane(f.map(x=>-x),far),...[-1,1].flatMap(sign=>[
    plane(f.map((v,i)=>v+sign*right[i]*xScale),0),
    plane(f.map((v,i)=>v+sign*up[i]*yScale),0)
  ])];
}

export function renderer(canvas,{cull=true}={}){
  const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:true,depth:true});
  if(!gl)throw Error('WebGL2 is required. In headless Chromium enable ANGLE SwiftShader.');
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
  const uniform=Object.fromEntries(['eye','basis','lens','range','lightDir','preset','pass'].map(k=>[k,gl.getUniformLocation(program,k)]));
  const buffers=[gl.createBuffer(),gl.createBuffer()];
  function attr(loc,length,stride,offset,div){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,length,gl.FLOAT,false,stride*4,offset*4);gl.vertexAttribDivisor(loc,div);}
  gl.bindBuffer(gl.ARRAY_BUFFER,buffers[0]);gl.bufferData(gl.ARRAY_BUFFER,boxMesh(),gl.STATIC_DRAW);attr(0,3,6,0,0);attr(1,3,6,3,0);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffers[1]);
  function instances(start,count){
    const offset=start*11;
    attr(2,3,11,offset,1);attr(3,3,11,offset+3,1);attr(4,2,11,offset+6,1);attr(5,3,11,offset+8,1);
    gl.drawArraysInstanced(gl.TRIANGLES,0,36,count);
  }
  gl.enable(gl.DEPTH_TEST);gl.disable(gl.DITHER);
  let stamp='',lastWorld,count=0,batches=[];
  return function draw(w,c,p,mode='rgb',offset=0){
    const [width,height]=c.res;if(canvas.width!==width || canvas.height!==height){canvas.width=width;canvas.height=height;}
    const active=w.nodes.get(p.node),stampNow=c.extent==='unbounded'?`${w.chunks.size}/${active.id}`:'bounded';
    if(lastWorld!==w || stamp!==stampNow){
      const built=batchesFor(w,c,active);gl.bufferData(gl.ARRAY_BUFFER,built.instances,gl.DYNAMIC_DRAW);
      batches=built.batches;count=built.instances.length/11;lastWorld=w;stamp=stampNow;
    }
    const yaw=(p.yaw+offset)*Math.PI/180,pitch=p.pitch*Math.PI/180,sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
    const near=c.near,far=c.far,f=1/Math.tan(c.fov*Math.PI/360),pass=['rgb','depth','normal','semantic'].indexOf(mode);
    const eye=[p.x,p.y+c.camera_height,p.z],xScale=f*height/width;
    gl.uniform3f(uniform.eye,...eye);gl.uniformMatrix3fv(uniform.basis,false,[cy,-sy*sp,-sy*cp,0,cp,-sp,sy,cy*sp,cy*cp]);
    gl.uniform4f(uniform.lens,xScale,f,(far+near)/(near-far),2*far*near/(near-far));gl.uniform2f(uniform.range,near,far);
    const sun=(w.light??0)*Math.PI/180;gl.uniform3f(uniform.lightDir,.5*Math.cos(sun),.866,.5*Math.sin(sun));gl.uniform1i(uniform.pass,pass);gl.uniform1i(uniform.preset,['semantic','neutral','metric'].indexOf(c.preset));
    const sky=c.preset==='neutral'?[.91,.91,.91,1]:[.81,.85,.86,1];
    gl.viewport(0,0,width,height);gl.clearColor(...(pass===1?[1,1,0,1]:pass===0?sky:[0,0,0,1]));gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    if(!cull){instances(0,count);return;}
    const planes=clipPlanes(sy,cy,sp,cp,xScale,f,near,far);
    // Cull only outside the camera clip volume. Surviving instances retain
    // their original draw order. Merge adjacent draw ranges on the one buffer.
    let first=-1,last=-1;
    for(const batch of batches){
      if(!inFrustum(batch,eye,planes))continue;
      if(batch.start!==last){if(first>=0)instances(first,last-first);first=batch.start;}
      last=batch.end;
    }
    if(first>=0)instances(first,last-first);
  };
}
