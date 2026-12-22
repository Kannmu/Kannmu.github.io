// Irradiance is linear throughout the two views. The display transform happens
// only after refraction, contact occlusion, specular transport and lens scatter.
export const masonryVertex = `
attribute vec3 indirect;
attribute vec3 surface;
varying vec3 P, N, E, M, Q;
uniform mat4 lightSpace;
void main(){
  P=(modelMatrix*vec4(position,1.)).xyz;
  N=normal; E=indirect; M=surface;
  Q=(lightSpace*vec4(position,1.)).xyz*.5+.5;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;

export const masonryFragment = `
varying vec3 P,N,E,M,Q;
uniform highp sampler2DShadow sunDepth;
uniform sampler2D waves;
uniform vec3 sunlight, sunDir, haze;
uniform float time, heat, mirrored, wet, pixel;
uniform vec2 origin, drift;
uniform vec3 doors[4];
float hash(vec2 p) {
  vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));
  h+=dot(h,h.yzx+19.19);
  return fract((h.x+h.y)*h.z);
}
float visibility(float cosine){
  if(cosine<.001) return 0.;
  float z=Q.z-.00026-.00047*(1.-cosine);
  vec2 d=vec2(pixel,0.);
  return .25*(texture(sunDepth,vec3(Q.xy+d.xy,z))+texture(sunDepth,vec3(Q.xy-d.xy,z))+
              texture(sunDepth,vec3(Q.xy+d.yx,z))+texture(sunDepth,vec3(Q.xy-d.yx,z)));
}
void main(){
  // Cover the half-resolution reflection filter footprint at the waterline
  // with the same vertical face, never with the sky behind the clipped wall.
  if(mirrored>0. && P.y < (abs(N.y)<.01 ? -.085 : -.002)) discard;
  // A skylight looks out into air, not the next hall's interior.
  vec2 approach=abs(cameraPosition.xz-origin)-15.;
  vec2 reach=approach/max(abs(P.xz-cameraPosition.xz),vec2(.0001));
  float entry=max(reach.x,reach.y);
  if(entry>0.){
    vec3 at=mix(cameraPosition,P,entry);
    vec2 side=at.xz-origin;
    bool lateral=reach.x>reach.y;
    int k=lateral?(side.x>0.?1:3):(side.y>0.?2:0);
    vec3 door=doors[k];
    float along=lateral?sign(side.x)*side.y:-sign(side.y)*side.x;
    if(at.y>door.z+.003 || abs(along-door.x)>door.y+.003) discard;
  }
  float id=floor(M.x+.5);
  bool horizontal=abs(N.y)>.99;
  // The camera is periodically rebased. Anchor glaze to the masonry,
  // and the unbroken caustic field to the same water as the footfalls.
  vec2 local=P.xz-origin;
  vec2 coord=horizontal ? local : vec2(dot(local,vec2(N.z,-N.x)),P.y);
  if(any(notEqual(M.yz,vec2(0.)))) coord=vec2(M.y,abs(N.y)<.001?P.y:M.z);
  bool cement=id>6.5 || abs(id-2.)<.5;
  bool deep=abs(id-3.)<.5;
  bool tileFloor=abs(id-1.)<.5;
  bool wall=id<.5;
  float size=cement ? 1.8 : deep ? .075 : tileFloor ? .15 : wall ? .2 : .24;
  vec2 st=coord/size;
  vec2 fp=max(fwidth(st),vec2(.0001));
  float lod=1.-smoothstep(.24,1.05,max(fp.x,fp.y));
  vec2 f=fract(st)-.5;
  vec2 bevel=.5-abs(f);
  vec2 foot=smoothstep(vec2(.009)-.51*fp,vec2(.009)+.51*fp,bevel);
  float grout=mix(.965,foot.x*foot.y,lod);
  vec2 cell=floor(st);
  float tint=hash(cell)-.5;
  float grain=texture2D(waves,coord*.094).a-.5;
  float salt=texture2D(waves,coord*1.6).a-.5;
  float film=texture2D(waves,coord*vec2(.44,.043)).a-.5;
  float level=wet*(1.-smoothstep(-.01,.13,P.y+film*.09));
  vec3 clay=mix(vec3(.697,.767,.734),vec3(.86,.758,.59),heat);
  if(tileFloor && P.y<0.) clay=vec3(.345,.72,.724);
  if(deep) clay=vec3(.038,.245,.27);
  if(cement) clay=mix(vec3(.65,.685,.653),vec3(.793,.666,.54),heat);
  // Vitreous tide marks and the narrow two-colour depth courses. These
  // follow the actual cut of the tiles, including around cylindrical piers.
  if(wall && !horizontal){
    if(cell.y==-1.) clay=vec3(.035,.23,.263);
    if(cell.y==0.) clay=mix(clay,vec3(.12,.385,.405),.52);
  }
  clay*=1.+tint*(deep?.38:.092)*lod+grain*(cement?.18:.088)+salt*.08+film*(level*.3+.052);
  clay=mix(clay,clay*vec3(.39,.81,.78),level*.62);
  clay*=mix(cement?.8:.47,1.,grout);
  vec3 V=cameraPosition-P;
  float dist=length(V); V/=dist;
  vec2 lip=sign(f)*(1.-smoothstep(vec2(.007),vec2(.032)+fp*.5,bevel));
  vec2 slope=(lip*.115+vec2(tint,hash(cell+12.)-.5)*.024+f*.014)*lod;
  vec3 B=horizontal?vec3(1.,0.,0.):vec3(N.z,0.,-N.x);
  vec3 C=horizontal?vec3(0.,0.,1.):vec3(0.,1.,0.);
  vec3 n=normalize(N+(cement?.04:1.)*(B*slope.x+C*slope.y));
  float ndl=max(0.,dot(N,sunDir));
  float direct=visibility(ndl);
  vec3 R=reflect(-V,n);
  vec3 light=E+sunlight*direct*max(0.,dot(n,sunDir));
  float fres=pow(1.-clamp(dot(n,V),0.,1.),4.);
  // Animated light concentration from a pair of refracted wave fields.
  if(wet>0. && P.y<1.7){
    vec2 p=(P.xz+drift-P.y*vec2(-.67,.42))*.17;
    float a=texture2D(waves,p+time*vec2(.014,.012)).b;
    float b=texture2D(waves,p.yx*1.25+time*vec2(-.012,.008)).b;
    float focus=(a*b*4.6+(a+b)*.42-.41);
    light*=1.+vec3(.48,.82,.79)*focus*(.38+.56*direct)*(1.-smoothstep(-.17,1.65,P.y));
  }
  vec3 col=light*clay;
  float shine=(cement?.02:grout)*(1.-level*.2);
  col+=shine*(.025+.6*fres)*light*(.5+max(0.,R.y));
  col+=sunlight*direct*shine*(1.5*pow(max(0.,dot(R,sunDir)),180.)+.11*pow(max(0.,dot(R,sunDir)),18.));
  if(abs(id-4.)<.5){
    vec3 env=mix(vec3(.014,.17,.19),vec3(.64,.82,.83),smoothstep(-.5,.12,R.y));
    col=env*(.17+1.3*pow(abs(R.y),3.))+.25*fres+vec3(4.)*smoothstep(.7,.76,R.y);
    col+=sunlight*direct*6.*pow(max(0.,dot(R,sunDir)),100.);
  }
  if(abs(id-5.)<.5) col=E;
  float fog=1.-exp(-.000153*dist*dist);
  col=mix(col,haze,mix(fog,1.,smoothstep(26.,51.,dist)));
  gl_FragColor=vec4(col,1.);
}`;

export const planeVertex=`
varying vec2 tex;
void main(){tex=uv; gl_Position=vec4(position.xy,0.,1.);}`;

export const poolFragment=`
varying vec2 tex;
uniform sampler2D sceneTex, depths, mirrorTex, waves;
uniform vec2 stepUV, tangent, drift;
uniform vec3 eye, haze;
uniform mat3 basis;
uniform vec4 wakes[8];
uniform float time;
const float near=.045, far=84.;
float depth(vec2 p){return near*far/(far+(near-far)*texture2D(depths,p).r);}
vec3 ray(vec2 p){return vec3((p*2.-1.)*tangent,-1.);}
float contact(vec3 pos){
  float z=-pos.z;
  vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
  float angle=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))))*6.283;
  vec2 d=vec2(cos(angle),sin(angle));
  float total=0.;
  for(int i=0;i<10;i++){
    d=mat2(-.737,.676,-.676,-.737)*d;
    float s=(float(i)+1.)*.1;
    vec2 uv=tex+d*(stepUV*1.5+s*s*.22/(z*tangent));
    vec3 delta=ray(uv)*depth(uv)-pos;
    float r2=dot(delta,delta);
    total+=max(0.,dot(n,delta)-.003-z*.00028)*inversesqrt(r2+.0001)*max(0.,1.-r2*2.2);
  }
  return clamp(1.-total*.22,.4,1.);
}
vec2 wavesAt(vec2 p) {
  vec2 v=texture2D(waves,p*.132+time*vec2(-.008,.015)).rg-.5;
  v+=texture2D(waves,p.yx*.19+time*vec2(.019,.004)).gr-.5;
  v+=.29*(texture2D(waves,p*.52-time*.03).rg-.5);
  v*=.038;
  for(int i=0;i<8;i++){
    vec4 w=wakes[i];
    vec2 off=p-w.xy;
    float r=length(off), t=time-w.z, x=r-t*1.5;
    float envelope=max(0.,1.-abs(x)*2.2)*max(0.,1.-t*.4);
    v+=w.w*off/(r+.015)*sin(x*24.)*envelope*envelope/(1.+r*r);
  }
  return v;
}
void main(){
  vec3 local=ray(tex);
  vec3 line=basis*local;
  float z=depth(tex);
  float ao=mix(contact(local*z),1.,smoothstep(16.,33.,z));
  vec3 col=texture2D(sceneTex,tex).rgb*ao;
  float h=eye.y+line.y*z;
  if(h<0. && z<far-.1){
    float waterZ=eye.y/-line.y;
    vec3 p=eye+waterZ*line;
    vec2 slope=wavesAt(p.xz+drift);
    vec3 n=normalize(vec3(slope.x,1.,slope.y));
    vec3 wi=normalize(line);
    float v=clamp(dot(-wi,n),0.,1.);
    float fres=.022+.978*pow(1.-v,4.45);
    vec2 motion=vec2(dot(n,basis[0]),dot(vec3(slope.x,0.,slope.y),basis[2]));
    vec2 shift=motion*vec2(.68,1.24)/tangent;
    vec2 through=tex+shift*.38*min(1.,-h*4.);
    float other=depth(through);
    if(eye.y+(basis*ray(through)).y*other<0. && other<far-.1){
      col=texture2D(sceneTex,through).rgb*ao;
    }
    float path=min(7.,(z-waterZ)*length(line));
    vec3 pass=exp(-vec3(1.34,.316,.252)*path);
    vec3 pool=vec3(.009,.26,.293)*(.018+min(1.3,dot(col,vec3(.27,.54,.19))*1.28));
    col=mix(pool,col,pass);
    vec2 reflected=vec2(tex.x,1.-tex.y)+shift*min(1.,-h*3.5);
    vec3 reflection=texture2D(mirrorTex,reflected).rgb;
    col=mix(col,reflection,fres);
    col+=vec3(.065,.092,.09)*haze*(1.-v);
    col=mix(col,haze,smoothstep(33.,47.,length(p-eye)));
  }
  gl_FragColor=vec4(col,1.);
}`;

// Average a five-pixel footprint before scattering. A narrow luminous
// strip must not wink in and out between taps as the camera moves.
export const gatherFragment=`
varying vec2 tex;
uniform sampler2D source;
uniform vec2 stepUV;
void main(){
  vec3 color=vec3(0.);
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){
    color+=texture2D(source,tex+vec2(float(x),float(y))*1.66667*stepUV).rgb;
  }
  gl_FragColor=vec4(color/9.,1.);
}`;

export const scatterFragment=`
varying vec2 tex;
uniform sampler2D source;
uniform vec2 delta;
void main(){
  vec3 color=texture2D(source,tex).rgb*.22703;
  for(int i=-1;i<=1;i+=2){
    vec2 axis=delta*float(i);
    color+=texture2D(source,tex+axis*1.3846).rgb*.316216;
    color+=texture2D(source,tex+axis*3.2308).rgb*.07027;
  }
  gl_FragColor=vec4(color,1.);
}`;
export const filmFragment=`
varying vec2 tex;
uniform sampler2D image, veil;
uniform float exposure, fade;
void main(){
  vec3 col=texture2D(image,tex).rgb;
  vec3 bloom=texture2D(veil,tex).rgb;
  col+=.069*bloom+.11*max(bloom-1.,0.);
  vec2 off=tex-.5;
  col*=exposure*(1.-.73*dot(off,off));
  col=max(vec3(0.),col-.009);
  col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);
  col=pow(clamp(col,0.,1.),vec3(.4545));
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))))-.5;
  col=col*vec3(.975,.987,.96)+vec3(.014,.012,.019)+.016*grain;
  gl_FragColor=vec4(mix(vec3(.051,.125,.122),col,fade),1.);
}`;
