import { visibilitySurface } from './gpu-raster-wgsl.js';
const light=`
fn previewRay(p:vec2f)->vec3f{let uv=(p/vbCam.size.xy*2.-1.)*vbCam.lens.xy;return vbCam.forward.xyz+vbCam.right.xyz*uv.x-vbCam.up.xyz*uv.y;}
fn previewSky(ray:vec3f)->f32{let sun=normalize(vec3f(.52,.81,.28));let day=mix(.76,.44,smoothstep(-.04,.88,ray.y));return mix(.12,day+.08*pow(max(dot(ray,sun),0.),26.),vbCam.size.z/15.);}
fn previewColor(a:f32,n:vec3f,m:u32,ray:vec3f,sky:f32,d:f32)->f32{var light=a*(.38+.17*n.y+.83*max(dot(normalize(vec3f(.52,.81,.28)),n),0.));if m==1u{light=mix(light,sky,.18+.57*pow(1.-abs(dot(n,ray)),4.));}if m==4u{light=a*1.35;}return mix(light,sky,smoothstep(vbCam.style.z*.68,vbCam.style.z,d));}
fn display(light:f32)->vec4f{return vec4f(vec3f(select(light*12.92,1.055*pow(max(light,0.),1./2.4)-.055,light>.0031308)),1.);}`;
export const primerFragment=light+`
@fragment fn prime(s:VbOut)->@location(0) vec4f{let view=previewRay(s.clip.xy);let ray=normalize(view);let sky=previewSky(ray);if s.id==0u{return display(sky);}
  let item=vbList[(s.id-1u)>>6u];let p=item.y&0xffffffu;let k=((s.id-1u)&63u)*3u;let m=(vbGeo[vbPage(p)+3u]>>8u)&255u;
  let n=vbQuarter(vbNormal(vbVertex(vbIndex(p,k))),(vbCode(item.x)>>8u)&3u);
  let a=select(select(.84,.08,m==1u),1.,m==4u);return display(previewColor(a,n,m,ray,sky,length(view)*vbCam.lens.z/s.clip.z));}`;
export const previewComposite=visibilitySurface+light+`
@vertex fn screen(@builtin(vertex_index)i:u32)->@builtin(position) vec4f{return vec4f(vec2f(f32((i<<1u)&2u),f32(i&2u))*2.-1.,0.,1.);}
@fragment fn shade(@builtin(position)p:vec4f)->@location(0) vec4f{let ray=normalize(previewRay(p.xy));let sky=previewSky(ray);let s=readSurface(vec2i(p.xy));if !s.valid{return display(sky);}return display(previewColor(s.albedo,s.normal,s.material,ray,sky,length(s.position-vbCam.eye.xyz)));}
@fragment fn inspectPixel(@builtin(position)p:vec4f)->@location(0) vec4f{let ray=normalize(previewRay(p.xy));let s=readSurface(vec2i(p.xy));let edges=smoothstep(vec3f(.15),vec3f(1.05),s.bary/max(fwidth(s.bary),vec3f(.00001)));if !s.valid{return display(previewSky(ray));}let a=select(.33,s.albedo,s.front);return display(mix(.06,a,min(edges.x,min(edges.y,edges.z))));}`;
