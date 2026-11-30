import * as T from '../../assets/vendor/three/three.module.js';
import { N,WIDTH,TILE,LAYER } from './land.js';
import { getMarchingSurface } from './core/marchingCubes.js';

const palettes={
  morning: {sky:0x4a93bf, air:0xf6ddc0, light:0xffddad, shade:0xc2deed, ground:0xa9a094, dir:[.31,.50,-.81], lux:3.05},
  noon:    {sky:0x4085a9, air:0xd5e6de, light:0xfff1d6, shade:0xb5d6e0, ground:0x9da89b, dir:[.33,.91,-.28], lux:2.4},
  dusk:    {sky:0x52668b, air:0xf7b299, light:0xffbd8b, shade:0xb4bfd9, ground:0x737f8c, dir:[.83,.39,.32], lux:2.8}
};

// Stone grain, mineral seams and the paving are evaluated in metres. Using
// derivatives for thin lines keeps them from sparkling on distant surfaces.
function stone(floor=false) {
  const mat=new T.MeshStandardMaterial({color:floor ? 0xaabbb2 : 0xffffff,vertexColors:!floor,roughness:.91,metalness:0});
  mat.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 vStone;\n'+s.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvStone=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader=`varying vec3 vStone;
      float hash21(vec2 p){ p=fract(p*vec2(.1031,.11369));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x); }
      float noise21(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);}
      float lineAA(float x,float width){float d=abs(fract(x+.5)-.5),w=max(fwidth(x),.0003);return (1.-smoothstep(width-w*.5,width+w*.5,d))*(1.-smoothstep(.25,.5,w));}
      `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 p=vStone; vec2 uv=vec2(p.x+p.z*.57,p.y+p.z*.83);
      float cloud=noise21(uv*.24), grain=noise21(uv*21.);
      float fine=1.-smoothstep(.22,.95,max(fwidth(uv.x),fwidth(uv.y))*21.);
      diffuseColor.rgb*=.90+.15*cloud+.11*(grain-.5)*fine;
      ${floor ? `vec2 tile=p.xz/2.; tile.x+=mod(floor(tile.y),2.)*.5;
        float join=max(lineAA(tile.x,.006),lineAA(tile.y,.006));
        diffuseColor.rgb*=.94+.08*hash21(floor(tile))-.17*join;` : `
        float strata=noise21(p.xz*.042), district=noise21(p.xz*.011+5.);
        float bed=p.y+.036*p.x+.052*p.z+.24*cloud+1.3*strata;
        float band=1.-smoothstep(.10,.53,abs(mod(bed+3.,8.)-4.));
        float vein=lineAA(bed*2.1+.22*cloud,.023);
        float patina=(1.-smoothstep(.1,2.15,p.y))*(.36+cloud*.64);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.42,.68,.62),patina);
        diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.82,.42,.25),vec3(.48,.65,.61),smoothstep(.35,.70,district)),band*.75);
        diffuseColor.rgb*=1.-.12*vein;
        // A sparse pore field gives the stone a human scale close up.
        vec2 st=uv*9.;vec2 cell=floor(st);vec2 pt=fract(st)-vec2(hash21(cell),hash21(cell+7.));
        float pore=1.-smoothstep(.025,.07+max(fwidth(st.x),fwidth(st.y))*.45,length(pt));
        diffuseColor.rgb*=1.-pore*.21*(1.-smoothstep(.12,.7,max(fwidth(st.x),fwidth(st.y))));`}`);
  };
  mat.customProgramCacheKey=()=>floor?'fold-paving':'fold-stone';
  return mat;
}

const skyVertex=`varying vec3 vDir; void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}`;
const skyFragment=`varying vec3 vDir; uniform vec3 zenith,horizon,sunDir;
  float h(vec2 p){return fract(sin(dot(p,vec2(41.7,289.1)))*4375.85);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
  void main(){vec3 d=normalize(vDir);float y=max(d.y,0.);vec3 c=mix(horizon,zenith,1.-exp(-y*3.9));
  vec2 uv=d.xz/(y+.11);float wisps=.62*n(uv*1.3)+.27*n(uv*3.2)+.11*n(uv*9.);
  c=mix(c,vec3(.91,.92,.89),smoothstep(.53,.79,wisps)*smoothstep(.01,.21,y)*.48);
  float s=max(0.,dot(d,sunDir)); c+=vec3(.36,.22,.09)*pow(s,36.);c=mix(c,vec3(2.,1.65,1.12),smoothstep(.99968,.99986,s));
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  }`;

export class View {
  constructor(canvas) {
    this.canvas=canvas; this.coarse=matchMedia('(pointer:coarse)').matches;
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance',stencil:false});
    const r=this.renderer;
    r.outputColorSpace=T.SRGBColorSpace;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.08;
    r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap;r.shadowMap.autoUpdate=false;
    this.scene=new T.Scene();this.scene.fog=new T.Fog(0xefddbf,34,84);
    this.camera=new T.PerspectiveCamera(65,1,.09,220);this.camera.rotation.order='YXZ';
    this.city=new T.Group();this.scene.add(this.city);
    this.stone=stone();this.paving=stone(true);
    this.ground=new T.Mesh(new T.PlaneGeometry(520,520),this.paving);this.ground.rotation.x=-Math.PI/2;this.ground.position.y=-.015;this.ground.receiveShadow=true;this.scene.add(this.ground);
    this.ambient=new T.HemisphereLight(0xffffff,0x8d9e93,1.63);this.scene.add(this.ambient);
    this.sun=new T.DirectionalLight(0xffe4bb);this.sun.castShadow=true;
    const shadow=this.sun.shadow, reach=this.coarse?30:43;
    shadow.mapSize.setScalar(this.coarse?1024:2048);Object.assign(shadow.camera,{left:-reach,right:reach,top:reach,bottom:-reach,near:1,far:160});shadow.camera.updateProjectionMatrix();
    shadow.normalBias=.024;shadow.bias=-.00022;this.scene.add(this.sun,this.sun.target);
    this.direction=new T.Vector3();this.center=new T.Vector3();
    this.sky=new T.Mesh(new T.SphereGeometry(155,28,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
      uniforms:{zenith:{value:new T.Color()},horizon:{value:new T.Color()},sunDir:{value:this.direction}},vertexShader:skyVertex,fragmentShader:skyFragment}));
    this.sky.renderOrder=-10;this.scene.add(this.sky);
    this.ray=new T.Raycaster();this.ray.far=18;this.ndc=new T.Vector2();this.hits=[];
    this.ink=new T.LineBasicMaterial({color:0xffde85,transparent:true,depthWrite:false});this.traceMesh=null;
    this.pixelCap=this.coarse?1.35:1.65;this.scale=Math.min(devicePixelRatio||1,this.pixelCap);this.frames=0;this.frameMs=0;
    this.resize(); this.light('morning');
  }
  light(name) {
    const p=palettes[name] || palettes.morning;
    this.direction.fromArray(p.dir).normalize();this.sun.color.setHex(p.light);this.sun.intensity=p.lux;
    this.ambient.color.setHex(p.shade);this.ambient.groundColor.setHex(p.ground);
    this.scene.fog.color.setHex(p.air);this.sky.material.uniforms.horizon.value.setHex(p.air);this.sky.material.uniforms.zenith.value.setHex(p.sky);
    this.shadowAt(Infinity,Infinity);
  }
  shadowAt(x,z) {
    if(!Number.isFinite(x)){x=this.camera.position.x;z=this.camera.position.z;}
    this.center.set(Math.round(x/6)*6,3,Math.round(z/6)*6);
    this.sun.target.position.copy(this.center);this.sun.position.copy(this.center).addScaledVector(this.direction,78);this.renderer.shadowMap.needsUpdate=true;
    this.dirty=true;
  }
  resize() {
    const w=Math.max(1,this.canvas.clientWidth),h=Math.max(1,this.canvas.clientHeight);
    this.renderer.setPixelRatio(this.scale);this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.dirty=true;
  }
  adapt(dt) {
    if(dt<=0 || dt>.25)return;
    this.frames++; this.frameMs+=dt;
    if(this.frames<60)return;
    const avg=this.frameMs/this.frames;this.frames=this.frameMs=0;
    const next=avg>.028 ? Math.max(.72,this.scale-.14) : avg<.018 ? Math.min(devicePixelRatio,this.pixelCap,this.scale+.08) : this.scale;
    if(Math.abs(next-this.scale)>.03){this.scale=next;this.resize();}
  }
  install(chunk, data) {
    if (chunk.mesh) this.drop(chunk);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(data.position,3));g.setAttribute('normal',new T.BufferAttribute(data.normal,3));g.setAttribute('color',new T.BufferAttribute(data.tint,3,true));g.computeBoundingSphere();
    const mesh=new T.Mesh(g,this.stone);mesh.position.set(chunk.cx*WIDTH,0,chunk.cz*WIDTH);mesh.castShadow=mesh.receiveShadow=true;
    mesh.userData.chunk=chunk;chunk.faces=data.cells;chunk.mesh=mesh;this.city.add(mesh);mesh.updateMatrixWorld();this.renderer.shadowMap.needsUpdate=true;this.dirty=true;
  }
  drop(chunk) {this.city.remove(chunk.mesh);chunk.mesh.geometry.dispose();chunk.mesh=null;this.renderer.shadowMap.needsUpdate=true;this.dirty=true;}
  pose(p) {
    const c=this.camera,q=c.position,r=c.rotation;
    if(q.x===p.x && q.y===p.y && q.z===p.z && r.x===p.pitch && r.y===p.yaw)return;
    q.set(p.x,p.y,p.z);r.set(p.pitch,p.yaw,0,'YXZ');c.updateMatrixWorld();this.dirty=true;
  }
  pick() {
    this.hits.length=0;this.ray.setFromCamera(this.ndc,this.camera);this.ray.intersectObjects(this.city.children,false,this.hits);
    const hit=this.hits[0];if(!hit || hit.point.y<-.015)return null;
    const chunk=hit.object.userData.chunk,i=chunk.faces[hit.faceIndex];
    return {x:chunk.cx*N+i%N,y:Math.floor(i/(N*N)),z:chunk.cz*N+Math.floor(i/N)%N,mask:chunk.masks[i],point:hit.point};
  }
  draw() {
    if(!this.dirty && !this.traceMesh)return false;
    if(this.traceMesh){this.ink.opacity=Math.max(0,(this.traceEnd-performance.now())/700);if(!this.ink.opacity)this.clearTrace();}
    const p=this.camera.position;
    this.sky.position.copy(p);this.ground.position.x=Math.floor(p.x/4)*4;this.ground.position.z=Math.floor(p.z/4)*4;
    if(Math.abs(p.x-this.center.x)>5 || Math.abs(p.z-this.center.z)>5)this.shadowAt(p.x,p.z);
    this.renderer.render(this.scene,this.camera);this.dirty=false;return true;
  }
  clearTrace(){if(this.traceMesh){this.scene.remove(this.traceMesh);this.traceMesh.geometry.dispose();this.traceMesh=null;}}
  trace(hit){
    this.clearTrace();const {positions}=getMarchingSurface(hit.mask);if(!positions.length)return;
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    this.traceMesh=new T.LineSegments(new T.EdgesGeometry(g,14),this.ink);g.dispose();
    this.traceMesh.position.set(hit.x*TILE,hit.y*LAYER,hit.z*TILE);this.traceMesh.scale.set(TILE,LAYER,TILE);
    this.traceMesh.position.addScaledVector(this.ray.ray.direction,-.018);this.traceEnd=performance.now()+700;this.ink.opacity=1;this.scene.add(this.traceMesh);
  }
  dispose() {
    this.clearTrace();this.ink.dispose();
    for(const mesh of this.city.children)mesh.geometry.dispose();
    this.stone.dispose();this.paving.dispose();this.ground.geometry.dispose();this.sky.geometry.dispose();this.sky.material.dispose();this.sun.shadow.dispose();this.renderer.dispose();
  }
}
