import {common,pagesWGSL} from './sdf-cascade.js';
import {shapeWGSL} from './sdf-shape.js';
export const screen=`@vertex fn vertex(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{return vec4f(vec2f(f32((i<<1)&2),f32(i&2))*2.-1.,0.,1.);}`;
const field=common+shapeWGSL+`
@group(0) @binding(6) var<storage,read> nodes:array<vec4u>;
@group(0) @binding(8) var brick:texture_3d<f32>;
@group(0) @binding(9) var linearS:sampler;
@group(0) @binding(10) var<storage,read> bounceLight:array<f32>;
fn levelAt(p:vec3f,start:u32)->u32{var l=start;for(;l<7;l++){if(valid(vec3i(floor(p/(6.*f32(1u<<l))))-sc.origins[l].xyz)){break;}}return l;}
fn nodeAt(p:vec3f,l:u32)->vec4u{return nodes[address(vec3i(floor(p/(6.*f32(1u<<l)))),l)];}
fn edgeDist(p:vec3f,rd:vec3f,s:f32)->f32{let q=fract(p/s);let t=select(q,1.-q,rd>=vec3f(0.))*s/max(abs(rd),vec3f(.000001));return min(t.x,min(t.y,t.z));}
fn brickData(id:u32,p:vec3f)->vec4f{let uv=(vec3f(atlasBase(id))+clamp((p+3.)/.1875,vec3f(.5),vec3f(31.5)))/vec3f(textureDimensions(brick));return textureSampleLevel(brick,linearS,uv,0.);}
fn distBrick(id:u32,p:vec3f)->f32{let s=brickData(id,p);return dot(s.rg,vec2f(65280.,255.))*12./65535.-3.;}
fn nearPrim(id:u32,p:vec3f)->u32{let q=clamp(vec3i(floor((p+3.)/.1875)),vec3i(0),vec3i(31));return spans[id].x+u32(round(textureLoad(brick,atlasBase(id)+q,0).a*255.));}
fn ray(uv:vec2f)->vec3f{let xy=(uv*2.-1.)*vec2f(sc.screen.x/sc.screen.y,-1.)*sc.screen.z;return normalize(sc.forward.xyz+xy.x*sc.right.xyz+xy.y*sc.top.xyz);}
fn dirPair(n:vec4u,rd:vec3f)->vec2f{let a=rd*rd;return a.x*bytePair(n,u32(rd.x>0.))+a.y*bytePair(n,2+u32(rd.y>0.))+a.z*bytePair(n,4+u32(rd.z>0.));}
fn lightAt(p:vec3f,rd:vec3f,start:u32)->vec2f{let l=levelAt(p,start);if(l>=7){return vec2f(0.);}let c=vec3i(floor(p/(6.*f32(1u<<l))));let idx=address(c,l);let pr=dirPair(nodes[idx],rd);return vec2f(pr.x,pr.y*3.+bounceLight[idx]);}
fn cone(p:vec3f,d:vec3f)->f32{var light=0.;var tr=1.;for(var i=0u;i<7;i++){let s=6.*f32(1u<<i);let a=lightAt(p+d*s*.85,d,i);light+=tr*a.y/(1.+.27*f32(i));tr*=1.-a.x*.78;}return light;}
fn sky(rd:vec3f)->vec3f{return mix(vec3f(.021,.027,.039),vec3f(.112,.064,.043),.5+.5*dot(rd,normalize(vec3f(.34,.8,-.4))));}
fn noise(p:vec3f)->f32{return fract(sin(dot(p,vec3f(12.9898,78.233,37.719)))*43758.5453);}
`;
export const primary=field+pagesWGSL+screen+`
struct Surface {@location(0) color:vec4f,@location(1) geo:vec4f};
fn analyticNormal(a:Prim,p:vec3f)->vec3f{let v=p-a.c.xyz;var q=vec3f(dot(v,a.x.xyz),dot(v,a.y.xyz),dot(v,a.z.xyz));if(a.m.z>0.){q.x-=clamp(round(q.x/a.m.z),-a.m.w,a.m.w)*a.m.z;}let radius=length(q.xz);let cyl=a.c.w>0.;var h=abs(q)-vec3f(a.x.w,a.y.w,a.z.w)+a.m.y;if(cyl){h.x=radius-a.x.w+a.m.y;h.z=-1000.;}var g=max(h,vec3f(0.));if(dot(g,g)<.000001){let m=max(h.x,max(h.y,h.z));g=vec3f(h==vec3f(m));}g*=sign(q+vec3f(.000001));if(cyl){g=vec3f(q.x*abs(g.x)/max(.001,radius),g.y,q.z*abs(g.x)/max(.001,radius));}return normalize(a.x.xyz*g.x+a.y.xyz*g.y+a.z.xyz*g.z);}
fn grain(p:vec3f,n:vec3f,t:f32)->f32{let a=select(p.x,p.y,abs(n.y)<.48);let b=select(p.z,p.x,abs(n.z)>.6);let warp=sin(a*2.7+.6*sin(b*6.));return (sin(b*38.+warp*2.1)+.4*sin(b*111.+2.*warp))*.5*exp(-t*.025);}
@fragment fn main(@builtin(position) px:vec4f)->Surface{
 let rd=ray((px.xy+sc.right.w*vec2f(.36,-.28))/sc.screen.xy);var t=.015;var fog=0.;var distant=vec3f(0.);var transmission=1.;var result:Surface;
 for(var cellStep=0;cellStep<104;cellStep++){
 let p=sc.eye.xyz+rd*t;let l=levelAt(p,0);if(l>=7||t>5000.){break;}let n=nodeAt(p,l);var skip=l;
 let cell=vec3i(floor(p/6.));let dw=resident(cell);let nearWeight=select(0.,1.-smoothstep(118.,160.,max(abs(p.x-sc.eye.x),max(abs(p.y-sc.eye.y),abs(p.z-sc.eye.z)))),dw!=0xffffffffu);
 if(nearWeight<.999){let vl=levelAt(p,max(1u,u32(max(0.,log2(max(1.,t*.005))))));if(vl>=7){break;}let v=nodeAt(p,vl);let pr=dirPair(v,rd);let size=6.*f32(1u<<vl);let dt=edgeDist(p,rd,select(size,6.,nearWeight>.001))+.004;let density=(1.-nearWeight)*pr.x;let a=1.-exp(-density*dt/size*.63);let haze=1.-exp(-t*.0011);let radiance=mix(vec3f(.041,.032,.035)+vec3f(.91,.48,.21)*min(.69,pr.y*3.1),vec3f(.075,.056,.054),haze);distant+=transmission*a*radiance;transmission*=1.-a;
 if(nearWeight<=.001){t+=dt;if(transmission<.025){break;}continue;}}
 if(dw==0u){if(n.x==0){for(var j=l+1;j<7;j++){if(nodeAt(p,j).x!=0){break;}skip=j;}}else{skip=0u;}let dt=edgeDist(p,rd,6.*f32(1u<<skip))+.002;let glow=lightAt(p+rd*dt*.5,rd,min(skip+1,6u)).y;let a=1.-exp(-dt*.002);distant+=transmission*a*(vec3f(.043,.038,.041)+vec3f(.14,.06,.02)*glow);transmission*=1.-a;t+=dt;continue;}
 let footprint=t*sc.screen.z*2./sc.screen.y; let word=dw;let end=t+edgeDist(p,rd,6.);if(word!=0&&(nearWeight>=.999||f32(hash3(cell)&65535u)<nearWeight*65536.)){let id=word&63;let r=(word>>6)&31;let base=toLocal(r,sc.eye.xyz-(vec3f(cell)+.5)*6.);let dir=toLocal(r,rd);
 for(var step=0;step<40;step++){let q=base+dir*t;let d=distBrick(id,q);let eps=clamp(.0017+footprint*.09,.0017,.092);var jump=max(eps,d-.14);
 if(d<.165+eps){var index=nearPrim(id,q);var exact=oneShape(prims[index],q);
 if(t<21.&&exact>eps&&d<.105){let lattice=(q+3.)/.1875-.5;let corner=vec3i(floor(lattice));
 for(var k=0;k<8;k++){let ij=clamp(corner+vec3i(k&1,(k>>1)&1,k>>2),vec3i(0),vec3i(31));let candidate=spans[id].x+u32(round(textureLoad(brick,atlasBase(id)+ij,0).a*255.));if(candidate!=index){let h=oneShape(prims[candidate],q);if(h<exact){exact=h;index=candidate;}}}}
 if(exact<=eps){let prim=prims[index];let ln=analyticNormal(prim,q);let normal=toWorld(r,ln);
 let mat=u32(prim.m.x);let vary=f32((word>>19)&255)/255.;let light=.06+.94*pow(f32((word>>11)&255)/255.,1.7);var color=vec3f(.21,.091,.042);var emission=-.63;
 let wood=grain(q,ln,t);if(mat==1){let board=abs(fract(q.x*2.85+.5)-.5);color*=.86+wood*.23+.15*vary;color*=mix(.67,1.,smoothstep(.007,.026+footprint*.25,board));}
 if(mat==2){color=vec3f(.165,.033,.020)*(.80+.27*vary+.075*wood);emission=-.24;}if(mat==3){let fiber=.94+.055*noise(floor(q*55.))*exp(-t*.06);let bars=abs(fract(q.y*1.94+.5)-.5);color=mix(vec3f(.72,.39,.185),vec3f(.89,.65,.36),vary)*fiber;emission=light*(.67+.12*smoothstep(.03,.20,bars));}
 if(mat==4){color=vec3f(.049,.067,.080)*(.87+.16*cos(q.x*23.)*exp(-footprint));emission=-.39;}if(mat==5){color=vec3f(.26,.17,.073);emission=-.32;}if(mat==6){let lp=q-prim.c.xyz;let ribs=pow(.5+.5*cos(atan2(lp.z,lp.x)*12.),12.);let folds=.88+.12*sin(lp.y*143.);color=mix(vec3f(.85,.31,.095),vec3f(1.,.64,.27),clamp(1.-abs(lp.y)*2.8,0.,1.))*mix(1.,folds*(1.-.40*ribs),exp(-t*.042));emission=1.38*(.62+light*.46)*(.98+.02*sin(sc.eye.w+vary*15.));}
 result.color=vec4f(color,emission);result.geo=vec4f(normal,t);return result;}
 jump=clamp(exact*.9,eps,.132);}
 t+=jump;if(t>end+.0001){break;}}
 }t=end+.002;}
 result.geo=vec4f(0.,0.,0.,-1.);result.color=vec4f(distant+sky(rd)*transmission,0.);return result;}`;
export const lighting=field+screen+`
@group(0) @binding(13) var geo:texture_2d<f32>;
@group(0) @binding(14) var albedo:texture_2d<f32>;
fn lamp(p:vec3f)->vec4f{let c=vec3i(floor(p/6.));var best=vec4f(0.,1.,0.,0.);for(var k=0;k<8;k++){let side=vec3i(sign(fract(p/6.)-.5));let q=c+vec3i(k&1,(k>>1)&1,k>>2)*side;if(!valid(q-sc.origins[0].xyz)){continue;}let w=nodes[address(q,0)].x;let id=w&63;if(id<6||id>35){continue;}let r=(w>>6)&31;let source=(vec3f(q)+.5)*6.+toWorld(r,vec3f(.72,.79,1.12));let v=source-p;let dst=length(v);let power=(.6+f32((w>>11)&255)/255.)/(.65+dst*dst);if(power>best.w){best=vec4f(v/max(dst,.01),power);}}return best;}
fn reflected(p:vec3f,rd:vec3f,rough:f32)->f32{var t=.10;for(var j=0;j<20;j++){let q=p+rd*t;if(levelAt(q,0)!=0){break;}let w=nodeAt(q,0).x;if(w==0){t+=edgeDist(q,rd,6.)+.006;continue;}let k=toLocal((w>>6)&31,(fract(q/6.)-.5)*6.);let id=w&63;let d=distBrick(id,k);if(d<.047){let m=prims[nearPrim(id,k)].m.x;return select(.025,.55+f32((w>>11)&255)/255.,m==3.||m==6.)*exp(-t*.047);}
 t+=min(max(.06,d-.06),edgeDist(q,rd,6.)+.006);if(t>20.){break;}}return cone(p+rd*.3,rd)*.25;}
fn distanceAt(p:vec3f)->f32{let l=levelAt(p,0);if(l!=0){return 1.;}let w=nodeAt(p,0).x;if(w==0){return .18;}return distBrick(w&63,toLocal((w>>6)&31,(fract(p/6.)-.5)*6.));}
fn soft(p:vec3f,d:vec3f)->f32{var occ=1.;var t=.15;for(var i=0;i<10;i++){let h=distanceAt(p+d*t);occ=min(occ,3.8*max(0.,h+.025)/t);t+=clamp(h,.15,1.8);if(t>7.||occ<.05){break;}}return .28+.72*occ;}
@fragment fn main(@builtin(position) frag:vec4f)->@location(0) vec4f{let px=min(vec2i(sc.screen.xy)-1,vec2i(frag.xy)*2+vec2i(vec2u(sc.tick.x&1,(sc.tick.x>>1)&1)));let s=textureLoad(geo,px,0);if(s.w<0.){return vec4f(1.,1.,1.,0.);}let rd=ray((vec2f(px)+.5)/sc.screen.xy);let n=normalize(s.xyz);let p=sc.eye.xyz+rd*s.w+n*.035;
 var flux=vec3f(.08,.14,-.07);for(var f=0u;f<6;f++){let v=vec3f(face(f));flux+=v*lightAt(p+v*5.,v,0).y;}
 let source=lamp(p);let light=normalize(flux+n*.12+source.xyz*source.w*12.);let vis=soft(p,light);let ao=clamp(.48+distanceAt(p+n*.37)*1.0,.38,1.);let diffuse=cone(p+n*.4,normalize(n+light*.38));let lambert=max(0.,dot(n,light));
 let coating=textureLoad(albedo,px,0).a;let rough=abs(coating);let refl=normalize(reflect(rd,n)+n*rough*.12);var gloss=0.;if(coating<0.&&rough<.5&&s.w<32.){gloss=reflected(p,refl,rough);}let spec=pow(max(0.,dot(reflect(-light,n),-rd)),mix(52.,9.,clamp(rough,0.,1.)));
 return vec4f((vec3f(.15,.168,.20)+vec3f(1.,.65,.39)*(diffuse*.42+(.055+lambert*(.10+5.0*source.w))*vis))*ao,.09*gloss+spec*vis*(.014+.30*source.w));}`;
export const resolve=common+screen+`
@group(0) @binding(13) var geo:texture_2d<f32>;@group(0) @binding(14) var albedo:texture_2d<f32>;@group(0) @binding(15) var low:texture_2d<f32>;@group(0) @binding(16) var history:texture_2d<f32>;@group(0) @binding(17) var pastGeo:texture_2d<f32>;
@fragment fn main(@builtin(position) px:vec4f)->@location(0) vec4f{let i=vec2i(px.xy);let s=textureLoad(geo,i,0);let a=textureLoad(albedo,i,0);var col=a.rgb;let uv=px.xy/sc.screen.xy;let xy=(uv*2.-1.)*vec2f(sc.screen.x/sc.screen.y,-1.)*sc.screen.z;let rd=normalize(sc.forward.xyz+sc.right.xyz*xy.x+sc.top.xyz*xy.y);
 if(s.w>0.){var lum=vec4f(0.);var sum=0.;let origin=vec2i(floor((px.xy-1.)*.5));for(var k=0;k<4;k++){let j=clamp(origin+vec2i(k&1,k>>1),vec2i(0),vec2i(textureDimensions(low))-1);let source=min(vec2i(sc.screen.xy)-1,j*2+vec2i(vec2u(sc.tick.x&1,(sc.tick.x>>1)&1)));let sampleG=textureLoad(geo,source,0);let d=vec2f(source)+.5-px.xy;
 let w=exp(-dot(d,d)*.38)*pow(max(0.,dot(s.xyz,sampleG.xyz)),8.)/(1.+abs(sampleG.w-s.w)*6.);lum+=w*textureLoad(low,j,0);sum+=w;}
 lum=select(vec4f(.32,.265,.22,.006),lum/max(sum,.0001),sum>.0001);col=a.rgb*(lum.rgb+max(0.,a.a)*1.45)+vec3f(1.,.74,.44)*lum.a;let mist=1.-exp(-s.w*.0039);col=mix(col,vec3f(.060,.052,.054),mist);}
 let delta=sc.eye.xyz-sc.prevEye.xyz+rd*select(3000.,s.w,s.w>0.);let z=dot(delta,sc.prevForward.xyz);let proj=vec2f(dot(delta,sc.prevRight.xyz)/(sc.screen.x/sc.screen.y),-dot(delta,sc.prevTop.xyz))/(max(z,.001)*sc.screen.z)*.5+.5;let j=clamp(vec2i(proj*sc.screen.xy),vec2i(0),vec2i(sc.screen.xy)-1);
 let prev=textureLoad(pastGeo,j,0);var moment=dot(col,vec3f(.2126,.7152,.0722));if(sc.tick.z!=0&&z>0.&&all(proj>=vec2f(0.))&&all(proj<vec2f(1.))&&((s.w<0.&&prev.w<0.)||(dot(prev.xyz,s.xyz)>.88&&abs(prev.w-length(delta))<max(.09,s.w*.008)))){
 let h=textureLoad(history,j,0);let variance=max(.003,h.a-pow(dot(h.rgb,vec3f(.2126,.7152,.0722)),2.));let radius=.055+.24*col+vec3f(1.6*sqrt(variance));col=mix(col,clamp(h.rgb,col-radius,col+radius),.78);moment=mix(moment*moment,h.a,.78);return vec4f(col,moment);}return vec4f(col,moment*moment);}`;
export const present=screen+`@group(0) @binding(16) var img:texture_2d<f32>;@group(0) @binding(9) var samp:sampler;
@fragment fn main(@builtin(position) p:vec4f)->@location(0) vec4f{let c=max(vec3f(0.),textureLoad(img,vec2i(p.xy),0).rgb);let tone=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);return vec4f(pow(clamp(tone,vec3f(0.),vec3f(1.)),vec3f(.4545)),1.);}`;
