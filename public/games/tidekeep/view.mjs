// The two draw passes use the same static mesh and Cycles irradiance.
// The optional second view is a mirrored raster pass clipped at the waterline.
const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in float surface;
layout(location=2) in vec2 chart;
uniform vec4 originStep;
uniform float atlasSize;
uniform vec3 eye, rightward, up, front;
uniform vec2 lens;
uniform float mirror;
uniform float plane;
out vec3 world;
out vec2 uv;
flat out int material;
void main(){
  vec3 place=position*originStep.w+originStep.xyz;
  vec3 p=place-eye;
  if(mirror>0.) p.z=2.*plane-place.z-eye.z;
  float depth=dot(front,p);
  gl_Position=vec4(dot(rightward,p)*lens.x,dot(up,p)*lens.y,depth*1.000045-.09,depth);
  uv=(chart+.5)/atlasSize;
  world=place;
  material=int(surface);
}`;

const fragment = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray maps;
uniform sampler2D baked, reflection;
uniform vec4 pigments[31], finish[31];
uniform vec3 eye;
uniform vec2 viewport;
uniform float mirror, plane, exposure;
in vec2 uv;
in vec3 world;
flat in int material;
out vec4 color;
vec3 film(vec3 x){
  x=max(vec3(0.),x);
  vec3 v=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);
  return pow(clamp(v,0.,1.),vec3(.4545));
}
void main(){
  vec3 view=eye-world;
  float dist=length(view);
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  if(mirror>0.) n=-n;
  vec3 an=abs(n);
  vec4 base=pigments[material], params=finish[material];
  bool water=material==3 || material==11;
  vec2 st=an.z>max(an.x,an.y)?world.xy:vec2(an.x>an.y?world.y:world.x,world.z);
  st/=params.y;
  vec2 dx=dFdx(st), dy=dFdy(st);
  vec3 tile=textureGrad(maps,vec3(st,max(0.,params.x)),dx,dy).rgb;
  if(params.x<0.) tile=vec3(.78,.5,params.z);
  float bump=tile.g;
  float variation=clamp(tile.r*1.28,.1,1.44);
  float relief=clamp((dFdx(bump)-dFdy(bump))*.83,-.28,.28);
  if(mirror>0. && world.z<plane+.008)discard;
  vec3 illumination=pow(texture(baked,uv).rgb,vec3(1./.35))*2.8;
  vec3 albedo=base.rgb*variation*variation;
  float incidence=clamp(abs(dot(n,view/dist)),0.,1.);
  float gloss=(1.-tile.b)*(1.-tile.b);
  vec3 light=illumination+vec3(.009,.011,.013);
  vec3 radiance=albedo*light*(1.+relief);
  radiance+=light*(.009+.12*gloss*pow(1.-incidence,3.))*(1.+relief*2.);
  radiance+=base.rgb*base.a;
  vec3 rgb=film(radiance*exposure);
  if(water){
    bool sea=material==11;
    vec3 extra=textureGrad(maps,vec3(st.yx*2.41+vec2(.32,.15),params.x),dx.yx*2.41,dy.yx*2.41).rgb;
    vec2 ripple=vec2(bump-.5,extra.g-.5);
    vec2 screen=gl_FragCoord.xy/viewport;
    vec2 offset=ripple*(sea?.16:.052)*min(1.,18./dist);
    vec3 reflected=texture(reflection,clamp(screen+offset,.001,.999)).rgb;
    float fresnel=pow(1.-incidence,3.);
    vec3 absorption=sea?vec3(.13,.21,.23):vec3(.075,.245,.232);
    vec3 body=absorption*(.67+tile.r*.37+extra.g*.16);
    if(!sea) body*=.58+.86*min(1.,sqrt(light.g*exposure));
    if(abs(plane-world.z)>.08) reflected=body*1.34;
    rgb=mix(body,reflected,(sea?.18:.28)+fresnel*.56);
    rgb+=vec3(.08,.093,.092)*smoothstep(.68,.88,bump);
  }
  float haze=1.-exp(-max(0.,dist-8.)*(.00232+.000003*dist));
  rgb=mix(rgb,vec3(.783,.815,.826),haze);
  float l=dot(rgb,vec3(.25,.63,.12));
  rgb=mix(vec3(l),rgb,.79);
  vec2 q=gl_FragCoord.xy/viewport-.5;
  rgb=rgb*(1.-.24*dot(q,q));
  color=vec4(rgb,1.);
}`;

const screen = `#version 300 es
out vec2 coord;
void main(){
  coord=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
  gl_Position=vec4(coord,1.,1.);
}`;
const sky = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray maps;
uniform vec3 front, rightward, up;
uniform vec2 lens;
uniform float mirror;
in vec2 coord;
out vec4 color;
void main(){
  vec3 d=normalize(front+rightward*coord.x/lens.x+up*coord.y/lens.y);
  float z=max(.0,mirror>0.?-d.z:d.z);
  vec2 p=d.xy/(.29+z)*vec2(.38,.69);
  float cloud=textureLod(maps,vec3(p*.63,16.),3.3).r*.66+
              textureLod(maps,vec3(p*.27,7.),3.).r*.22+
              textureLod(maps,vec3(p*1.61,16.),1.).g*.12;
  vec3 horizon=vec3(.78,.81,.83);
  vec3 zenith=mix(vec3(.48,.55,.58),vec3(.91,.91,.89),smoothstep(.61,.91,cloud));
  color=vec4(mix(horizon,zenith,smoothstep(.0,.63,z)),1.);
}`;

// Each byte plane was delta coded separately for efficient transport.
function unpack(bytes,count) {
  const values=new Int16Array(count*6);
  if(bytes.length!==values.byteLength) throw new Error('Incomplete island');
  for(let k=0;k<6;k++){
    let last=0, j=k;
    for(let i=2*k*count,end=i+count;i<end;i++,j+=6)
      values[j]=last=(last+bytes[i]+(bytes[i+count]<<8))&65535;
  }
  return values;
}

function waterline(x,y) {
  if(y<-41) return 0;
  if(y<-18) return 6.97;
  if(y<16) return 13.78;
  if(y<60) return x<-30?15.24:12.28;
  return x<-30?17.21:x>23?25.52:18.13;
}

export function view(canvas,gl,scene,bytes,atlas,layers) {
  function program(vs,fs) {
    const p=gl.createProgram();
    for (const [kind,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
      const s=gl.createShader(kind);
      gl.shaderSource(s,source);
      gl.compileShader(s);
      gl.attachShader(p,s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
    return p;
  }
  const solid=program(vertex,fragment), clouds=program(screen,sky);
  const loc=(p,k)=>gl.getUniformLocation(p,k);
  const {vertices,batches,size,palette}=scene;
  const sectors=new Map();
  for(const [key,bits] of Object.entries(scene.sectors??{})){
    const flags=Uint8Array.from(bits.match(/../g),s=>parseInt(s,16));
    sectors.set(key,batches.filter((_,i)=>flags[i>>3]&(1<<(i%8))));
  }
  const data=unpack(bytes,vertices);
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  for (let i=0;i<3;i++)gl.enableVertexAttribArray(i);
  gl.vertexAttribPointer(0,3,gl.SHORT,false,12,0);
  gl.vertexAttribPointer(1,1,gl.SHORT,false,12,6);
  gl.vertexAttribPointer(2,2,gl.UNSIGNED_SHORT,false,12,8);
  gl.useProgram(solid);
  gl.uniform4fv(loc(solid,'pigments'),palette.flatMap(row=>row.slice(0,4)));
  gl.uniform4fv(loc(solid,'finish'),palette.flatMap(row=>row.slice(4)));
  gl.uniform1f(loc(solid,'atlasSize'),size);
  gl.uniform1i(loc(solid,'baked'),1);
  gl.uniform1i(loc(solid,'reflection'),2);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY,gl.createTexture());
  const n=layers[0].width/2, target=gl.TEXTURE_2D_ARRAY;
  gl.texStorage3D(target,Math.floor(Math.log2(n))+1,gl.RGBA8,n,n,layers.length*4);
  const tileCanvas=document.createElement('canvas');
  tileCanvas.width=tileCanvas.height=n;
  const ctx=tileCanvas.getContext('2d');
  for(let i=0;i<layers.length;i++){
    for(let j=0;j<4;j++){
      ctx.drawImage(layers[i],j%2*n,(j>>1)*n,n,n,0,0,n,n);
      gl.texSubImage3D(target,0,0,0,i*4+j,n,n,1,gl.RGBA,gl.UNSIGNED_BYTE,tileCanvas);
    }
    layers[i].close();
  }
  gl.generateMipmap(target);
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  const anisotropic=gl.getExtension('EXT_texture_filter_anisotropic');
  if(anisotropic)gl.texParameterf(target,anisotropic.TEXTURE_MAX_ANISOTROPY_EXT,4);
  function texture(unit) {
    gl.activeTexture(unit);
    const id=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,id);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
    return id;
  }
  texture(gl.TEXTURE1);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
  atlas.close();
  const water=texture(gl.TEXTURE2);
  const fbo=gl.createFramebuffer(), depth=gl.createRenderbuffer();
  const transform=loc(solid,'originStep');
  let rw=0,rh=0;
  const uniforms=[clouds,solid].map(p=>Object.fromEntries(
    ['eye','rightward','front','up','lens','plane','mirror','exposure','viewport'].map(k=>[k,loc(p,k)])));
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);

  return function draw(eye,yaw,pitch,exposure) {
    const [x,y,z]=eye, plane=waterline(x,y);
    const w=canvas.width,h=canvas.height;
    const aspect=w/h, fy=1/Math.tan(Math.min(1.58,1.13+Math.max(0,1-aspect)*.78)/2), fx=fy/aspect;
    const c=Math.cos(yaw), s=Math.sin(yaw), cp=Math.cos(pitch), sp=Math.sin(pitch);
    const front=[s*cp,c*cp,sp], right=[c,-s,0], up=[-s*sp,-c*sp,cp];
    if(rw!==Math.ceil(w*.46)||rh!==Math.ceil(h*.46)){
      rw=Math.ceil(w*.46);
      rh=Math.ceil(h*.46);
      gl.bindTexture(gl.TEXTURE_2D,water);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,rw,rh,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,rw,rh);
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,water,0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    }
    const nearby=sectors.get(Math.floor(x/10)+','+Math.floor(y/10))??batches;
    for(let reflected=1;reflected>=0;reflected--){
      gl.bindFramebuffer(gl.FRAMEBUFFER,reflected?fbo:null);
      gl.bindTexture(gl.TEXTURE_2D,reflected?null:water);
      const width=reflected?rw:w, height=reflected?rh:h;
      gl.viewport(0,0,width,height);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      for(let i=0;i<2;i++){
        gl.useProgram(i?solid:clouds);
        const u=uniforms[i];
        gl.uniform3fv(u.eye,eye);
        gl.uniform3fv(u.rightward,right);
        gl.uniform3fv(u.up,up);
        gl.uniform3fv(u.front,front);
        gl.uniform2f(u.lens,fx,fy);
        gl.uniform1f(u.plane,plane);
        gl.uniform1f(u.mirror,reflected);
        gl.uniform1f(u.exposure,exposure);
        gl.uniform2f(u.viewport,width,height);
        if(!i)gl.drawArrays(gl.TRIANGLES,0,3);
      }
      const kx=Math.sqrt(1+fx*fx), ky=Math.sqrt(1+fy*fy);
      for(const b of nearby){
        if(reflected&&(b[12]||b[11]<plane))continue;
        const dx=(b[6]+b[9])*.5-x, dy=(b[7]+b[10])*.5-y;
        const mz=(b[8]+b[11])*.5, dz=(reflected?2*plane-mz:mz)-z;
        const radius=b.radius??=(.5*Math.hypot(b[9]-b[6],b[10]-b[7],b[11]-b[8])+.02);
        const forward=dx*s+dy*c;
        const d=forward*cp+dz*sp;
        if(d+radius<0 || Math.abs(dx*c-dy*s)*fx>d+radius*kx ||
           Math.abs(dz*cp-forward*sp)*fy>d+radius*ky)continue;
        gl.uniform4f(transform,b[2],b[3],b[4],b[5]/1024);
        gl.drawArrays(gl.TRIANGLES,b[0],b[1]);
      }
    }
  };
}
