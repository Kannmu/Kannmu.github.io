import * as T from '../../assets/vendor/three/three.module.js';
import { BAND_HEIGHT, WIDTH } from '../foldlight/grid.js';
import { voxelHeightOffset } from './district-light.js';

const N = 64, NN = N*N, V = N*NN;
const axes = [-1,1,-N,N,-NN,NN];
const half = T.DataUtils.toHalfFloat;

function cascade(scale) {
  const pixels = new Uint16Array(V*4);
  const texture = new T.Data3DTexture(pixels,N,N,N);
  texture.format = T.RGBAFormat;
  texture.type = T.HalfFloatType; // Filterable in core WebGL2; no float render target needed.
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return { scale, pixels, texture, o: [0,0,0], mask: new Uint8Array(V), source: new Float32Array(V*3),
    a: new Float32Array(V*3), b: new Float32Array(V*3) };
}
function index(l,x,y,z) {
  x=Math.floor((x-l.o[0])/l.scale); y=Math.floor((y-l.o[1])/l.scale); z=Math.floor((z-l.o[2])/l.scale);
  return x<0 || y<0 || z<0 || x>=N || y>=N || z>=N ? -1 : x+N*y+NN*z;
}
function inject(l,i,r,g,b) {
  if(i<0) return;
  i*=3;
  // Area sources remain surface radiance even when many fine voxels share a coarse cell.
  l.source[i]=Math.max(l.source[i],r); l.source[i+1]=Math.max(l.source[i+1],g); l.source[i+2]=Math.max(l.source[i+2],b);
}
function markBox(l, boxes, i, dx, dy, dz) {
  const s=l.scale, o=l.o;
  const x0=Math.max(0,Math.floor((boxes[i]+dx-o[0])/s)), x1=Math.min(N,Math.ceil((boxes[i+3]+dx-o[0])/s));
  const y0=Math.max(0,Math.floor((boxes[i+1]+dy-o[1])/s)), y1=Math.min(N,Math.ceil((boxes[i+4]+dy-o[1])/s));
  const z0=Math.max(0,Math.floor((boxes[i+2]+dz-o[2])/s)), z1=Math.min(N,Math.ceil((boxes[i+5]+dz-o[2])/s));
  if(x1<=x0) return;
  for(let z=z0; z<z1; z++) for(let y=y0; y<y1; y++) l.mask.fill(1,z*NN+y*N+x0,z*NN+y*N+x1);
}

// A wall is not a conduit: a blocked neighbor returns a small cedar-colored
// bounce to the incident air cell. Emissive walls can illuminate either side.
function* propagate(l) {
  let {a,b,source,mask}=l;
  for(let z=0; z<N; z++) {
    for(let y=0; y<N; y++) for(let x=0; x<N; x++) {
      const i=x+y*N+z*NN, j=i*3;
      let r=0,g=0,blue=0,blocked=0;
      if(!mask[i]) for(let d=0; d<6; d++) {
        if((d===0 && x===0)||(d===1 && x===N-1)||(d===2 && y===0)||(d===3 && y===N-1)||(d===4 && z===0)||(d===5 && z===N-1)) continue;
        const k=i+axes[d], n=k*3;
        blocked+=mask[k]; r+=a[n]; g+=a[n+1]; blue+=a[n+2];
      }
      b[j]=source[j]+(r+blocked*a[j]*.44)*.15;
      b[j+1]=source[j+1]+(g+blocked*a[j+1]*.27)*.15;
      b[j+2]=source[j+2]+(blue+blocked*a[j+2]*.16)*.15;
    }
    yield;
  }
  l.a=b; l.b=a;
}
function* build(l, chunks, point, cx,cy,cz) {
  const snap=l.scale*8;
  const anchor=[cx*WIDTH,cy*BAND_HEIGHT,cz*WIDTH];
  l.o=point.map((v,k) => Math.floor((v+anchor[k])/snap)*snap-anchor[k]-N*l.scale/2);
  l.mask.fill(0); l.source.fill(0);
  for(const [chunk,p] of chunks) {
    const dx=(chunk.cx-cx)*WIDTH, dy=((chunk.cy??0)-cy)*BAND_HEIGHT, dz=(chunk.cz-cz)*WIDTH;
    const bb=p.bounds;
    if(bb && (bb[3]+dx<l.o[0] || bb[0]+dx>l.o[0]+N*l.scale || bb[4]+dy<l.o[1] || bb[1]+dy>l.o[1]+N*l.scale || bb[5]+dz<l.o[2] || bb[2]+dz>l.o[2]+N*l.scale)) continue;
    const vox=p.lightVoxels;
    if(vox?.length) {
      const by=dy-voxelHeightOffset(chunk.cy);
      for(let j=0; j<vox.length; j+=4) {
        const i=index(l,dx+vox[j]+.5,by+vox[j+1]+.5,dz+vox[j+2]+.5), flags=vox[j+3];
        if(i>=0) {
          if(flags&1) l.mask[i]=1;
          const power=flags&4 ? 3.8 : flags&2 ? 1.05 : flags&8 ? .06 : 0;
          if(power) inject(l,i,power,power*.53,power*.22);
        }
        if((j&8191)===8188) yield;
      }
    } else {
      const boxes=chunk.boxes??p.boxes;
      for(let j=0; j<(boxes?.length??0); j+=6) {
        markBox(l,boxes,j,dx,dy,dz);
        if((j/6&255)===255) yield;
      }
      const triangles=p.lightTriangles;
      for(let j=0; j<(triangles?.length??0); j+=12) {
        if(triangles[j+9]+triangles[j+10]+triangles[j+11]>.05) {
          const i=index(l,dx+(triangles[j]+triangles[j+3]+triangles[j+6])/3,
            dy+(triangles[j+1]+triangles[j+4]+triangles[j+7])/3,dz+(triangles[j+2]+triangles[j+5]+triangles[j+8])/3);
          inject(l,i,triangles[j+9],triangles[j+10],triangles[j+11]);
        }
        if((j/12&1023)===1023) yield;
      }
    }
    for(let j=0; j<(p.lamps?.length??0); j+=4) {
      const i=index(l,dx+p.lamps[j],dy+p.lamps[j+1],dz+p.lamps[j+2]), power=p.lamps[j+3]*4.5;
      inject(l,i,power,power*.47,power*.16);
    }
    yield;
  }
  l.a.set(l.source);
  for(let pass=0; pass<3; pass++) yield* propagate(l);
  for(let z=0; z<N; z++) {
    for(let i=z*NN; i<(z+1)*NN; i++) {
      const a=i*3, t=i*4;
      l.pixels[t]=half(l.a[a]); l.pixels[t+1]=half(l.a[a+1]); l.pixels[t+2]=half(l.a[a+2]);
      l.pixels[t+3]=l.mask[i] ? 0x3c00 : 0;
    }
    yield;
  }
}

export class CastleRadiance {
  constructor() {
    this.levels=[cascade(1),cascade(4)]; this.chunks=new Map(); this.dirty=true;
    this.uniforms={uCastleVoxelNear:{value:this.levels[0].texture},uCastleVoxelFar:{value:this.levels[1].texture},
      uCastleVoxelNearOrigin:{value:new T.Vector4(0,0,0,1)},uCastleVoxelFarOrigin:{value:new T.Vector4(0,0,0,4)},uCastleVoxelEnabled:{value:0}};
  }
  install(chunk, packet) {
    const {bounds,lightVoxels,lamps,lightTriangles,boxes}=packet;
    this.chunks.set(chunk,{bounds,lightVoxels,lamps,lightTriangles:lightVoxels?.length ? null : lightTriangles,boxes});
    this.dirty=true;
  }
  drop(chunk) { if(this.chunks.delete(chunk)) this.dirty=true; }
  *rebuild(p,cx,cy,cz) {
    const chunks=[...this.chunks];
    for (const l of this.levels) yield* build(l,chunks,p,cx,cy,cz);
    // Keep the previous pair and its origins live until both grids are coherent.
    for (const [i,l] of this.levels.entries()) {
      l.texture.needsUpdate=true;
      (i ? this.uniforms.uCastleVoxelFarOrigin : this.uniforms.uCastleVoxelNearOrigin).value.set(...l.o,l.scale);
    }
    this.uniforms.uCastleVoxelEnabled.value=1;
  }
  update(p,cx=0,cy=0,cz=0) {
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
  dispose() { this.job=null; this.chunks.clear(); for(const l of this.levels) l.texture.dispose(); }
}

export const radianceGLSL = /* glsl */`
uniform highp sampler3D uCastleVoxelNear, uCastleVoxelFar;
uniform vec4 uCastleVoxelNearOrigin, uCastleVoxelFarOrigin;
uniform float uCastleVoxelEnabled;
vec4 castleVoxelAt(vec3 p) {
  vec3 n=(p-uCastleVoxelNearOrigin.xyz)/64.;
  vec3 f=(p-uCastleVoxelFarOrigin.xyz)/256.;
  float edge=max(max(abs(n.x-.5),abs(n.y-.5)),abs(n.z-.5));
  if(edge<.41) return texture(uCastleVoxelNear,n);
  if(any(lessThan(f,vec3(0.))) || any(greaterThan(f,vec3(1.)))) return vec4(0.);
  vec4 farSample=texture(uCastleVoxelFar,f);
  return edge>=.5 ? farSample : mix(texture(uCastleVoxelNear,n),farSample,smoothstep(.41,.5,edge));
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
      v=mix(v,texture(uCastleVoxelFar,wide),smoothstep(1.,4.,width));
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
// Clip the segment in metres, then traverse every voxel it intersects. The
// first and final cells contain the receiving surface and the emitter; a 1m
// grid cannot distinguish the surface from its own conservative raster there.
vec2 voxelInterval(vec4 grid, vec3 p, vec3 invDir, float end) {
  vec3 a=(grid.xyz-p)*invDir, b=(grid.xyz+64.*grid.w-p)*invDir;
  vec3 lo=min(a,b), hi=max(a,b);
  return vec2(max(0.,max(lo.x,max(lo.y,lo.z))),min(end,min(hi.x,min(hi.y,hi.z))));
}
float voxelShadow(highp sampler3D map, vec4 grid, vec3 p, vec3 ray, vec3 invDir, vec2 interval, float end, float opacity) {
  if(interval.x+.002>=interval.y) return 1.;
  vec3 q=(p-grid.xyz)/grid.w;
  ivec3 cell=ivec3(floor(q+ray*((interval.x+.001)/grid.w)));
  ivec3 first=ivec3(floor(q)), last=ivec3(floor(q+ray*(end/grid.w)));
  ivec3 stepAxis=ivec3(sign(ray));
  vec3 delta=abs(invDir)*grid.w;
  vec3 crossing=((vec3(cell)+step(vec3(0.),ray))*grid.w+grid.xyz-p)*invDir;
  float trans=1.;
  for(int i=0;i<32;i++) {
    if(any(lessThan(cell,ivec3(0))) || any(greaterThanEqual(cell,ivec3(64)))) break;
    float next=min(crossing.x,min(crossing.y,crossing.z));
    if(any(notEqual(cell,first)) && any(notEqual(cell,last))) {
      trans*=1.-opacity*texelFetch(map,cell,0).a;
      if(trans<.06) return 0.;
    }
    if(next>=interval.y-.001) break;
    bvec3 advance=lessThanEqual(crossing,vec3(next+.00001));
    cell+=ivec3(advance)*stepAxis;
    crossing+=vec3(advance)*delta;
  }
  return trans;
}
float lampVisibility(vec3 p,vec3 n,vec3 lamp) {
  if(uCastleVoxelEnabled<.5) return 1.;
  p+=n*.018;
  vec3 ray=lamp-p;
  float end=length(ray);
  if(end<.04) return 1.;
  ray/=end;
  vec3 invDir=mix(vec3(-1.),vec3(1.),step(vec3(0.),ray))/max(abs(ray),vec3(.000001));
  vec2 fine=voxelInterval(uCastleVoxelNearOrigin,p,invDir,end);
  float light=voxelShadow(uCastleVoxelNear,uCastleVoxelNearOrigin,p,ray,invDir,fine,end,1.);
  if(light==0.) return 0.;
  // Coarse cells outside the fine grid are conservative silhouettes, not an
  // exact wall hull. They softly attenuate only the uncovered part of the ray.
  vec2 wide=voxelInterval(uCastleVoxelFarOrigin,p,invDir,end);
  if(fine.x>=fine.y) return voxelShadow(uCastleVoxelFar,uCastleVoxelFarOrigin,p,ray,invDir,wide,end,.62);
  wide.y=min(wide.y,fine.x);
  light*=voxelShadow(uCastleVoxelFar,uCastleVoxelFarOrigin,p,ray,invDir,wide,end,.62);
  wide=voxelInterval(uCastleVoxelFarOrigin,p,invDir,end);
  wide.x=max(wide.x,fine.y);
  return light*voxelShadow(uCastleVoxelFar,uCastleVoxelFarOrigin,p,ray,invDir,wide,end,.62);
}`;
