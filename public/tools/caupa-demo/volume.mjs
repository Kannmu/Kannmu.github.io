// The two passes share the same camera. Draw the physical aperture to a depth
// texture, then integrate the acoustic volume only up to the nearest surface.
import { tau, pose, rotate, illumination, byte, microphones } from './field.mjs';

const camera = `
uniform vec3 center, rightAxis, upAxis, back;
uniform float span, convergence, farZ;
uniform vec2 viewport;
`;
const mesh = `#version 300 es
${camera}
layout(location=0) in vec3 origin;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 tangent;
layout(location=3) in vec3 shape;
layout(location=4) in vec3 tint;
out vec3 face, color;
out float light;
void main(){
  // Two caps and the wall of one cylindrical instance.
  int i=gl_VertexID%12;
  float a=6.28318530718*(float(gl_VertexID/12)+float(i==2||i==4||i==7||i==8||i==10))/48.;
  vec2 p=(i==0||i==3)?vec2(0.):vec2(cos(a),sin(a));
  float z=float(i<3||i==8||i==10||i==11);
  vec3 radial=tangent*p.x+cross(normal,tangent)*p.y;
  vec3 world=origin+radial*shape.x+(z-1.)*normal*shape.y;
  vec3 q=world-center;
  float d=dot(q,back);
  gl_Position=vec4(2.*vec2(dot(q,rightAxis)*viewport.y/viewport.x,dot(q,upAxis))/span,-d/farZ,1.-d*convergence);
  face=vec3(p, i<3 ? shape.z : 0.);
  color=i>=6 && shape.z>1.5 ? vec3(.51,.58,.61) : tint;
  light=i<6 ? .6+.35*z : .38+.29*dot(radial,normalize(vec3(-.6,-.6,.5)))+.22*pow(abs(dot(radial,rightAxis)),12.);
}`;
const surface = `#version 300 es
precision highp float;
in vec3 face, color;
in float light;
out vec4 pixel;
void main(){
  vec3 c=color*light;
  float r=length(face.xy);
  if(face.z>1.5){
    // Transducer: machined lip, dark recessed resonator and phase indicator.
    c=vec3(.075,.106,.12)+.045*r;
    c+=vec3(.22,.27,.29)*smoothstep(.48,.53,r)*(1.-smoothstep(.55,.65,r));
    c=mix(c,color,1.-smoothstep(.32,.44,r));
    c=mix(c,vec3(.34,.40,.42),smoothstep(.69,.75,r));
    c+=vec3(.42,.43,.43)*smoothstep(.75,.82,r)*(1.-smoothstep(.87,.99,r));
  } else if(face.z>.5){
    c+=.25*smoothstep(.957,.966,r)*(1.-smoothstep(.972,.98,r));
  }
  pixel=vec4(c,1.);
}`;
const triangle = `#version 300 es
void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`;
const volume = `#version 300 es
precision highp float;
precision highp sampler3D;
${camera}
uniform sampler2D board, depth;
uniform sampler3D field;
uniform vec3 low, size;
uniform float threshold, density, phase, pitch, floorZ, resolution;
uniform int mode;
uniform bool grid, waves, contours;
uniform vec3 cutAxis;
uniform float cut;
out vec4 pixel;
vec3 palette(float v){
  vec3 c=mix(vec3(.09,.27,.52),vec3(.10,.71,.83),smoothstep(0.,.32,v));
  c=mix(c,vec3(.42,.91,.82),smoothstep(.32,.53,v));
  c=mix(c,vec3(1.,.72,.29),smoothstep(.53,.69,v));
  c=mix(c,vec3(1.,.31,.09),smoothstep(.69,.85,v));
  return mix(c,vec3(1.,.99,.85),smoothstep(.85,1.,v));
}
void main(){
  vec2 uv=gl_FragCoord.xy/viewport;
  vec2 offset=(uv-.5)*viewport/viewport.y*span;
  vec3 lateral=rightAxis*offset.x+upAxis*offset.y;
  vec3 start=center+lateral, dir=lateral*convergence-back;
  float d=(2.*texture(depth,uv).r-1.)*farZ;
  float limit=d/max(.00001,1.-d*convergence);
  vec3 base=mix(vec3(.043,.064,.082),vec3(.121,.173,.205),exp(-3.5*dot(offset,offset)/(span*span)));
  if(grid && abs(dir.z)>.0001){
    float t=(floorZ-start.z)/dir.z;
    vec2 p=(start+t*dir).xy;
    vec2 fw=max(fwidth(p),vec2(.0001));
    vec2 l=abs(fract(p/pitch+.5)-.5)*pitch/fw;
    float line=1.-smoothstep(.05,.95,min(l.x,l.y));
    float fade=exp(-length(p)/span*1.95)*smoothstep(.015,.22,abs(dir.z));
    if(t> -farZ/(1.+farZ*convergence)){
      base+=vec3(.12,.17,.19)*line*fade;
      base+=vec3(.05,.28,.18)*(1.-smoothstep(0.,1.4,abs(p.x)/fw.x))*fade;
      base+=vec3(.37,.11,.07)*(1.-smoothstep(0.,1.4,abs(p.y)/fw.y))*fade;
    }
  }
  if(d<farZ) base=texture(board,uv).rgb;
  pixel=vec4(base,1.);
  if(density<=0.) return;
  vec3 inv=1./mix(dir,vec3(.000001),lessThan(abs(dir),vec3(.000001)));
  vec3 a=(low-start)*inv,b=(low+size-start)*inv;
  vec3 entry=min(a,b),exitP=max(a,b);
  float first=max(-farZ/(1.+farZ*convergence),max(max(entry.x,entry.y),entry.z));
  float last=min(limit,min(min(exitP.x,exitP.y),exitP.z));
  // Clip away the part between the viewer and a plane through the focus.
  float slope=dot(cutAxis,dir);
  float side=dot(cutAxis,back)<-.0001?-1.:1.;
  if(abs(slope)>.0001){
    float crossT=(cut-dot(cutAxis,start))/slope;
    if(slope*side<0.) first=max(first,crossT);
    else last=min(last,crossT);
  } else if(side*(dot(cutAxis,start)-cut)>0.) return;
  if(last<=first) return;
  float dt=1./(length(dir/size)*resolution*1.35);
  vec3 pos=(start+dir*(first+.5*dt)-low)/size;
  vec3 stepP=dir*dt/size;
  vec4 sum=vec4(0.);
  float prev=0.;
  for(int sampleIndex=0;sampleIndex<192;sampleIndex++){
    if(first+float(sampleIndex)*dt>=last) break;
    vec3 value=textureLod(field,pos,0.).rgb;
    float m=value.r;
    if(m>threshold){
      float f=clamp(log(m/threshold)/log(1./threshold),0.,1.);
      float v=mode==1 ? m : f;
      vec3 rgb=palette(v);
      vec2 ph=normalize(value.gb-vec2(.501961)+.0001);
      float wave=dot(ph,vec2(cos(phase),sin(phase)));
      if(mode==2) rgb=.55+.45*cos(atan(ph.y,ph.x)-phase+vec3(0.,2.,4.));
      vec3 edge=min(pos,1.-pos);
      float fade=smoothstep(0.,.095,min(edge.x,min(edge.y,edge.z)));
      float alpha=min(.92,fade*density*dt*length(dir)*.25*f*f*(waves?.58+.42*wave:1.));
      // Shade the actual −12 and −3 dB pressure surfaces. Interpolate the
      // crossing before taking the central difference in world coordinates.
      if(contours && mode!=2){
        float level=m>=.708 ? .708 : .251;
        if(prev<level && m>=level && level>threshold){
          vec3 q=pos-stepP*(m-level)/(m-prev);
          vec3 e=vec3(1./resolution,0.,0.);
          vec3 normal=normalize(vec3(
            textureLod(field,q+e.xyy,0.).r-textureLod(field,q-e.xyy,0.).r,
            textureLod(field,q+e.yxy,0.).r-textureLod(field,q-e.yxy,0.).r,
            textureLod(field,q+e.yyx,0.).r-textureLod(field,q-e.yyx,0.).r)/size+1e-8);
          float rim=pow(1.-abs(dot(normal,normalize(dir))),2.);
          rgb+=vec3(.3,.4,.42)*rim;
          alpha=max(alpha,(.12+.55*rim)*fade*density);
        }
      }
      sum+=(1.-sum.a)*vec4(rgb,1.)*alpha;
      if(sum.a>.994) break;
    }
    prev=m;
    pos+=stepP;
  }
  pixel.rgb=sum.rgb+base*(1.-sum.a);
}`;

function program(gl, vertex, fragment) {
  const p = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    gl.attachShader(p, sh);
    gl.deleteShader(sh);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS))
    throw Error(
      gl.getProgramInfoLog(p) +
        gl
          .getAttachedShaders(p)
          .map((sh) => gl.getShaderInfoLog(sh))
          .join('\n'),
    );
  const uniforms = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const { name, type } = gl.getActiveUniform(p, i),
      loc = gl.getUniformLocation(p, name);
    uniforms[name] =
      type === gl.FLOAT
        ? (v) => gl.uniform1f(loc, v)
        : type === gl.FLOAT_VEC3
          ? (v) => gl.uniform3fv(loc, v)
          : type === gl.FLOAT_VEC2
            ? (v) => gl.uniform2fv(loc, v)
            : (v) => gl.uniform1i(loc, v);
  }
  return (values) => {
    gl.useProgram(p);
    for (const [k, v] of Object.entries(values)) uniforms[k](v);
  };
}

// One cylinder per transducer, plus the carrier, bezel, microphones and LEDs.
export function hardware(s, entries, loc) {
  const data = [];
  function cylinder(p, normal, tangent, r, h, kind, color) {
    data.push(...p, ...normal, ...tangent, r, h, kind, ...color);
  }
  const metal = [0.48, 0.54, 0.56],
    dark = [0.13, 0.19, 0.22];
  if (s.layout === 'down') cylinder([0, 0, 0], [0, 0, 1], [1, 0, 0], 62, 2, 1, metal);
  for (const { b, frame } of entries) {
    const { tx, normal, R, world } = pose(b),
      tangent = rotate(R, [1, 0, 0]);
    const part = (p, ...rest) => cylinder(p, normal, tangent, ...rest);
    part(world([0, 0, 0]), 54, 4, 1, dark);
    part(world([0, 0, -2.5]), 54.2, 0.65, 0, metal);
    tx.forEach((p, i) => {
      const [ph, l] = frame[i];
      const color = [0, 2, 4].map(
        (shift) => (0.62 + 0.31 * Math.cos((tau * ph) / 256 + shift)) * Math.sqrt(l / 128),
      );
      part(p, 4.52, 7, 2, color);
    });
    for (const [x, y] of microphones) part(world([x, y, 0.2]), 1.8, 1, 1, metal);
    const gains = (s.mode === 'cal' ? b.draft : b.trims).rgb;
    const light = (
      b.independent ? illumination({ ...s, color: b.color, paint: 'fixed' }, 0, 128, 0) : loc.rgb
    ).map((v, i) => byte((v * gains[i] * b.brightness) / 65025) / 255);
    for (const x of [-1, 1]) for (const y of [-1, 1]) part(world([33 * x, 33 * y, 7.2]), 1.25, 1, 0, light);
  }
  return data;
}

export function renderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
  if (!gl) return null;
  const drawMesh = program(gl, mesh, surface),
    drawField = program(gl, triangle, volume);
  const framebuffer = gl.createFramebuffer(),
    instances = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, instances);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  for (let i = 0; i < 5; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 60, i * 12);
    gl.vertexAttribDivisor(i, 1);
  }
  function texture(slot, target, filter) {
    gl.activeTexture(gl.TEXTURE0 + slot);
    const tex = gl.createTexture();
    gl.bindTexture(target, tex);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter);
    for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
      gl.texParameteri(target, axis, gl.CLAMP_TO_EDGE);
    return tex;
  }
  const color = texture(0, gl.TEXTURE_2D, gl.NEAREST),
    depth = texture(1, gl.TEXTURE_2D, gl.NEAREST);
  texture(2, gl.TEXTURE_3D, gl.LINEAR);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  let last, width, height;
  return (cam, s, entries, loc, t, data, pitch, w, h, fast) => {
    const ratio = Math.min(devicePixelRatio, Math.sqrt((fast ? 640000 : 2100000) / (w * h)));
    const W = Math.round(w * ratio),
      H = Math.round(h * ratio);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    if (W !== width || H !== height) {
      canvas.width = width = W;
      canvas.height = height = H;
      gl.viewport(0, 0, W, H);
      gl.activeTexture(gl.TEXTURE0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.DEPTH_COMPONENT24,
        W,
        H,
        0,
        gl.DEPTH_COMPONENT,
        gl.UNSIGNED_INT,
        null,
      );
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
      gl.activeTexture(gl.TEXTURE2);
    }
    if (data && last !== data) {
      const { n, voxels } = data;
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, n, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, voxels);
      last = data;
    }
    const camera = {
      center: cam.center,
      rightAxis: cam.right,
      upAxis: cam.up,
      back: cam.back,
      convergence: cam.convergence,
      span: cam.span,
      farZ: Math.max(cam.span * 6, 1000),
      viewport: [W, H],
    };
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (s.arrayVisible) {
      const objects = hardware(s, entries, loc);
      drawMesh(camera);
      gl.bindVertexArray(vao);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(objects), gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 48 * 12, objects.length / 15);
    }
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.DEPTH_TEST);
    const plane = ['YZ', 'XZ', 'XY'].indexOf(s.section);
    drawField({
      ...camera,
      board: 0,
      depth: 1,
      field: 2,
      low: data?.box.min ?? [0, 0, 0],
      size: data?.box.size ?? [1, 1, 1],
      threshold: 10 ** (s.cutoff / 20),
      resolution: fast ? Math.min(data?.n ?? 1, 42) : (data?.n ?? 1),
      density: data?.peak && s.fieldVisible ? s.opacity / 100 : 0,
      mode: ['db', 'linear', 'phase'].indexOf(s.field),
      cutAxis: [0, 1, 2].map((i) => Number(i === plane)),
      cut: (s.center[plane] ?? 0) + s.cutOffset,
      contours: s.surfaces,
      phase: s.travel ? tau * (t % 1) : 0,
      waves: s.travel,
      grid: s.gridVisible,
      pitch,
      floorZ: s.layout === 'up' ? -11 : 0,
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
