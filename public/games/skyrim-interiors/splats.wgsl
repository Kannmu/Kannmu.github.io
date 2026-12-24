// SPZ v3, RUB. Preserve the baked display-referred radiance through compositing.
struct Gaussian {
  center: vec4f, // xyz, opacity
  diagonal: vec3f, rgb: u32,
  crossTerms: vec3f, sh0: u32,
  sh1: u32, sh2: u32,
}
@group(0) @binding(0) var<storage, read> bytes: array<u32>;
@group(0) @binding(1) var<storage, read_write> cloud: array<Gaussian>;
fn word(i: u32) -> u32 {
  let s = (i & 3u) * 8u;
  let a = bytes[i >> 2u] >> s;
  return select(a | (bytes[(i >> 2u)+1u] << (32u-s)), a, s == 0u);
}
fn coord(i: u32) -> f32 { return f32(i32(word(i)<<8u)>>8u) / 4096.; }
@compute @workgroup_size(256)
fn unpack(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  let n = bytes[2];
  if i >= n { return; }
  let p = 16u + i*9u;
  let center = vec3f(coord(p), coord(p+3u), coord(p+6u));
  let a = f32(word(16u+n*9u+i)&255u)/255.;
  let scale = exp(unpack4x8unorm(word(16u+n*13u+3u*i)).xyz * (255./16.) - 10.);
  var bits = word(16u+n*16u+4u*i);
  let largest = bits >> 30u;
  var q = vec4f(0.);
  for(var j = 3; j >= 0; j--) {
    if u32(j) != largest {
      q[j] = f32(bits&511u) * select(.70710678/511.,-.70710678/511.,(bits&512u)!=0u);
      bits >>= 10u;
    }
  }
  q[largest] = sqrt(max(0.,1.-dot(q,q)));
  let x=q.x; let y=q.y; let z=q.z; let w=q.w;
  let r = mat3x3f(
    vec3f(1.-2.*(y*y+z*z),2.*(x*y+z*w),2.*(x*z-y*w))*scale.x,
    vec3f(2.*(x*y-z*w),1.-2.*(x*x+z*z),2.*(y*z+x*w))*scale.y,
    vec3f(2.*(x*z+y*w),2.*(y*z-x*w),1.-2.*(x*x+y*y))*scale.z);
  let c = r*transpose(r);
  let sh = p+20u*n;
  cloud[i] = Gaussian(vec4f(center,a),vec3f(c[0].x,c[1].y,c[2].z),word(16u+10u*n+3u*i),
    vec3f(c[0].y,c[0].z,c[1].z),word(sh),word(sh+3u),word(sh+6u));
}

struct View {
  eye: vec4f, // w = focal length in pixels
  right: vec4f, up: vec4f, front: vec4f, // w = width, height, diorama mix
  hub: vec4f, radius: vec4f, // w = aperture, softness
  look: vec4f, // exposure, near, far, point count
  travel: vec4f,
}
struct Ellipse { center: vec2f, major: vec2f, minor: vec2f, rg: u32, ba: u32 }
@group(0) @binding(2) var<uniform> v: View;
@group(0) @binding(3) var<storage,read_write> projected: array<Ellipse>;
@group(0) @binding(4) var<storage,read_write> keys: array<vec2u>;
@group(0) @binding(5) var<storage,read_write> draw: array<atomic<u32>>;
fn sh(b:u32) -> vec3f { return (unpack4x8unorm(b).xyz * 255. - 128.) / 128.; }

// A curved opening follows the viewer around the room. Test the shell in
// room-relative coordinates, keeping the hearth and the far wall independent.
fn aperture(p:vec3f) -> f32 {
  let local=(p-v.hub.xyz)/v.radius.xyz;
  let toward = normalize(-v.front.xyz/v.radius.xyz);
  let d=dot(local,toward);
  let soft=v.radius.w;
  let side = length(local.xz);
  let rim=max(abs(local.y), side);
  let cut = d + .38*max(0.,rim-.48);
  let window = 1.-smoothstep(v.hub.w-.27*soft,v.hub.w+.21*soft,cut);
  let edge = 1.-smoothstep(1.27-.24*soft,1.27+.22*soft,rim);
  return window*edge;
}
@compute @workgroup_size(256)
fn project(@builtin(global_invocation_id) id:vec3u) {
  let i=id.x;
  keys[i]=vec2u(65535u,i);
  if i>=u32(v.look.w) { return; }
  let g=cloud[i];
  let delta=g.center.xyz-v.eye.xyz;
  let z=dot(delta,v.front.xyz);
  if z<v.look.y || z>v.look.z {return;}
  let f=v.eye.w;
  let dim=vec2f(v.right.w,v.up.w);
  let uv=vec2f(dot(delta,v.right.xyz),dot(delta,v.up.xyz))/z;
  let pixel=uv*f;
  if any(abs(pixel)>dim*.72+16.) {return;}
  var alpha=g.center.w*smoothstep(v.look.y,v.look.y+.045,z);
  if v.front.w>0. {
    // Keep the approach clear up to the moving focal point. Reclose from
    // behind the camera, only once each surface has passed out of sight.
    let distance=v.travel.x;
    let feather=max(.12,distance*.14)*v.radius.w;
    let tunnel=smoothstep(distance-feather,distance+feather,z);
    let open=aperture(g.center.xyz);
    let weight=smoothstep(0.,.35,1.-v.front.w);
    let outside=smoothstep(.54,.94,v.front.w);
    let visibility=mix(open,min(open,tunnel),weight);
    alpha*=mix(1.,mix(tunnel,visibility,outside),smoothstep(0.,.24,distance));
  }
  if alpha<.00392 {return;}
  let b=g.crossTerms;
  let a=g.diagonal;
  let cov=mat3x3f(vec3f(a.x,b.xy),vec3f(b.x,a.y,b.z),vec3f(b.yz,a.z));
  let jx=(v.right.xyz-v.front.xyz*uv.x)*(f/z);
  let jy=(v.up.xyz-v.front.xyz*uv.y)*(f/z);
  let xx=dot(jx,cov*jx)+.3;
  let xy=dot(jx,cov*jy);
  let yy=dot(jy,cov*jy)+.3;
  let mid=.5*(xx+yy);
  let gap=length(vec2f(.5*(xx-yy),xy));
  let angle=.5*atan2(2.*xy,xx-yy+1e-9);
  let dir=vec2f(cos(angle),sin(angle));
  let axes=min(sqrt(max(vec2f(mid+gap,mid-gap),vec2f(.3))),vec2f(dim.y*.45));
  if any(abs(pixel)-3.35*axes.x>dim*.5){return;}
  let viewDir=normalize(delta);
  let dc=(unpack4x8unorm(g.rgb).xyz-.5)*(.2820947918/.15)+.5;
  let rgb=max(vec3f(0.),dc+.488602512*(sh(g.sh1)*viewDir.z-sh(g.sh0)*viewDir.y-sh(g.sh2)*viewDir.x));
  projected[i]=Ellipse(pixel,axes.x*dir,axes.y*vec2f(-dir.y,dir.x),pack2x16float(rgb.rg),pack2x16float(vec2f(rgb.b,alpha)));
  // Reserve the last bin for invisible points. Log depth retains precision on approach.
  let key=u32(clamp((log2(v.look.z)-log2(z))*65534./log2(v.look.z/v.look.y),0.,65534.));
  keys[i]=vec2u(key,i);
  atomicAdd(&draw[1],1u);
}

@group(0) @binding(6) var<storage,read> sorted: array<vec2u>;
@group(0) @binding(7) var<storage,read> splats: array<Ellipse>;
struct Vertex { @builtin(position) pos:vec4f, @location(0) uv:vec2f, @location(1) color:vec4f }
@vertex fn billboard(@builtin(vertex_index) j:u32,@builtin(instance_index) i:u32) -> Vertex {
  let e=splats[sorted[i].y];
  let color=vec4f(unpack2x16float(e.rg),unpack2x16float(e.ba));
  let uv=(vec2f(f32(j&1u),f32(j>>1u))*2.-1.)*min(3.34,sqrt(2.*log(255.*color.a)));
  let p=e.center+e.major*uv.x+e.minor*uv.y;
  return Vertex(vec4f(2.*p/vec2f(v.right.w,v.up.w),0.,1.),uv,color);
}
@fragment fn blend(in:Vertex)->@location(0) vec4f {
  let alpha=min(.999,in.color.a*exp(-.5*dot(in.uv,in.uv)));
  if alpha<1./255. {discard;}
  return vec4f(in.color.rgb*alpha,alpha);
}

@group(0) @binding(8) var layer:texture_2d<f32>;
@group(0) @binding(9) var linearSampler:sampler;
@vertex fn triangle(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
  return vec4f(f32((i<<2u)&4u)-1.,f32((i<<1u)&4u)-1.,0.,1.);
}
@fragment fn finish(@builtin(position) p:vec4f)->@location(0) vec4f {
  let dim=vec2f(v.right.w,v.up.w);
  let uv=p.xy/dim;
  let c=textureSampleLevel(layer,linearSampler,uv,0.);
  let bg=vec3f(.046,.052,.068)*(1.1-.88*length(uv-.5));
  var rgb=c.rgb;
  let mixAmount=v.front.w;
  if mixAmount>0. {
    // Soften the silhouette without blurring detail in the opaque interior.
    var veil=vec4f(0.);
    for(var i=0;i<16;i++){
      let angle=f32(i)*2.399963;
      let offset=vec2f(cos(angle),sin(angle))*sqrt(f32(i)+.5)*dim.y*.008*v.radius.w;
      veil+=textureSampleLevel(layer,linearSampler,uv+offset/dim,0.)/16.;
    }
    let edge=(1.-smoothstep(.35,1.,veil.a))*mixAmount;
    rgb=mix(rgb,veil.rgb,edge*.56)*(1.-edge*.32);
  }
  return vec4f(rgb*v.look.x+bg*(1.-c.a),1.);
}
