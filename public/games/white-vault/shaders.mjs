// Monochrome transport is baked in object space. Only the direct solar term,
// refraction and the local redistribution of light by water need pixel work.
const camera = `
uniform vec3 eye;
uniform mat3 basis;
uniform vec2 field;
uniform float water, clock;
uniform vec2 bounds;
`;
const sun = `
const vec3 sun = vec3(.38,1.,-.28);
vec3 solar(vec3 p) { return vec3((p.xz-sun.xz*p.y)/80.+.5,(36.-p.y)/42.); }
`;
export const shadowVertex = `#version 300 es
layout(location=0) in vec3 position;
${sun}
void main() { gl_Position=vec4(solar(position)*2.-1.,1.); }`;
export const shadowFragment = `#version 300 es
precision highp float;
void main() {}`;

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
uniform float exposure;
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
  vec2 d=vec2(.65*texel,0.);
  return .25*(texture(shadow,s+vec3(d.xy,0.))+texture(shadow,s-vec3(d.xy,0.))+
              texture(shadow,s+vec3(d.yx,0.))+texture(shadow,s-vec3(d.yx,0.)));
}
float caustic(vec3 p,vec3 n){
  vec2 uv=p.xz+vec2(.79,.72)*p.y;
  float t=clock*.017;
  vec2 drift=texture(ripples,uv*.063-t).rg-.5;
  float a=texture(ripples,uv*.114+vec2(t,.52*t)+drift*.055).b;
  float b=texture(ripples,uv.yx*.13+vec2(-t,t)+drift*.038).b;
  return (a+b)*.5-.26;
}
void main() {
  if(mirror && pos.y<plane-.002) discard;
  vec3 n=normalize(norm);
  float nl=max(dot(n,sun),0.);
  float beam=nl*visibility(pos,n);
  float h=pos.y-water;
  float light=max(indirect,.00015)+beam*1.65;
  if(water>-2. && all(lessThan(abs(pos.xz),bounds+.15))) {
    float flutter=caustic(pos,n);
    light*=1.+flutter*(h<0.?.76:.45*exp(-.32*h)*(1.-max(0.,n.y)));
  }
  float dist=distance(pos,eye);
  float air=1.-exp(-dist*.00165);
  float L=mix(light,.063,air)*exposure;
  // Smooth shoulder with a linear toe before display transfer.
  float value=pow(1.-exp(-1.05*L),.68);
  color=mirror?vec4(vec3(value),1.):vec4(value,n*.5+.5);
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
in vec2 uv;
out vec4 color;
float distanceAt(vec2 at) { return .050025/(1.00050025-texture(depth,at).r); }
// Fill in sub-probe-scale contacts from the depth and the exact geometric
// normal. Each tap measures a solid angle at the receiver in world space.
float contact(vec3 ray,vec3 n,float d) {
  vec2 pixel=1./vec2(textureSize(scene,0));
  float occ=0.;
  vec2 dir=vec2(.999,.033);
  for(int i=0;i<12;i++) {
    dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
    float r=.025+.41*pow((float(i)+.5)/12.,1.55);
    vec2 shift=round(dir*r/(field*pixel*2.*d))*pixel;
    float z=distanceAt(uv+shift);
    vec3 delta=ray*(z-d)+basis*vec3(shift*2.*field*z,0.);
    float rr=dot(delta,delta);
    occ+=max(0.,(dot(delta,n)-.004)*inversesqrt(rr+.00001)-.012)*max(0.,1.-rr*2.);
  }
  return max(.46,1.-occ*.102);
}
float smoothEdge(vec2 v,float middle){
  vec2 px=1./vec2(textureSize(scene,0));
  float a=texture(scene,v+vec2(px.x,0.)).r, b=texture(scene,v-vec2(px.x,0.)).r;
  float c=texture(scene,v+vec2(0.,px.y)).r, d=texture(scene,v-vec2(0.,px.y)).r;
  float lo=min(min(a,b),min(c,d)), hi=max(max(a,b),max(c,d));
  if(middle>hi+.25 || middle<lo-.25) return (a+b+c+d)*.25;
  vec2 grad=vec2(c-d,b-a);
  float amt=smoothstep(.06,.22,hi-lo);
  grad*=px*.75/(.02+length(grad));
  float avg=.5*(texture(scene,v+grad).r+texture(scene,v-grad).r);
  return mix(middle,avg,amt*.74);
}
void main(){
  vec3 ray=basis*vec3((uv*2.-1.)*field,1.);
  vec4 receiver=texture(scene,uv);
  float farD=distanceAt(uv);
  float dry=smoothEdge(uv,receiver.r);
  if(farD<90.) dry*=contact(ray,receiver.gba*2.-1.,farD);
  color=vec4(vec3(dry),1.);
  if(water< -2. || ray.y>=0.) return;
  float d=(water-eye.y)/ray.y;
  vec3 p=eye+d*ray;
  if(any(greaterThan(abs(p.xz),bounds)) || farD<=d) return;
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
  if(distanceAt(u)<=d) u=uv;
  vec3 floorLight=vec3(texture(scene,u).r);
  float travel=min(7.,h/(-bent.y));
  vec3 filterColor=exp(-vec3(.48,.285,.237)*travel);
  vec3 scatter=vec3(.12,.19,.21)*(.38+.62*floorLight.r);
  vec3 transmitted=mix(scatter,floorLight,filterColor);
  color.rgb=sqrt(mix(transmitted*transmitted,r*r,f));
}`;
