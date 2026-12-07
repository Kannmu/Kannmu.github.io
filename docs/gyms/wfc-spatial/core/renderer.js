// The architect owns every triangle (including inscriptions and arrival rings).
// Display and all sensors share one indexed mesh, camera and hardware visibility test.
import { EYE_HEIGHT } from './physics.js';
export { EYE_HEIGHT };
export const CAMERA_DEFAULTS = Object.freeze({width:320, height:180, fov:70, near:.08, far:128, camera_height:EYE_HEIGHT});
export const SEMANTIC_IDS = Object.freeze({void:0,floor:1,wall:2,ceiling:3,ramp:4,pillar:5,landmark:6,marker:7,rail:10,obstacle:11,platform:12,stairs:14,other:16,skybridge:18});
const CHANNELS = ['rgb','depth','normal','semantic'];
const RAD = Math.PI / 180;
export function cameraFrame(pose, opts = {}) {
  const width = opts.width ?? opts.res?.[0] ?? CAMERA_DEFAULTS.width;
  const height = opts.height ?? opts.res?.[1] ?? CAMERA_DEFAULTS.height;
  const yaw = ((pose.yaw ?? 0) + (opts.angle ?? opts.yaw_offset ?? 0)) * RAD;
  const pitch = (pose.pitch ?? 0) * RAD, sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  return {width, height, near:opts.near ?? CAMERA_DEFAULTS.near, far:opts.far ?? CAMERA_DEFAULTS.far,
    eye:[pose.x,pose.y+(opts.camera_height ?? EYE_HEIGHT),pose.z], right:[cy,0,sy], up:[-sy*sp,cp,cy*sp], forward:[sy*cp,sp,-cy*cp],
    slopeY:Math.tan((opts.fov ?? CAMERA_DEFAULTS.fov)*RAD/2), aspect:width/height};
}

const unit = a => a.map(x => x / Math.hypot(...a));
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
// Afternoon light enters from the southwest. The shadow camera never follows the eye.
const SUN = unit([-.61,.91,.47]);
const LIGHT_X = unit([SUN[2],0,-SUN[0]]), LIGHT_Y = cross(SUN,LIGHT_X);
const MATERIALS = new Float32Array([
  232,230,224, 206,204,198, 78,84,88, 57,63,64, 150,111,75, 58,111,111,
  255,99,51, 41,43,42, 155,241,233, 43,84,87, 255,249,230,
].map(n=>n/255));

const shadowVertex = `#version 300 es
layout(location=0) in vec3 position;
uniform mat4 lightVP;
void main(){gl_Position=lightVP*vec4(position,1.);}`;
const shadowFragment = `#version 300 es
precision highp float;
void main(){}`;
const surfaceVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float occlusion;
layout(location=3) in uint material;
layout(location=4) in uint semantic;
uniform vec3 eye;
uniform mat3 view;
uniform vec4 lens;
out vec3 worldPos;
out vec3 worldNorm;
out float ao;
flat out uint matId;
flat out uint label;
void main(){
  vec3 p=view*(position-eye);
  gl_Position=vec4(p.xy*lens.xy,p.z*lens.z+lens.w,-p.z);
  worldPos=position; worldNorm=normal; ao=occlusion; matId=material; label=semantic;
}`;
const surfaceFragment = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
in vec3 worldPos;
in vec3 worldNorm;
in float ao;
flat in uint matId;
flat in uint label;
uniform int channel;
uniform bool machine;
uniform vec3 eye;
uniform mat3 view;
uniform vec2 clipRange;
uniform mat4 lightVP;
uniform vec3 sun;
uniform vec2 shadowUnit; // inverse texture dimension, world metres per shadow texel
uniform vec3 shadowDX;
uniform vec3 shadowDY;
uniform sampler2DShadow shadowMap;
uniform vec3 palette[11];
uniform int lightCount;
uniform vec4 lamps[4]; // world XYZ, radius
uniform vec3 lampColors[4];
uniform int ringCount;
uniform vec4 rings[3]; // x, floor height, z, outer radius
uniform vec3 ringLight[3]; // linear reflected-light tint
out vec4 color;
float visibility(vec3 n,float cosine){
  vec3 offset=n*shadowUnit.y*(.20+.65*(1.-cosine));
  vec3 p=(lightVP*vec4(worldPos+offset,1.)).xyz*.5+.5;
  if(any(lessThanEqual(p,vec3(0.)))||any(greaterThanEqual(p,vec3(1.))))return 1.;
  // Nearest-depth taps compare the receiver PLANE at each texel center,
  // not the center fragment's depth at nine different lateral positions.
  // This eliminates stippled self-shadowing on long oblique stone faces.
  vec2 slope=vec2(dot(n,shadowDX),dot(n,shadowDY))/max(cosine,.01);
  vec2 center=(floor(p.xy/shadowUnit.x)+.5)*shadowUnit.x;
  float v=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 sampleUV=center+vec2(float(i),float(j))*shadowUnit.x;
    float reference=p.z+dot(slope,sampleUV-p.xy)-.000022;
    v+=texture(shadowMap,vec3(sampleUV,reference));
  }
  return v/9.;
}
float materialRelief(vec3 n){
  // Only an inclined walking face has anti-slip grooves. Fade them completely
  // as their projected spacing approaches a few pixels: no moiré when moving.
  if(label!=4u || n.y<.1)return 1.;
  vec2 slopeDir=n.xz/max(length(n.xz),.0001);
  float t=dot(worldPos.xz,slopeDir)/.22;
  float footprint=max(fwidth(t),.0001);
  float edge=abs(fract(t+.5)-.5);
  float groove=(1.-smoothstep(.015,.045+footprint,edge))*(1.-smoothstep(.08,.30,footprint));
  return 1.-.039*groove;
}
// Near-field light spill from the inlaid annulus. This is a material effect,
// never a decal competing for depth or an enlargement of its physical radius.
vec3 ringSpill(vec3 surface,vec3 n){
  bool ground=label==1u||label==4u||label==12u||label==14u||label==18u;
  bool inlay=label==7u&&(matId==6u||matId==8u);
  if((!ground&&!inlay)||n.y<.85)return surface;
  float footprint=min(max(length(dFdx(worldPos.xz)),length(dFdy(worldPos.xz))),.8);
  for(int i=0;i<3;i++){
    if(i>=ringCount)break;
    vec3 dp=worldPos-rings[i].xyz;
    float r=rings[i].w;
    if(abs(dp.y)>.045||max(abs(dp.x),abs(dp.z))>r+.60)continue;
    float offset=length(dp.xz)-(r-.029);
    // Integrate the narrow and wide lobes across the pixel footprint; distant
    // rings remain legible without a hard screen-space minimum width.
    float variance=footprint*footprint/12.;
    vec2 widths=vec2(.055,.175),v=widths*widths+variance;
    vec2 lobes=widths*inversesqrt(v)*exp(vec2(-.5*offset*offset)/v);
    float power=dot(vec2(.34,.18),lobes);
    const vec3 hot=vec3(1.,.72,.44);
    if(inlay)surface=mix(surface,matId==6u?hot:vec3(.85,1.,.98),.66*lobes.x);
    else surface=sqrt(surface*surface+ringLight[i]*power);
  }
  return surface;
}
vec3 semanticPreview(uint id){
  uint h=id*2654435761u;
  return .24+.65*vec3(float(h&255u),float((h>>8u)&255u),float((h>>16u)&255u))/255.;
}
void main(){
  float d=distance(worldPos,eye);
  if(d>clipRange.y)discard;
  vec3 n=normalize(worldNorm);
  if(channel==1){
    float scaled=clamp((d-clipRange.x)/(clipRange.y-clipRange.x),0.,1.);
    uint q=uint(round(scaled*65534.));
    color=vec4(machine ? vec3(float(q&255u),float(q>>8u),0.)/255. : mix(vec3(.94,.94,.87),vec3(.09,.19,.23),sqrt(scaled)),1.);
  }else if(channel==2){
    // Native normalized framebuffer conversion rounds an exact 0.5 to 127 on
    // some D3D drivers and 128 on others. Specify the sensor quantizer here.
    vec3 encoded=clamp((view*n)*.5+.5,0.,1.);
    color=vec4(machine ? floor(encoded*255.+.5)/255. : encoded,1.);
  }else if(channel==3){
    color=vec4(machine ? vec3(float(label),0.,0.)/255. : semanticPreview(label),1.);
  }else{
    float cosine=max(dot(n,sun),0.);
    float hemi=n.y*.5+.5;
    // A broad tilted sky lobe separates perpendicular shadowed walls, while a
    // warm ground bounce keeps the undersides of galleries legible.
    float skySide=max(dot(n,vec3(.86,.12,-.49)),0.);
    vec3 fill=(mix(vec3(.33,.292,.247),vec3(.50,.52,.545),hemi)+vec3(.31,.275,.22)*skySide)
              *mix(.20,1.,pow(clamp(ao,0.,1.),1.8));
    vec3 direct=vec3(.88,.77,.61)*cosine;
    if(cosine>0.)direct*=visibility(n,cosine);
    for(int i=0;i<4;i++){
      if(i>=lightCount)break;
      vec3 delta=lamps[i].xyz-worldPos;
      float dist=length(delta);
      float a=max(1.-dist/max(lamps[i].w,.001),0.);
      fill+=lampColors[i]*a*a*max(dot(delta/max(dist,.001),n),0.);
    }
    int materialIndex=label==10u&&matId==4u?2:int(min(matId,10u));
    vec3 base=palette[materialIndex];
    vec3 shaded=base*sqrt((fill+direct)*materialRelief(n));
    if(matId==6u||matId==8u||matId==10u)shaded=mix(shaded,base,matId==10u?.86:.98);
    if(ringCount>0)shaded=ringSpill(shaded,n);
    // Exponential aerial perspective; preserve local contrast inside the colonnade.
    float haze=1.-exp(-.0038*max(d-9.,0.));
    vec3 srgb=clamp(mix(shaded,vec3(.806,.832,.835),haze),0.,1.);
    color=vec4(machine ? floor(srgb*255.+.5)/255. : srgb,1.);
  }
}`;
const skyVertex = `#version 300 es
out vec2 screen;
void main(){screen=vec2((gl_VertexID==1)?3.:-1.,(gl_VertexID==2)?3.:-1.);gl_Position=vec4(screen,1.,1.);}`;
const skyFragment = `#version 300 es
precision highp float;
in vec2 screen;
uniform mat3 view;
uniform vec2 slope;
uniform vec3 sun;
out vec4 color;
void main(){
 vec3 ray=transpose(view)*normalize(vec3(screen*slope,-1.));
 vec3 sky=mix(vec3(.806,.832,.835),vec3(.53,.67,.76),smoothstep(-.05,.86,ray.y));
 float bloom=pow(max(dot(ray,sun),0.),14.);
 vec3 srgb=mix(sky,vec3(.98,.94,.85),bloom*.59);
 color=vec4(floor(srgb*255.+.5)/255.,1.);
}`;

function program(gl, vs, fs, uniforms){
  const p=gl.createProgram();
  try {
    for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const s=gl.createShader(type);
      try{ gl.shaderSource(s,src); gl.compileShader(s);
        if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
        gl.attachShader(p,s);
      } finally { gl.deleteShader(s); }
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
    return {p,...Object.fromEntries(uniforms.map(k=>[k,gl.getUniformLocation(p,k)]))};
  }catch(e){gl.deleteProgram(p);throw e;}
}
function complete(gl,name){
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error(`Incomplete ${name} framebuffer.`);
}
function textures(gl,size){
  const fb=gl.createFramebuffer(), tex=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,size,size);
  for(const [key,val] of [[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL],
    [gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])
    gl.texParameteri(gl.TEXTURE_2D,key,val);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,tex,0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); complete(gl,'shadow');
  gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.bindTexture(gl.TEXTURE_2D,null);
  return {fb,tex};
}
function upload(gl,m){
  if(!m?.positions||!m.normals||!m.ao||!m.materials||!m.semantics||!(m.indices instanceof Uint32Array))throw TypeError('Expected indexed architecture mesh.');
  const count=m.positions.length/3;
  if(m.normals.length!==3*count||[m.ao,m.materials,m.semantics].some(a=>a.length!==count))throw RangeError('Inconsistent architecture vertex attributes.');
  const vao=gl.createVertexArray(), buffers=[];
  gl.bindVertexArray(vao);
  function buffer(target,data){
    const b=gl.createBuffer(); buffers.push(b); gl.bindBuffer(target,b); gl.bufferData(target,data,gl.STATIC_DRAW);
  }
  for(const [i,data,size,integer] of [[0,m.positions,3,false],[1,m.normals,3,false],[2,m.ao,1,false],[3,m.materials,1,true],[4,m.semantics,1,true]]){
    buffer(gl.ARRAY_BUFFER,data); gl.enableVertexAttribArray(i);
    if(integer)gl.vertexAttribIPointer(i,size,gl.UNSIGNED_BYTE,0,0);
    else gl.vertexAttribPointer(i,size,gl.FLOAT,false,0,0);
  }
  buffer(gl.ELEMENT_ARRAY_BUFFER,m.indices); gl.bindVertexArray(null);
  const lo=[Infinity,Infinity,Infinity], hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<m.positions.length;i+=3){
    for(let k=0;k<3;k++){const x=m.positions[i+k];if(x<lo[k])lo[k]=x;if(x>hi[k])hi[k]=x;}
  }
  return {vao,buffers,count:m.indices.length,lo,hi};
}
// Clip whole chunks on the CPU; their triangles still use the standard clipper.
function viewPlanes({right,up,forward,slopeY,aspect,near,far,eye}){
  const sides=[[forward,1,-near],[forward,-1,far]];
  for(const [axis,slope] of [[right,slopeY*aspect],[up,slopeY]])for(const sign of [-1,1]){
    sides.push([forward.map((n,k)=>slope*n+sign*axis[k]),1,0]);
  }
  return sides.map(([n,s,offset])=>[n[0]*s,n[1]*s,n[2]*s,offset-dot(n,eye)*s]);
}
function visible({lo,hi},planes){
  return planes.every(([x,y,z,c])=>x*(x<0?lo[0]:hi[0])+y*(y<0?lo[1]:hi[1])+z*(z<0?lo[2]:hi[2])+c>=0);
}
function destroyMesh(gl,m){gl.deleteVertexArray(m.vao);for(const b of m.buffers)gl.deleteBuffer(b);}
// Orthographic light frustum fitted to the static world, including a two-texel
// guard band. It cannot change when the player walks or turns in place.
function fitSun(chunks,resolution){
  const axes=[LIGHT_X,LIGHT_Y,SUN], lo=[Infinity,Infinity,Infinity], hi=lo.map(()=>-Infinity);
  for(const {lo:min,hi:max,count} of chunks)if(count){
    for(let i=0;i<8;i++){
      const p=[i&1?max[0]:min[0],i&2?max[1]:min[1],i&4?max[2]:min[2]];
      for(let k=0;k<3;k++){const v=dot(axes[k],p);lo[k]=Math.min(lo[k],v);hi[k]=Math.max(hi[k],v);}
    }
  }
  if(!Number.isFinite(lo[0])){lo.fill(-1);hi.fill(1);}
  const span=hi.map((x,k)=>Math.max(1,x-lo[k]));
  const texel=Math.max(span[0],span[1])/(resolution-4);
  for(let k=0;k<3;k++)span[k]+=k<2?4*texel:2;
  const scale=span.map((x,i)=>(i===2?-2:2)/x);
  const ctr=hi.map((v,k)=>(v+lo[k])*.5);
  const matrix=new Float32Array(16);
  for(let row=0;row<3;row++){
    for(let col=0;col<3;col++)matrix[4*col+row]=axes[row][col]*scale[row];
    matrix[12+row]=-ctr[row]*scale[row];
  }
  matrix[15]=1;
  return {matrix,texel,dx:LIGHT_X.map(v=>v*span[0]/span[2]),dy:LIGHT_Y.map(v=>v*span[1]/span[2])};
}
function base64(bytes){
  let s='';
  for(let i=0;i<bytes.length;i+=0x4000)s+=String.fromCharCode(...bytes.subarray(i,i+0x4000));
  return btoa(s);
}

export class Renderer {
  constructor(canvas,{headless=false}={}){
    const gl=canvas?.getContext('webgl2',{alpha:false,antialias:!headless,depth:true,stencil:false});
    if(!gl)throw Error('WebGL2 is required for architecture images. Disable image channels for logic-only operation.');
    this.gl=gl;this.canvas=canvas;this.headless=headless;
    this.size=headless?1024:2048;
    this.maxResolution=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
    this.surfaces=program(gl,surfaceVertex,surfaceFragment,['eye','view','lens','clipRange','lightVP','shadowMap','sun','palette[0]','shadowUnit','shadowDX','shadowDY','channel','machine','lightCount','lamps[0]','lampColors[0]','ringCount','rings[0]','ringLight[0]']);
    this.shadows=program(gl,shadowVertex,shadowFragment,['lightVP']);
    this.sky=program(gl,skyVertex,skyFragment,['view','sun','slope']);
    this.atlas=textures(gl,this.size);
    this.sensor={fb:gl.createFramebuffer(),rgb:gl.createRenderbuffer(),depth:gl.createRenderbuffer(),w:0,h:0};
    this.meshes=new Map();this.stale=true;
    gl.useProgram(this.surfaces.p);gl.uniform3fv(this.surfaces['palette[0]'],MATERIALS);
    gl.uniform3fv(this.surfaces.sun,SUN);gl.uniform1i(this.surfaces.shadowMap,0);
    gl.useProgram(this.sky.p);gl.uniform3fv(this.sky.sun,SUN);
  }
  setScene(scene){
    const scenes=Array.isArray(scene)?scene:[scene];
    const geometries=[...new Set(scenes.map(s=>s.mesh))];
    for(const mesh of geometries)if(!this.meshes.has(mesh)){
      this.meshes.set(mesh,upload(this.gl,mesh));this.stale=true;
    }
    const retained=new Set(geometries);
    for(const [key,value] of this.meshes)if(!retained.has(key)){
      destroyMesh(this.gl,value);this.meshes.delete(key);this.stale=true;
    }
    // Keep draw order independent of the order in which chunks were first visited.
    this.chunks=geometries.map(m=>this.meshes.get(m));
    const rings=scenes.flatMap(s=>s.landmarks??[]).slice(0,3);
    this.rings=new Float32Array(rings.flatMap(m=>[m.x,m.y,m.z,m.radius]));
    this.ringLight=new Float32Array(rings.flatMap(m=>m.id==='S'?[.21,.85,.82]:[1,.16,.031]));
    const lights=scenes.flatMap(s=>s.lights??[]);
    // Stable per-building accent lights; walking never changes which lamps contribute.
    for(const chunk of this.chunks){
      const center=chunk.lo.map((v,k)=>(v+chunk.hi[k])*.5);
      const d2=l=>(l.x-center[0])**2+(l.y-center[1])**2+(l.z-center[2])**2;
      const local=lights.length<=4?lights:[...lights].sort((a,b)=>d2(a)-d2(b)).slice(0,4);
      chunk.lamps=new Float32Array(local.flatMap(l=>[l.x,l.y,l.z,l.radius]));
      chunk.colors=new Float32Array(local.flatMap(l=>Array.from(l.color,v=>v*l.intensity)));
    }
  }
  _triangles(planes,lit=false){
    const gl=this.gl, u=this.surfaces;
    for(const m of this.chunks){
      if(!m.count||(planes&&!visible(m,planes)))continue;
      if(lit){
        gl.uniform1i(u.lightCount,m.lamps.length/4);
        if(m.lamps.length){gl.uniform4fv(u['lamps[0]'],m.lamps);gl.uniform3fv(u['lampColors[0]'],m.colors);}
      }
      gl.bindVertexArray(m.vao);gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_INT,0);
    }
    gl.bindVertexArray(null);
  }
  _shadow(){
    const gl=this.gl;
    if(!this.stale)return;
    this.lightFit=fitSun(this.chunks,this.size);
    gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,this.atlas.fb);
    gl.viewport(0,0,this.size,this.size);gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.shadows.p);gl.uniformMatrix4fv(this.shadows.lightVP,false,this.lightFit.matrix);
    gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1);
    this._triangles();gl.disable(gl.POLYGON_OFFSET_FILL);
    this.stale=false;
  }
  _sensor(w,h){
    const gl=this.gl,t=this.sensor;
    gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);
    if(t.w===w&&t.h===h)return;
    for(const [buffer,format,attachment] of [[t.rgb,gl.RGBA8,gl.COLOR_ATTACHMENT0],[t.depth,gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT]]){
      gl.bindRenderbuffer(gl.RENDERBUFFER,buffer);gl.renderbufferStorage(gl.RENDERBUFFER,format,w,h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,attachment,gl.RENDERBUFFER,buffer);
    }
    complete(gl,'sensor');t.w=w;t.h=h;t.bytes=new Uint8Array(w*h*4);
  }
  _paint(pose,channel,w,h,fov,machine){
    const gl=this.gl,id=CHANNELS.indexOf(channel);
    if(id===-1)throw RangeError(`Unknown visual channel: ${channel}`);
    if(!this.chunks)throw Error('setScene is required before rendering.');
    if(gl.isContextLost())throw Error('WebGL2 context lost. Recreate the renderer after context restoration.');
    if(![w,h].every(n=>Number.isSafeInteger(n)&&n>0&&n<=this.maxResolution)||!(fov>0&&fov<180))throw RangeError('Invalid camera resolution or field of view.');
    const camera=cameraFrame(pose,{width:w,height:h,fov});
    const {near,far,eye,right,up,forward,slopeY,aspect}=camera;
    if(![...eye,...forward].every(Number.isFinite))throw RangeError('Invalid camera pose.');
    const view=right.flatMap((v,k)=>[v,up[k],-forward[k]]);
    gl.disable(gl.BLEND);gl.disable(gl.DITHER);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.depthFunc(gl.LESS);gl.clearDepth(1);
    gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.frontFace(gl.CCW);gl.activeTexture(gl.TEXTURE0);
    if(!id)this._shadow();
    if(machine)this._sensor(w,h);
    else {gl.bindFramebuffer(gl.FRAMEBUFFER,null);if(this.canvas.width!==w)this.canvas.width=w;if(this.canvas.height!==h)this.canvas.height=h;}
    gl.viewport(0,0,w,h);
    gl.clearColor(id===1&&machine?1:0,id===1&&machine?1:0,0,1);gl.clear(gl.DEPTH_BUFFER_BIT|gl.COLOR_BUFFER_BIT);
    if(!id){
      const s=this.sky;gl.disable(gl.DEPTH_TEST);gl.useProgram(s.p);gl.uniformMatrix3fv(s.view,false,view);gl.uniform2f(s.slope,slopeY*aspect,slopeY);
      gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);
    }
    const u=this.surfaces;
    gl.useProgram(u.p);gl.uniformMatrix3fv(u.view,false,view);gl.uniform3fv(u.eye,eye);
    gl.uniform4f(u.lens,1/(aspect*slopeY),1/slopeY,(far+near)/(near-far),2*far*near/(near-far));
    gl.uniform2f(u.clipRange,near,far);gl.uniform1i(u.channel,id);gl.uniform1i(u.machine,+machine);
    gl.bindTexture(gl.TEXTURE_2D,this.atlas.tex);
    if(!id){
      gl.uniformMatrix4fv(u.lightVP,false,this.lightFit.matrix);gl.uniform2f(u.shadowUnit,1/this.size,this.lightFit.texel);
      gl.uniform3fv(u.shadowDX,this.lightFit.dx);gl.uniform3fv(u.shadowDY,this.lightFit.dy);
      gl.uniform1i(u.ringCount,this.rings.length/4);
      if(this.rings.length){gl.uniform4fv(u['rings[0]'],this.rings);gl.uniform3fv(u['ringLight[0]'],this.ringLight);}
    }
    this._triangles(viewPlanes(camera),!id);
  }
  draw(pose,fov=CAMERA_DEFAULTS.fov,channel='rgb'){
    const c=this.canvas,dpr=this.headless?1:(globalThis.devicePixelRatio||1);
    const rect=!this.headless&&c.getBoundingClientRect?.();
    const w=rect?.width>0?Math.max(1,Math.round(rect.width*dpr)):c.width;
    const h=rect?.height>0?Math.max(1,Math.round(rect.height*dpr)):c.height;
    this._paint(pose,channel,w,h,fov,false);
  }
  capture(pose,channel='rgb',res=[CAMERA_DEFAULTS.width,CAMERA_DEFAULTS.height],fov=CAMERA_DEFAULTS.fov){
    const width=res.width??res[0],height=res.height??res[1];
    const gl=this.gl,depth=channel==='depth';
    try{
      this._paint(pose,channel,width,height,fov,true);
      const src=this.sensor.bytes;
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,src);
      const bytes=depth?2:3,out=new Uint8Array(width*height*bytes);
      for(let y=0,dst=0;y<height;y++){
        let i=(height-1-y)*width*4;
        for(let x=0;x<width;x++,i+=4){out[dst++]=src[i];out[dst++]=src[i+1];if(!depth)out[dst++]=src[i+2];}
      }
      return {channel,width,height,encoding:depth?'u16le-base64':'rgb8-base64',data:base64(out),
        ...(depth?{near_m:CAMERA_DEFAULTS.near,far_m:CAMERA_DEFAULTS.far,no_hit:65535,quantization_max:65534,distance:'euclidean'}:
          channel==='normal'?{normal_space:'camera',decode:'unorm8-signed'}:channel==='semantic'?{id_order:'r+256g+65536b'}:{})};
    }finally{
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    }
  }
  dispose(){
    const gl=this.gl;
    for(const m of this.meshes.values())destroyMesh(gl,m);this.meshes.clear();
    for(const {p} of [this.shadows,this.surfaces,this.sky])gl.deleteProgram(p);
    gl.deleteFramebuffer(this.atlas.fb);gl.deleteTexture(this.atlas.tex);
    gl.deleteFramebuffer(this.sensor.fb);gl.deleteRenderbuffer(this.sensor.rgb);gl.deleteRenderbuffer(this.sensor.depth);
    this.sensor.bytes=null;this.chunks=null;
  }
}
export default Renderer;
