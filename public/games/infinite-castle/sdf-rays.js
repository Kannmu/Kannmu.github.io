import { common, pagesWGSL, transferWGSL } from './sdf-cascade.js';
import { shapeWGSL } from './sdf-shape.js';
import { intersections } from './sdf-intersections.js';
import { INSPECTION, debugPalettesWGSL, inspectionWGSL } from './sdf-inspection.js';
import { HANDRAIL, FLIGHT } from './sdf-joinery.js';

const screen = `
@vertex fn vertex(@builtin(vertex_index) index:u32)->@builtin(position) vec4f {
  let corner=vec2f(f32((index<<1)&2u),f32(index&2u));
  return vec4f(corner*2.-1.,0.,1.);
}`;
const camera = `
const jitterSamples=array<vec2f,8>(vec2f(-.4375,.0556),vec2f(-.3125,-.2778),
  vec2f(-.1875,.3889),vec2f(-.0625,-.3889),vec2f(.0625,.2778),
  vec2f(.1875,-.0556),vec2f(.3125,-.1667),vec2f(.4375,.1667));
fn jitter(frame:u32)->vec2f { return jitterSamples[(frame*5u)&7u]; }
fn ray(pixel:vec2f)->vec3f {
  let offset=select(jitter(sc.tick.x),vec2f(0.),sc.tick.w!=0u||sc.screen.w!=0.);
  let uv=(pixel+offset)/sc.screen.xy;
  let xy=(2.*uv-1.)*vec2f(sc.screen.x/sc.screen.y,-1.)*sc.screen.z;
  return normalize(sc.forward.xyz+xy.x*sc.right.xyz+xy.y*sc.top.xyz);
}`;
const atmosphere = `
const AIR_EXTINCTION=.011;
fn sky(direction:vec3f)->vec3f {
  let horizon=mix(vec3f(.021,.022,.025),vec3f(.068,.063,.059),smoothstep(-.85,.02,direction.y));
  return mix(horizon,vec3f(.154,.161,.170),smoothstep(.06,.91,direction.y));
}
fn airlight(direction:vec3f)->vec3f {return sky(direction)*.80;}
`;
const field = common + camera + shapeWGSL + pagesWGSL + intersections + `
fn hitCell(word:vec2u,cell:vec3i,eye:vec3f,direction:vec3f,start:f32,end:f32,fixtures:bool)->vec2f {
  let rotation=(word.x>>16)&31u;
  // Rebase at the DDA entrance. Millimetre joinery and rounded edges then
  // receive a short local ray even when the camera is a hundred metres away.
  let origin=fma(direction,vec3f(start),eye-(vec3f(cell)+.5)*6.);
  let hit=intersectModule(word.x&65535u,toLocal(rotation,origin),toLocal(rotation,direction),
    0.,end-start,fixtures&&((word.y>>11)&255u)!=0u);
  return vec2f(start+hit.x,hit.y);
}
fn cascadeUV(point:vec3f,level:u32)->vec3f {
  let size=6.*f32(1u<<level);
  let coordinate=point/size-vec3f(sc.origins[level].xyz);
  return (clamp(coordinate,vec3f(.5),vec3f(31.5))+vec3f(0.,0.,32.*f32(level)))/vec3f(32.,32.,224.);
}`;

const materials = `
fn partPoint(a:Prim,point:vec3f)->vec3f {
  var p=primPoint(a,point);
  if(primKind(a)<=1u&&a.m.z>0.){p.x=repeatLocal(p.x,a.m.z,a.m.w);}return p;
}
fn surfaceNormal(index:u32,part:Prim,p:vec3f,incident:vec3f)->vec3f {
  if(primKind(part)==${HANDRAIL}u&&operands(part)==0u){
    let q=primPoint(part,p);let e=abs(q)-vec3f(part.x.w,part.y.w,part.z.w);
    let pitch=part.m.z;let ramp=q.y-pitch*q.z;let inv=inverseSqrt(1.+pitch*pitch);
    let values=array<f32,5>(e.x,e.y,e.z,(abs(ramp)-part.m.w)*inv,abs(p.y)-3.);
    let planes=array<vec3f,5>(sign(q.x)*part.x.xyz,sign(q.y)*part.y.xyz,sign(q.z)*part.z.xyz,
      sign(ramp)*(part.y.xyz-pitch*part.z.xyz)*inv,vec3f(0.,sign(p.y),0.));
    // At a clipped edge the entering support plane is the last half-space
    // crossed. Resolve floating-point ties by intersecting the planes again.
    var latest=-1e20;var n=planes[0];
    for(var j=0u;j<5u;j++){let slope=dot(planes[j],incident);if(slope<0.){
      let entry=-values[j]/slope;if(entry>latest){latest=entry;n=planes[j];}
    }}return n;
  }
  if(primKind(part)==0u&&operands(part)==0u){
    let q=partPoint(part,p);let e=abs(q)-vec3f(part.x.w,part.y.w,part.z.w);
    if(part.m.y>0.){let radius=min(part.m.y,min(part.x.w,min(part.y.w,part.z.w)));
      let g=max(e+radius,vec3f(0.))*sign(q);if(dot(g,g)>1e-14){return normalize(g.x*part.x.xyz+g.y*part.y.xyz+g.z*part.z.xyz);}}
    if(e.x>=max(e.y,e.z)){return part.x.xyz*sign(q.x);}
    if(e.y>=e.z){return part.y.xyz*sign(q.y);}return part.z.xyz*sign(q.z);
  }
  // The completed expression includes cut walls, beveled edges and cell lids.
  let t=vec2f(1.,-1.);let axes=array<vec3f,4>(t.xyy,t.yyx,t.yxy,t.xxx);var g=vec3f(0.);
  for(var j=0u;j<4u;j++){let v=axes[j];g+=v*expression(index,p+.00025*v);}
  return g*inverseSqrt(max(1e-20,dot(g,g)));
}
fn noise2(p:vec2f,salt:i32)->f32 {
  let cell=vec2i(floor(p));
  let fractional=fract(p);
  let blend=fractional*fractional*(3.-2.*fractional);
  let base=vec3i(cell,salt);
  let lower=mix(noiseCorner(base),noiseCorner(base+vec3i(1,0,0)),blend.x);
  let upper=mix(noiseCorner(base+vec3i(0,1,0)),noiseCorner(base+vec3i(1,1,0)),blend.x);
  return mix(lower,upper,blend.y);
}
fn materialKind(part:Prim,normal:vec3f)->u32 {
  // Only the upper walking face is tatami; the slab below it is timber.
  return select(u32(part.m.x),1u,part.m.x==8.&&normal.y<.5);
}
fn roughnessOf(coating:f32)->f32 {
  if(coating>=0.){return .86;} // Translucent paper is diffuse, not a polished emitter.
  return clamp(abs(coating)-select(0.,1.,coating< -1.),.18,.9);
}
fn luma(color:vec3f)->f32 {return dot(color,vec3f(.2126,.7152,.0722));}
// Pick a grain direction from the actual stock, not the cell or world axes.
fn stockFrame(a:Prim,n:vec3f)->mat2x3f {
  var along=a.x.xyz;var b=a.y.xyz;var c=a.z.xyz;
  if(primKind(a)==${HANDRAIL}u){along=normalize(a.z.xyz+a.m.z*a.y.xyz);b=a.x.xyz;c=normalize(cross(along,b));}
  else if(primKind(a)==${FLIGHT}u){along=a.x.xyz;}
  else if(a.y.w>a.x.w&&a.y.w>=a.z.w){along=a.y.xyz;b=a.x.xyz;}
  else if(a.z.w>a.x.w){along=a.z.xyz;c=a.x.xyz;}
  return mat2x3f(along,select(b,c,abs(dot(b,n))>abs(dot(c,n))));
}
fn finishNormal(a:Prim,p:vec3f,n:vec3f,d:f32)->vec3f {
  let k=materialKind(a,n);if(k!=1u&&k!=2u&&k!=3u&&k!=8u){return n;}
  let grain=stockFrame(a,n);let q=p-a.c.xyz;
  let freq=select(32.,90.,k==3u||k==8u);let px=d*sc.screen.z*2./sc.screen.y;
  let weight=1.-smoothstep(.20,.50,px*freq);if(weight<=0.){return n;}
  let phase=dot(grain[1],q)*freq*6.2831853+sin(dot(grain[0],q)*4.);
  return normalize(n+.036*weight*cos(phase)*(grain[1]-n*dot(n,grain[1])));
}
fn material(part:Prim,point:vec3f,world:vec3f,normal:vec3f,distance:f32,word:u32)->vec4f {
  let kind=materialKind(part,normal);
  let footprint=max(.0004,distance*sc.screen.z*2./sc.screen.y);
  let variation=f32(word>>19)/8192.;
  let power=f32((word>>11)&255u)/255.;
  let localPoint=partPoint(part,point);
  if(kind==6u){
    let t=localPoint.y/part.y.w;let edge=1.-smoothstep(.65,1.,abs(t));
    let rib=.5+.5*cos(atan2(localPoint.z,localPoint.x)*12.);
    let wire=smoothstep(.81,1.,cos((t+.5)*31.41593))*(1.-smoothstep(.006,.014,footprint));
    let paper=(1.-.13*rib*rib)*(1.-.17*wire);let flame=1./(1.+2.8*(t+.23)*(t+.23));
    return vec4f(vec3f(1.,.68,.30)*paper,(1.72+2.15*power)*(.41+.59*flame)*mix(.58,1.,edge));
  }
  if(kind==3u){
    let border=min(part.x.w-abs(localPoint.x),part.y.w-abs(localPoint.y));
    // The physical slats already cast shadows; a painted grid drifts out of phase.
    let edge=mix(.54,1.,smoothstep(.012,.17,border));
    let fibers=noise2(localPoint.xy*vec2f(58.,8.),7)*max(0.,1.-footprint*28.);
    let pulp=noise2(localPoint.xy*8.+variation,21);
    let wick=localPoint.xy/vec2f(max(.34,part.x.w),max(.34,part.y.w))-vec2f(.25*sin(variation*21.),.28);
    let transmission=.048+(.125+.16/(1.+dot(wick,wick)))*power;
    return vec4f(vec3f(.92,.70,.41)*(1.+.071*fibers+.043*pulp),edge*transmission);
  }
  let grainFrame=stockFrame(part,normal);let q=point-part.c.xyz;
  let along=dot(q,grainFrame[0]);let across=dot(q,grainFrame[1]);
  let board=floor(across/.375);let plankFace=primKind(part)==0u&&part.y.w<.24&&min(part.x.w,part.z.w)>.36&&abs(normal.y)>.70;
  let lengthwise=along+variation*3.+select(0.,noiseCorner(vec3i(i32(board),19,0))*2.,plankFace);
  let broad=noise2(vec2f(across*1.6,lengthwise*.55),7);
  var grain=0.;
  if(footprint<.045){
    let drift=noise2(vec2f(across*1.5,lengthwise*2.4),11)*.036;
    grain=noise2(vec2f((across+drift)*38.,lengthwise*2.8),19)*(1.-footprint/.045);
  }
  if(kind==1u){
    let cut=abs(dot(normal,grainFrame[0]));let radius=length(q-grainFrame[0]*along);
    let rings=cos(230.*radius+3.*broad)*(1.-smoothstep(.005,.015,footprint));
    var tone=1.+.19*broad+.16*grain+.08*rings*cut;
    if(plankFace){let seam=abs(fract(across/.375+.5)-.5)*.375;let join=abs(fract(lengthwise*.64+.5)-.5)*1.5625;
      let width=max(.001,footprint);let groove=(1.-smoothstep(.001,.001+width,min(seam,join)))*min(1.,.005/width);
      tone*=1.-.36*groove+.12*noiseCorner(vec3i(i32(board),i32(floor(lengthwise*.64)),37));}
    let timber=select(vec3f(.235,.091,.045),vec3f(.314,.146,.071),plankFace);
    return vec4f(timber*tone,select(-.43,-(.28+.035*broad),plankFace&&normal.y>0.));
  }
  if(kind==2u){return vec4f(vec3f(.136,.032,.018)*(.90+.20*broad+.073*grain),-(.20+.045*broad));}
  if(kind==4u){let glaze=noise2(localPoint.xz*4.8,29);return vec4f(vec3f(.071,.067,.062)*(.94+.19*glaze),-(.34+.055*glaze));}
  if(kind==5u){return vec4f(vec3f(.46,.27,.10)*(.81+.18*broad),-1.28);}
  if(kind==7u){return vec4f(vec3f(.18,.171,.154)*(.87+.20*broad+.11*grain),-.87);}
  let edge=min(part.x.w-abs(localPoint.x),part.z.w-abs(localPoint.z));
  let reeds=cos(870.*across+cos(66.*along))*(1.-smoothstep(.001,.0035,footprint));
  let straw=vec3f(.37,.32,.182)*(.96+.10*broad+.07*grain+.09*reeds);
  return vec4f(mix(vec3f(.127,.146,.114),straw,smoothstep(.014-footprint,.018+footprint,edge)),-.82);
}`;

export const PRIMARY_STEPS = 64;
export const PRIMARY_RANGE = 153;
const analytic = field + materials + `
const PRIMARY_STEPS=${PRIMARY_STEPS}u;
struct Trace { cell:vec3i, word:vec2u, hit:vec2f, visits:u32, stop:u32 };
fn hasFixtures(word:u32)->bool {return ((word>>11)&255u)!=0u;}
fn tracePrimary(eye:vec3f,direction:vec3f)->Trace {
  var grid=gridRay(eye,direction,6.);
  var travel=.012;
  var visits=0u;
  for(var step=0u;step<PRIMARY_STEPS;step++){
    if(travel>=${PRIMARY_RANGE}.){break;}
    visits++;
    let word=resident(grid.cell);
    if(word.x==0xffffffffu){return Trace(grid.cell,word,vec2f(travel,-1.),visits,1u);}
    let exit=gridExit(grid);
    if(word.x==0u){
      let block=emptyBlockSize(grid.cell);
      if(block>0.){
        let cell=vec3i(floor(vec3f(grid.cell)*(6./block)));
        let wall=(vec3f(cell)+select(vec3f(0.),vec3f(1.),grid.step>vec3i(0)))*block;
        let axes=select((wall-eye)*reciprocal(direction),vec3f(1e20),grid.step==vec3i(0));
        let skip=min(axes.x,min(axes.y,axes.z));
        if(skip>exit+.001){
          // Resume at the boundary, not epsilon past the next solid's front face.
          let count=max(vec3f(0.),floor((vec3f(skip+.0001)-grid.boundary)/grid.stride)+1.);
          grid=GridRay(grid.cell+vec3i(count)*grid.step,grid.step,grid.boundary+count*grid.stride,grid.stride);
          travel=skip;
          continue;
        }
      }
    }else{
      let hit=hitCell(word,grid.cell,eye,direction,travel,min(${PRIMARY_RANGE}.,exit+.00001),true);
      if(hit.y>=0.){return Trace(grid.cell,word,hit,visits,0u);}
    }
    travel=exit;
    grid=advance(grid,exit);
  }
  let stop=select(3u,2u,travel>=${PRIMARY_RANGE}.);
  return Trace(grid.cell,vec2u(0xffffffffu,0u),vec2f(min(travel,${PRIMARY_RANGE}.),-1.),visits,stop);
}
struct HitSurface { world:vec3f, local:vec3f, part:Prim, normal:vec3f, localNormal:vec3f };
fn hitSurface(trace:Trace,eye:vec3f,direction:vec3f)->HitSurface {
  let rotation=(trace.word.x>>16)&31u;
  let world=eye+direction*trace.hit.x;
  let local=toLocal(rotation,fma(direction,vec3f(trace.hit.x),eye-(vec3f(trace.cell)+.5)*6.));
  let part=prims[u32(trace.hit.y)];
  let normal=surfaceNormal(u32(trace.hit.y),part,local,toLocal(rotation,direction));
  return HitSurface(world,local,part,toWorld(rotation,normal),normal);
}
`;

const sampleAtlas = `
@group(0) @binding(8) var brick:texture_3d<f32>;
@group(0) @binding(9) var linearS:sampler;
fn atlasAt(id:u32,local:vec3f)->f32 {
  let coordinate=vec3f(atlasBase(id))+clamp((local+3.)/.1875,vec3f(.5),vec3f(31.5));
  let sample=textureSampleLevel(brick,linearS,coordinate/vec3f(textureDimensions(brick)),0.);
  return dot(sample.rg,vec2f(65280.,255.))*12./65535.-3.;
}
fn brickDistance(point:vec3f)->f32 {
  let cell=vec3i(floor(point/6.));
  let word=resident(cell);
  if(word.x==0u||word.x==0xffffffffu){return 1.1;}
  let local=toLocal((word.x>>16)&31u,point-(vec3f(cell)+.5)*6.);
  return atlasAt(word.x&65535u,local);
}
fn ambientFactor(point:vec3f,normal:vec3f,distance:f32)->f32 {
  if(distance>=40.){return 1.;}
  let gap=brickDistance(point+normal*.31);
  var ao=.24+.76*smoothstep(-.04,.31,gap);
  if(distance<12.){
    var occlusion=0.;
    for(var i=0u;i<2u;i++){
      let radius=select(.045,.15,i!=0u);let q=point+normal*radius;
      let cell=vec3i(floor(q/6.));let word=resident(cell);if(word.x==0u||word.x==0xffffffffu){continue;}
      let local=toLocal((word.x>>16)&31u,q-(vec3f(cell)+.5)*6.);
      let s=closestShape(word.x&65535u,local,radius,hasFixtures(word.y)).x;
      occlusion+=clamp(1.-s/radius,0.,1.);
    }
    ao=mix(ao,1.-occlusion*.32,1.-smoothstep(8.,12.,distance));
  }
  return mix(ao,1.,smoothstep(25.,40.,distance));
}
`;

const surfaceOutputs = `struct Surface { @location(0) color:vec4f, @location(1) geo:vec4f };`;
export const primary = analytic + screen + surfaceOutputs + atmosphere + `
@group(0) @binding(19) var distantField:texture_3d<f32>;
@group(0) @binding(9) var linearS:sampler;
fn farField(origin:vec3f,direction:vec3f,start:f32)->vec3f {
  let air=airlight(direction);
  var transmission=exp(-AIR_EXTINCTION*start);
  // The resident-space miss and the coarse field share one optical path.
  var sum=(1.-transmission)*air;
  var travel=start;
  let inverse=reciprocal(direction);
  for(var level=1u;level<7u;level++){
    let size=6.*f32(1u<<level);
    let lower=vec3f(sc.origins[level].xyz)*size;
    let range=interval(origin,inverse,lower,lower+32.*size);
    if(range.y<=travel||range.x>travel+.01){continue;}
    let stepSize=max(size,(range.y-travel)/12.);
    for(var step=0;step<13;step++){
      let length=min(stepSize,range.y-travel);
      if(length<=0.){break;}
      let midpoint=travel+.5*length;
      let sample=textureSampleLevel(distantField,linearS,cascadeUV(origin+direction*midpoint,level),0.);
      let walls=dot(sample.rgb,direction*direction)*length/size*.42;
      let mist=AIR_EXTINCTION*length;
      let extinction=walls+mist;
      let opacity=1.-exp(-extinction);
      let distant=vec3f(.016,.012,.010)+vec3f(.62,.31,.12)*sample.a;
      sum+=transmission*opacity*mix(air,distant,walls/max(.0001,extinction));
      transmission*=1.-opacity;
      travel+=length;
      if(transmission<.024){return sum+transmission*sky(direction);}
    }
  }
  return sum+transmission*sky(direction);
}
@fragment fn main(@builtin(position) pixel:vec4f)->Surface {
  let eye=sc.eye.xyz;
  let direction=ray(pixel.xy);
  let trace=tracePrimary(eye,direction);
  if(trace.stop==0u){
    let hit=hitSurface(trace,eye,direction);
    let color=material(hit.part,hit.local,hit.world,hit.localNormal,trace.hit.x,trace.word.y);
    let shading=finishNormal(hit.part,hit.local,hit.localNormal,trace.hit.x);
    return Surface(color,vec4f(toWorld((trace.word.x>>16)&31u,shading),trace.hit.x));
  }
  if(sc.tick.w!=0u){return Surface(vec4f(0.),vec4f(0.,0.,0.,-1.));}
  return Surface(vec4f(farField(eye,direction,trace.hit.x),0.),vec4f(0.,0.,0.,-1.));
}`;

export const inspectPrimary = analytic + sampleAtlas + screen + surfaceOutputs + inspectionWGSL + `
@fragment fn main(@builtin(position) pixel:vec4f)->Surface {
  let eye=sc.eye.xyz;
  let direction=ray(pixel.xy);
  let trace=tracePrimary(eye,direction);
  if(trace.stop!=0u){return Surface(vec4f(inspectMiss(trace),1.),vec4f(0.,0.,0.,-1.));}
  let hit=hitSurface(trace,eye,direction);
  let color=inspectColor(trace,hit.part,hit.local,hit.localNormal,hit.normal,hit.world,direction);
  return Surface(vec4f(color,1.),vec4f(hit.normal,trace.hit.x));
}`;

export const PROBE_BYTES = 7 * 16;
export const probe = analytic + sampleAtlas + inspectionWGSL + `
@group(0) @binding(22) var<storage,read_write> record:array<vec4u,7>;
@compute @workgroup_size(1) fn main() {
  let eye=sc.eye.xyz;
  let direction=ray(floor(sc.screen.xy*.5)+.5);
  let trace=tracePrimary(eye,direction);
  record[0]=vec4u(bitcast<vec3u>(trace.cell),trace.stop);
  record[1]=vec4u(trace.word,trace.visits,bitcast<u32>(i32(trace.hit.y)));
  record[2]=bitcast<vec4u>(vec4f(vec3f(0.),trace.hit.x));
  if(trace.stop!=0u){return;}
  let id=trace.word.x&65535u;
  let hit=hitSurface(trace,eye,direction);
  let values=material(hit.part,hit.local,hit.world,hit.localNormal,trace.hit.x,trace.word.y);
  let counts=coverCounts(id,u32(trace.hit.y),hit.local,hit.localNormal,hasFixtures(trace.word.y));
  record[2]=bitcast<vec4u>(vec4f(hit.world,trace.hit.x));
  record[3]=bitcast<vec4u>(vec4f(hit.normal,dot(hit.normal,-direction)));
  record[4]=bitcast<vec4u>(vec4f(hit.local,f32(materialKind(hit.part,hit.localNormal))));
  record[5]=bitcast<vec4u>(values);
   record[6]=vec4u(bitcast<u32>(atlasAt(id,hit.local)),counts,bitcast<u32>(ambientFactor(hit.world,hit.normal,trace.hit.x)));
}`;

export const lighting = analytic + sampleAtlas + screen + transferWGSL + atmosphere + `
@group(0) @binding(13) var geo:texture_2d<f32>;
@group(0) @binding(14) var albedo:texture_2d<f32>;
@group(0) @binding(19) var distantField:texture_3d<f32>;
@group(0) @binding(20) var radiance:texture_3d<f32>;
@group(0) @binding(23) var<storage,read> patches:array<DiffusePatch>;
fn radiation(point:vec3f,level:u32)->vec3f {
  let coordinate=point/(6.*f32(1u<<level))-vec3f(sc.origins[level].xyz);
  if(any(coordinate<vec3f(0.))||any(coordinate>=vec3f(32.))){return vec3f(0.);}
  let local=clamp(coordinate,vec3f(.5),vec3f(31.5));
  let uv=(local+vec3f(0.,0.,32.*f32(level)))/vec3f(textureDimensions(radiance));
  return textureSampleLevel(radiance,linearS,uv,0.).rgb*4.;
}
// The radiance cascade is useful for color, while this companion field stores
// low-frequency occupancy on the three world axes. Three taps provide a cheap
// analytic sky occlusion term without adding a shadow traversal.
fn skyVisibility(point:vec3f,normal:vec3f,distance:f32)->f32 {
  let axis=abs(normal);
  let nearCoord=point/12.-vec3f(sc.origins[1].xyz);
  let farCoord=point/24.-vec3f(sc.origins[2].xyz);
  var near=vec3f(0.);
  var far=vec3f(0.);
  if(all(nearCoord>=vec3f(0.))&&all(nearCoord<vec3f(32.))){
    near=textureSampleLevel(distantField,linearS,cascadeUV(point+normal*5.5,1u),0.).rgb;
  }
  if(all(farCoord>=vec3f(0.))&&all(farCoord<vec3f(32.))){
    far=textureSampleLevel(distantField,linearS,cascadeUV(point+normal*17.,2u),0.).rgb;
  }
  let blocker=clamp(dot(axis,near)*.72+dot(axis,far)*.28,0.,1.);
  let open=1.-.72*blocker;
  return mix(open,1.,smoothstep(22.,52.,distance));
}
fn traceLocal(point:vec3f,direction:vec3f,limit:f32,fixtures:bool)->vec2f {
  var grid=gridRay(point,direction,6.);
  var travel=0.;
  for(var step=0;step<8;step++){
    let end=min(limit,gridExit(grid));
    let word=resident(grid.cell);
    if(word.x!=0u&&word.x!=0xffffffffu){
      let hit=hitCell(word,grid.cell,point,direction,travel,end,fixtures);
      if(hit.y>=0.){return hit;}
    }
    if(end>=limit){break;}
    travel=end;
    grid=advance(grid,end);
  }
  return vec2f(limit,-1.);
}
fn fresnel(grazing:f32)->f32 {
  let squared=grazing*grazing;
  return squared*squared*grazing;
}
fn discCDF(x:vec4f)->vec4f {
  let t=clamp(x,vec4f(-1.),vec4f(1.));return .5+(asin(t)+t*sqrt(max(vec4f(0.),1.-t*t)))/3.14159265;
}
// Orthographic silhouette of a box is the intersection of three strips in
// the light plane. Integrate each strip over the projected paper lantern;
// thin kumiko then cast partial shadows, not solid two-pixel staircases.
fn boxShadow(a:Prim,q:vec3f,d:vec3f,across:vec3f,up:vec3f,r:f32)->vec4f {
  let h=vec3f(a.x.w,a.y.w,a.z.w);var cover=vec4f(1.);
  for(var k=0u;k<3u;k++){
    var ax=vec3f(0.);ax[k]=1.;let v=cross(ax,d);let len=length(v);if(len<.0001){continue;}
    let m=v/len;let extent=dot(abs(m),h);let x=dot(across,m)*r*.4244132;let y=dot(up,m)*r*.4244132;
    let centers=dot(q,m)+vec4f(-x-y,x-y,-x+y,x+y);let inv=2./max(r,.0001);
    cover=min(cover,discCDF((extent-centers)*inv)-discCDF((-extent-centers)*inv));
  }return cover;
}
fn firstBounce(cell:vec3i,word:vec2u,receiver:vec3f,n:vec3f)->vec3f {
  let r=(word.x>>16)&31u;let id=word.x&65535u;let offset=(vec3f(cell)+.5)*6.;
  let local=toLocal(r,receiver-offset);let normal=toLocal(r,n);var light=vec3f(0.);
  for(var f=0u;f<6u;f++){let p=patches[6u*id+f];if(p.flux.w==0.){continue;}
    let delta=p.position.xyz-local;let d2=max(.0001,dot(delta,delta));let incoming=delta*inverseSqrt(d2);
    let cosine=dot(normal,incoming)*max(0.,-dot(p.normal.xyz,incoming));if(cosine<=0.){continue;}
    // This is a finite diffuse patch, not a second point lamp. Its visibility
    // is a low-frequency cone; the fine contact and direct paths stay analytic.
    var visibility=1.;let radius=sqrt(p.position.w);
    for(var step=1u;step<4u;step++){
      let t=f32(step)*.25;let cone=max(.094,t*radius);
      let gap=brickDistance(receiver+toWorld(r,delta)*t);
      visibility=min(visibility,smoothstep(-cone,cone,gap));
    }
    light+=p.flux.rgb*cosine*visibility/(d2+p.position.w);
  }return light;
}
@fragment fn main(@builtin(position) pixel:vec4f)->@location(0) vec4f {
  let pixelIndex=min(vec2i(sc.screen.xy)-1,vec2i(pixel.xy)*2);
  let surface=textureLoad(geo,pixelIndex,0);
  if(surface.w<0.){return vec4f(0.);}
  let direction=ray(vec2f(pixelIndex)+.5);
  let normal=normalize(surface.xyz);
  // The depth buffer stores binary16: compensate its half-ULP along the
  // incident ray instead of jumping 28 mm through thin neighboring slats.
  let rayError=max(.0004,exp2(floor(log2(max(.001,surface.w)))-11.));
  let world=sc.eye.xyz+direction*surface.w;
  let point=world+normal*(.0007+rayError*abs(dot(direction,normal)));
  let coating=textureLoad(albedo,pixelIndex,0).a;
  let metal=coating< -1.;
  let roughness=roughnessOf(coating);
  let nearWeight=1.-smoothstep(44.,144.,surface.w);
  let irradiance=radiation(point+normal*1.0,0u)+.42*radiation(point+normal*8.,2u);
  // The cosine integral over an unoccluded upper hemisphere is (1 + n.y)/2.
  // Reuse the contact term rather than add a sky ray to every light pixel.
  let contact=ambientFactor(world,normal,surface.w);
  let skyView=.5+.5*normal.y;
  let skyMask=skyVisibility(world,normal,surface.w);
  let overcast=vec3f(.135,.142,.156)*skyView*skyMask;
  var indirect=vec3f(.026,.023,.022)+irradiance*.52;
  let corner=vec3i(floor(point/6.-.5));
  var strongest=0.;
  var lampDirection=normal;
  var lampDistance=0.;
  var lampColor=vec3f(1.,.68,.39);
  if(nearWeight>.01){
    for(var k=0; k<8; k++){
      let cell=corner+vec3i(k&1,(k>>1)&1,k>>2);
      let word=resident(cell);
      let power=(word.y>>11)&255u;
      if(word.x==0xffffffffu||power==0u){continue;}
      let center=(vec3f(cell)+.5)*6.+toWorld((word.x>>16)&31u,lampPosition);
      let delta=center-point;
      let squaredDistance=max(.018,dot(delta,delta));
      let incoming=delta*inverseSqrt(squaredDistance);
      let intensity=2.8+22.0*f32(power)/255.;let color=mix(vec3f(1.,.49,.18),vec3f(1.,.70,.37),f32((word.y>>19)&255u)/255.);
      // The soft core bounds near-field energy; the far field remains 1/r².
      let energy=intensity*max(0.,dot(normal,incoming))/(.55+squaredDistance);
      if(surface.w<12.){
        // The narrow kernel complements the coarse radiance cascade. Its
        // footprint vanishes continuously when a lamp leaves the stencil.
        let weight=max(vec3f(0.),1.-abs(point/6.-vec3f(cell)-.5));
        indirect+=color*(intensity/3.14159265*weight.x*weight.y*weight.z*(1.-smoothstep(8.,12.,surface.w)))*firstBounce(cell,word,point,normal);
      }
      if(energy>strongest){
        strongest=energy;
        lampDirection=incoming;
        lampDistance=sqrt(squaredDistance);
        lampColor=color;
      }
    }
  }
  indirect=indirect*contact+overcast*contact*contact;
  if(sc.tick.w==${INSPECTION.indirect}u){return vec4f(indirect,0.);}
  var specular=0.;
  var direct=vec3f(0.);
  let facing=max(.025,dot(normal,-direction));
  let f0=select(.04,.56,metal);
  let reflected=reflect(direction,normal);
  let mirrorWeight=(1.-smoothstep(.20,.34,roughness))*(1.-smoothstep(5.,15.,surface.w));
  let useMirror=coating<0.&&mirrorWeight>0.&&(sc.tick.w==0u||sc.tick.w==${INSPECTION.specular}u);
  let useLamp=strongest>.006&&lampDistance>.03;var cover=vec4f(0.);var mirrorHit=vec2f(7.,-1.);
  let area=surface.w<18.;let lamps=select(0u,select(1u,4u,area),useLamp);
  let side=normalize(cross(lampDirection,select(vec3f(0.,1.,0.),vec3f(1.,0.,0.),abs(lampDirection.y)>.85)));
  let vertical=cross(lampDirection,side);
  // Keep a single traversal callsite: some drivers inline an entire copy of
  // DDA, BVH and CSG for each shadow and reflection otherwise.
  let jobs=lamps+u32(useMirror);
  for(var job=0u;job<jobs;job++){
    var dir=lampDirection;var limit=max(.018,lampDistance-.17);
    let mirror=job==lamps;
    if(mirror){dir=reflected;limit=7.;}else if(area){
      if(all(cover>vec4f(.999))){continue;}
      let disk=select(vec2f(-1.),vec2f(1.),(vec2u(job,job>>1)&vec2u(1))==vec2u(1));
      dir=normalize(dir*lampDistance+.11*(side*disk.x+vertical*disk.y));}
    let hit=traceLocal(point,dir,limit,mirror);
    if(mirror){mirrorHit=hit;continue;}if(hit.y<0.){continue;}
    if(!area){cover=vec4f(1.);continue;}
    let a=prims[u32(hit.y)];
    if(primKind(a)!=0u||operands(a)!=0u){cover[job]=1.;continue;}
    let worldHit=point+dir*hit.x;let cell=vec3i(floor((worldHit+dir*.0001)/6.));let word=resident(cell);
    if(word.x==0u||word.x==0xffffffffu){cover[job]=1.;continue;}
    let rot=(word.x>>16)&31u;let p=toLocal(rot,worldHit-(vec3f(cell)+.5)*6.);
    let d=rayVector(a,toLocal(rot,lampDirection));let shift=rayVector(a,toLocal(rot,(lampDirection-dir)*hit.x));
    cover=max(cover,boxShadow(a,partPoint(a,p)+shift,d,rayVector(a,toLocal(rot,side)),rayVector(a,toLocal(rot,vertical)),.172*hit.x/lampDistance));
  }
  let visibility=1.-dot(cover,vec4f(.25));
  if(strongest>.006&&lampDistance>.03){
    if(sc.tick.w==${INSPECTION.shadow}u){return vec4f(visibility,1.,0.,0.);}
    direct=lampColor*(strongest/3.14159265)*visibility*nearWeight;
    if(sc.tick.w==${INSPECTION.direct}u){return vec4f(direct,0.);}
    let halfVector=normalize(lampDirection-direction);
    let nh=max(0.,dot(normal,halfVector));
    let nl=max(.01,dot(normal,lampDirection));
    let alpha=roughness*roughness;
    let emitterWidth=.13/max(.13,lampDistance);
    // Broaden the GGX lobe by the apparent lantern radius (finite source).
    let a2=min(1.,alpha*alpha+emitterWidth*emitterWidth);
    let denominator=(1.-nh*nh)+nh*nh*a2;
    let distribution=a2/(3.141593*denominator*denominator);
    let geometry=.5/(nl*sqrt(a2+(1.-a2)*facing*facing)+facing*sqrt(a2+(1.-a2)*nl*nl));
    let reflectance=f0+(1.-f0)*fresnel(1.-max(0.,dot(halfVector,-direction)));
    specular=min(distribution*geometry*reflectance,1.8)*strongest*visibility*nearWeight;
  }
  if(sc.tick.w==${INSPECTION.direct}u||sc.tick.w==${INSPECTION.shadow}u){return vec4f(0.);}
  if(coating<0.&&roughness<.65&&surface.w<45.){
    let gain=(f0+(max(1.-roughness,f0)-f0)*fresnel(1.-facing))*(1.-smoothstep(28.,45.,surface.w));
    let reflectedSky=smoothstep(-roughness,.35+roughness,reflected.y);
    let skyReflection=sky(reflected)*(reflectedSky*contact*skyMask);
    var environment=vec3f(.025,.027,.031)*contact+skyReflection;
    let reflectedPoint=point+reflected*4.;
    if(roughness<.34){environment+=radiation(reflectedPoint,1u)/3.14159265;}
    if(useMirror){
      let hit=mirrorHit;
      if(hit.y>=0.){
        let kind=u32(prims[u32(hit.y)].m.x);
        let localLight=radiation(point+reflected*hit.x,0u)/3.14159265;
        let glazed=kind==3u||kind==6u;
        let part=prims[u32(hit.y)];let h=vec3f(part.x.w,part.y.w,part.z.w);
        let width=max(min(h.x,h.y),min(h.z,max(h.x,h.y)));let cone=roughness*roughness*hit.x;
        let coverage=width*width/(width*width+cone*cone);
        var radianceAtHit=localLight*reflectance[kind];
        if(glazed){radianceAtHit+=select(vec3f(.13,.094,.047),vec3f(1.6,1.08,.54),kind==6u);}
        environment=mix(environment,radianceAtHit,mirrorWeight*coverage);
      }
    }
    specular+=gain*dot(environment,vec3f(.42,.42,.16));
  }
  if(sc.tick.w==${INSPECTION.specular}u){return vec4f(specular,0.,0.,0.);}
  return vec4f(indirect+direct,specular);
}`;

export const resolve = common + camera + screen + debugPalettesWGSL + atmosphere + `
@group(0) @binding(13) var geo:texture_2d<f32>;
@group(0) @binding(14) var albedo:texture_2d<f32>;
@group(0) @binding(15) var low:texture_2d<f32>;
@group(0) @binding(16) var history:texture_2d<f32>;
@group(0) @binding(17) var pastGeo:texture_2d<f32>;
fn luma(color:vec3f)->f32 {return dot(color,vec3f(.2126,.7152,.0722));}
@fragment fn main(@builtin(position) pixel:vec4f)->@location(0) vec4f {
  let index=vec2i(pixel.xy);
  let surface=textureLoad(geo,index,0);
  let albedoColor=textureLoad(albedo,index,0);
  var color=albedoColor.rgb;
  let direction=ray(pixel.xy);
  let view=sc.tick.w;
  if(view!=0u&&surface.w<0.){return vec4f(inspectBackground,1.);}
  if(surface.w>=0.){
    let halfPixel=vec2f(index)*.5;
    let corner=vec2i(floor(halfPixel));
    let blend=fract(halfPixel);
    var light=vec4f(0.);
    var total=0.;
    for(var tap=0;tap<4;tap++){
      let offset=vec2i(tap&1,tap>>1);
      let neighbor=clamp(corner+offset,vec2i(0),vec2i(textureDimensions(low))-1);
      let sample=textureLoad(geo,neighbor*2,0);
      if(sample.w<0.){continue;}
      let facing=max(0.,dot(surface.xyz,sample.xyz));
      let weights=select(1.-blend,blend,offset!=vec2i(0));
      let weight=(weights.x*weights.y+.006)*facing*facing/(1.+15.*abs(surface.w-sample.w));
      if(view!=${INSPECTION.reconstruct}u){light+=textureLoad(low,neighbor,0)*weight;}
      total+=weight;
    }
    let illumination=select(vec4f(.086,.064,.049,0.),light/max(total,.0001),total>.0001);
    switch view {
      case ${INSPECTION.reconstruct}u:{return vec4f(heat(total),1.);}
      case ${INSPECTION.direct}u:{return vec4f(heat(luma(light.rgb/max(total,.0001))),1.);}
      case ${INSPECTION.indirect}u:{return vec4f(heat(luma(illumination.rgb)/.8),1.);}
      case ${INSPECTION.specular}u:{return vec4f(heat(illumination.r*2.5*select(0.,1.,total>.0001)),1.);}
      case ${INSPECTION.shadow}u:{
        if(light.y<=.0001){return vec4f(shadowColors[0],1.);}
        let visibility=clamp(light.x/light.y,0.,1.);
        let blocked=mix(shadowColors[1],shadowColors[2],min(1.,visibility/.4));
        return vec4f(mix(blocked,shadowColors[3],max(0.,(visibility-.4)/.6)),1.);
      }
      default:{}
    }
    let warmth=clamp(2.1*(illumination.r-illumination.b)/max(.10,luma(illumination.rgb)),0.,1.);
    let dielectricTint=mix(vec3f(.94,.97,1.),vec3f(1.,.78,.53),warmth);
    let specular=select(dielectricTint,albedoColor.rgb,albedoColor.a< -1.);
    let grazing=1.-clamp(dot(surface.xyz,-direction),0.,1.);
    let diffuse=select(.96*(1.-.78*pow(grazing,5.)),.28,albedoColor.a< -1.);
    color=albedoColor.rgb*(diffuse*illumination.rgb+max(0.,albedoColor.a))+specular*illumination.a;
    let transmission=exp(-AIR_EXTINCTION*surface.w);
    color=mix(airlight(direction),color,transmission);
  }
  if(sc.tick.z==0u){return vec4f(color,1.);}
  let stationary=length(sc.eye.xyz-sc.prevEye.xyz)<.0001&&dot(sc.forward.xyz,sc.prevForward.xyz)>.9999999;
  var delta=direction;
  if(surface.w>0.){delta=sc.eye.xyz-sc.prevEye.xyz+direction*surface.w;}
  let depth=dot(delta,sc.prevForward.xyz);
  if(depth<=0.){return vec4f(color,1.);}
  let uv=.5+.5*vec2f(dot(delta,sc.prevRight.xyz)/(sc.screen.x/sc.screen.y),-dot(delta,sc.prevTop.xyz))/(depth*sc.screen.z);
  let oldPosition=uv*sc.screen.xy-jitter(sc.tick.x-1u)-.5;
  let oldIndex=select(vec2i(round(oldPosition)),index,stationary);
  let bounds=vec2i(sc.screen.xy)-1;
  if(any(oldIndex<vec2i(0))||any(oldIndex>bounds)){return vec4f(color,1.);}
  let oldSurface=textureLoad(pastGeo,oldIndex,0);
  let priorIsBackground=oldSurface.w<0.;
  let priorIsSurface=oldSurface.w>=0.&&dot(oldSurface.xyz,surface.xyz)>.85&&
    abs(oldSurface.w-length(delta))<max(.095,surface.w*.009);
  let sameSurface=select(priorIsBackground,priorIsSurface,surface.w>=0.);
  if(!stationary&&!sameSurface){return vec4f(color,1.);}
  let prior=textureLoad(history,oldIndex,0);
  // Bound history by the current edge's albedo range. Disoccluded moving pixels
  // reject history entirely; stationary subpixel coverage can accumulate.
  let side=vec2i(1,0);
  let vertical=vec2i(0,1);
  var lowLuma=luma(albedoColor.rgb);
  var highLuma=lowLuma;
  for(var tap=0;tap<4;tap++){
    let offset=select(side,vertical,tap>=2)*select(-1,1,(tap&1)!=0);
    let adjacent=luma(textureLoad(albedo,clamp(index+offset,vec2i(0),bounds),0).rgb);
    lowLuma=min(lowLuma,adjacent);
    highLuma=max(highLuma,adjacent);
  }
  let previousLuma=max(.0001,luma(prior.rgb));
  let currentLuma=luma(color);
  let allowance=.065+.95*(highLuma-lowLuma);
  let constrained=prior.rgb*(clamp(previousLuma,max(0.,currentLuma-allowance),currentLuma+allowance)/previousLuma);
  let motion=length(oldPosition-vec2f(index));
  let weight=select(.50*exp(-motion*.062),.80,stationary);
  return vec4f(mix(color,constrained,weight),1.);
}`;

export const bloom = screen + `
@group(0) @binding(9) var linearS:sampler;
@group(0) @binding(16) var image:texture_2d<f32>;
@fragment fn main(@builtin(position) pixel:vec4f)->@location(0) vec4f {
  let size=vec2f(textureDimensions(image));
  let center=pixel.xy*4.;
  var bloomColor=vec3f(0.);
  for(var y=-1;y<=1;y++){
    for(var x=-1;x<=1;x++){
      let uv=(center+vec2f(f32(x),f32(y))*2.)/size;
      let rgb=textureSampleLevel(image,linearS,uv,0.).rgb;
      let peak=max(rgb.r,max(rgb.g,rgb.b));
      let weight=f32((2-abs(x))*(2-abs(y)))/16.;
      bloomColor+=rgb*(max(0.,peak-.58)/max(.001,peak))*weight;
    }
  }
  return vec4f(bloomColor,1.);
}`;

export const present = common + screen + `
@group(0) @binding(9) var linearS:sampler;
@group(0) @binding(16) var image:texture_2d<f32>;
@group(0) @binding(21) var glow:texture_2d<f32>;
@fragment fn main(@builtin(position) pixel:vec4f)->@location(0) vec4f {
  let pixelColor=textureLoad(image,vec2i(pixel.xy),0).rgb;
  if(sc.tick.w!=0u){return vec4f(pixelColor,1.);}
  let uv=pixel.xy/(4.*vec2f(textureDimensions(glow)));
  let step=1./vec2f(textureDimensions(glow));
  var halo=vec3f(0.);
  for(var tap=0;tap<4;tap++){
    let offset=vec2f(f32(tap&1),f32(tap>>1))*2.-1.;
    halo+=textureSampleLevel(glow,linearS,uv+offset*step*.85,0.).rgb;
  }
  let color=max(vec3f(0.),pixelColor+halo*.093);
  let tone=color*(2.51*color+.03)/(color*(2.43*color+.59)+.14);
  return vec4f(pow(clamp(tone,vec3f(0.),vec3f(1.)),vec3f(.4545)),1.);
}`;
