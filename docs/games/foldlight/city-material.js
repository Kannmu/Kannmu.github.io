// Linear G-buffer. Material ID is an unfiltered byte, not baked lighting.
const gbufferMaterial = `
struct GBuffer { @location(0) color:vec4f, @location(1) normal:vec4f }
fn material(s:Surface,front:bool)->GBuffer {
  var n=normalize(s.n); var color=vec3f(.84);
  var rough=.88;
  if s.material==1u {
    let wave=s.local.xz+cam.style.xy;
    // Integer cycles per 256 m preserve wave phase across origin changes.
    n=normalize(vec3f(.045*cos(dot(wave,vec2f(40,24))*.0245436926+cam.eye.w),1.,
      .038*sin(dot(wave,vec2f(24,-40))*.0245436926-cam.eye.w*.74)));
    color=vec3f(.10,.36,.33); rough=.18;
  }
  if s.material==4u { color=vec3f(1,.82,.58); rough=.54; }
  let fw=max(fwidth(s.bary),vec3f(.00001));
  let edges=smoothstep(vec3f(.15),vec3f(1.05),s.bary/fw);
  if cam.flags.z!=0u {
    if !front {color=vec3f(1,.09,.04);}
    color=mix(vec3f(.045,.065,.08),color,min(edges.x,min(edges.y,edges.z)));
  }
  return GBuffer(vec4f(color,f32(s.material)/255.),vec4f(n,rough));
}`;

export const surfaceFragment =
  gbufferMaterial +
  `
@fragment fn surface(s:Surface,@builtin(front_facing) front:bool)->GBuffer {return material(s,front);}`;

const previewLight = `
fn skyColor(ray:vec3f)->vec3f {
  let sun=normalize(vec3f(.52,.81,.28));
  let day=mix(vec3f(.72,.80,.85),vec3f(.30,.48,.68),smoothstep(-.04,.88,ray.y));
  return mix(vec3f(.099,.12,.134),day+vec3f(.095,.076,.044)*pow(max(dot(ray,sun),0.),26.),cam.size.z/15.);
}
fn skyRay(p:vec2f)->vec3f {let screen=(p/cam.size.xy*2.-1.)*cam.lens.xy;
  return cam.forward.xyz + screen.x*cam.right.xyz-screen.y*cam.up.xyz;}
fn shadeMaterial(albedo:vec4f,n:vec3f,ray:vec3f,sky:vec3f,d:f32)->vec3f{
  let m=u32(round(albedo.w*255.));let hem=.43+.19*n.y;let diffuse=.83*max(dot(normalize(vec3f(.52,.81,.28)),n),0.);
  var rgb=albedo.rgb*(hem*vec3f(.92,.98,1.04)+diffuse*vec3f(1.03,.96,.85));
  if m==1u {rgb=mix(rgb,sky,.18+.57*pow(1.-abs(dot(n,ray)),4.));}
  if m==4u {rgb=albedo.rgb*1.35;}
  return mix(rgb,sky,smoothstep(cam.style.z*.68,cam.style.z,d));
}
fn display(rgb:vec3f)->vec4f{return vec4f(select(rgb*12.92,1.055*pow(max(rgb,vec3f(0)),vec3f(1./2.4))-.055,rgb>vec3f(.0031308)),1.);}`;

export const primerFragment =
  gbufferMaterial +
  previewLight +
  `
@fragment fn prime(s:Surface,@builtin(front_facing) front:bool)->@location(0) vec4f {
  let ray=normalize(skyRay(s.clip.xy));let sky=skyColor(ray);let g=material(s,front);
  if s.material==255u {return display(sky);}
  return display(shadeMaterial(g.color,g.normal.xyz,ray,sky,length(s.local-cam.eye.xyz)));
}`;

export const previewComposite = `
struct Frame {eye:vec4f,right:vec4f,up:vec4f,forward:vec4f,lens:vec4f,size:vec4f,flags:vec4u,style:vec4f}
@group(0) @binding(0) var<uniform> cam:Frame;
@group(0) @binding(1) var color:texture_2d<f32>;
@group(0) @binding(2) var norm:texture_2d<f32>;
@group(0) @binding(3) var depth:texture_depth_2d;
@vertex fn screen(@builtin(vertex_index)i:u32)->@builtin(position) vec4f {
  return vec4f(vec2f(f32((i<<1u)&2u),f32(i&2u))*2.-1.,0.,1.);
}
${previewLight}
@fragment fn shade(@builtin(position)p:vec4f)->@location(0) vec4f {
  let view=skyRay(p.xy);let ray=normalize(view);let sky=skyColor(ray);
  let px=vec2i(p.xy); let d=textureLoad(depth,px,0); var rgb=sky;
  if d<1. {
    let z=cam.lens.z*cam.lens.w/(cam.lens.w-d*(cam.lens.w-cam.lens.z));
    rgb=shadeMaterial(textureLoad(color,px,0),textureLoad(norm,px,0).xyz,ray,sky,length(view)*z);
  }
  return display(rgb);
}`;
