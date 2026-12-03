import {common,pagesWGSL} from './sdf-cascade.js';
import {shapeWGSL} from './sdf-shape.js';
import {intersections} from './sdf-intersections.js';

export const screen=`@vertex fn vertex(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
  return vec4f(vec2f(f32((i<<1)&2),f32(i&2))*2.-1.,0.,1.);
}`;
const camera=`fn ray(uv:vec2f)->vec3f {
  let xy=(uv*2.-1.)*vec2f(sc.screen.x/sc.screen.y,-1.)*sc.screen.z;
  return normalize(sc.forward.xyz+xy.x*sc.right.xyz+xy.y*sc.top.xyz);
}`;
const field=common+camera+shapeWGSL+pagesWGSL+intersections+`
@group(0) @binding(6) var<storage,read> nodes:array<vec4u>;
fn directional(node:vec4u,d:vec3f)->vec2f {
  let a=d*d;
  return a.x*bytePair(node,u32(d.x>0.))+a.y*bytePair(node,2+u32(d.y>0.))+a.z*bytePair(node,4+u32(d.z>0.));
}
fn sky(d:vec3f)->vec3f {return mix(vec3f(.008,.010,.018),vec3f(.030,.019,.016),.5+.45*d.y);}
fn hitCell(word:u32,cell:vec3i,eye:vec3f,d:vec3f,start:f32,end:f32)->vec2f {
  let r=(word>>6)&3u;
  return intersectModule(word&63u,toLocal(r,eye-(vec3f(cell)+.5)*6.),toLocal(r,d),start,end);
}
`;
export const primary=field+screen+`
@group(0) @binding(19) var distantField:texture_3d<f32>;
@group(0) @binding(9) var distantSampler:sampler;
struct Surface {@location(0) color:vec4f,@location(1) geo:vec4f};
fn timberNormal(a:Prim,q:vec3f)->vec3f {
  var p=vec3f(dot(q-a.c.xyz,a.x.xyz),dot(q-a.c.xyz,a.y.xyz),dot(q-a.c.xyz,a.z.xyz));
  if(a.m.z>0.){p.x-=clamp(round(p.x/a.m.z),-a.m.w,a.m.w)*a.m.z;}
  if(a.c.w>0.){
    let radial=length(p.xz);let edge=normalize(max(vec2f(radial-a.x.w,abs(p.y)-a.y.w)+a.m.y,vec2f(.00001)));
    return normalize(vec3f(p.x/max(radial,.001)*edge.x,sign(p.y)*edge.y,p.z/max(radial,.001)*edge.x));
  }
  let blend=max(abs(p)-vec3f(a.x.w,a.y.w,a.z.w)+max(.0008,a.m.y),vec3f(0.));
  let localN=normalize(blend+vec3f(.000001))*sign(p);
  return normalize(a.x.xyz*localN.x+a.y.xyz*localN.y+a.z.xyz*localN.z);
}
fn material(a:Prim,q:vec3f,n:vec3f,t:f32,word:u32)->vec4f {
  let footprint=max(.0004,t*sc.screen.z*2./sc.screen.y);
  let variation=f32(word>>19)/8192.;let energy=.35+.65*f32((word>>11)&255)/255.;
  let coord=select(q.zy,q.xz,abs(n.y)>.6);let lane=floor((coord.x+3.)*3.);
  let seam=abs(fract((coord.x+3.)*3.)-.5);
  let drift=sin(coord.y*2.+lane)+.6*sin(coord.y*.9+variation*8.);
  let ring=sin(coord.x*86.+drift*2.)*exp(-footprint*32.);
  let fine=sin(coord.x*290.+drift*4.)*exp(-footprint*120.);
  let tone=fract(sin(lane*13.143+variation)*472.7);
  let timber=vec3f(.33,.145,.062)*(.77+.27*tone+.10*ring+.045*fine);
  let kind=u32(a.m.x);
  if(kind==1){return vec4f(timber*mix(1.,.62,(1.-smoothstep(.007,.032+footprint,seam))*exp(-footprint*20.)),-(.48+.13*tone));}
  if(kind==2){return vec4f(vec3f(.168,.033,.014)*(.79+.29*variation+.05*ring),-.24);}
  if(kind==3){
    let fiber=sin(q.y*302.+2.*sin(q.x*83.+q.z*75.))*exp(-footprint*115.);
    let margin=abs(fract((q.y+.5)/.74)-.5);
    return vec4f(mix(vec3f(.74,.37,.135),vec3f(.99,.74,.46),variation)*(.93+.026*fiber),energy*(.36+.20*smoothstep(.02,.23,margin)));
  }
  if(kind==4){return vec4f(vec3f(.058,.075,.092)*(.88+.15*tone),-.37);}
  if(kind==5){return vec4f(.63,.35,.095,-1.23);}
  if(kind==7){return vec4f(vec3f(.19,.178,.166)*(.9+.08*fine),-.82);}
  let p=q-a.c.xyz;
  let rib=pow(.5+.5*cos(atan2(p.z,p.x)*12.),14.);
  let paper=1.-(.20*rib+.040*cos(p.y*184.))*exp(-footprint*45.);
  return vec4f(vec3f(1.,.54,.195)*paper,1.55*energy+.64);
}
fn farField(origin:vec3f,d:vec3f,start:f32)->vec3f {
  var sum=vec3f(0.);var tr=1.;var t=start;
  for(var level=1u;level<7u;level++){
    let size=6.*f32(1u<<level);
    let lo=vec3f(sc.origins[level].xyz)*size;
    let range=interval(origin,reciprocal(d),lo,lo+32.*size);
    if(range.y<=t||range.x>t+.01){continue;}
    for(var step=0;step<50;step++){
      let dt=min(size*1.35,range.y-t);if(dt<=0.){break;}
      let coord=clamp((origin+d*(t+dt*.5)-lo)/size,vec3f(.5),vec3f(31.5));
      let uv=(coord+vec3f(0.,0.,f32(level)*32.))/vec3f(32.,32.,224.);
      let sample=textureSampleLevel(distantField,distantSampler,uv,0.);
      let opacity=1.-exp(-dot(sample.rgb,d*d)*dt/size*.36);
      let lit=vec3f(.013,.015,.022)+vec3f(.29,.104,.031)*sample.a/(1.+.42*f32(level));
      sum+=tr*opacity*lit;tr*=1.-opacity;
      t+=dt;if(tr<.035){return sum+tr*sky(d);}
    }
  }
  return sum+tr*sky(d);
}
@fragment fn main(@builtin(position) pixel:vec4f)->Surface {
  let eye=sc.eye.xyz;let d=ray(pixel.xy/sc.screen.xy);var grid=gridRay(eye,d,6.);
  var t=.012;var opacity=0.;var distant=vec3f(0.);
  for(var step=0;step<64;step++){
    let end=gridExit(grid);let word=resident(grid.cell);
    if(word==0xffffffffu||t>153.){break;}
    if(word!=0u){
      let hit=hitCell(word,grid.cell,eye,d,t,end+.00001);
      if(hit.y>=0.){
        let r=(word>>6)&3u;let q=toLocal(r,eye+d*hit.x-(vec3f(grid.cell)+.5)*6.);
        let part=prims[u32(hit.y)];let n=timberNormal(part,q);
        let color=material(part,q,n,hit.x,word);
        if(hit.x<94.){
          var shading=n;
          if(part.m.x==1.&&abs(n.y)>.9){
            let coord=(q.x+3.)*3.;let groove=fract(coord)-.5;
            shading=normalize(n+vec3f(.13*sign(groove)*exp(-abs(groove)*90.)+.018*cos(q.x*86.+sin(q.z*2.)),0.,0.)*exp(-hit.x*.06));
          }
          return Surface(color,vec4f(toWorld(r,shading),hit.x));
        }
        let weight=(1.-smoothstep(94.,153.,hit.x))*(1.-opacity);
        distant+=weight*color.rgb*(.25+max(0.,color.a));opacity+=weight;
        if(opacity>.99){break;}
      }
    }
    t=end;grid=advance(grid,end);
  }
  let tail=farField(eye,d,max(t,0.));
  return Surface(vec4f(distant+(1.-opacity)*tail,0.),vec4f(0.,0.,0.,-1.));
}`;
export const lighting=field+screen+`
@group(0) @binding(8) var brick:texture_3d<f32>;
@group(0) @binding(9) var linearS:sampler;
@group(0) @binding(10) var<storage,read> bounceLight:array<u32>;
@group(0) @binding(13) var geo:texture_2d<f32>;
@group(0) @binding(14) var albedo:texture_2d<f32>;
fn radiation(p:vec3f,d:vec3f,level:u32)->vec3f {
  let sample=p/(6.*f32(1u<<level))-.5;let corner=vec3i(floor(sample));let blend=fract(sample);
  var flux=vec3f(0.);
  for(var k=0;k<8;k++){
    let bit=vec3i(k&1,(k>>1)&1,k>>2);let c=corner+bit;
    if(!valid(c-sc.origins[level].xyz)){continue;}
    let w=select(1.-blend,blend,bit!=vec3i(0));let i=address(c,level);
    let pair=directional(nodes[i],d);
    flux+=w.x*w.y*w.z*(vec3f(.8,.57,.35)*pair.y+unpack4x8unorm(bounceLight[i]).rgb*2.7);
  }
  return flux;
}
fn brickDistance(p:vec3f)->f32 {
  let cell=vec3i(floor(p/6.));let word=resident(cell);
  if(word==0||word==0xffffffffu){return 1.1;}
  let q=toLocal((word>>6)&3u,p-(vec3f(cell)+.5)*6.);
  let uv=(vec3f(atlasBase(word&63u))+clamp((q+3.)/.1875,vec3f(.5),vec3f(31.5)))/vec3f(textureDimensions(brick));
  return dot(textureSampleLevel(brick,linearS,uv,0.).rg,vec2f(65280.,255.))*12./65535.-3.;
}
fn traceLocal(p:vec3f,d:vec3f,limit:f32)->vec2f {
  var grid=gridRay(p,d,6.);var t=.003;
  for(var j=0;j<7;j++){
    let end=min(limit,gridExit(grid));let w=resident(grid.cell);
    if(w!=0&&w!=0xffffffffu){let hit=hitCell(w,grid.cell,p,d,t,end);if(hit.y>=0.){return vec2f(hit.x,prims[u32(hit.y)].m.x);}}
    if(end>=limit){break;}t=end;grid=advance(grid,end);
  }
  return vec2f(limit,0.);
}
@fragment fn main(@builtin(position) pixel:vec4f)->@location(0) vec4f {
  let px=min(vec2i(sc.screen.xy)-1,vec2i(pixel.xy)*2);let surface=textureLoad(geo,px,0);
  if(surface.w<0.){return vec4f(.28,.22,.18,0.);}
  let d=ray((vec2f(px)+.5)/sc.screen.xy);let n=normalize(surface.xyz);let p=sc.eye.xyz+d*surface.w+n*.018;
  let coating=textureLoad(albedo,px,0).a;let metal=coating< -1.;let rough=clamp(abs(coating)-select(0.,1.,metal),.17,.9);
  let blend=fract(p/6.-.5);let corner=vec3i(floor(p/6.-.5));var direct=vec3f(0.);var glossy=0.;var flux=vec3f(0.);
  for(var k=0;k<8;k++){
    let bit=vec3i(k&1,(k>>1)&1,k>>2);let cell=corner+bit;let word=resident(cell);let id=word&63u;
    if(word==0xffffffffu||id==0u||id>=34u){continue;}
    let weight=select(1.-blend,blend,bit!=vec3i(0));
    let lamp=(vec3f(cell)+.5)*6.+toWorld((word>>6)&3u,vec3f(.92,.74,1.));
    let delta=lamp-p;let dist2=max(.02,dot(delta,delta));let l=delta*inverseSqrt(dist2);
    let power=32.*weight.x*weight.y*weight.z*(.6+f32((word>>11)&255u)/255.)/(1.+dist2);
    let nl=max(0.,dot(n,l));let nv=max(.035,dot(n,-d));let h=normalize(l-d);let nh=max(0.,dot(n,h));
    let alpha2=pow(rough,4.);let denom=1.+nh*nh*(alpha2-1.);
    let ggx=alpha2/(3.14159*denom*denom);let visibility=.5/max(.03,nl*(nv*(1.-rough)+rough)+nv*(nl*(1.-rough)+rough));
    let f0=select(.045,.72,metal);let fresnel=f0+(1.-f0)*pow(1.-max(0.,dot(h,-d)),5.);
    glossy+=min(3.,ggx*visibility*fresnel)*nl*power;
    direct+=mix(vec3f(1.,.49,.21),vec3f(1.,.72,.45),f32((word>>19)&255u)/255.)*nl*power;
    flux+=delta*power/(1.+sqrt(dist2));
  }
  let gi=radiation(p+n*1.6,n,0u)+.62*radiation(p+n*8.,n,2u);
  let ambient=vec3f(.061,.083,.132)+gi*.48;
  let direction=normalize(flux+n*.004);var shadow=1.;
  for(var j=1;j<=4;j++){let t=.14*f32(j*j);shadow=min(shadow,clamp(4.*brickDistance(p+direction*t)/t,.16,1.));}
  let close=traceLocal(p,n,.55).x;
  let ao=.54+.46*min(close/.55,clamp((brickDistance(p+n*.43)+.055)/.42,0.,1.));
  var reflected=vec3f(0.);
  if(coating<0.&&rough<.5&&surface.w<28.){
    let r=reflect(d,n);let hit=traceLocal(p,r,8.);let gain=.045+.38*pow(1.-max(0.,dot(n,-d)),5.);
    let env=radiation(p+r*6.,r,1u);
    reflected=(vec3f(.10,.12,.17)+env)*gain;
    if(hit.y==3.||hit.y==6.){reflected+=vec3f(1.,.57,.25)*gain*exp(-hit.x*.10);}
  }
  return vec4f((ambient+direct*(.15+.85*shadow))*ao+reflected,glossy*shadow);
}`;
export const resolve=common+camera+screen+`
@group(0) @binding(13) var geo:texture_2d<f32>;
@group(0) @binding(15) var low:texture_2d<f32>;
@group(0) @binding(16) var history:texture_2d<f32>;
@group(0) @binding(17) var pastGeo:texture_2d<f32>;
@fragment fn main(@builtin(position) px:vec4f)->@location(0) vec4f {
  let i=vec2i(px.xy);let s=textureLoad(geo,i,0);if(s.w<0.){return vec4f(0.);}
  let sample=vec2f(i)*.5;let origin=vec2i(floor(sample));let blend=fract(sample);
  var light=vec4f(0.);var total=0.;var lo=vec4f(1e4);var hi=vec4f(-1e4);
  for(var k=0;k<4;k++){
    let bit=vec2i(k&1,k>>1);let j=clamp(origin+bit,vec2i(0),vec2i(textureDimensions(low))-1);
    let neighbor=textureLoad(geo,j*2,0);let w=select(1.-blend,blend,bit!=vec2i(0));
    let agreement=pow(max(0.,dot(s.xyz,neighbor.xyz)),8.)/(1.+8.*abs(neighbor.w-s.w));
    let weight=(w.x*w.y+.003)*agreement;let value=textureLoad(low,j,0);
    light+=weight*value;total+=weight;
    if(agreement>.01){lo=min(lo,value);hi=max(hi,value);}
  }
  if(total<.00015){return vec4f(.27,.225,.19,0.);}
  light/=total;
  let delta=sc.eye.xyz-sc.prevEye.xyz+ray(px.xy/sc.screen.xy)*s.w;let z=dot(delta,sc.prevForward.xyz);
  if(sc.tick.z==0||z<=0.){return light;}
  let uv=.5+.5*vec2f(dot(delta,sc.prevRight.xyz)/(sc.screen.x/sc.screen.y),-dot(delta,sc.prevTop.xyz))/(z*sc.screen.z);
  let coord=uv*sc.screen.xy-.5;let prev=vec2i(floor(coord));let f=fract(coord);
  var sum=0.;var old=vec4f(0.);
  for(var k=0;k<4;k++){
    let bit=vec2i(k&1,k>>1);let j=prev+bit;
    if(any(j<vec2i(0))||any(j>=vec2i(sc.screen.xy))){continue;}
    let g=textureLoad(pastGeo,j,0);
    if(dot(g.xyz,s.xyz)<.92||abs(g.w-length(delta))>max(.055,s.w*.004)){continue;}
    let w=select(1.-f,f,bit!=vec2i(0));sum+=w.x*w.y;old+=w.x*w.y*textureLoad(history,j,0);
  }
  if(sum>.45&&all(hi>=lo)){light=mix(light,clamp(old/sum,lo,hi),.62*sum);}
  return light;
}`;
export const present=common+screen+`
@group(0) @binding(13) var geo:texture_2d<f32>;
@group(0) @binding(14) var albedo:texture_2d<f32>;
@group(0) @binding(16) var img:texture_2d<f32>;
@fragment fn main(@builtin(position) px:vec4f)->@location(0) vec4f {
  let i=vec2i(px.xy);let a=textureLoad(albedo,i,0);let t=textureLoad(geo,i,0).w;var c=a.rgb;
  if(t>0.){
    let light=textureLoad(img,i,0);let spec=select(vec3f(1.,.72,.46),a.rgb,a.a< -1.);
    c=a.rgb*(light.rgb+max(0.,a.a)*1.16)+spec*light.a;
    c=mix(c,a.rgb*(.25+max(0.,a.a)),smoothstep(72.,94.,t));
    c=mix(c,vec3f(.033,.023,.020),.26*(1.-exp(-t*.006)));
  }
  var bloom=vec3f(0.);
  for(var k=0;k<4;k++){
    let j=clamp(i+vec2i(select(-3,3,k%2==0),select(-3,3,k<2)),vec2i(0),vec2i(sc.screen.xy)-1);
    let e=textureLoad(albedo,j,0);bloom+=e.rgb*max(0.,e.a-.75);
  }
  c=max(c+bloom*.029,vec3f(0.));let tone=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
  return vec4f(pow(clamp(tone,vec3f(0.),vec3f(1.)),vec3f(.4545)),1.);
}`;
