import * as T from '../../assets/vendor/three/three.module.js';

const screen = `varying vec2 vUV;
void main() { vUV=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const passHeader = `varying vec2 vUV; uniform sampler2D uMap; uniform vec2 uStep;`;
const contact = `${passHeader}
uniform sampler2D uDepth, uLamps;
uniform highp usampler3D uCluster;
uniform vec3 uClusterOrigin;
uniform mat4 uProj,uInvProj,uCamera,uWorldToView;
vec3 viewPosition(vec2 uv,float depth){
  vec4 q=uInvProj*vec4(uv*2.-1.,depth*2.-1.,1.);
  return q.xyz/q.w;
}
void main(){
  vec4 color=texture2D(uMap,vUV);
  float z=texture2D(uDepth,vUV).r,occ=0.;
  if(z<1. && color.a>.003){
    vec3 surface=viewPosition(vUV,z), p=(uCamera*vec4(surface,1.)).xyz;
    ivec3 cell=ivec3(floor((p-uClusterOrigin)/4.));
    if(all(greaterThanEqual(cell,ivec3(0))) && all(lessThan(cell,ivec3(32,16,32)))) {
      uint id=texelFetch(uCluster,cell,0).x;
      if(id!=65535u){
        vec3 light=(uWorldToView*vec4(texelFetch(uLamps,ivec2(int(id),0),0).xyz,1.)).xyz;
        vec3 ray=light-surface;
        float distance=length(ray), reach=min(.95,max(distance-.08,0.));
        ray/=max(distance,.001);
        for(int i=1;i<=6;i++){
          float t=float(i)/6.;
          vec3 q=surface+ray*(reach*t);
          vec4 clip=uProj*vec4(q,1.);
          vec2 uv=clip.xy/max(clip.w,.0001)*.5+.5;
          if(clip.w<=0. || any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.)))) continue;
          float sampled=viewPosition(uv,texture2D(uDepth,uv).r).z;
          float dz=sampled-q.z, bias=.017+.012*t;
          float hit=smoothstep(bias,2.*bias,dz)*(1.-smoothstep(.15,.34,dz));
          occ=max(occ,hit*(1.-.33*t));
        }
      }
    }
  }
  gl_FragColor=vec4(color.rgb*(1.-.88*occ*color.a),1.);
}`;
const down = `${passHeader}
uniform float uThreshold;
vec3 tap(vec2 p) {
  vec3 c=texture2D(uMap,p).rgb;
  float l=max(max(c.r,c.g),c.b);
  return c*(uThreshold>0. ? smoothstep(uThreshold*.7,uThreshold*1.3,l) : 1.);
}
void main() {
  vec2 d=uStep*.85;
  vec3 c=4.*tap(vUV)+tap(vUV-d)+tap(vUV+d)+tap(vUV+vec2(d.x,-d.y))+tap(vUV+vec2(-d.x,d.y));
  gl_FragColor=vec4(c*.125,1.);
}`;
const up = `${passHeader}
uniform sampler2D uDetail;
void main() {
  vec2 d=uStep*.7;
  vec3 c=texture2D(uMap,vUV+vec2(-2.*d.x,0.)).rgb + texture2D(uMap,vUV+vec2(2.*d.x,0.)).rgb
    +texture2D(uMap,vUV+vec2(0.,2.*d.y)).rgb+texture2D(uMap,vUV-vec2(0.,2.*d.y)).rgb;
  c+=2.*(texture2D(uMap,vUV+d).rgb+texture2D(uMap,vUV-d).rgb+texture2D(uMap,vUV+vec2(d.x,-d.y)).rgb+texture2D(uMap,vUV+vec2(-d.x,d.y)).rgb);
  gl_FragColor=vec4(mix(texture2D(uDetail,vUV).rgb,c/12.,.68),1.);
}`;
const resolve = `${passHeader}
uniform sampler2D uBloom;
void main(){
  vec3 hdr=texture2D(uMap,vUV).rgb+.24*texture2D(uBloom,vUV).rgb;
  // AgX approaches white at its shoulder. Compress by a common scalar
  // before the transform so bright paper retains its red:green:blue ratio.
  float peak=max(hdr.r,max(hdr.g,hdr.b)), over=max(peak-1.25,0.);
  float protectedPeak=min(peak,1.25)+over/(1.+.32*over);
  gl_FragColor=vec4(hdr*(protectedPeak/max(.00001,peak)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class CastlePost {
  constructor(renderer,lightUniforms) {
    this.hdr=renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    const gl=renderer.getContext();
    if(!this.hdr || !gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES).includes(4))
      throw new Error('Castle lighting requires a four-sample RGBA16F render target');
    const type=T.HalfFloatType;
    const target=depthBuffer=>new T.WebGLRenderTarget(1,1,{type,depthBuffer,stencilBuffer:false,
      minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false});
    this.color=target(true);
    this.color.samples=4;
    this.color.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
    this.color.resolveDepthBuffer=true;
    this.shaded=target(false);
    this.down=Array.from({length:4},()=>target(false));
    this.up=Array.from({length:3},()=>target(false));
    this.uniforms={...lightUniforms,uMap:{value:null},uStep:{value:new T.Vector2()},uThreshold:{value:0},uDetail:{value:null},uBloom:{value:null},
      uDepth:{value:this.color.depthTexture},uProj:{value:null},uInvProj:{value:null},uCamera:{value:null},uWorldToView:{value:null}};
    const material=(fragmentShader,toneMapped=false)=>new T.ShaderMaterial({vertexShader:screen,fragmentShader,
      uniforms:this.uniforms,toneMapped,depthTest:false,depthWrite:false,blending:T.NoBlending});
    this.materials=[material(down),material(up),material(resolve,true),material(contact)];
    this.scene=new T.Scene(); this.camera=new T.Camera();
    const geometry=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
    this.triangle=new T.Mesh(geometry,this.materials[0]); this.triangle.frustumCulled=false;
    this.scene.add(this.triangle);
  }
  resize(w,h) {
    if(this.color.width===w && this.color.height===h) return;
    this.color.setSize(w,h);
    this.shaded.setSize(w,h);
    for(let i=0;i<4;i++) {
      w=Math.max(1,Math.ceil(w/2)); h=Math.max(1,Math.ceil(h/2));
      this.down[i].setSize(w,h); this.up[i]?.setSize(w,h);
    }
  }
  async precompile(r) {
    const saved=r.getRenderTarget(),prior=this.triangle.material;
    try {
      const targets=[this.down[0],this.up[0],null,this.shaded];
      for(let i=0;i<targets.length;i++) {
        this.triangle.material=this.materials[i]; r.setRenderTarget(targets[i]);
        await r.compileAsync(this.scene,this.camera);
      }
    } finally { this.triangle.material=prior; r.setRenderTarget(saved); }
  }
  render(r,scene,camera) {
    const u=this.uniforms;
    r.setRenderTarget(this.color); r.render(scene,camera);
    u.uDepth.value=this.color.depthTexture;
    u.uProj.value=camera.projectionMatrix; u.uInvProj.value=camera.projectionMatrixInverse;
    u.uCamera.value=camera.matrixWorld; u.uWorldToView.value=camera.matrixWorldInverse;
    let src=this.color;
    const blit=(material,target)=>{
      this.triangle.material=material; u.uMap.value=src.texture; u.uStep.value.set(1/src.width,1/src.height);
      material.uniformsNeedUpdate=true;
      r.setRenderTarget(target); r.render(this.scene,this.camera); src=target;
    };
    blit(this.materials[3],this.shaded);
    for(let i=0;i<4;i++) {
      u.uThreshold.value=i===0 ? (this.hdr ? .84 : .65) : 0;
      blit(this.materials[0],this.down[i]);
    }
    for(let i=2;i>=0;i--) { u.uDetail.value=this.down[i].texture; blit(this.materials[1],this.up[i]); }
    u.uBloom.value=src.texture; src=this.shaded;
    blit(this.materials[2],null);
  }
  dispose() {
    for(const t of [this.color,this.shaded,...this.down,...this.up]) t.dispose();
    this.triangle.geometry.dispose(); for(const m of this.materials) m.dispose();
  }
}

export class CastleDust {
  constructor(scene,lightUniforms) {
    const coords=new Float32Array(1500*3);
    let seed=873941;
    for(let i=0;i<coords.length;i++) { seed=(Math.imul(seed,1664525)+1013904223)>>>0; coords[i]=seed/4294967296*24.; }
    this.particles=new T.Points(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(coords,3)),
      new T.ShaderMaterial({uniforms:{...lightUniforms,uTime:{value:0},uShift:{value:new T.Vector3()},uPixels:{value:500}},
        transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,
        vertexShader:`uniform float uTime,uPixels; uniform vec3 uShift,uClusterOrigin; uniform highp usampler3D uCluster;
        uniform sampler2D uLamps; varying float intensity;
        void main(){
          vec3 q=position+vec3(sin(position.y+uTime*.25)*.37,uTime*.095,cos(position.x+uTime*.29)*.25);
          vec3 rel=mod(q-uShift-cameraPosition+12.,24.)-12.;
          vec3 p=cameraPosition+rel;
          ivec3 cell=ivec3(floor((p-uClusterOrigin)/4.));
          bool inside=all(greaterThanEqual(cell,ivec3(0))) && all(lessThan(cell,ivec3(32,16,32)));
          uint id=inside ? texelFetch(uCluster,cell,0).x : 65535u;
          float lit=0.;
          if(id!=65535u) {
            vec4 lamp=texelFetch(uLamps,ivec2(int(id),0),0); vec3 d=lamp.xyz-p;
            lit=lamp.w/(1.+dot(d,d)*.38);
          }
          float dist=length(rel);
          intensity=(.028+min(lit,2.)*.86)*smoothstep(.6,2.,dist)*(1.-smoothstep(8.,12.,dist));
          vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
          gl_PointSize=clamp(uPixels*.010/max(-mv.z,.1),1.,3.2);
        }`,fragmentShader:`varying float intensity;
        void main(){float a=max(0.,1.-4.*dot(gl_PointCoord-.5,gl_PointCoord-.5)); gl_FragColor=vec4(1.,.73,.41,intensity*a*a);}` }));
    this.particles.frustumCulled=false; this.particles.renderOrder=8; scene.add(this.particles);
    this.reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  }
  update(dt,pixels,x,y,z) {
    const u=this.particles.material.uniforms;
    if(!this.reduced?.matches) u.uTime.value+=dt;
    u.uShift.value.set(x%24,y%24,z%24); u.uPixels.value=pixels;
  }
  dispose() { this.particles.removeFromParent(); this.particles.material.dispose(); this.particles.geometry.dispose(); }
}
