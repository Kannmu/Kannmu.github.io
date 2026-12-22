import * as T from '../../assets/vendor/three/three.module.js';
import { mixUint32 } from '../shared/world-hash.mjs';
import { SPAN, SUN } from './basins.mjs';
import { masonryVertex, masonryFragment, planeVertex, poolFragment, gatherFragment, scatterFragment, filmFragment } from './shaders.mjs';

// A repeating water spectrum. RG encodes slopes; in B we count rays per
// receiver pixel after refraction through those slopes. A is the glaze grain.
function waveTable(){
  const side=512, count=side*side, tau=Math.PI*2;
  const data=new Uint8ClampedArray(count*4), energy=new Float32Array(count);
  const gx=new Float32Array(count), gy=new Float32Array(count);
  const sine=Float32Array.from({length:side},(_,i)=>Math.sin(i*tau/side));
  for(let i=0;i<42;i++){
    const r=5+mixUint32(i+15)%20, angle=i*2.399963;
    const x=Math.round(r*Math.cos(angle)), y=Math.round(r*Math.sin(angle));
    const phase=mixUint32(i)%side;
    for(let k=0;k<count;k++){
      const a=sine[((k%side)*x+(k>>9)*y+phase)&511]*.043/r;
      gx[k]+=a*x; gy[k]+=a*y;
    }
  }
  for(let k=0;k<count;k++){
    const x=(k%side)+gx[k]*34, y=(k>>9)+gy[k]*34;
    const i=Math.floor(x), j=Math.floor(y);
    for(let a=0;a<2;a++) for(let b=0;b<2;b++){
      energy[((i+a)&511)+side*((j+b)&511)]+=(1-Math.abs(x-i-a))*(1-Math.abs(y-j-b));
    }
  }
  for(let k=0;k<count;k++){
    let power=0;
    for(let x=-1;x<2;x++) for(let y=-1;y<2;y++) power+=energy[(k+x+y*side)&(count-1)];
    data[4*k]=128+gx[k]*255; data[4*k+1]=128+gy[k]*255;
    data[4*k+2]=power*6.8; data[4*k+3]=mixUint32(k)&255;
  }
  const tex=new T.DataTexture(new Uint8Array(data.buffer),side,side);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.minFilter=T.LinearMipmapLinearFilter; tex.magFilter=T.LinearFilter;
  tex.generateMipmaps=true; tex.needsUpdate=true;
  return tex;
}
const unitSun=new T.Vector3(...SUN).normalize();
const uniform=value=>({value});
// Looking through two or more doors requires a line of sight common to
// *all* the openings, in plan. Propagate only this angular interval. A
// straight ray can only move away in either cell coordinate, so this is
// acyclic. The same interval contains the reflected frustum below water.
function sightlines(player, rooms, tangent) {
  const {ix,iz,x,z,yaw,pitch}=player, pi=Math.PI;
  const near=Math.cos(pitch)-tangent.y*Math.abs(Math.sin(pitch));
  const fov=near<=0 ? pi : Math.atan(tangent.x/near)+.025;
  const axes=[[0,-1],[1,0],[0,1],[-1,0]];
  function visit(i,j,lo,hi) {
    const room=rooms.get(`${ix+i},${iz+j}`);
    if(!room?.mesh) return;
    const dx=i*SPAN-x, dz=j*SPAN-z;
    if(Math.hypot(Math.max(0,Math.abs(dx)-15),Math.max(0,Math.abs(dz)-15))>=51) return;
    room.mesh.visible=true;
    for (let k=0;k<4;k++) {
      const [u,v]=axes[k];
      if(u*i+v*j<0 || !rooms.has(`${ix+i+u},${iz+j+v}`)) continue;
      const {center,width}=room.ports[k];
      const forward=Math.max(.00001,15+dx*u+dz*v), across=dx*-v+dz*u+center;
      const a=k*pi/2-yaw, r=width*.5+.04;
      let left=a+Math.atan2(across-r,forward), right=a+Math.atan2(across+r,forward);
      const wrap=Math.floor((left+pi)/(pi*2))*pi*2;
      left-=wrap; right-=wrap;
      if(left<=hi && right>=lo) visit(i+u,j+v,Math.max(left,lo),Math.min(right,hi));
      if(right-pi*2>=lo) visit(i+u,j+v,lo,Math.min(right-pi*2,hi));
    }
  }
  visit(0,0,-fov,fov);
}

// Let the eye adapt to the opening before crossing it. The two sides of a
// door have the same midpoint, even if a sun court meets a lamp-lit room.
function atmosphere(room) {
  const {dusk,amber}=room.air;
  const open=room.aperture==='sky', narrow=room.aperture==='shaft'||room.aperture==='well';
  const night=room.aperture==='night';
  const tint=(night?.031:open?.84:narrow?.26:.59)*(1-.72*dusk);
  return {
    adapt:night?3.5:(open?.57:narrow?1.46:.805)*(1+1.23*dusk),
    mist:new T.Vector3(.33+.44*amber,.56-.08*amber,.58-.32*amber).multiplyScalar(tint),
    sky:new T.Vector3(1.81+1.35*amber,2.13-.61*amber,2.58-1.91*amber).multiplyScalar(1-.7*dusk),
  };
}

export function lens(canvas){
  const gpu=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
  gpu.autoClear=false;
  const hdr=gpu.extensions.has('EXT_color_buffer_float') || gpu.extensions.has('EXT_color_buffer_half_float');
  const camera=new T.PerspectiveCamera(70,1,.045,84), reflected=camera.clone();
  const world=new T.Scene(), sky=new T.Scene(), screen=new T.Scene(), quad=new T.PlaneGeometry(2,2);
  const sun=new T.OrthographicCamera(-23,23,23,-23,.1,78);
  sun.position.copy(unitSun).multiplyScalar(38); sun.position.y+=6;
  sun.lookAt(0,6,0); sun.updateMatrixWorld();
  const lightSpace=new T.Matrix4().multiplyMatrices(sun.projectionMatrix,sun.matrixWorldInverse);
  const depthPass=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false});
  const occluders=new T.Mesh(new T.BufferGeometry(),depthPass);
  const occlusion=new T.Scene(); occlusion.add(occluders);
  const waves=uniform(waveTable()), time=uniform(0), mirror=uniform(0), haze=uniform(new T.Vector3(.26,.39,.39));
  const target=(z=false)=>new T.WebGLRenderTarget(1,1,{
    type:hdr?T.HalfFloatType:T.UnsignedByteType, depthBuffer:z,
  });
  const opaque=target(true), upside=target(true), water=target(), blur=target(), veil=target();
  opaque.depthTexture=new T.DepthTexture(1,1);
  const tangent=uniform(new T.Vector2()), basis=uniform(new T.Matrix3()), eye=uniform(new T.Vector3());
  const wakes=uniform(Array.from({length:8},()=>new T.Vector4(0,0,-10,0)));
  const drift=uniform(new T.Vector2()), stepUV=uniform(new T.Vector2()), exposure=uniform(.81), fade=uniform(0);
  const pass=(fragmentShader,uniforms)=>new T.ShaderMaterial({vertexShader:planeVertex,fragmentShader,
    uniforms,depthTest:false,depthWrite:false});
  const skyBasis=uniform(new T.Matrix3()), airlight=uniform(new T.Vector3());
  const dome=pass(`varying vec2 tex; uniform vec2 tangent; uniform mat3 skyBasis; uniform vec3 haze,airlight;
    void main(){
      vec3 d=normalize(skyBasis*vec3((tex*2.-1.)*tangent,-1.));
      vec3 sky=airlight*mix(vec3(1.7,1.66,1.5),vec3(.255,.55,.92),max(0.,d.y));
      gl_FragColor=vec4(mix(haze,sky,smoothstep(.04,.31,d.y)),1.);
    }`,{skyBasis,tangent,haze,airlight});
  const skyCard=new T.Mesh(quad,dome); skyCard.frustumCulled=false; sky.add(skyCard);
  const pool=pass(poolFragment,{sceneTex:uniform(opaque.texture),depths:uniform(opaque.depthTexture),
    mirrorTex:uniform(upside.texture),waves,stepUV,eye,time,tangent,basis,drift,wakes,haze});
  const gather=pass(gatherFragment,{source:uniform(water.texture),stepUV});
  const lateral=pass(scatterFragment,{source:uniform(veil.texture),delta:uniform(new T.Vector2())});
  const vertical=pass(scatterFragment,{source:uniform(blur.texture),delta:uniform(new T.Vector2())});
  const film=pass(filmFragment,{image:uniform(water.texture),veil:uniform(veil.texture),exposure,fade});
  const card=new T.Mesh(quad,pool); card.frustumCulled=false; screen.add(card);
  const mobile=matchMedia('(pointer:coarse)').matches;
  const shadowSize=mobile?768:1280;
  let first=true, quality=1, score=0, frames=0, index=0;
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h) return;
    const scale=Math.min(devicePixelRatio,Math.sqrt((mobile?1.05e6:2.6e6)/(w*h)))*quality;
    const x=Math.ceil(w*scale),y=Math.ceil(h*scale);
    gpu.setSize(x,y,false);
    opaque.setSize(x,y); water.setSize(x,y);
    upside.setSize(Math.ceil(x*.68),Math.ceil(y*.68));
    blur.setSize(Math.ceil(x/5),Math.ceil(y/5)); veil.setSize(blur.width,blur.height);
    stepUV.value.set(1/x,1/y);
    lateral.uniforms.delta.value.set(1/blur.width,0);
    vertical.uniforms.delta.value.set(0,1/blur.height);
    camera.aspect=w/h;
    camera.fov=Math.max(63,Math.min(89,2*Math.atan(1.12/camera.aspect)*180/Math.PI));
    camera.updateProjectionMatrix(); reflected.copy(camera);
    const slope=Math.tan(camera.fov*Math.PI/360);
    tangent.value.set(camera.aspect*slope,slope);
  }
  new ResizeObserver(resize).observe(canvas); resize();
  function cast(room){
    const depth=new T.DepthTexture(shadowSize,shadowSize);
    depth.compareFunction=T.LessEqualCompare;
    depth.magFilter=depth.minFilter=T.LinearFilter;
    const map=new T.WebGLRenderTarget(shadowSize,shadowSize,{depthTexture:depth,format:T.RedFormat});
    gpu.setRenderTarget(map); gpu.clear();
    for(const part of room.group){
      const geo=part.mesh.geometry, count=geo.drawRange.count;
      occluders.position.set(SPAN*(part.ix-room.ix),0,SPAN*(part.iz-room.iz));
      occluders.geometry=geo;
      geo.setDrawRange(0,geo.index.count);
      gpu.render(occlusion,sun);
      geo.setDrawRange(0,count);
    }
    gpu.setRenderTarget(null);
    room.map=map; room.mesh.material.uniforms.sunDepth.value=depth;
  }
  function install(room,{data,index,indices,beam},group){
    room.group=group;
    room.light=atmosphere(room);
    const geo=new T.BufferGeometry(), stream=new T.InterleavedBuffer(data,12);
    ['position','normal','indirect','surface'].forEach((name,i)=>{
      geo.setAttribute(name,new T.InterleavedBufferAttribute(stream,3,i*3));
    });
    geo.setIndex(new T.BufferAttribute(index,1));
    geo.setDrawRange(0,indices);
    const material=new T.ShaderMaterial({vertexShader:masonryVertex,fragmentShader:masonryFragment,
      uniforms:{time, origin:uniform(new T.Vector2()), drift,
        doors:uniform(room.ports.map(p=>new T.Vector3(p.center,p.width/2,p.rise))), waves, mirrored:mirror, haze, heat:uniform(room.air.heat), wet:uniform(+(room.y<0)),
        sunDir:uniform(unitSun), sunlight:uniform(new T.Vector3(...beam)), pixel:uniform(1/shadowSize),
        lightSpace:uniform(lightSpace),sunDepth:uniform(null)}});
    room.mesh=new T.Mesh(geo,material); world.add(room.mesh);
  }
  function remove(room){
    if(!room.mesh) return;
    room.map?.dispose(); world.remove(room.mesh);
    room.mesh.geometry.dispose(); room.mesh.material.dispose();
  }
  function view(cam,dest){
    cam.updateMatrixWorld(); skyBasis.value.setFromMatrix4(cam.matrixWorld);
    gpu.setRenderTarget(dest); gpu.clear(); gpu.render(sky,cam); gpu.render(world,cam);
  }
  function filter(material,dest){
    card.material=material; gpu.setRenderTarget(dest); gpu.render(screen,camera);
  }
  function ring(x,z,k){
    wakes.value[index++%8].set(x,z,time.value,k);
  }
  const mist=new T.Vector3(), skyLight=new T.Vector3();
  function adapt(room,rooms,x,z,dt){
    let target=room.light.adapt;
    mist.copy(room.light.mist); skyLight.copy(room.light.sky);
    const side=Math.abs(x)>Math.abs(z)?(x>0?1:3):(z>0?2:0);
    const distance=15-Math.max(Math.abs(x),Math.abs(z));
    if(distance<5){
      const {center,width}=room.ports[side];
      const along=(side%2?z:x)*(side>1?-1:1);
      const d=Math.hypot(distance,Math.max(0,Math.abs(along-center)-width/2));
      const i=room.ix+(side%2?Math.sign(x):0), j=room.iz+(side%2?0:Math.sign(z));
      const other=rooms.get(`${i},${j}`)?.light;
      if(other && d<5){
        const weight=.5*(1-Math.sin(d*Math.PI/10));
        mist.lerp(other.mist,weight); skyLight.lerp(other.sky,weight);
        target*=Math.pow(other.adapt/target,weight);
      }
    }
    const blend=first?1:1-Math.exp(-dt*(target<exposure.value?1.45:.8));
    exposure.value+=(target-exposure.value)*blend;
    haze.value.lerp(mist,blend); airlight.value.lerp(skyLight,blend);
  }
  function render(player,rooms,dt){
    const {x,y,z,ix,iz,yaw,pitch}=player;
    const current=rooms.get(`${ix},${iz}`);
    if(!current?.mesh) return;
    time.value+=dt; fade.value=Math.min(1,fade.value+dt*1.6);
    adapt(current,rooms,x,z,dt);
    for(const room of rooms.values()) if(room.mesh) room.mesh.visible=false;
    sightlines(player,rooms,tangent.value);
    for(const room of rooms.values()){
      if(!room.mesh?.visible){
        if(room.map && time.value-room.seen>6){
          room.map.dispose(); room.map=null;
          room.mesh.material.uniforms.sunDepth.value=null;
        }
        continue;
      }
      room.seen=time.value;
      const dx=SPAN*(room.ix-ix),dz=SPAN*(room.iz-iz);
      room.mesh.position.set(dx,0,dz);
      room.mesh.material.uniforms.origin.value.set(dx,dz);
      if(!room.map) cast(room);
    }
    eye.value.set(x,y,z); drift.value.set(ix*SPAN,iz*SPAN);
    camera.position.copy(eye.value); camera.rotation.set(pitch,-yaw,0,'YXZ');
    reflected.position.set(x,-y,z); reflected.rotation.set(-pitch,-yaw,0,'YXZ');
    mirror.value=1; view(reflected,upside);
    mirror.value=0; view(camera,opaque);
    basis.value.setFromMatrix4(camera.matrixWorld);
    filter(pool,water); filter(gather,veil); filter(lateral,blur); filter(vertical,veil); filter(film,null);
    first=false;
    // Avoid repeatedly reallocating the frame buffers for isolated stalls.
    if(time.value>2){
      score+=dt;
      if(++frames===54){
        const next=score>1.99?Math.max(.5,quality-.15):score<1.04?Math.min(1,quality+.05):quality;
        if(next!==quality){ quality=next; resize(); }
        score=frames=0;
      }
    }
  }
  return {install,render,remove,ring};
}
