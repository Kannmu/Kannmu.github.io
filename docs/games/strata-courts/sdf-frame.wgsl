@group(0) @binding(10) var<storage,read> blue:array<u32>;
@group(0) @binding(12) var sceneOut:texture_storage_2d<rgba16float,write>;
@group(0) @binding(13) var scene:texture_2d<f32>;
@group(0) @binding(14) var lightTermsOut:texture_storage_2d<rgba16float,write>;
@group(0) @binding(15) var lightTerms:texture_2d<f32>;
@group(0) @binding(16) var aoOut:texture_storage_2d<rgba16float,write>;
@group(0) @binding(17) var aoField:texture_2d<f32>;
@group(0) @binding(18) var screen:texture_storage_2d<rgba8unorm,write>;
@group(0) @binding(19) var<storage,read_write> exposure:array<f32>;

fn signNotZero(v:vec2f)->vec2f{return select(vec2f(-1.),vec2f(1.),v>=vec2f(0.));}
fn oct(n:vec3f)->vec2f{let p=n.xy/(abs(n.x)+abs(n.y)+abs(n.z));return select((1.-abs(p.yx))*signNotZero(p),p,n.z>=0.);}
fn unOct(p:vec2f)->vec3f{let n=vec3f(p,1.-abs(p.x)-abs(p.y));return normalize(vec3f(n.xy-signNotZero(n.xy)*max(0.,-n.z),n.z));}
fn waterNormal(pos:vec3f)->vec3f{var slope=vec2f(0);for(var i=0u;i<4u;i++){let r=cam.ripple[i];let age=cam.front.w-r.w;if(age<0.||age>=3.5||abs(pos.y-r.y)>.10){continue;}let d=pos.xz-r.xz;let len=length(d);let wave=len-age*1.1;slope+=d/max(.01,len)*(.10*cos(18.*wave)*exp(-9.*wave*wave-1.6*age));}return normalize(vec3f(slope.x,1,slope.y));}
fn waterReflectance(rd:vec3f,n:vec3f)->f32{return .035+.965*pow(1.-clamp(dot(-rd,n),0.,1.),5.);}
fn reflected(ro:vec3f,rd:vec3f)->f32{let h=trace(ro,rd,28.,true);if(h.word==0u){return sky(rd);}if(shapes[h.op].c.w==8.){return 2.2;}return .62*indirect(ro+rd*h.t,normal(h,rd));}
fn haze(t:f32)->f32{let d=max(t-8.,0.);return 1.-exp(-.00019*d*d);}
struct Sample {terms:vec2f,n:vec3f,d:f32,kind:f32}
fn sampleView(uv:vec2f)->Sample{
  let rd=ray(uv);let h=trace(cam.eye.xyz,rd,cam.eye.w,false);
  if(h.word==0u){return Sample(vec2f(sky(rd),0.),-rd,-h.t,-1.);}
  let p=cam.eye.xyz+rd*h.t;let n=normal(h,rd);let kind=shapes[h.op].c.w;
  if(kind==8.){return Sample(vec2f(mix(2.2,.028,haze(h.t)),0.),n,h.t,kind);}
  var terms=diffuse(p,n,rd);
  if(kind==7.){
    let wn=waterNormal(p);let fres=waterReflectance(rd,wn);
    terms=terms*.65*(1.-fres)+vec2f(reflected(p+wn*.004,reflect(rd,wn))*fres,0.);
  }
  let fog=haze(h.t);return Sample(terms*(1.-fog)+vec2f(.028*fog,0.),n,h.t,kind);
}
fn writeSurface(p:vec2u,s:Sample){
  let depth=unpack2x16float(pack2x16float(vec2f(s.d,0.))).x;
  textureStore(sceneOut,p,vec4f(s.terms.x+s.terms.y,depth,oct(s.n)));
  // The residual keeps the reconstructed world origin outside the hit surface at distance.
  textureStore(lightTermsOut,p,vec4f(s.terms,s.d-depth,s.kind));
}
@compute @workgroup_size(8,8) fn primary(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}
  writeSurface(id.xy,sampleView((vec2f(id.xy)+.5)/vec2f(cam.size.xy)));
}
fn aoStep()->i32{return select(1,2,cam.options.y>0.);}
fn aoPixel(p:vec2i)->vec2i{return min(p*aoStep()+vec2i(aoStep()/2),vec2i(cam.size.xy)-1);}
fn pixel(p:vec2i)->vec4f{return textureLoad(scene,clamp(p,vec2i(0),vec2i(cam.size.xy)-1),0);}
@compute @workgroup_size(8,8) fn occlusion(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=textureDimensions(aoOut))){return;}
  let pixelId=aoPixel(vec2i(id.xy));let s=pixel(pixelId);let terms=textureLoad(lightTerms,pixelId,0);
  var occ=0.;var bounce=0.;
  if(s.y>=0.&&terms.w!=8.){
    let rd=ray((vec2f(pixelId)+.5)/vec2f(cam.size.xy));let p=cam.eye.xyz+rd*(s.y+terms.z);let n=unOct(s.zw);
    let side=normalize(cross(n,select(vec3f(0.,1.,0.),vec3f(1.,0.,0.),abs(n.y)>.9)));let up=cross(n,side);
    let b=(id.x&15u)+16u*(id.y&15u);let rank=(blue[b/4u]>>(8u*(b%4u)))&255u;
    let angle=(f32(rank)+.5)*.024543693;
    for(var j=0u;j<4u;j++){
      let r=sqrt((f32(j)+.5)*.25);let a=angle+f32(j)*2.399963;
      let d=side*(r*cos(a))+up*(r*sin(a))+n*sqrt(1.-r*r);let origin=p+n*.006;
      let h=trace(origin,d,2.8,true);if(h.word==0u||h.t<=.00012){continue;}
      let w=1.-smoothstep(.07,2.8,h.t);occ+=w*.25;
      let hp=origin+d*h.t;let hn=normal(h,d);let g=vec3i(floor((hp+hn*.01)*.25));
      let l=select(directional(g,hn),2.2,shapes[h.op].c.w==8.);
      bounce+=l*w*max(dot(hn,-d),0.)*.025;
    }
  }
  textureStore(aoOut,id.xy,vec4f(1.-occ,bounce,0.,0.));
}
var<workgroup> logL:array<f32,256>;
@compute @workgroup_size(16,16) fn meter(@builtin(local_invocation_id) id:vec3u,@builtin(local_invocation_index) i:u32){
  let p=vec2i((id.xy*2u+1u)*cam.size.xy/32u);
  logL[i]=log(max(.0001,pixel(p).x));workgroupBarrier();
  for(var stride=128u;stride>0u;stride/=2u){if(i<stride){logL[i]+=logL[i+stride];}workgroupBarrier();}
  if(i==0u){exposure[0]=clamp(.13/exp(logL[0]/256.),.65,1.45);}
}
fn filteredAO(p:vec2i,c:vec4f,n:vec3f)->vec2f{
  if(c.y<0.){return vec2f(1.,0.);}
  let center=p/aoStep();let limit=vec2i(textureDimensions(aoField))-1;
  let kernel=array<f32,5>(1.,4.,6.,4.,1.);
  var sum=vec2f(0.);var weight=0.;
  for(var y=0;y<5;y++){
    for(var x=0;x<5;x++){
      let q=clamp(center+vec2i(x-2,y-2),vec2i(0),limit);let s=pixel(aoPixel(q));
      if(s.y<0.){continue;}
      let align=max(0.,dot(n,unOct(s.zw)));let delta=abs(c.y-s.y)/(.025+.035*c.y);
      let w=kernel[x]*kernel[y]*pow(align,16.)*exp(-delta*delta);
      if(w<.0001){continue;}
      sum+=w*textureLoad(aoField,q,0).xy;weight+=w;
    }
  }
  if(weight<.0001){return vec2f(1.,0.);}return sum/weight;
}
fn discontinuity(c:vec4f,s:vec4f,n:vec3f)->bool{
  if(c.y<0.&&s.y<0.){return false;}
  return (c.y<0.)!=(s.y<0.)||abs(c.y-s.y)>.035+abs(c.y)*.045||dot(n,unOct(s.zw))<.88;
}
fn extraSamples(p:vec2i,c:vec4f,n:vec3f)->bool{
  return discontinuity(c,pixel(p+vec2i(0,-1)),n)||discontinuity(c,pixel(p+vec2i(0,1)),n)||
         discontinuity(c,pixel(p+vec2i(-1,0)),n)||discontinuity(c,pixel(p+vec2i(1,0)),n);
}
fn tone(l:f32)->f32{
  let x=max(l*exposure[0],0.);let a=clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);
  return select(1.055*pow(a,1./2.4)-.055,12.92*a,a<=.0031308);
}
@compute @workgroup_size(8,8) fn present(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}
  let p=vec2i(id.xy);let c=pixel(p);let terms=textureLoad(lightTerms,p,0);let n=unOct(c.zw);
  var ao=vec2f(1.,0.);if(terms.w!=8.){ao=filteredAO(p,c,n);}
  var lum=terms.x+terms.y*ao.x+ao.y;
  if(extraSamples(p,c,n)){
    let center=vec2f(p)+.5;let size=vec2f(cam.size.xy);
    let offset=vec2f(.30,select(-.27,.27,((id.x^id.y)&1u)==0u));
    for(var i=0u;i<2u;i++){
      let s=sampleView((center+select(-offset,offset,i==0u))/size);
      let same=s.kind==terms.w&&s.d>=0.&&abs(s.d-c.y)<.035+c.y*.045&&dot(s.n,n)>.88;
      lum+=s.terms.x+s.terms.y*select(1.,ao.x,same)+select(0.,ao.y,same);
    }
    lum/=3.;
  }
  textureStore(screen,p,vec4f(vec3f(tone(lum)),1.));
}

fn idColor(id:u32)->vec3f{
  var bits=id*0x9e3779b1u+0x85ebca6bu;bits=(bits^(bits>>16u))*0x7feb352du;bits^=bits>>15u;
  return .23+.71*vec3f(vec3u(bits,bits>>8u,bits>>16u)&vec3u(255u))/255.;
}
fn inspectColor(h:Hit,rd:vec3f)->vec3f{
  if(h.word==0u){return vec3f(.095);}
  let mode=u32(cam.options.x);
  if(mode==5u){
    let g=vec3u(modulo(h.cell+cam.ring.xyz*8,4718592));
    return idColor((g.x*73856093u)^(g.y*19349663u)^(g.z*83492791u)^(h.word&1023u));
  }
  if(mode==6u){return idColor(h.op+1u);}
  if(mode==7u){
    let d=clamp(log2(1.+h.t)/7.,0.,1.);
    let near=mix(vec3f(.13,.34,.95),vec3f(.20,.94,.79),min(1.,d*2.));
    return mix(near,vec3f(1.,.30,.10),max(0.,d*2.-1.));
  }
  let n=normal(h,rd);
  if(mode==2u){return .5+.5*n;}
  if(mode==4u){
    let probe=dot(reflect(rd,n),normalize(vec3f(.30,1.,.17)));
    return vec3f(mix(.065,.94,smoothstep(-.23,.23,sin(47.124*probe))));
  }
  let key=normalize(vec3f(.38,.83,-.41));
  var gray=.53+.30*dot(n,key)+.10*max(0.,dot(n,-rd));
  if(mode==3u){
    let p=fma(rd,vec3f(h.t),cam.eye.xyz);
    let gap=abs(p-4.*round(p*.25));
    let transverse=select(vec3f(INF),gap,abs(n)<vec3f(.98));
    let width=clamp(h.t*cam.up.w/f32(cam.size.y),.005,.07);
    let line=1.-smoothstep(width*.4,width*1.4,min(transverse.x,min(transverse.y,transverse.z)));
    gray*=1.-.62*line;
  }
  return vec3f(gray);
}
@compute @workgroup_size(8,8) fn inspect(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}
  let rd=ray((vec2f(id.xy)+.5)/vec2f(cam.size.xy));
  let h=trace(cam.eye.xyz,rd,cam.eye.w,false);
  textureStore(screen,id.xy,vec4f(inspectColor(h,rd),1.));
}

fn rgb(hex:u32)->vec3f{return vec3f((vec3u(hex)>>vec3u(16u,8u,0u))&vec3u(255u))/255.;}
fn band(t:f32)->vec3f{
  let x=2.*clamp(t,0.,1.);
  return mix(mix(rgb(0x232444u),rgb(0x16c7aeu),min(x,1.)),rgb(0xffd75eu),max(x-1.,0.));
}
const FAMILY=array<u32,20>(0xaab3c2u,0xf6ae4bu,0xf6ae4bu,0x3fcddbu,0xf87399u,
  0x8a90f5u,0x51cea1u,0xaab3c2u,0xaab3c2u,0xaab3c2u,0xf3e06cu,0xc57bedu,
  0x3fcddbu,0x7dbaeau,0xf87399u,0xc9eb82u,0xf07c56u,0xf07c56u,0x78af58u,0xdb91acu);
const TURN_COLORS=array<u32,4>(0xb9c9d9u,0x3fcddbu,0xf6ae4bu,0xc57bedu);
const CORNER_COLORS=array<u32,4>(0xf87399u,0xf6ae4bu,0x3fcddbu,0xc57bedu);
const TRIM_COLORS=array<u32,4>(0x2a572fu,0x51a551u,0x93db70u,0xd9f6a2u);
const WELD_COLORS=array<u32,6>(0x30343bu,0x858fa0u,0x658cffu,0x22dfb1u,0xf6ae4bu,0xf05abbu);
fn weldColor(h:Hit,s:Shape)->vec3f{
  let p=h.q+s.c.xyz;let edge=min(p,4.-p)<vec3f(.0008);let clip=clipAxes(s,h.q,edge);
  let reverse=(4u-((h.word>>8u)&3u))<<8u;let u=turn(p,reverse);
  var state=0u;
  for(var i=0u;i<3u;i++){if(clip[i]){state=max(state,clipJoin(h,p,u,reverse,s.c.w==7.,i,edge[i]));}}
  return rgb(WELD_COLORS[state]);
}
fn coverageColor(hit:bool)->vec3f{
  if((traceFlags&1u)!=0u){return rgb(select(0xf05abbu,0xf6ae4bu,hit));}
  if(hit){return rgb(0x16c7aeu);}
  return rgb(select(0x181818u,0x4565bfu,(traceFlags&2u)!=0u));
}
fn residual(h:Hit,s:Shape)->f32{return density(dressed(s,h.word),h.q,vec3<bool>(false));}
fn detailColor(h:Hit,rd:vec3f,mode:u32)->vec3f{
  if(mode==14u){return coverageColor(h.word!=0u);}
  if(mode==20u){let steps=f32(traceSteps);return band(.5*min(steps/16.,1.)+.5*max(steps-16.,0.)/80.);}
  if(h.word==0u){return rgb(0x181818u);}
  let s=shapes[h.op];let k=u32(s.c.w);let p=fma(rd,vec3f(h.t),cam.eye.xyz);
  switch mode {
    case 8u:{return rgb(FAMILY[k]);}
    case 9u:{return rgb(TURN_COLORS[(h.word>>8u)&3u]);}
    case 10u:{
      if(k==12u){let corner=u32(s.c.x==4.)+2u*u32(s.c.z==4.);let bit=(h.word>>(10u+corner))&1u;
        return rgb(CORNER_COLORS[corner])*select(.32,1.,bit!=0u);}
      if((k==1u||k==2u)&&s.h.w<0.){return rgb(TRIM_COLORS[h.word>>14u]);}
      return rgb(0x30343bu);
    }
    case 11u:{let gap=abs(p-32.*round(p/32.));return band(1.-.5*min(gap.x,min(gap.y,gap.z)));}
    case 12u:{return weldColor(h,s);}
    case 13u:{
      if(h.t<=.00012){return rgb(0xf05abbu);}
      let d=residual(h,s);
      if(traceEntry<=.00012&&d<-.001){return rgb(0xf6ae4bu);}
      if(d<-.001){return rgb(0xc57bedu);}
      if(d>.001){return rgb(0xf35b54u);}
      return rgb(select(0x30343bu,0x3fcddbu,traceEntry<=.00012));
    }
    case 21u:{if(k!=7u){return rgb(0x30343bu);}return band(waterReflectance(rd,waterNormal(p)));}
    default:{
      if(k==8u){return band(0.);} // Emission is neither direct nor probe light.
      let n=normal(h,rd);
      if(mode==15u){return band(directLight(p,n,rd)/1.5);}
      return band(indirectLight(p,n)/.5);
    }
  }
}
@compute @workgroup_size(8,8) fn inspectDetail(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}
  let rd=ray((vec2f(id.xy)+.5)/vec2f(cam.size.xy));
  let h=trace(cam.eye.xyz,rd,cam.eye.w,false);
  textureStore(screen,id.xy,vec4f(detailColor(h,rd,u32(cam.options.x)),1.));
}
// Match the gameplay G-buffer without evaluating light that these views never read.
@compute @workgroup_size(8,8) fn inspectSurface(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}
  let rd=ray((vec2f(id.xy)+.5)/vec2f(cam.size.xy));
  let h=trace(cam.eye.xyz,rd,cam.eye.w,false);
  if(h.word==0u){writeSurface(id.xy,Sample(vec2f(0.),-rd,-h.t,-1.));return;}
  writeSurface(id.xy,Sample(vec2f(0.),normal(h,rd),h.t,shapes[h.op].c.w));
}
@compute @workgroup_size(8,8) fn inspectScreen(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}
  let p=vec2i(id.xy);let c=pixel(p);let n=unOct(c.zw);let mode=u32(cam.options.x);
  var color=rgb(0x181818u);
  if(mode==18u){color=rgb(select(0x30343bu,0xf6ae4bu,extraSamples(p,c,n)));}
  else if(c.y>=0.){
    var ao=vec2f(1.,0.);
    if(textureLoad(lightTerms,p,0).w!=8.){ao=filteredAO(p,c,n);}
    color=band(select(1.-ao.x,ao.y/.08,mode==19u));
  }
  textureStore(screen,p,vec4f(color,1.));
}

// One exact optical-center ray, with camera-local f32 data and integer ownership.
@group(0) @binding(20) var<storage,read_write> center:array<vec4u,5>;
@compute @workgroup_size(1) fn centerProbe(){
  let rd=ray(vec2f(.5));let h=trace(cam.eye.xyz,rd,cam.eye.w,false);
  var kind=0u;var n=vec3f(0.);var d=0.;
  if(h.word!=0u){let s=shapes[h.op];kind=u32(s.c.w);n=normal(h,rd);d=residual(h,s);}
  center[0]=vec4u(h.word,h.op,kind,traceFlags);
  center[1]=vec4u(bitcast<vec3u>(h.cell),traceSteps);
  center[2]=bitcast<vec4u>(vec4f(fma(rd,vec3f(h.t),cam.eye.xyz),h.t));
  center[3]=bitcast<vec4u>(vec4f(n,d));
  center[4]=bitcast<vec4u>(vec4f(traceEntry,cam.eye.w,0.,0.));
}
