// Unlit WebGL 2. All surface radiance is computed offline by Cycles.
import { OrbitCamera } from '/tools/shared/orbit-camera.mjs';

const asset = (name) => new URL(name + new URL(import.meta.url).search, import.meta.url).href;

const vs = `#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 style;
uniform mat3 axes;
uniform vec3 pivot;
uniform vec2 size;
uniform float scale;
uniform float front;
out vec3 field;
void main(){
 vec3 p=(pos*scale-pivot)*axes;
 gl_Position=vec4(p.xy*size,(front-p.z)/96.-1.,1.);
 field=style;
}`;
const fs = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler2D surface;
uniform sampler2D irradiance;
uniform sampler2D gloss;
uniform sampler3D lut;
uniform int kind;
uniform vec4 chart;
uniform vec2 fit;
uniform vec3 pick;
in vec3 field;
out vec4 color;
void main(){
 vec2 uv=field.xy;
 if(kind==0) color=vec4(field,1.);
 else if(kind==1) color=vec4(texture(surface,uv).rgb,1.);
 else if(kind==2){
   vec2 st=chart.xy+uv*chart.zw;
   vec2 p=(uv-.5)*fit+.5;
   vec3 ink=texture(surface,p).rgb;
   if(any(greaterThan(abs(p-.5),vec2(.5)))) ink=vec3(.98,.97,.94);
   vec3 light=texture(irradiance,st).rgb*2.;
   vec3 reflection=texture(gloss,st).rgb*.125;
   vec3 rgb=ink*(light*light)+reflection;
   color=vec4(texture(lut,(sqrt(clamp(rgb*.25,0.,1.))*47.+.5)/48.).rgb,1.);
 }else if(kind==3){
   vec3 base=texture(surface,clamp(uv,.01,.99)).rgb;
   float edge=max(abs(uv.x-.5),abs(uv.y-.5));
   color=vec4(mix(base,vec3(.8078,.7922,.7686),smoothstep(.41,.5,edge)),1.);
 }else if(kind==4) color=vec4(.89,.905,.876,.03);
 else color=vec4(pick,1.);
}`;
async function request(name) {
  const res = await fetch(asset(name));
  if (!res.ok) throw Error(name + ' ' + res.status);
  return res;
}
async function ungzip(name) {
  const res = await request(name);
  // A host may already have decoded the entity via Content-Encoding.
  if (res.headers.get('content-encoding')?.includes('gzip')) {
    const bytes = await res.arrayBuffer();
    if (new Uint8Array(bytes)[0] !== 31) return bytes;
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export async function loadImage(src) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.referrerPolicy = 'no-referrer';
  img.src = src;
  await img.decode();
  return img;
}
export async function createScene(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, preserveDrawingBuffer: false });
  if (!gl) throw Error('WebGL 2');
  const program = gl.createProgram();
  for (const [type, code] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, code);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program, sh);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const U = Object.fromEntries(
    'axes pivot size scale front surface irradiance gloss lut kind chart fit pick'
      .split(' ')
      .map((k) => [k, gl.getUniformLocation(program, k)]),
  );
  for (const [i, k] of ['surface', 'irradiance', 'gloss', 'lut'].entries()) gl.uniform1i(U[k], i);
  const [meta, mesh, lut, ...assets] = await Promise.all([
    request('./scene.json').then((r) => r.json()),
    ungzip('./gallery.mesh.gz'),
    ungzip('./display.rgb.gz'),
    ...['atlas0', 'atlas1', 'shadow', 'irradiance', 'gloss', 'optic'].map((k) =>
      loadImage(asset(k + '.webp')),
    ),
  ]);
  const camera = new OrbitCamera();
  camera.perspective = false;
  const frames = meta.frames;
  const ext = gl.getExtension('EXT_texture_filter_anisotropic');
  function texture(source, srgb = false, unit = 0, level = 8, existing = null) {
    const t = existing || gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, level);
    if (ext)
      gl.texParameterf(
        gl.TEXTURE_2D,
        ext.TEXTURE_MAX_ANISOTROPY_EXT,
        Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)),
      );
    gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  const atlases = assets.slice(0, 2).map((im) => texture(im, false, 0, 2));
  atlases.push(texture(assets[5]));
  const groundTex = texture(assets[2]);
  texture(assets[3], false, 1, 3);
  texture(assets[4], false, 2, 3);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_3D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, 48, 48, 48, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(lut));
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
  gl.activeTexture(gl.TEXTURE0);
  const white = document.createElement('canvas');
  white.width = white.height = 4;
  const wc = white.getContext('2d');
  wc.fillStyle = 'white';
  wc.fillRect(0, 0, 4, 4);
  const paper = texture(white, true);
  function vao(positions, values, indices, n) {
    const handle = gl.createVertexArray();
    gl.bindVertexArray(handle);
    for (const [i, data] of [positions, values].entries()) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const type =
        data instanceof Int16Array
          ? gl.SHORT
          : data instanceof Uint16Array
            ? gl.UNSIGNED_SHORT
            : data instanceof Uint8Array
              ? gl.UNSIGNED_BYTE
              : gl.FLOAT;
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, i ? n : 3, type, !!i, 0, 0);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    return { handle, count: indices.length };
  }
  function quad(vertices, uv = [0, 0, 1, 0, 1, 1, 0, 1]) {
    return vao(
      new Float32Array(vertices.flat()),
      new Float32Array(uv),
      new Uint32Array([0, 1, 2, 0, 2, 3]),
      2,
    );
  }
  let offset = 0;
  function take(type, length) {
    const bytes = length * type.BYTES_PER_ELEMENT;
    // The packed byte channels can leave the next index array unaligned.
    const out = offset % type.BYTES_PER_ELEMENT
      ? new type(mesh.slice(offset, offset + bytes))
      : new type(mesh, offset, length);
    offset += bytes;
    return out;
  }
  function decode(n) {
    const [verts, tris] = take(Uint32Array, 2);
    const xyz = take(Int16Array, verts * 3);
    const v = new Int16Array(verts * 3);
    for (let j = 0; j < 3; j++) {
      let acc = 0;
      for (let i = 0; i < verts; i++) v[3 * i + j] = acc += xyz[j * verts + i];
    }
    const typ = n === 3 ? Uint8Array : Uint16Array;
    const data = take(typ, n * verts),
      attr = new typ(data.length);
    for (let j = 0; j < n; j++) for (let i = 0; i < verts; i++) attr[i * n + j] = data[j * verts + i];
    const ind = take(Uint32Array, tris);
    for (let i = 1; i < tris; i++) ind[i] += ind[i - 1];
    return vao(v, attr, ind, n);
  }
  const chunks = [decode(3), decode(2), decode(2), decode(2)];
  if (offset !== mesh.byteLength) throw Error('Geometry');
  const floor = quad(
    [
      [-85, -85, -0.543],
      [85, -85, -0.543],
      [85, 85, -0.543],
      [-85, 85, -0.543],
    ],
    [-2.333, -2.333, 3.333, -2.333, 3.333, 3.333, -2.333, 3.333],
  );
  const glass = meta.glass.map((q) => quad(q));
  const distance = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
  const codes = Object.keys(frames).sort();
  for (const code of codes) {
    const p = frames[code],
      c = p.corners;
    p.geom = quad(c);
    p.width = distance(c[0], c[1]);
    p.height = distance(c[0], c[3]);
    p.center = c[0].map((v, i) => (v + c[2][i]) / 2);
    p.fit = [1, 1];
  }
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.clearColor(0.81, 0.79, 0.77, 1);
  function pass(g, k, t) {
    gl.uniform1i(U.kind, k);
    gl.bindVertexArray(g.handle);
    gl.bindTexture(gl.TEXTURE_2D, t || paper);
    gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, 0);
  }
  function draw(select = false) {
    const w = canvas.width,
      h = canvas.height;
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix3fv(U.axes, false, [...camera.right, ...camera.up, ...camera.back]);
    gl.uniform3fv(U.pivot, camera.center);
    gl.uniform2f(U.size, (2 * h) / w / camera.span, 2 / camera.span);
    // A near plane between the viewer and the print keeps distant furniture
    // out of close views, including the ID pass. Restore depth when zooming out.
    gl.uniform1f(
      U.front,
      Math.min(96, (camera.front ?? 96) + Math.max(0, camera.span - (camera.focusSpan ?? 0)) * 1.8),
    );
    gl.uniform1f(U.scale, 1);
    if (!select) pass(floor, 3, groundTex);
    gl.uniform1f(U.scale, 1 / 4000);
    gl.uniform3f(U.pick, 0, 0, 0);
    chunks.forEach((g, i) => pass(g, select ? 5 : i ? 1 : 0, atlases[i - 1]));
    gl.uniform1f(U.scale, 1);
    for (const [j, code] of codes.entries()) {
      const p = frames[code];
      gl.uniform3f(U.pick, (j + 1) / 255, 0, 0);
      gl.uniform4fv(U.chart, p.uv);
      gl.uniform2fv(U.fit, p.fit);
      pass(p.geom, select ? 5 : 2, p.tex);
    }
    if (!select) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      glass.forEach((g) => pass(g, 4));
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  }
  function pick(x, y) {
    const px = Math.floor((x * canvas.width) / canvas.clientWidth),
      py = canvas.height - 1 - Math.floor((y * canvas.height) / canvas.clientHeight);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(px, py, 1, 1);
    draw(true);
    const result = new Uint8Array(4);
    gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, result);
    gl.disable(gl.SCISSOR_TEST);
    draw();
    return result[1] === 0 ? codes[result[0] - 1] : null;
  }
  let pending = false;
  function invalidate() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        draw();
      });
    }
  }
  function photo(code, source) {
    const f = frames[code];
    if (!source) {
      if (f.tex) gl.deleteTexture(f.tex);
      f.tex = null;
      f.fit = [1, 1];
      delete f.id;
      invalidate();
      return;
    }
    const ratio = (source.naturalWidth || source.width) / (source.naturalHeight || source.height);
    const fit = f.width / f.height / ratio;
    f.fit = [Math.max(1, fit), Math.max(1, 1 / fit)];
    f.tex = texture(source, true, 0, 10, f.tex);
    invalidate();
  }
  return { camera, frames, pick, photo, invalidate };
}
