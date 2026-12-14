// Monochrome transport is baked in object space. Only the direct solar term,
// refraction and the local redistribution of light by water need pixel work.
const camera = `
uniform vec3 eye;
uniform mat3 basis;
uniform vec2 field;
uniform float water, clock;
uniform vec4 bounds;
`;
const sun = `
const vec3 sun = vec3(.38,1.,-.28);
// The return projection mirrors y, so both signed ceiling heights must fit.
vec3 solar(vec3 p) { return vec3((p.xz-sun.xz*p.y)/80.+.5,(36.-p.y)/72.); }
`;
const basins = `
uniform vec4 basins[6];
uniform float levels[6];
uniform int poolCount;
float margin(vec2 p,vec4 b){
  vec2 edge=min(p-b.xy,b.zw-p);
  return min(edge.x,edge.y);
}`;
// The return path is an upward shadow map along the reflected sun ray.
// Clip submerged geometry on a per-basin basis, not at a global sea level.
export const shadowVertex = `#version 300 es
layout(location=0) in vec3 position;
${sun}
uniform bool upward;
out vec3 pos;
void main() {
  pos=position;
  vec3 p=upward ? vec3(position.x,-position.y,position.z) : position;
  gl_Position=vec4(solar(p)*2.-1.,1.);
}`;
export const shadowFragment = `#version 300 es
precision highp float;
${sun}
${basins}
in vec3 pos;
uniform bool upward;
void main() {
  if(!upward) return;
  for(int i=0;i<poolCount;i++) {
    float h=pos.y-levels[i];
    if(h>=0. && margin(pos.xz+h*sun.xz,basins[i])>=0.) return;
  }
  discard;
}`;

export const stoneVertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float energy;
${camera}
uniform bool mirror;
uniform float plane;
out vec3 pos, norm;
out float indirect;
void main() {
  pos=position;
  norm=normal;
  indirect=energy;
  vec3 p=pos;
  if(mirror) p.y=2.*plane-p.y;
  vec3 q=(p-eye)*basis;
  gl_Position=vec4(q.xy/field, q.z*1.0010005-.10005, q.z);
}`;

export const stoneFragment = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
${camera}
${sun}
uniform bool mirror;
uniform float plane;
uniform sampler2DShadow shadow;
uniform sampler2D ripples;
${basins}
uniform sampler2DShadow bounce;
in vec3 pos,norm;
in float indirect;
out vec4 color;
float visibility(vec3 p,vec3 n){
  // Offset along the receiver normal by the projected footprint of all
  // four bilinear lookups. Vertical faces span more depth than the floor.
  float texel=1./float(textureSize(shadow,0).x);
  vec2 a=abs(n.xz);
  float bias=80.*texel*(a.x+a.y+.65*max(a.x,a.y));
  vec3 s=solar(p+n*bias+sun*.006);
  // Integrate a tent filter using paired hardware comparisons. Increasing
  // the footprint on upward-facing receivers softens skylight penumbrae.
  vec2 d=vec2(texel*(.86+.74*max(n.y,0.)),0.);
  return (.16*texture(shadow,s)+
    .12*(texture(shadow,s+vec3(d.xy,0.))+texture(shadow,s-vec3(d.xy,0.))+
         texture(shadow,s+vec3(d.yx,0.))+texture(shadow,s-vec3(d.yx,0.)))+
    .09*(texture(shadow,s+vec3(d.xx,0.))+texture(shadow,s-vec3(d.xx,0.))+
         texture(shadow,s+vec3(d.x,-d.x,0.))+texture(shadow,s+vec3(-d.x,d.x,0.))));
}
// Trace the incoming ray to a real point on the water. Submerged receivers
// see the refracted sun; above the plane only the reflected lobe survives.
float throughWater(vec3 n,float beam) {
  for (int i=0;i<poolCount;i++) {
    float h=pos.y-levels[i];
    vec3 incoming=h<0. ? -refract(-normalize(sun),vec3(0.,1.,0.),.751) : vec3(sun.x,-1.,sun.z);
    vec2 q=pos.xz-incoming.xz*(h/incoming.y);
    float edge=margin(q,basins[i]);
    if(edge<=0.) continue;
    float falloff=smoothstep(0.,.26,edge);
    float lit=visibility(vec3(q.x,levels[i],q.y),vec3(0.,1.,0.));
    if (h<0.) lit*=visibility(pos,n);
    else {
      vec3 test=pos+n*.075;
      lit*=texture(bounce,solar(vec3(test.x,-test.y,test.z)));
    }
    float incident=max(0.,dot(n,incoming));
    float t=clock*.016;
    vec2 drift=texture(ripples,q*.063-t).rg-.5;
    float a=texture(ripples,q*.21+vec2(.9*t,-t)+drift*.032).b;
    float b=texture(ripples,q.yx*.33+vec2(.7*t,1.4*t)+drift*.028).b;
    float density=(a+.64*b)/1.64-.26;
    float gain=lit*incident;
    if(h<0.) return mix(beam, gain*(1.+density*1.55*smoothstep(0.,.36,-h)),falloff);
    return beam+gain*falloff*max(.0,.036+.19*density)*exp(-h*.12);
  }
  return beam;
}
void main() {
  if(mirror && pos.y<plane-.002) discard;
  vec3 n=normalize(norm);
  float nl=max(dot(n,sun),0.);
  float beam=nl>0.?nl*visibility(pos,n):0.;
  float light=max(indirect,.00015)+throughWater(n,beam)*1.65;
  vec3 observer=eye;
  if(mirror) observer.y=2.*plane-eye.y;
  float air=1.-exp(-distance(pos,observer)*.00165);
  float L=mix(light,.063,air);
  // Reversible monotone encoding keeps the sun and dark vault in RGBA8.
  float value=sqrt(L/(L+.48));
  // Octahedral normals leave two channels for irradiance; linear sampling
  // commutes with unpacking the two digits at refracted subpixel positions.
  vec2 oct=n.xy/(abs(n.x)+abs(n.y)+abs(n.z));
  if(n.z<0.) oct=(1.-abs(oct.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),oct));
  color=mirror?vec4(vec3(value),1.):vec4(floor(value*255.)/255.,oct*.5+.5,fract(value*255.));
}`;
export const screenVertex = `#version 300 es
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
export const waterFragment = `#version 300 es
precision highp float;
precision highp sampler2D;
${camera}
uniform sampler2D scene, reflected, depth, ripples;
uniform bool overlay;
in vec2 uv;
out vec4 color;
float distanceAt(vec2 at) { return .050025/(1.00050025-texture(depth,at).r); }
float readLight(vec4 v){return min(1.,v.r+v.a/255.);}
vec3 normalOf(vec2 oct){
  vec3 n=vec3(oct,1.-abs(oct.x)-abs(oct.y));
  n.xy-=sign(oct)*max(0.,-n.z);
  return normalize(n);
}
// Fill in sub-probe-scale contacts from the depth and the exact geometric
// normal. Each tap measures a solid angle at the receiver in world space.
float contact(vec3 ray,vec3 n,float d) {
  vec2 pixel=1./vec2(textureSize(scene,0));
  float occ=0.;
  vec2 dir=vec2(.999,.033);
  for(int i=0;i<16;i++) {
    dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
    float r=.025+.41*pow((float(i)+.5)/16.,1.55);
    vec2 shift=round(dir*r/(field*pixel*2.*d))*pixel;
    float z=distanceAt(uv+shift);
    vec3 delta=ray*(z-d)+basis*vec3(shift*2.*field*z,0.);
    float rr=dot(delta,delta);
    occ+=max(0.,(dot(delta,n)-.004)*inversesqrt(rr+.00001)-.012)*max(0.,1.-rr*2.);
  }
  return max(.50,1.-occ*.071);
}
float smoothEdge(vec2 v,float middle){
  vec2 px=1./vec2(textureSize(scene,0));
  float a=readLight(texture(scene,v+vec2(px.x,0.))), b=readLight(texture(scene,v-vec2(px.x,0.)));
  float c=readLight(texture(scene,v+vec2(0.,px.y))), d=readLight(texture(scene,v-vec2(0.,px.y)));
  float lo=min(min(a,b),min(c,d)), hi=max(max(a,b),max(c,d));
  if(middle>hi+.25 || middle<lo-.25) return (a+b+c+d)*.25;
  vec2 grad=vec2(c-d,b-a);
  float amt=smoothstep(.025,.135,hi-lo);
  grad*=px*.75/(.02+length(grad));
  float avg=.5*(readLight(texture(scene,v+grad))+readLight(texture(scene,v-grad)));
  return mix(middle,avg,amt*.74);
}
void main(){
  vec3 ray=basis*vec3((uv*2.-1.)*field,1.);
  vec4 receiver=texture(scene,uv);
  float farD=distanceAt(uv);
  if(!overlay){
    float dry=smoothEdge(uv,readLight(receiver));
    if(farD>99.9 && dry>.95) dry=min(dry,mix(.18,1.,smoothstep(.0,.18,ray.y)));
    if(farD<90.) dry*=contact(ray,normalOf(receiver.gb*2.-1.),farD);
    color=vec4(vec3(dry),1.);
    return;
  }
  if(ray.y>=0.) discard;
  float d=(water-eye.y)/ray.y;
  vec3 p=eye+d*ray;
  if(any(lessThan(p.xz,bounds.xy)) || any(greaterThan(p.xz,bounds.zw)) || farD<=d) discard;
  float t=clock*.016;
  vec2 a=texture(ripples,p.xz*.21+vec2(.9*t,-t)).rg-.5;
  vec2 b=texture(ripples,p.zx*.33+vec2(.7*t,1.4*t)).gr-.5;
  vec2 slope=(a+.64*b)*.05;
  vec3 n=normalize(vec3(slope.x,1.,slope.y));
  vec3 v=normalize(ray);
  float f=.025+.975*pow(1.-max(0.,-dot(n,v)),5.);
  float h=max(.0,(d-farD)*ray.y);
  vec2 delta=(a+.62*b)*vec2(.008,.021)/field;
  vec2 q=uv+delta*min(1.,h*4.);
  vec3 r=texture(reflected,q).rgb;
  // A single depth correction for Snell's ray, bounded at silhouettes.
  vec3 bent=refract(v,n,.751);
  vec3 under=(p-eye+bent*h/(-bent.y))*basis;
  vec2 shift=under.xy/(under.z*field)*.5+.5-uv;
  vec2 u=uv+shift/(1.+length(shift)*18.)+delta*min(.5,h);
  // The displaced pixel needs its own water-plane intersection. Otherwise a
  // foreground arch can be pulled across the waterline at a shallow angle.
  vec3 shifted=basis*vec3((u*2.-1.)*field,1.);
  if(shifted.y>=0. || distanceAt(u)*shifted.y>=water-eye.y) u=uv;
  vec3 floorLight=vec3(readLight(texture(scene,u)));
  float travel=min(7.,h/(-bent.y));
  vec3 filterColor=exp(-vec3(.57,.388,.346)*travel);
  vec3 scatter=vec3(.062,.103,.119)*floorLight.r;
  vec3 transmitted=mix(scatter,floorLight,filterColor);
  color=vec4(sqrt(mix(transmitted*transmitted,r*r,f)),1.);
}`;

// A single GPU reduction of the *composited* image. Store the adapting stop
// in two channels so even a long adjustment converges without a readback.
const film = `
precision highp sampler2D;
uniform sampler2D picture, previous;
vec3 linearLight(vec3 x){ vec3 y=x*x; return .48*y/max(vec3(.035),1.-y); }
float adapted(){return dot(texelFetch(previous,ivec2(0),0).rg,vec2(1.,1./255.))*4.;}
`;
export const meterFragment = `#version 300 es
precision highp float;
${film}
uniform float dt;
out vec4 color;
void main(){
  float sum=0., total=0.;
  for(int i=0;i<24;i++) for(int j=0;j<16;j++) {
    vec2 q=(vec2(i,j)+.5)/vec2(24.,16.);
    float w=1.3-2.*dot(q-.5,q-.5);
    vec3 l=linearLight(textureLod(picture,q,0.).rgb);
    sum+=w*log2(.008+min(2.,dot(l,vec3(.24,.68,.08))));
    total+=w;
  }
  float goal=clamp(1.54*exp2((log2(.19)-sum/total)*.33),.88,3.8);
  float old=adapted();
  float p=mix(old,goal,1.-exp(-dt*(old>goal?2.45:.86)))*.25;
  color=vec4(floor(p*255.)/255.,fract(p*255.),0.,1.);
}`;
export const filmFragment = `#version 300 es
precision highp float;
${film}
in vec2 uv;
out vec4 color;
void main(){
  vec3 L=linearLight(texture(picture,uv).rgb)*adapted();
  color=vec4(pow(1.-exp(-1.05*L),vec3(.645)),1.);
}`;
