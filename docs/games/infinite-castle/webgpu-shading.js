import { materialWGSL, probesWGSL, sceneWGSL } from './webgpu-trace.js';

export const cameraWGSL = /* wgsl */ `
struct Camera {vp:mat4x4f,invVP:mat4x4f,eye:vec4f,nearGrid:vec4f,farGrid:vec4f,cluster:vec4f,screen:vec4f,shift:vec4f};
`;
export const fullscreen = /* wgsl */ `
@vertex fn screenVertex(@builtin(vertex_index) id:u32)->@builtin(position) vec4f {let uv=vec2f(f32((id<<1u)&2u),f32(id&2u));return vec4f(uv*2.-1.,0.,1.);}
`;
export const geometryWGSL =
  materialWGSL +
  cameraWGSL +
  /* wgsl */ `
@group(0) @binding(0) var<uniform> cam:Camera;
@group(0) @binding(1) var resident:texture_3d<u32>;
struct ObjectData {offset:vec3f,kind:u32,fade:vec2f,scale:f32,pad:f32};
@group(1) @binding(0) var<storage,read> positions:array<u32>;
@group(1) @binding(1) var<storage,read> normals:array<u32>;
@group(1) @binding(2) var<storage,read> palette:array<u32>;
@group(1) @binding(3) var<uniform> obj:ObjectData;
@group(1) @binding(4) var<storage,read> localCoords:array<u32>;
fn unit(i:u32)->f32{return f32(i32(localCoords[i/2u]<<((1u-i%2u)*16u))>>16)/250.;}
fn pos(i:u32)->f32 {return f32(i32(positions[i/2u]<<((1u-i%2u)*16u))>>16)/250.;}
fn normal(i:u32)->f32{return f32(i32(normals[i/4u]<<((3u-i%4u)*8u))>>24)/127.;}
struct Vertex {@builtin(position) clip:vec4f,@location(0) p:vec3f,@location(1) local:vec3f,@location(2) n:vec3f,@location(3) @interpolate(flat) mat:u32,@location(4) shade:f32,@location(5) style:vec3f,@location(6) patternNormal:vec3f};
@vertex fn geometry(@builtin(vertex_index) i:u32,@location(0) m0:vec4f,@location(1) m1:vec4f,@location(2) m2:vec4f,@location(3) m3:vec4f,@location(4) style:vec3f)->Vertex {
 var v:Vertex;let k=i*3u;let p=vec3f(pos(k),pos(k+1u),pos(k+2u));let matrix=mat4x4f(m0,m1,m2,m3);v.local=p;if(obj.kind>=9u){v.local=vec3f(unit(k),unit(k+1u),unit(k+2u));}v.p=(matrix*vec4f(p,1.)).xyz+obj.offset;
 let n=vec3f(normal(k),normal(k+1u),normal(k+2u));v.n=normalize(m0.xyz*n.x/max(dot(m0.xyz,m0.xyz),.00001)+m1.xyz*n.y/max(dot(m1.xyz,m1.xyz),.00001)+m2.xyz*n.z/max(dot(m2.xyz,m2.xyz),.00001));
 let color=select((palette[i/4u]>>((i%4u)*8u))&255u,u32(style.x),obj.kind==2u);v.mat=color>>3u;v.shade=f32(color&7u);v.style=style;v.patternNormal=n;v.clip=cam.vp*vec4f(v.p,1.);return v;
}
struct GBuffer {@location(0) surface:vec4f,@location(1) normalDepth:vec4f,@location(2) emitter:vec4f};
fn pulseIntegral(x:f32,w:f32)->f32 {return floor(x)*2.*w+min(fract(x),2.*w);}
fn groove(x:f32,w:f32,width:f32)->f32 {let aa=max(.00001,width);return clamp((pulseIntegral(x+w+.5*aa,w)-pulseIntegral(x+w-.5*aa,w))/aa,0.,1.);}
@fragment fn surface(v:Vertex)->GBuffer {
 let distance=length(v.p-cam.eye.xyz);let n=normalize(v.n);let localN=abs(v.patternNormal);let sideUV=select(v.local.xy,v.local.zy,localN.x>localN.z);let wall=select(sideUV,v.local.xz,localN.y>=max(localN.x,localN.z));let uv=wall;
 let pattern=fract(52.9829189*fract(dot(floor(v.clip.xy),vec2f(.06711056,.00583715))));var coverage=obj.fade;
 var mat=v.mat;var base=ALBEDO[min(12u,mat)]*(.73+.056*v.shade);var emit=emission(mat,v.shade,v.local,n);var polish=.12;var h=0.;
 let grain=sin(uv.y*82.+3.*sin(uv.x*4.+uv.y*3.1))*.47+sin(uv.y*130.+sin(uv.x*11.)*2.)*.19;
 let du=fwidth(uv);let dw=fwidth(wall);let dl=fwidth(v.local);let grainAA=1.-smoothstep(.02,.12,max(fwidth(uv.y),fwidth(uv.x)*.15));
 switch mat {
 case 0u,10u:{base*=1.+grain*.33*grainAA;h=grain*.006*grainAA;}
 case 1u:{let row=floor(uv.y*4.);let joint=groove(uv.y*4.,.026,du.y*4.);let end=groove(uv.x*.5+fract(row*.3333),.010,du.x*.5);base*=(.92+.08*cos(row*2.094))*(1.+grain*.36*grainAA)*(1.-.53*joint-.30*end);h=grain*.008*grainAA-.009*joint;polish=.54*(1.-joint*.8);}
 case 2u:{base*=1.+grain*.17*grainAA;polish=.83;h=grain*.002*grainAA;}
 case 3u:{let rib=groove(uv.x*4.5,.15,du.x*4.5);let lap=groove(uv.y*2.25,.04,du.y*2.25);base*=(.80+.45*rib)*(1.-.35*lap);h=rib*.019-lap*.009;}
 case 4u,5u:{let bar=max(max(groove(wall.x*2.5,.047,dw.x*2.5),groove(wall.y*2.381,.037,dw.y*2.381)),groove(wall.x*.8333,.039,dw.x*.8333));let seed=fract(sin(floor(wall.x*.8333)*83.21+f32(mat*8u)*1.71)*4375.13);
 let candle=fract(wall*vec2f(.8333,.47619))-vec2f(.28+.40*seed,.35);let flicker=.90+.064*sin(cam.screen.z*2.7+seed*32.)+.036*sin(cam.screen.z*4.3+seed*51.);
 let fibers=groove(wall.x*167.+.25*sin(wall.y*13.),.13,dw.x*167.+dw.y*3.25)+groove(wall.y*119.+.18*sin(wall.x*21.),.10,dw.y*119.+dw.x*3.78);
 let seam=max(groove(wall.x*2.5,.09,dw.x*2.5),groove(wall.y*2.381,.074,dw.y*2.381));h=.015*bar-.011*seam-.002*fibers;base=mix(vec3f(.116,.073,.043),vec3f(.023,.009,.005),bar);let q=candle*vec2f(2.6,2.1);
 emit=vec3f(1.02,.58,.256)*(1.-bar)*(.57+.43*seed)*(.24+.92*exp(-dot(q,q)))*flicker*(1.-.18*fibers)*(1.-.52*seam)*select(.036,.84,mat==4u);polish=.07;}
 case 6u:{polish=.09;}case 7u:{polish=.91;}case 8u:{base*=.90+.13*grain*grainAA;}case 9u:{let edge=max(groove(uv.x*.667,.024,du.x*.667),groove(uv.y*1.25,.034,du.y*1.25));h=groove(uv.y*38.,.16,du.y*38.)*.001-edge*.004;base*=1.-edge*.65;}
 case 12u:{emit=vec3f(2.4,.74,.12)*(.024+.94*v.style.x);}default:{} }
 if(obj.kind>=3u){let shape=select((obj.kind-3u)%3u,v.mat,obj.kind>=9u);let far=(obj.kind>=6u&&obj.kind<=8u)||obj.kind==10u;
 let fade=smoothstep(v.style.y,v.style.y+.32,cam.eye.w)*(1.-smoothstep(v.style.z,v.style.z+.32,cam.eye.w));
 let district=vec3i(floor((v.p+vec3f(0.,8.4,0.))/vec3f(72.,33.6,72.)))+8;
 let installed=all(district>=vec3i(0))&&all(district<vec3i(16))&&textureLoad(resident,clamp(district,vec3i(0),vec3i(15)),0).r!=0u;
 let vis=select(select(1.-smoothstep(573.,652.,distance),0.,installed),smoothstep(555.,640.,distance)*(1.-smoothstep(1440.,1600.,distance)),far);
 coverage=vec2f(0.,fade*vis);polish=0.;h=0.;base=select(vec3f(.084,.04,.021),vec3f(.045,.041,.055),shape==1u);
 let windows=(1.-abs(n.y))*(1.-groove((v.local.x+v.local.z)*8.,.08,(dl.x+dl.z)*8.));let stripe=1.-smoothstep(.04,.12,abs(fract((v.local.y+.5)*5.)-.46));
 emit=vec3f(.62,.27,.078)*windows*v.style.x*select(stripe,1.,shape==2u)*f32(shape!=1u);mat=14u;}
 let dx=dpdx(v.p);let dy=dpdy(v.p);let r1=cross(dy,n);let r2=cross(n,dx);let det=dot(dx,r1);let grad=(dpdx(h)*r1+dpdy(h)*r2)*sign(det)/max(abs(det),1e-8);
 let shaded=normalize(n-grad/max(1.,length(grad)*2.5));if(pattern<coverage.x||pattern>=coverage.y){discard;}
 return GBuffer(vec4f(base,f32(mat)),vec4f(shaded,distance),vec4f(emit,polish));
}`;

const screenCommon =
  cameraWGSL +
  fullscreen +
  /* wgsl */ `
@group(1) @binding(0) var<uniform> cam:Camera;
@group(1) @binding(1) var baseTex:texture_2d<f32>;
@group(1) @binding(2) var depthTex:texture_2d<f32>;
@group(1) @binding(3) var emitTex:texture_2d<f32>;
fn direction(pixel:vec2f)->vec3f{let uv=pixel/cam.screen.xy;let w=cam.invVP*vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),.5,1.);return normalize(w.xyz/w.w-cam.eye.xyz);}
fn project(p:vec3f)->vec3f{let clip=cam.vp*vec4f(p,1.);return vec3f(clip.xy/clip.w*vec2f(.5,-.5)+.5,clip.w);}
fn visibleUV(uv:vec3f)->bool{return uv.z>0.&&all(uv.xy>=vec2f(0.))&&all(uv.xy<vec2f(1.));}
`;
export const lightWGSL =
  materialWGSL +
  probesWGSL +
  screenCommon +
  /* wgsl */ `
@group(1) @binding(4) var cluster:texture_3d<u32>;
@group(1) @binding(5) var<storage,read> lamps:array<vec4f>;
@group(1) @binding(6) var fine:texture_3d<f32>;
@group(1) @binding(7) var coarse:texture_3d<f32>;
@group(1) @binding(8) var linear:sampler; @group(1) @binding(9) var edges:texture_3d<u32>;
@group(1) @binding(10) var surfaces:texture_multisampled_2d<f32>;
@group(1) @binding(11) var geometric:texture_multisampled_2d<f32>;
@group(1) @binding(12) var emitters:texture_multisampled_2d<f32>;
fn voxel(p:vec3f)->vec4f{let a=(p-cam.nearGrid.xyz)/64.;let b=(p-cam.farGrid.xyz)/256.;let edge=max(abs(a.x-.5),max(abs(a.y-.5),abs(a.z-.5)));
 var v=vec4f(0.);if(all(b>=vec3f(0.))&&all(b<vec3f(1.))){v=textureSampleLevel(coarse,linear,b,0.);}if(edge<.5){v=mix(textureSampleLevel(fine,linear,a,0.),v,smoothstep(.41,.5,edge));}return v;}
fn fogPrimitive(h:f32)->f32{let c=clamp(h,-1.5,1.5);return (h-c-1.)*exp(-c);}
fn fogIntegral(a:f32,b:f32,y:f32,slope:f32,height:f32)->f32{if(b<=a){return 0.;}let lo=(y+slope*a)/height;let hi=(y+slope*b)/height;if(abs(hi-lo)<.002){return (b-a)*exp(-clamp(.5*(lo+hi),-1.5,1.5));}return (b-a)*(fogPrimitive(hi)-fogPrimitive(lo))/(hi-lo);}
fn contact(p:vec3f,n:vec3f,l:vec3f)->f32 {for(var i=1;i<=6;i++){let q=p+n*.025+l*(f32(i)*.055);let uv=project(q);if(!visibleUV(uv)){continue;}
 let depth=textureLoad(depthTex,vec2i(uv.xy*cam.screen.xy),0).w;let delta=length(q-cam.eye.xyz)-depth;if(depth>0.&&delta>.035&&delta<.24){return .28;}}return 1.;}
fn ggx(n:vec3f,v:vec3f,l:vec3f,r:f32,f0:vec3f)->vec3f{let h=normalize(v+l);let nv=max(.001,dot(n,v));let nl=max(0.,dot(n,l));let nh=max(.001,dot(n,h));let a=pow(r,4.);let k=(r+1.)*(r+1.)*.125;let den=nh*nh*(a-1.)+1.;let d=a/max(.001,3.14159*den*den);
 return d*nl*mix(f0,vec3f(1.),pow(1.-max(0.,dot(v,h)),5.))/max(.001,4.*(nv*(1.-k)+k)*(nl*(1.-k)+k));}
@fragment fn illuminate(@builtin(position) pixel:vec4f,@builtin(sample_index) sample:u32)->@location(0) vec4f {
 let id=vec2i(pixel.xy);let depth=textureLoad(geometric,id,sample);let gaze=direction(pixel.xy);if(depth.w<=0.){return vec4f(sky(gaze),1.);}let n=normalize(depth.xyz);let p=cam.eye.xyz+depth.w*gaze;let b=textureLoad(surfaces,id,sample);let e=textureLoad(emitters,id,sample);
 var light=vec3f(.03,.025,.035);var spec=vec3f(0.);let cell=vec3i(floor((p-cam.cluster.xyz)/4.));
 if(all(cell>=vec3i(0))&&all(cell<vec3i(32,16,32))){let ids=textureLoad(cluster,cell,0);let masks=textureLoad(edges,cell,0);let side=fract((p-cam.cluster.xyz)/4.)-.5;let fade=smoothstep(vec3f(0.),vec3f(.2),.5-abs(side));for(var i=0;i<4;i++){let j=ids[i];if(j==65535u){break;}let lamp=lamps[j];let d=lamp.xyz-p;let d2=dot(d,d);let len=sqrt(max(.0001,d2));let l=d/len;
 let nl=max(0.,dot(n,l));if(nl<=0.||d2>256.){continue;}var trans=1.;for(var t=.65;t<len-.55;t+=.7){trans*=1.-.88*voxel(p+n*.4+l*t).a;if(trans<.025){break;}}
 if(i==0){trans*=contact(p,n,l);}let mask=masks[i];let edgeBits=vec3u(select(2u,1u,side.x<0.),select(8u,4u,side.y<0.),select(32u,16u,side.z<0.));let edge=select(fade,vec3f(1.),(vec3u(mask)&edgeBits)!=vec3u(0));let power=edge.x*edge.y*edge.z*lamp.w*trans*(1.-smoothstep(120.,256.,d2))/(1.+.32*d2);light+=vec3f(3.2,1.56,.60)*power*nl;
 spec+=vec3f(1.6,.81,.36)*power*e.w*ggx(n,-gaze,l,.23+(1.-e.w)*.58,select(vec3f(.045),vec3f(.63,.35,.15),b.w==7.));}}
 var indirect=vec3f(0.);var trans=1.;for(var i=0;i<4;i++){let v=voxel(p+n*(.7*exp2(f32(i))));indirect+=trans*v.rgb/(1.+f32(i));trans*=1.-v.a*.86;}
 light+=probeLight(p,n,indirect*.62);
 let y=cam.eye.y+cam.shift.w;let d=depth.w;let optical=.00057*fogIntegral(40.,min(d,300.),y,gaze.y,110.)+.00165*fogIntegral(300.,min(d,1600.),y,gaze.y,360.);
 let transmit=exp(-optical);let deep=mix(vec3f(.077,.018,.012),vec3f(.024,.033,.081),smoothstep(-70.,90.,y+gaze.y*min(d,1600.)*.65));let fog=mix(vec3f(.058,.046,.054),deep,smoothstep(300.,820.,d));
 return vec4f(mix(fog,b.rgb*light+spec,transmit)+e.rgb*sqrt(transmit),1.);
}`;

export const reflectionWGSL =
  materialWGSL +
  sceneWGSL +
  probesWGSL +
  screenCommon +
  /* wgsl */ `
@group(1) @binding(4) var scene:texture_2d<f32>;
@fragment fn reflectScene(@builtin(position) pixel:vec4f)->@location(0) vec4f {
 let id=vec2i(pixel.xy);let base=textureLoad(scene,id,0).rgb;let depth=textureLoad(depthTex,id,0);let mat=u32(round(textureLoad(baseTex,id,0).a));let polish=textureLoad(emitTex,id,0).a;
 if(depth.w<=0.||depth.w>105.||dot(depth.xyz,depth.xyz)<.36||(mat!=1u&&mat!=2u&&mat!=7u)){return vec4f(base,1.);}let dir=direction(pixel.xy);let n=normalize(depth.xyz);let p=cam.eye.xyz+dir*depth.w+n*.035;let ray=reflect(dir,n);
 let f=.055+.52*pow(1.-max(0.,dot(n,-dir)),5.);
 // A valid screen-space crossing also sees animated geometry not present in static BLAS pages.
 var prev=0.;for(var i=1;i<=24;i++){let t=.04*f32(i*i);let q=p+ray*t;let uv=project(q);if(!visibleUV(uv)){break;}let px=vec2i(uv.xy*cam.screen.xy);let surface=textureLoad(depthTex,px,0);let delta=length(q-cam.eye.xyz)-surface.w;
 if(i>2&&prev<=0.&&delta>.015&&delta<.18+.012*t&&surface.w>0.&&dot(surface.xyz,ray)<-.05){return vec4f(base+textureLoad(scene,px,0).rgb*polish*f,1.);}prev=delta;}
 let hit=castRay(p,ray,64.);
 var r=sky(ray);if(hit.id!=0xffffffffu){let q=p+ray*hit.distance;let hn=hitNormal(hit,ray);let uv=project(q);let px=vec2i(clamp(uv.xy*cam.screen.xy,vec2f(0.),cam.screen.xy-1.));let z=textureLoad(depthTex,px,0).w;
 if(visibleUV(uv)&&abs(z-length(q-cam.eye.xyz))<max(.09,z*.002)){r=textureLoad(scene,px,0).rgb;}
 else {r=emission(hit.id>>3u,f32(hit.id&7u),q-districts[hit.pad].offset,hn)+albedo(hit.id)*(vec3f(.03,.025,.035)+probeLight(q+hn*.08,hn,vec3f(0.)));}}
 return vec4f(base+r*polish*f,1.);
}`;
