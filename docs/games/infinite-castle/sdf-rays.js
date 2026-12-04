import { common, pagesWGSL } from './sdf-cascade.js';
import { shapeWGSL } from './sdf-shape.js';
import { intersections } from './sdf-intersections.js';
import { INSPECTION, debugPalettesWGSL, inspectionWGSL } from './sdf-inspection.js';
import { CHAMFER, FRAME, FLIGHT, HANDRAIL, GABLE, TREAD_HALF, TREAD_RISE, TREAD_RUN } from './sdf-joinery.js';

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
const field = common + camera + shapeWGSL + pagesWGSL + intersections + `
fn hitCell(word:vec2u,cell:vec3i,eye:vec3f,direction:vec3f,start:f32,end:f32,fixtures:bool)->vec2f {
  let rotation=(word.x>>16)&31u;
  return intersectModule(word.x&65535u,toLocal(rotation,eye-(vec3f(cell)+.5)*6.),
    toLocal(rotation,direction),start,end,fixtures&&((word.y>>11)&255u)!=0u);
}
fn atmosphere(direction:vec3f)->vec3f {
  return mix(vec3f(.008,.006,.009),vec3f(.027,.016,.012),smoothstep(-.75,.9,direction.y));
}
fn sky(direction:vec3f)->vec3f {return atmosphere(direction)*.43;}
fn cascadeUV(point:vec3f,level:u32)->vec3f {
  let size=6.*f32(1u<<level);
  let coordinate=point/size-vec3f(sc.origins[level].xyz);
  return (clamp(coordinate,vec3f(.5),vec3f(31.5))+vec3f(0.,0.,32.*f32(level)))/vec3f(32.,32.,224.);
}`;

const materials = `
fn partPoint(part:Prim,point:vec3f)->vec3f {
  let offset=point-part.c.xyz;
  var p=vec3f(dot(offset,part.x.xyz),dot(offset,part.y.xyz),dot(offset,part.z.xyz));
  if(part.c.w<4.&&part.m.z>0.){p.x=repeatLocal(p.x,part.m.z,part.m.w);}
  return p;
}
fn surfaceNormal(part:Prim,point:vec3f)->vec3f {
  var p=partPoint(part,point);
  var h=vec3f(part.x.w,part.y.w,part.z.w);let k=u32(part.c.w);
  if(k==${FRAME}u){
    let b=abs(p.xz);let bands=abs(b-part.m.z)-part.m.w;
    if(max(bands.x,b.y-h.z)<max(bands.y,b.x-h.x)){
      p.x-=sign(p.x)*part.m.z;h.x=part.m.w;
    }else{p.z-=sign(p.z)*part.m.z;h.z=part.m.w;}
  }
  if(k==${FLIGHT}u){
    let count=part.m.w;let coord=(p.z*part.m.z+h.z)/${TREAD_RUN};
    // At a riser boundary choose the tread whose vertical span contains p.
    let near=round(coord);var i=floor(coord);
    let lowerTop=(near-(count+1.)*.5)*${TREAD_RISE}+${TREAD_HALF};
    if(abs(coord-near)<.0002){i=near-select(0.,1.,p.y<=lowerTop);}
    let j=clamp(i,0.,count-1.)-(count-1.)*.5;
    p-=vec3f(0.,j*${TREAD_RISE},part.m.z*j*${TREAD_RUN});h=vec3f(h.x,${TREAD_HALF},${TREAD_RUN/2});
  }
  if(k==${HANDRAIL}u){
    let slant=p.y-part.m.z*p.z;
    if(abs(slant)-part.m.w>=max(abs(p.x)-h.x,abs(p.z)-h.z)){
      return normalize(vec3f(0.,1.,-part.m.z))*sign(slant);
    }
  }
  let edge=abs(p)-h;
  if(k==${GABLE}u){
    let slope=part.m.z;
    if((p.y+slope*abs(p.z)-h.y)*inverseSqrt(1.+slope*slope)>=max(edge.x,max(edge.y,edge.z))){return normalize(vec3f(0.,1.,slope*sign(p.z)));}
  }
  if(k==${CHAMFER}u&&(edge.x+edge.z+part.m.y)*.70710678>max(edge.y,max(edge.x,edge.z))){
    return normalize(part.x.xyz*sign(p.x)+part.z.xyz*sign(p.z));
  }
  if((u32(part.c.w)&1u)!=0u){
    let radial=length(p.xz);
    if(radial-part.x.w>edge.y){return vec3f(p.x,0.,p.z)/max(radial,.001);}
    return vec3f(0.,sign(p.y),0.);
  }
  if(edge.x>=max(edge.y,edge.z)){return part.x.xyz*sign(p.x);}
  if(edge.y>=edge.z){return part.y.xyz*sign(p.y);}
  return part.z.xyz*sign(p.z);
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
  return clamp(abs(coating)-select(0.,1.,coating< -1.),.18,.9);
}
fn luma(color:vec3f)->f32 {return dot(color,vec3f(.2126,.7152,.0722));}
fn material(part:Prim,point:vec3f,world:vec3f,normal:vec3f,distance:f32,word:u32)->vec4f {
  let kind=materialKind(part,normal);
  let footprint=max(.0004,distance*sc.screen.z*2./sc.screen.y);
  let variation=f32(word>>19)/8192.;
  let power=f32((word>>11)&255u)/255.;
  let localPoint=partPoint(part,point);
  if(kind==6u){
    let edge=1.-smoothstep(.19,.30,abs(localPoint.y));
    let rib=cos(atan2(localPoint.z,localPoint.x)*14.);
    let paper=1.-.08*rib*rib*max(0.,1.-footprint*16.);
    let candle=1./(1.+8.*pow(localPoint.y+.10,2.));
    return vec4f(vec3f(1.,.77,.48)*paper*(.72+.28*candle),(.7+1.35*power)*mix(.38,1.,edge));
  }
  if(kind==3u){
    let border=min(part.x.w-abs(localPoint.x),part.y.w-abs(localPoint.y));
    // The physical slats already cast shadows; a painted grid drifts out of phase.
    let edge=mix(.62,1.,smoothstep(.012,.19,border));
    let fibers=noise2(localPoint.xy*vec2f(58.,8.),7)*max(0.,1.-footprint*28.);
    return vec4f(vec3f(.88,.71,.49)*(1.+.045*fibers),edge*(.065+.21*power));
  }
  let horizontal=abs(normal.y)>.65;
  let along=select(world.y,world.z,horizontal);
  let across=select(world.x+world.z,world.x,horizontal);
  let board=floor(across/.375);
  let lengthwise=along+noiseCorner(vec3i(i32(board),19,0))*2.;
  let broad=noise2(vec2f(across*1.6,lengthwise*.55),7);
  var grain=0.;
  if(footprint<.045){
    let drift=noise2(vec2f(across*1.5,lengthwise*2.4),11)*.036;
    grain=noise2(vec2f((across+drift)*38.,lengthwise*2.8),19)*(1.-footprint/.045);
  }
  if(kind==1u){
    let plank=noiseCorner(vec3i(i32(board),i32(floor(lengthwise*.64)),37));
    let seam=abs(fract(across/.375+.5)-.5)*.375;
    let join=abs(fract(lengthwise*.64+.5)-.5)*1.5625;
    let dust=mix(.65,1.,smoothstep(.002,.023+footprint,min(seam,join)));
    return vec4f(vec3f(.29,.149,.078)*dust*(.85+.17*broad+.12*grain+.14*plank),-.55);
  }
  if(kind==2u){return vec4f(vec3f(.143,.024,.015)*(.86+.19*broad+.052*grain),-(.24+.045*broad));}
  if(kind==4u){return vec4f(vec3f(.045,.052,.062)*(.87+.17*broad+.07*grain),-.57);}
  if(kind==5u){return vec4f(vec3f(.46,.27,.10)*(.81+.18*broad),-1.28);}
  if(kind==7u){return vec4f(vec3f(.18,.171,.154)*(.87+.20*broad+.11*grain),-.87);}
  let edge=min(abs(fract(world.x/1.5+.5)-.5),abs(fract(world.z/3.+.5)-.5));
  let straw=vec3f(.36,.275,.145)*(.88+.10*broad+.10*grain);
  return vec4f(straw*mix(.57,1.,smoothstep(.008,.029+footprint,edge)),-.82);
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
  let local=toLocal(rotation,world-(vec3f(trace.cell)+.5)*6.);
  let part=prims[u32(trace.hit.y)];
  let normal=surfaceNormal(part,local);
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
  return mix(.24+.76*smoothstep(-.04,.31,gap),1.,smoothstep(25.,40.,distance));
}
`;

const surfaceOutputs = `struct Surface { @location(0) color:vec4f, @location(1) geo:vec4f };`;
export const primary = analytic + screen + surfaceOutputs + `
@group(0) @binding(19) var distantField:texture_3d<f32>;
@group(0) @binding(9) var linearS:sampler;
fn farField(origin:vec3f,direction:vec3f,start:f32)->vec3f {
  var sum=vec3f(0.);
  var transmission=1.;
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
      let opacity=1.-exp(-dot(sample.rgb,direction*direction)*length/size*.42);
      let muted=vec3f(.012,.009,.009)+vec3f(.67,.32,.13)*sample.a;
      let haze=1.-exp(-midpoint*.00125);
      sum+=transmission*opacity*mix(muted,atmosphere(direction),haze);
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
    return Surface(color,vec4f(hit.normal,trace.hit.x));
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
  record[6]=vec4u(bitcast<u32>(atlasAt(id,hit.local)),counts,bitcast<u32>(ambientFactor(hit.world+hit.normal*.028,hit.normal,trace.hit.x)));
}`;

export const lighting = analytic + sampleAtlas + screen + `
@group(0) @binding(13) var geo:texture_2d<f32>;
@group(0) @binding(14) var albedo:texture_2d<f32>;
@group(0) @binding(20) var radiance:texture_3d<f32>;
fn radiation(point:vec3f,level:u32)->vec3f {
  let coordinate=point/(6.*f32(1u<<level))-vec3f(sc.origins[level].xyz);
  if(any(coordinate<vec3f(0.))||any(coordinate>=vec3f(32.))){return vec3f(0.);}
  let local=clamp(coordinate,vec3f(.5),vec3f(31.5));
  let uv=(local+vec3f(0.,0.,32.*f32(level)))/vec3f(textureDimensions(radiance));
  return textureSampleLevel(radiance,linearS,uv,0.).rgb*4.;
}
fn traceLocal(point:vec3f,direction:vec3f,limit:f32,fixtures:bool)->vec2f {
  var grid=gridRay(point,direction,6.);
  var travel=.006;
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
@fragment fn main(@builtin(position) pixel:vec4f)->@location(0) vec4f {
  let pixelIndex=min(vec2i(sc.screen.xy)-1,vec2i(pixel.xy)*2);
  let surface=textureLoad(geo,pixelIndex,0);
  if(surface.w<0.){return vec4f(0.);}
  let direction=ray(vec2f(pixelIndex)+.5);
  let normal=normalize(surface.xyz);
  let point=sc.eye.xyz+direction*surface.w+normal*.028;
  let coating=textureLoad(albedo,pixelIndex,0).a;
  let metal=coating< -1.;
  let roughness=roughnessOf(coating);
  let nearWeight=1.-smoothstep(44.,144.,surface.w);
  let irradiance=radiation(point+normal*1.0,0u)+.42*radiation(point+normal*8.,2u);
  let indirect=(vec3f(.047,.044,.052)+irradiance*.68)*ambientFactor(point,normal,surface.w);
  if(sc.tick.w==${INSPECTION.indirect}u){return vec4f(indirect,0.);}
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
      let center=(vec3f(cell)+.5)*6.+toWorld((word.x>>16)&31u,vec3f(.92,.74,1.));
      let delta=center-point;
      let squaredDistance=max(.018,dot(delta,delta));
      let incoming=delta*inverseSqrt(squaredDistance);
      let energy=(2.+17.*f32(power)/255.)*max(0.,dot(normal,incoming))/(1.+squaredDistance);
      if(energy>strongest){
        strongest=energy;
        lampDirection=incoming;
        lampDistance=sqrt(squaredDistance);
        lampColor=mix(vec3f(1.,.59,.29),vec3f(1.,.78,.53),f32((word.y>>19)&255u)/255.);
      }
    }
  }
  var specular=0.;
  var direct=vec3f(0.);
  let facing=max(.025,dot(normal,-direction));
  let f0=select(.04,.56,metal);
  if(strongest>.006&&lampDistance>.03){
    // Trace toward the actual emitter, ignoring the lamp paper. A second
    // emitter sample is only needed in the shadow, where it can form penumbra.
    let blocked=traceLocal(point,lampDirection,max(.018,lampDistance-.17),false).y>=0.;
    var visibility=1.;
    if(blocked){
      let tangent=normalize(cross(lampDirection,select(vec3f(0.,1.,0.),vec3f(1.,0.,0.),abs(lampDirection.y)>.85)));
      let delta=lampDirection*lampDistance+tangent*.16;
      let occluded=traceLocal(point,normalize(delta),max(.018,length(delta)-.12),false).y>=0.;
      visibility=select(.40,.0,occluded);
    }
    if(sc.tick.w==${INSPECTION.shadow}u){return vec4f(visibility,1.,0.,0.);}
    direct=lampColor*strongest*visibility*nearWeight;
    if(sc.tick.w==${INSPECTION.direct}u){return vec4f(direct,0.);}
    let halfVector=normalize(lampDirection-direction);
    let nh=max(0.,dot(normal,halfVector));
    let nl=max(.01,dot(normal,lampDirection));
    let alpha=roughness*roughness+.025;
    let a2=alpha*alpha;
    let denominator=1.+nh*nh*(a2-1.);
    let distribution=a2/(3.141593*denominator*denominator);
    let geometry=.5/max(.04,nl*(facing*(1.-alpha)+alpha)+facing*(nl*(1.-alpha)+alpha));
    let reflectance=f0+(1.-f0)*fresnel(1.-max(0.,dot(halfVector,-direction)));
    specular=min(distribution*geometry*reflectance,1.8)*strongest*visibility*nearWeight;
  }
  if(sc.tick.w==${INSPECTION.direct}u||sc.tick.w==${INSPECTION.shadow}u){return vec4f(0.);}
  if(coating<0.&&roughness<.34&&surface.w<45.){
    let reflected=reflect(direction,normal);
    let gain=(f0+(1.-f0)*fresnel(1.-facing))*(1.-smoothstep(30.,45.,surface.w));
    let reflectedPoint=point+reflected*4.;
    var environment=radiation(reflectedPoint,1u)*2.9;
    if(roughness<.30&&surface.w<15.&&gain>.065){
      let hit=traceLocal(point,reflected,7.,true);
      if(hit.y>=0.){
        let kind=u32(prims[u32(hit.y)].m.x);
        let localLight=radiation(point+reflected*hit.x,0u)*2.2;
        let glazed=kind==3u||kind==6u;
        environment=localLight*select(vec3f(.40,.29,.21),vec3f(1.,.77,.52),glazed);
        if(glazed){environment+=vec3f(.46,.29,.13)*exp(-hit.x*.15);}
      }
    }
    specular+=gain*dot(environment,vec3f(.42,.42,.16));
  }
  if(sc.tick.w==${INSPECTION.specular}u){return vec4f(specular,0.,0.,0.);}
  return vec4f(indirect+direct,specular);
}`;

export const resolve = common + camera + screen + debugPalettesWGSL + `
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
    let specular=select(vec3f(1.,.77,.53),albedoColor.rgb,albedoColor.a< -1.);
    let diffuse=select(1.,.28,albedoColor.a< -1.);
    color=albedoColor.rgb*(diffuse*illumination.rgb+max(0.,albedoColor.a))+specular*illumination.a;
    let haze=1.-exp(-surface.w*.0024);
    let fog=mix(vec3f(.012,.010,.012),vec3f(.034,.019,.013),smoothstep(-.75,.9,direction.y));
    color=mix(color,fog,haze);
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
  let color=max(vec3f(0.),pixelColor+halo*.0575);
  let tone=color*(2.51*color+.03)/(color*(2.43*color+.59)+.14);
  return vec4f(pow(clamp(tone,vec3f(0.),vec3f(1.)),vec3f(.4545)),1.);
}`;
