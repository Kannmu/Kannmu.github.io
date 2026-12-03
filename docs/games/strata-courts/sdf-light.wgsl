@group(0) @binding(6) var lightGrid:texture_3d<f32>;
@group(0) @binding(7) var linearRepeat:sampler;
@group(0) @binding(8) var lightOut:texture_storage_3d<rgba8unorm,write>;
@group(0) @binding(9) var<storage,read> jobs:array<vec4i>;
const SUN=vec3f(-.417,.837,.354);
fn sky(rd:vec3f)->f32{return .48+.26*max(rd.y,0.);}
fn visible(ro:vec3f,rd:vec3f,far:f32)->f32{return select(0.,1.,trace(ro,rd,far,true).word==0u);}
fn lamps(p:vec3f,n:vec3f)->f32{let phase=(p-vec3f(2,3.713,2))*.25;let base=vec3i(floor(phase));var sum=0.;
 for(var j=0u;j<8u;j++){let g=base+vec3i(i32(j&1u),i32((j>>1u)&1u),i32(j>>2u));let v=(vec3f(g)-phase)*4.;let r2=dot(v,v);if(v.y<=.001||r2>=16.||dot(n,v)<=0.){continue;}
 let cc=g>>vec3u(3);if(!chunkValid(chunkTex(cc),cc)){continue;}let w=tileAt(g);if(w<2u||table[((w&255u)-1u)*4u+2u]==0u){continue;}
 let r=sqrt(r2);let l=v/r;let fade=1.-smoothstep(2.4,4.,r);sum+=2.6*max(dot(n,l),0.)*l.y*fade/(r2+.30)*visible(p+n*.003,l,max(.001,r-.04));}return sum;}
// Jacobi-free, deterministic single-bounce transport. One irradiance record per
// world lattice point, filtered in all three dimensions, including district faces.
@compute @workgroup_size(4,4,4) fn probe(@builtin(global_invocation_id) id:vec3u){let job=jobs[id.z/8u].xyz;let local=vec3i(vec3u(id.xy,id.z&7u));let g=job*8+local;let ro=vec3f(g)*4.+vec3f(2,1.75,2);var light=vec3f(0);var weight=vec3f(.001);
 for(var j=0u;j<12u;j++){let y=(f32(j)+.5)/6.-1.;let phi=f32(j)*2.399963;let r=sqrt(1.-y*y);let rd=vec3f(r*cos(phi),y,r*sin(phi));let h=trace(ro,rd,28.,true);var l=sky(rd)*max(.12,y);
 if(h.word!=0u){let n=normal(h,rd);let nl=max(dot(n,SUN),0.);l=.027;if(shapes[h.op].c.w==8.){l=2.2;}else if(h.t>.008&&nl>0.){let p=ro+rd*h.t;l+=.48*nl*visible(p+n*.005,SUN,28.);}}
 let w=vec3f(max(y,0.),r*.32,max(-y,0.));light+=w*l;weight+=w;}
 textureStore(lightOut,modulo(g+cam.ring.xyz*8,72),vec4f(light/weight,1));}
fn indirect(p:vec3f,n:vec3f)->f32{let uv=(p-vec3f(0,-.25,0)+n*.16+vec3f(cam.ring.xyz%9)*32.)/288.;let a=textureSampleLevel(lightGrid,linearRepeat,uv,0.);
 let radiance=a.rgb+(1.-a.a)*vec3f(.15,.10,.065);let y=n.y*n.y;return mix(radiance.y,select(radiance.z,radiance.x,n.y>0.),y);}
fn diffuse(p:vec3f,n:vec3f)->f32{let nl=max(0.,dot(n,SUN));var sun=0.;if(nl>0.){sun=nl*visible(p+n*.003,SUN,42.);}return .030+.79*indirect(p,n)+.48*sun+lamps(p,n);}
