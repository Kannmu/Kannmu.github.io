import * as T from '../../assets/vendor/three/three.module.js';
import { BAND_HEIGHT, WIDTH } from './legacy/grid.js';
import { voxelHeightOffset } from './district-light.js';

const N=64, TILE_COUNT=8, SIDE=N*TILE_COUNT, V=N*N*N, half=T.DataUtils.toHalfFloat;
const atlasIndex=(x,y,z) => x+(z%TILE_COUNT)*N+(y+Math.floor(z/TILE_COUNT)*N)*SIDE;

export function createCascade(scale) {
  const pixels=new Uint16Array(V*4);
  const source=new T.DataTexture(pixels,SIDE,SIDE,T.RGBAFormat,T.HalfFloatType);
  source.format=T.RGBAFormat; source.type=T.HalfFloatType;
  source.minFilter=source.magFilter=T.NearestFilter;
  const target=()=>new T.WebGLRenderTarget(SIDE,SIDE,{type:T.HalfFloatType,format:T.RGBAFormat,
    minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false,depthBuffer:false,stencilBuffer:false});
  // One published volume stays readable while the two work volumes alternate.
  return {scale,o:[0,0,0],pixels,source,published:target(),ping:target(),pong:target()};
}
function index(l,x,y,z) {
  x=Math.floor((x-l.o[0])/l.scale); y=Math.floor((y-l.o[1])/l.scale); z=Math.floor((z-l.o[2])/l.scale);
  return x<0 || y<0 || z<0 || x>=N || y>=N || z>=N ? -1 : 4*atlasIndex(x,y,z);
}
function inject(p,i,r,g,b) {
  // Positive half-floats retain unsigned ordering.
  p[i]=Math.max(p[i],half(r)); p[i+1]=Math.max(p[i+1],half(g)); p[i+2]=Math.max(p[i+2],half(b));
}
export function* prepareCascade(l,chunks,point,cx=0,cy=0,cz=0) {
  const snap=l.scale*8, anchor=[cx*WIDTH,cy*BAND_HEIGHT,cz*WIDTH];
  l.o=point.map((v,k)=>Math.floor((v+anchor[k])/snap)*snap-anchor[k]-N*l.scale/2);
  const p=l.pixels; p.fill(0);
  for(const [chunk,packet] of chunks) {
    const dx=(chunk.cx-cx)*WIDTH,dy=((chunk.cy??0)-cy)*BAND_HEIGHT,dz=(chunk.cz-cz)*WIDTH;
    const b=packet.bounds, span=N*l.scale;
    if(b && (b[3]+dx<l.o[0] || b[0]+dx>l.o[0]+span || b[4]+dy<l.o[1] || b[1]+dy>l.o[1]+span || b[5]+dz<l.o[2] || b[2]+dz>l.o[2]+span)) continue;
    const by=dy-voxelHeightOffset(chunk.cy), vox=packet.lightVoxels;
    for(let j=0;j<(vox?.length??0);j+=4) {
      const i=index(l,dx+vox[j]+.5,by+vox[j+1]+.5,dz+vox[j+2]+.5),flags=vox[j+3];
      if(i>=0) {
        if(flags&1) p[i+3]=0x3c00;
        if(flags&4) inject(p,i,4.1,1.8,.42);
        else if(flags&2) inject(p,i,1.12,.53,.18);
        else if(flags&8) inject(p,i,.07,.033,.018);
      }
      if((j&8191)===8188) yield;
    }
    const lamps=packet.lamps;
    for(let j=0;j<(lamps?.length??0);j+=4) {
      const i=index(l,dx+lamps[j],dy+lamps[j+1],dz+lamps[j+2]),power=4.5*lamps[j+3];
      if(i>=0) inject(p,i,power,power*.47,power*.16);
    }
    yield;
  }
  l.source.needsUpdate=true;
}
const atlasGLSL = `
ivec2 radianceAddress(ivec3 p) {
  return p.xy + ivec2(p.z & 7,p.z >> 3)*64;
}`;
const propagation=`uniform highp sampler2D uSource,uPrevious;
  ${atlasGLSL}
  const ivec3 adj[6]=ivec3[6](ivec3(-1,0,0),ivec3(1,0,0),ivec3(0,-1,0),ivec3(0,1,0),ivec3(0,0,-1),ivec3(0,0,1));
  void main(){
    ivec2 uv=ivec2(gl_FragCoord.xy), tile=uv/64;
    ivec3 p=ivec3(uv%64,tile.x+tile.y*8);
    vec4 seed=texelFetch(uSource,uv,0);
    vec3 incoming=vec3(0.);
    if(seed.a<.5){
      vec3 self=texelFetch(uPrevious,uv,0).rgb;
      for(int k=0;k<6;k++) {
        ivec3 q=p+adj[k];
        if(any(lessThan(q,ivec3(0))) || any(greaterThanEqual(q,ivec3(64)))) continue;
        vec4 v=texelFetch(uPrevious,radianceAddress(q),0);
        incoming+=v.rgb+self*v.a*vec3(.44,.27,.16);
      }
    }
    gl_FragColor=vec4(seed.rgb+.15*incoming,seed.a);
  }`;

export class CastleRadiance {
  constructor(renderer) {
    this.renderer=renderer;
    this.supported=renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    this.levels=[createCascade(1),createCascade(4)]; this.chunks=new Map(); this.dirty=true;
    this.uniforms={uCastleVoxelNear:{value:this.levels[0].published.texture},uCastleVoxelFar:{value:this.levels[1].published.texture},
      uCastleVoxelNearOrigin:{value:new T.Vector4(0,0,0,1)},uCastleVoxelFarOrigin:{value:new T.Vector4(0,0,0,4)},uCastleVoxelEnabled:{value:0}};
    const material=new T.ShaderMaterial({uniforms:{uSource:{value:null},uPrevious:{value:null}},
      vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:propagation,
      depthTest:false,depthWrite:false,blending:T.NoBlending,toneMapped:false});
    this.scene=new T.Scene(); this.camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
    this.triangle=new T.Mesh(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3)),material);
    this.triangle.frustumCulled=false; this.scene.add(this.triangle);
  }
  async precompile() {
    if (!this.supported) return;
    const r=this.renderer, saved=r.getRenderTarget();
    r.setRenderTarget(this.levels[0].ping);
    try { await r.compileAsync(this.scene,this.camera); } finally { r.setRenderTarget(saved); }
  }
  install(chunk,{bounds,lightVoxels,lamps}) { this.chunks.set(chunk,{bounds,lightVoxels,lamps}); this.dirty=true; }
  drop(chunk) { if(this.chunks.delete(chunk)) this.dirty=true; }
  *rebuild(p,cx,cy,cz) {
    const chunks=[...this.chunks], r=this.renderer, u=this.triangle.material.uniforms;
    for(const l of this.levels) {
      yield* prepareCascade(l,chunks,p,cx,cy,cz);
      for(let pass=0;pass<3;pass++) {
        const target=pass===1 ? l.pong : l.ping;
        const previous=pass===0 ? l.source : pass===1 ? l.ping.texture : l.pong.texture;
        const saved=r.getRenderTarget(),layer=r.getActiveCubeFace(),mip=r.getActiveMipmapLevel();
        try {
          u.uSource.value=l.source;
          u.uPrevious.value=previous;
          this.triangle.material.uniformsNeedUpdate=true;
          r.setRenderTarget(target);
          r.render(this.scene,this.camera);
        } finally { r.setRenderTarget(saved,layer,mip); }
        yield;
      }
    }
    for(const [i,l] of this.levels.entries()) {
      [l.published,l.ping]=[l.ping,l.published];
      (i ? this.uniforms.uCastleVoxelFar : this.uniforms.uCastleVoxelNear).value=l.published.texture;
      (i ? this.uniforms.uCastleVoxelFarOrigin : this.uniforms.uCastleVoxelNearOrigin).value.set(...l.o,l.scale);
    }
    this.uniforms.uCastleVoxelEnabled.value=1;
  }
  update(p,cx=0,cy=0,cz=0) {
    if (!this.supported) return false;
    const pos=[p.x,p.y,p.z];
    const cell=[p.x+cx*WIDTH,p.y+cy*BAND_HEIGHT,p.z+cz*WIDTH].map(v=>Math.floor(v/8)).join(',');
    if(!this.anchor || cx!==this.anchor[0] || cy!==this.anchor[1] || cz!==this.anchor[2]) {
      if(this.anchor) {
        // Previously uploaded cascades stay in the same absolute world position
        // while a replacement is being built after a floating-origin rebase.
        const dx=(this.anchor[0]-cx)*WIDTH,dy=(this.anchor[1]-cy)*BAND_HEIGHT,dz=(this.anchor[2]-cz)*WIDTH;
        for(const u of [this.uniforms.uCastleVoxelNearOrigin,this.uniforms.uCastleVoxelFarOrigin]) {
          u.value.x+=dx; u.value.y+=dy; u.value.z+=dz;
        }
      }
      this.anchor=[cx,cy,cz]; this.job=null; this.dirty=true;
    }
    if(!this.job && (this.dirty || this.cell!==cell)) {
      this.dirty=false; this.cell=cell; this.job=this.rebuild(pos,cx,cy,cz);
    }
    if(!this.job) return false;
    const until=performance.now()+2.1;
    do { if(this.job.next().done) {this.job=null; break;} } while(performance.now()<until);
    return !!this.job || this.dirty || this.cell!==cell;
  }
  dispose() {
    this.job=null; this.chunks.clear();
    for(const l of this.levels) for(const t of [l.published,l.ping,l.pong,l.source]) t.dispose();
    this.triangle.geometry.dispose(); this.triangle.material.dispose();
  }
}

export const radianceGLSL = /* glsl */`
uniform highp sampler2D uCastleVoxelNear, uCastleVoxelFar;
${atlasGLSL}
vec4 sampleRadiance(sampler2D voxels,vec3 q) {
  vec3 p=clamp(q*64.-.5,vec3(0.),vec3(63.));
  int lo=int(p.z),hi=min(63,lo+1);
  vec2 uv=p.xy+.5;
  vec4 a=textureLod(voxels,(vec2(radianceAddress(ivec3(0,0,lo)))+uv)/512.,0.);
  vec4 b=textureLod(voxels,(vec2(radianceAddress(ivec3(0,0,hi)))+uv)/512.,0.);
  return mix(a,b,fract(p.z));
}
uniform vec4 uCastleVoxelNearOrigin, uCastleVoxelFarOrigin;
uniform float uCastleVoxelEnabled;
vec4 castleVoxelAt(vec3 p) {
  vec3 n=(p-uCastleVoxelNearOrigin.xyz)/64.;
  vec3 f=(p-uCastleVoxelFarOrigin.xyz)/256.;
  float edge=max(max(abs(n.x-.5),abs(n.y-.5)),abs(n.z-.5));
  vec4 value=vec4(0.);
  if(edge<.41) value=sampleRadiance(uCastleVoxelNear,n);
  else if(all(greaterThanEqual(f,vec3(0.))) && all(lessThanEqual(f,vec3(1.)))) {
    value=sampleRadiance(uCastleVoxelFar,f);
    if(edge<.5) value=mix(sampleRadiance(uCastleVoxelNear,n),value,smoothstep(.41,.5,edge));
  }
  return value;
}
vec3 indirectDiffuse(vec3 p, vec3 n) {
  if(uCastleVoxelEnabled<.5) return vec3(0.);
  vec3 sum=vec3(0.); float trans=1.;
  for(int i=0;i<4;i++) {
    float t=.7*exp2(float(i));
    vec3 q=p+n*t;
    vec4 v=castleVoxelAt(q);
    // The projected diameter grows along the normal. Use the 4m cascade
    // as a wider filter once the footprint exceeds a fine voxel.
    float width=.65*t;
    vec3 wide=(q-uCastleVoxelFarOrigin.xyz)/256.;
    if(width>1. && all(greaterThanEqual(wide,vec3(0.))) && all(lessThanEqual(wide,vec3(1.)))) {
      v=mix(v,sampleRadiance(uCastleVoxelFar,wide),smoothstep(1.,4.,width));
    }
    sum+=trans*v.rgb/(1.+float(i)); trans*=1.-v.a*.86;
  }
  return sum*.62;
}
vec3 traceReflection(vec3 p,vec3 n,vec3 dir) {
  if(uCastleVoxelEnabled<.5) return vec3(0.);
  vec3 sum=vec3(0.); float trans=1.;
  for(int i=0;i<6;i++) {
    float t=.7+float(i)*(1.+float(i)*.27);
    vec4 v=castleVoxelAt(p+n*.55+dir*t);
    sum+=v.rgb*trans/(1.+t*.42); trans*=1.-smoothstep(.2,.8,v.a);
    if(trans<.06) break;
  }
  return sum;
}
// Integrate continuous occupancy, not the binary ID of the current cell.
// Direct sources have a finite 16 m reach; 32 samples keep spacing <= 0.5 m.
float lampVisibility(vec3 p,vec3 n,vec3 lamp) {
  if(uCastleVoxelEnabled<.5) return 1.;
  p+=n*.30;
  vec3 ray=lamp-p;
  float len=length(ray), reach=max(0.,len-.85);
  int count=int(clamp(ceil(reach*2.),1.,32.));
  float stepM=reach/float(count),depth=0.;
  vec3 dir=ray/max(len,.001);
  for(int i=0;i<32;i++) {
    if(i>=count) break;
    float t=(float(i)+.5)*stepM;
    float occupancy=castleVoxelAt(p+t*dir).a;
    depth+=occupancy*stepM*smoothstep(.15,.80,t);
  }
  return exp(-depth*4.2);
}`;
