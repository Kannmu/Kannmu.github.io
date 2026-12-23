const header = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
`;
const common = `
uniform vec3 eye,shift,sun,sky,sx,sy,L;
uniform float invRadius,water,clock;
uniform mat3 camera;
uniform vec2 lens;
uniform sampler2DShadow shadowMap;
uniform sampler2D waveMap,focusMap,noiseMap;
vec3 lightUV(vec3 p){
  return .5+.5*invRadius*vec3(dot(p,sx), dot(p,sy),-dot(p,L));
}
float sunlit(vec3 p,float bias) {
  vec3 a=lightUV(p);
  return texture(shadowMap,a-vec3(0.,0.,bias));
}
vec3 encode(vec3 v){return sqrt(max(v,vec3(0.)))*.25;}
vec3 decode(vec3 v){return v*v*16.;}
vec3 air(vec3 d) {
  float a=max(dot(d,L),0.);
  return sky*(1.12+.74*(1.-max(0.,d.y)))+sun*(.72*pow(a,18.)+4.*pow(a,520.));
}
float focus(vec3 p){
  vec2 uv=(p.xz+(water-p.y)*L.xz*.72)/5.;
  return texture(focusMap,uv).r*4.;
}
`;
export const shadowVertex = header+common+`
layout(location=0) in vec3 point;
void main(){gl_Position=vec4(lightUV(point)*2.-1.,1.);}
`;
export const shadowPixel=header+`void main(){}`;
export const screen = header+`
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}
`;

// Periodic wave band, in metres. Gravity/capillary dispersion and analytical
// derivatives keep both the caustic pass and the surface on the same clock.
export const wavePixel = header+`
in vec2 uv;
out vec4 frag;
uniform float clock;
void main(){
  vec2 slope=vec2(0.);
  float height=0.;
  for(int i=0;i<19;i++){
    float j=float(i), a=j*2.3999632+.4;
    vec2 k=round((3.+j*j*.098)*vec2(cos(a),sin(a)))*1.256637;
    float m=length(k);
    float amp=.013/(m*(1.+.026*j));
    float phase=dot(uv*5.,k)-clock*sqrt(m*(9.81+.000074*m*m))*.79+j*j;
    slope+=cos(phase)*k*amp;
    height+=sin(phase)*amp;
  }
  frag=vec4(.5+slope*4.4,.5+height*24.,1.);
}
`;
// Deposit the transmitted flux of a uniform grid of incident rays. Overlapping
// folded triangles contribute additively at the receiver.
export const focusVertex = header+`
layout(location=0) in vec2 point;
uniform sampler2D waveMap;
out vec2 original,landing;
void main(){
  original=point;
  vec2 slope=(textureLod(waveMap,point,0.).rg-.5)/4.4;
  landing=point-1.39*slope/5.;
  gl_Position=vec4(2.*landing-1.,0.,1.);
}
`;
export const focusPixel=header+`
in vec2 original,landing;
out vec4 frag;
void main(){
  float gain=abs(dFdx(original.x)*dFdy(original.y)-dFdx(original.y)*dFdy(original.x));
  float area=max(.00000001,abs(dFdx(landing.x)*dFdy(landing.y)-dFdx(landing.y)*dFdy(landing.x)));
  frag=vec4(vec3(.25*min(4.,gain/area)),1.);
}
`;

export const stoneVertex = header+common+`
layout(location=0) in vec3 point;
layout(location=1) in vec3 face;
layout(location=2) in vec2 texcoord;
layout(location=3) in vec2 baked;
layout(location=4) in float material;
out vec3 P,N;
out vec2 st,lm;
flat out int mat;
void main(){
  P=point; N=face; st=texcoord; lm=baked; mat=int(material+.5);
  vec3 pos=(point+shift-eye)*camera;
  gl_Position=vec4(pos.xy/lens,1.0006*pos.z-.070021,pos.z);
}
`;
export const stonePixel = header+common+`
in vec3 P,N;
in vec2 st,lm;
flat in int mat;
uniform bool mirror,probe;
uniform vec3 paint[11],bounds,centre;
uniform sampler2D atlas;
uniform samplerCube roomMap;
out vec4 frag;
float grit(vec2 p){return texture(noiseMap,p/256.).r-.5;}
float cloud(vec2 p){
  return grit(p)*.5+grit(p*2.12)*.28+grit(p*5.16)*.17+grit(p*12.3)*.1;
}
float tileID(vec2 p){
  vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z)-.5;
}
float shade(vec3 p,vec3 n){
  vec3 t=lightUV(p+n*.019);
  t.z-=.00032;
  float s=0.;
  float r=.00064;
  for(int i=0;i<12;i++){
    float a=float(i)*2.399963;
    vec2 disc=vec2(cos(a),sin(a))*sqrt(float(i)+.5)*r;
    s+=texture(shadowMap,t+vec3(disc,0.));
  }
  return s/12.;
}
vec3 reflected(vec3 p,vec3 d,float lod){
  vec3 limit=mix(-bounds,bounds,step(vec3(0.),d))+centre;
  vec3 dist=(limit-p)/(d+1e-6);
  float t=max(.05,min(dist.x,min(dist.y,dist.z)));
  return decode(textureLod(roomMap,p+d*t-centre,lod).rgb);
}
void main(){
  if(mirror && P.y+shift.y<water-.004)discard;
  vec3 v=normalize(eye-shift-P), n=normalize(N);
  if(dot(n,v)<0.)n=-n;
  float dist=length(eye-shift-P);
  vec3 bounce=texture(atlas,lm).rgb*1.7466;
  bounce*=bounce;
  vec3 base=paint[mat];
  bool metal=mat==4, lamp=mat==5||mat==8, cement=mat==2;
  float wet=1.-smoothstep(.0,.7,max(0.,P.y-water));
  float gloss=mix(.76,.94,wet);
  float seam=0.;
  vec3 micro=n;
  if(!probe && !lamp && !metal && mat<9){
    // Glazed ceramic: different kiln tint and normal for each tile, rounded
    // lips either side of a recessed mortar bed, with footprint filtering.
    float pitch=cement?1.2:mat==7?.102:mat==1?.132:mat==3?.075:.24;
    vec2 uv=st/pitch;
    vec2 fw=max(vec2(.0001),fwidth(uv));
    vec2 f=fract(uv)-.5;
    vec2 edge=.5-abs(f);
    float joint=cement?.0016:.00165/pitch;
    vec2 mask=1.-smoothstep(vec2(joint)-fw*.55,vec2(joint)+fw*.55,edge);
    vec2 resolved=1.-smoothstep(vec2(.12),vec2(.82),fw);
    mask=mix(vec2(joint*2.),mask,resolved);
    seam=max(mask.x,mask.y);
    vec2 cell=floor(uv);
    float variation=tileID(cell)*min(resolved.x,resolved.y);
    float dirty=cloud(st*1.8);
    float pores=grit(st*380.);
    float streak=cloud(st*vec2(20.,1.5));
    vec2 bevel=(1.-smoothstep(vec2(joint),vec2(.036)+fw,edge))*resolved*sign(f);
    vec2 bend=bevel*.21+f*.011;
    bend+=vec2(variation,tileID(cell+13.)*min(resolved.x,resolved.y))*.023;
    bend+=vec2(grit(st*23.),grit(st*18.+72.))*.022+pores*.012;
    vec3 dx=dFdx(P),dy=dFdy(P);
    vec2 tx=dFdx(st),ty=dFdy(st);
    float flip=sign(tx.x*ty.y-tx.y*ty.x);
    vec3 tangent=normalize((dx*ty.y-dy*tx.y)*flip);
    vec3 bitangent=normalize((dy*tx.x-dx*ty.x)*flip);
    micro=normalize(n+(tangent*bend.x+bitangent*bend.y)*(cement?.32:1.));
    float weather=1.-smoothstep(.0,.37,abs(P.y-water+.055+dirty*.09));
    float patina=cloud(st*7.41+dirty*.07);
    float fleck=smoothstep(.35,.47,grit(st*296.)+patina*.35);
    base*=1.+variation*(mat==1?.24:.094)+dirty*.107+pores*.06+streak*.044;
    base*=1.-fleck*(.065+.26*seam)+patina*.078;
    gloss*=1.-.085*patina-.21*fleck;
    base*=1.-weather*(.13+.2*streak);
    if(cement){
      base*=.95+dirty*.32+pores*.18+streak*.075;
      gloss=.18;
    }
    base=mix(base,base*(cement?.58:.46)+vec3(.034,.043,.036),seam);
    gloss*=1.-.89*seam;
  }
  // A cobalt course of contrasting mosaic below the overflow line.
  if(mat==0 && abs(n.y)<.2 && water>0. && P.y<.48)
    base*=mix(vec3(.12,.31,.38),vec3(1.),smoothstep(.0,.021,abs(P.y-.37)-.064));
  if(mat==1 && n.y>.93 && P.y<.01 && abs(P.x)<7.4){
    float lane=abs(fract(P.x/3.3+.5)-.5)*3.3;
    float mark=1.-smoothstep(.10,.10+max(.012,fwidth(P.x)),lane);
    base*=mix(vec3(1.),vec3(.10,.21,.26),mark);
  }
  vec3 color=base*bounce;
  float ndl=dot(n,L);
  float visibility=ndl>0.?shade(P,n):0.;
  // The return leg is always beyond the view of a roof opening. Reject
  // PCF samples that escape through the cut between two shadow atlases.
  vec2 aisle=abs(P.xz)-bounds.xz;
  visibility*=1.-smoothstep(.0,1.18,max(aisle.x,aisle.y));
  float caustic=focus(P)*.66+.34*focus(P.zyx*vec3(.69,1.,.69));
  float sub=smoothstep(0.,.18,water-P.y);
  float sunFlux=mix(1.,.45+.49*caustic,sub);
  color+=base*max(0.,dot(micro,L))*sun*visibility*sunFlux;
  color*=1.+(caustic-1.)*(sub*.21+.048*wet);
  if(mat>=9) color=base*(.16*sky+sun*max(0.,dot(micro,L))*visibility);
  if(lamp)color=mat==5?vec3(5.1,6.25,6.1):vec3(8.9,4.9,2.1);
  if(!probe && !lamp){
    vec3 R=reflect(-v,micro);
    float F=.042+.958*pow(1.-clamp(dot(v,micro),0.,1.),5.);
    float rough=metal?.13:.18+.54*(1.-gloss);
    vec3 env=reflected(P,R,rough*7.8);
    vec3 H=normalize(L+v);
    float nh=max(0.,dot(H,micro)),a=rough*rough;
    float D=a*a/pow(nh*nh*(a*a-1.)+1.,2.);
    vec3 spec=sun*visibility*min(16.,.25*D)*F;
    if(metal)color=env*.82+spec*.78;
    else color=mix(color,env,F*gloss*.79*(1.-.75*sub))+spec*gloss;
  }
  frag=vec4(encode(color),1.);
}
`;


export const skyPixel = header+common+`
in vec2 uv;
out vec4 frag;
uniform bool mirror;
void main(){
  vec3 d=normalize(camera*vec3((uv*2.-1.)*lens,1.));
  frag=vec4(encode(air(d)),mirror && d.y<.29 ? 0. : 1.);
}
`;
export const poolPixel = header+common+`
in vec2 uv;
out vec4 frag;
uniform vec2 wetLimit,pixel;
uniform vec3 rings[8];
uniform sampler2D film,depthMap,reflection;
float depth(vec2 a){
  return .0350105/(1.0003-texture(depthMap,a).r);
}
vec3 scenery(vec2 a){return decode(texture(film,a).rgb);}
vec2 project(vec3 a){
  vec3 b=a*camera;
  return .5+.5*b.xy/(lens*max(.0001,b.z));
}
vec3 ray(vec2 a){return camera*vec3((a*2.-1.)*lens,1.);}
vec3 surfaceNormal(vec2 p){
  vec2 slope=(texture(waveMap,p/5.).rg-.5)*.176;
  slope+=(texture(waveMap,p.yx/2.73).gr-.5)*.079;
  slope+=(texture(waveMap,p/10.1).rg-.5)*.091;
  for(int i=0;i<8;i++){
    vec2 r=p-rings[i].xy;
    float t=clock-rings[i].z;
    float dist=length(r), wave=dist-t*1.18;
    float packet=exp(-11.*wave*wave-1.12*t);
    slope+=.082*packet*sin(30.*wave)*r/(.06+dist);
  }
  return normalize(vec3(-slope.x,1.,-slope.y));
}
float ambient(vec3 p,vec3 n,float z,float seed){
  vec2 delta=.5/(lens*z);
  float occ=0.;
  for(int i=0;i<14;i++){
    float a=float(i)*2.4+seed;
    vec2 b=uv+delta*vec2(cos(a),sin(a))*(.027+.0035*float(i*i));
    vec3 diff=ray(b)*depth(b)-p;
    float d2=dot(diff,diff);
    occ+=max(dot(n,diff)*inversesqrt(d2+.0001)-.09,0.)/(1.+5.*d2);
  }
  return max(.35,1.-occ*.135);
}
void main(){
  float z=depth(uv);
  vec3 line=ray(uv),d=normalize(line), rel=line*z;
  vec3 p=eye+rel;
  float path=length(rel);
  vec3 n=normalize(cross(dFdx(rel),dFdy(rel)));
  if(dot(d,n)>0.)n=-n;
  float rand=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec3 color=scenery(uv);
  float ao=ambient(rel,n,z,rand*6.28);
  if(z<104.)color*=ao;
  float plane=(water-eye.y)/min(-.000001,d.y);
  vec3 q=eye+plane*d;
  if(water>0. && plane>0. && plane<path && all(lessThan(abs(q.xz),wetLimit+.003))){
    path=plane;
    vec3 normal=surfaceNormal(q.xz);
    float cosine=clamp(dot(-d,normal),0.,1.);
    float F=.02037+.97963*pow(1.-cosine,5.);
    vec3 T=refract(d,normal,1./1.333);
    float reach=water/-T.y;
    vec2 hit=uv;
    // Screen-space refraction. Stop on the first submerged step instead of
    // projecting the floor across that riser. Reject dry foreground samples.
    for(int i=1;i<=6;i++){
      float t=reach*float(i)/6.;
      vec3 test=q+t*T-eye;
      vec2 a=project(test);
      if(any(greaterThan(abs(a-.5),vec2(.499))))break;
      float z1=depth(a);
      float y1=eye.y+z1*ray(a).y;
      if(y1>water+.008)break;
      hit=a;
      if(z1<dot(test,camera[2])+.006){reach=t;break;}
    }
    float shore=clamp((water-p.y)*15.,0.,1.);
    float pass=min(path,reach);
    vec3 clear=exp(-pass*vec3(2.6,.53,.33));
    vec3 bed=mix(color,scenery(hit),shore);
    float bright=sunlit(q,.0003);
    vec3 mist=(sky*.114+sun*bright*.086)*vec3(.046,.65,.78);
    vec3 transmitted=bed*clear+mist*(1.-clear);
    vec3 R=reflect(d,normal);
    vec3 virtualRay=vec3(R.x,-max(R.y,-d.y*.24),R.z);
    vec2 refl=project(virtualRay);
    vec2 fall=smoothstep(vec2(.39),vec2(.5),abs(uv-.5));
    refl=mix(refl,uv,max(fall.x,fall.y));
    vec4 sampleR=texture(reflection,clamp(refl,.001,.999));
    vec2 safe=project(vec3(d.x,d.y*1.11,d.z));
    vec4 shoreR=texture(reflection,safe);
    vec3 reflected=decode(mix(shoreR.rgb,sampleR.rgb,smoothstep(.78,.999,sampleR.a)));
    reflected+=sun*bright*pow(max(0.,dot(R,L)),1600.)*6.;
    color=mix(transmitted,reflected,F);
    color*=mix(.72,1.,smoothstep(0.,.046,water-p.y));
  }
  float stop=min(path,42.);
  if(d.y>.001)stop=min(stop,max(0.,(wetLimit.y*1.5-eye.y)/d.y));
  float lit=0.;
  for(int i=0;i<13;i++){
    vec3 probe=eye+d*((float(i)+rand)*stop/13.);
    lit+=sunlit(probe,.00006);
  }
  vec3 haze=sky*.138+sun*(lit/13.)*(.053+.28*pow(max(0.,dot(d,L)),8.));
  color=mix(color,haze,1.-exp(-.010*stop));
  frag=vec4(encode(color),1.);
}
`;
export const printPixel = header+`
uniform sampler2D hdr;
uniform vec2 pixel;
uniform float exposure;
in vec2 uv;
out vec4 frag;
float luma(vec3 v){return dot(v,vec3(.299,.587,.114));}
vec3 read(vec2 p){return textureLod(hdr,p,0.).rgb;}
vec3 filmic(vec3 x){
  // Keep chroma in the shoulder, and lift the toe just above black.
  x=max(vec3(0.),x-.002);
  return (x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);
}
void main(){
  vec3 base=read(uv);
  float a=luma(read(uv+vec2(-.65,-.65)*pixel)), b=luma(read(uv+vec2(.65,-.65)*pixel));
  float c=luma(read(uv+vec2(-.65,.65)*pixel)), d=luma(read(uv+vec2(.65,.65)*pixel));
  vec2 dir=vec2(c+d-a-b,a+c-b-d);
  float edge=length(dir);
  dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+.005+.04*(a+b+c+d)),vec2(-4.),vec2(4.))*pixel;
  vec3 sub=.5*(read(uv-dir*.26)+read(uv+dir*.26));
  base=mix(base,sub,smoothstep(.023,.11,edge)*.75);
  vec3 glow=vec3(0.);
  for(int i=0;i<5;i++){
    float lod=2.+float(i);
    vec3 g=textureLod(hdr,uv,lod).rgb;
    glow+=g*g*max(.0,luma(g)-.083)*.088;
  }
  float vignette=1.-.51*dot(uv-.5,uv-.5);
  vec3 radiance=16.*(base*base+glow)*vignette*exposure;
  vec3 rgb=filmic(radiance);
  rgb=mix(rgb,vec3(luma(rgb)),.066);
  rgb=pow(max(rgb,vec3(0.)),vec3(.454545));
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  frag=vec4(.012+rgb*.984+grain*.016,1.);
}
`;
