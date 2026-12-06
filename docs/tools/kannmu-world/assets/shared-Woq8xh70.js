const e=`
struct Frame {
 eye: vec4f,       // xyz camera, w simulated seconds
 right: vec4f,     // xyz horizontal right, w viewport aspect
 up: vec4f,        // xyz camera up, w tan(vertical fov/2)
 forward: vec4f,   // xyz view direction, w dt in seconds
 prevEye: vec4f, prevRight: vec4f, prevUp: vec4f, prevForward: vec4f,
 sun: vec4f,       // xyz unit direction toward sun, w moon illuminated fraction
 moon: vec4f,      // xyz unit direction toward moon, w humidity [0,1]
 wind: vec4f,      // x,z horizontal wind in m/s (xy components), zw integrated advection in m
 weather: vec4f,   // coverage, convection, rain, wave-group envelope
 beds: vec4f,      // ocean, beach, pool, salt weights
 misc: vec4f,      // reef weight, sea-level metres, flash intensity [0,1], bolt point count
 light: vec4f,     // lightning point xyz, w frame index modulo 65536
 view: vec4f,      // width,height,current detail (0..2), seed [0,1)
};
@group(0) @binding(0) var<uniform> f: Frame;
fn worldRay(uv:vec2f)->vec3f { let p=vec2f(2.*uv.x-1.,1.-2.*uv.y); return normalize(f.forward.xyz+f.up.w*(p.x*f.right.w*f.right.xyz+p.y*f.up.xyz)); }
fn worldClip(p:vec3f)->vec4f {let q=p-f.eye.xyz; let z=dot(q,f.forward.xyz);return vec4f(dot(q,f.right.xyz)/(f.up.w*f.right.w),dot(q,f.up.xyz)/f.up.w,0.08,z);}
fn prevUV(p:vec3f)->vec2f {let q=p-f.prevEye.xyz; let z=dot(q,f.prevForward.xyz); return vec2f(0.5)+vec2f(0.5,-0.5)*vec2f(dot(q,f.prevRight.xyz)/(f.prevRight.w*f.prevUp.w),dot(q,f.prevUp.xyz)/f.prevUp.w)/max(z,0.001);}
fn displayRGB(rad:vec3f)->vec3f { let exposure=mix(13.,1.16,smoothstep(-0.15,0.18,f.sun.y)); let x=max(rad*exposure,vec3f(0.)); let y=(x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14); return pow(clamp(y,vec3f(0.),vec3f(1.)),vec3f(1./2.2)); }
`,t=256;export{e as F,t as a};
