import * as shaders from './shaders.mjs';

// Periodic gravity waves. Splat refracted rays into a second field so the
// bright lines are folds in ray density, with a finite source footprint.
function waveField() {
  const n = 256,
    map = new Uint8Array(n * n * 4),
    hits = new Float32Array(n * n);
  const waves = [
    [3, 2, 1],
    [-2, 5, 0.86],
    [7, -3, 0.7],
    [4, 9, 0.52],
    [-8, 6, 0.46],
    [9, 8, 0.31],
    [1, -14, 0.28],
    [-17, 2, 0.22],
  ];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let u = 0,
        v = 0;
      for (const [i, j, k] of waves) {
        const q = (Math.cos((2 * Math.PI * (i * x + j * y)) / n + i) * k) / Math.hypot(i, j);
        u += i * q;
        v += j * q;
      }
      const offset = 4 * (y * n + x);
      map[offset] = 128 + u * 35;
      map[offset + 1] = 128 + v * 35;
      const a = x + u * 7,
        b = y + v * 7;
      const l = Math.floor(a),
        t = Math.floor(b);
      for (let i = l; i <= l + 1; i++)
        for (let j = t; j <= t + 1; j++) {
          hits[(i & 255) + n * (j & 255)] += (1 - Math.abs(a - i)) * (1 - Math.abs(b - j));
        }
    }
  for (let i = 0; i < hits.length; i++) {
    let q = 0;
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) q += hits[(i + x + y * n) & 65535];
    map[i * 4 + 2] = Math.min(255, q * 7.5);
  }
  return map;
}

export function renderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) throw Error('WebGL 2 required');
  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, text] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, text);
      gl.compileShader(s);
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw Error(
        gl.getProgramInfoLog(p) +
          ' ' +
          gl
            .getAttachedShaders(p)
            .map((s) => gl.getShaderInfoLog(s))
            .join(' '),
      );
    gl.useProgram(p);
    const uniform = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(p, i).name;
      uniform[name] = gl.getUniformLocation(p, name);
      const unit = ['shadow', 'ripples', 'scene', 'depth', 'reflected'].indexOf(name);
      if (unit >= 0) gl.uniform1i(uniform[name], unit);
    }
    return { p, uniform };
  }
  const stone = program(shaders.stoneVertex, shaders.stoneFragment);
  const sun = program(shaders.shadowVertex, shaders.shadowFragment);
  const surface = program(shaders.screenVertex, shaders.waterFragment);
  const tex = gl.TEXTURE_2D,
    fb = gl.FRAMEBUFFER;
  function texture(unit, w, h, isDepth = false, pixels = null) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(tex, t);
    if (isDepth) gl.texImage2D(tex, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    else gl.texImage2D(tex, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const mode = isDepth && unit !== 0 ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(tex, gl.TEXTURE_MIN_FILTER, mode);
    gl.texParameteri(tex, gl.TEXTURE_MAG_FILTER, mode);
    if (pixels) {
      gl.generateMipmap(tex);
      gl.texParameteri(tex, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    } else {
      gl.texParameteri(tex, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(tex, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    if (!unit) gl.texParameteri(tex, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    return t;
  }
  texture(1, 256, 256, false, waveField());
  function target(unit, w, h) {
    const id = gl.createFramebuffer();
    gl.bindFramebuffer(fb, id);
    const z = texture(unit ? unit + 1 : 0, w, h, true);
    gl.framebufferTexture2D(fb, gl.DEPTH_ATTACHMENT, tex, z, 0);
    const c = unit ? texture(unit, w, h) : null;
    if (c) gl.framebufferTexture2D(fb, gl.COLOR_ATTACHMENT0, tex, c, 0);
    else {
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
    }
    if (gl.checkFramebufferStatus(fb) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Incomplete render target');
    return {
      id,
      w,
      h,
      z,
      dispose() {
        gl.deleteTexture(c);
        gl.deleteTexture(z);
        gl.deleteFramebuffer(id);
      },
    };
  }
  // Preserve both sides of a doorway while crossing it. Shadow coordinates
  // stay anchored to the masonry even after the local origin changes.
  const projections = [target(0, 2048, 2048), target(0, 2048, 2048)];
  function shadowFor(room, protectedRoom) {
    let entry = projections.find((t) => t.room === room);
    if (!entry) {
      entry = projections.find((t) => !t.room || t.room !== protectedRoom);
      gl.useProgram(sun.p);
      begin(entry);
      room.draw(true);
      entry.room = room;
    }
    return entry.z;
  }
  let main, mirror;
  function upload(tile) {
    const vao = gl.createVertexArray(),
      v = gl.createBuffer(),
      e = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, v);
    gl.bufferData(gl.ARRAY_BUFFER, tile.verts, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tile.idx, gl.STATIC_DRAW);
    for (const [i, size, offset] of [
      [0, 3, 0],
      [1, 3, 12],
      [2, 1, 24],
    ]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 28, offset);
    }
    const count = tile.idx.length;
    tile.idx = tile.verts = null;
    tile.draw = (shadow = false, cut) => {
      gl.bindVertexArray(vao);
      gl.drawElements(
        gl.TRIANGLES,
        cut ? cut.count : shadow ? count : tile.visible,
        gl.UNSIGNED_INT,
        cut ? cut.offset * 4 : 0,
      );
    };
    tile.dispose = () => {
      gl.deleteBuffer(v);
      gl.deleteBuffer(e);
      gl.deleteVertexArray(vao);
    };
  }
  function begin(target) {
    gl.bindFramebuffer(fb, target.id);
    gl.viewport(0, 0, target.w, target.h);
    gl.clearColor(1, 1, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }
  function draw(tile, player, clock, other) {
    const ratio = devicePixelRatio;
    const w = Math.round(canvas.clientWidth * ratio),
      h = Math.round(canvas.clientHeight * ratio);
    if (!w || !h) return;
    if (!main || w !== main.w || h !== main.h) {
      main?.dispose();
      mirror?.dispose();
      canvas.width = w;
      canvas.height = h;
      main = target(2, w, h);
      mirror = target(4, w, h);
    }
    gl.enable(gl.DEPTH_TEST);
    const localShadow = shadowFor(tile, other);
    const farShadow = other && shadowFor(other, tile);
    const { x, z, eye, yaw, pitch, exposure } = player;
    const s = Math.sin(yaw),
      c = Math.cos(yaw),
      t = Math.sin(pitch),
      u = Math.cos(pitch);
    const fov = Math.max(0.71, (0.56 * h) / w);
    function camera({ p, uniform }, room = tile) {
      gl.useProgram(p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(tex, room === tile ? localShadow : farShadow);
      gl.uniform3f(uniform.eye, x + (tile.i - room.i) * 64, eye, z + (tile.j - room.j) * 64);
      gl.uniformMatrix3fv(uniform.basis, false, [c, 0, s, -s * t, u, c * t, s * u, t, -c * u]);
      gl.uniform2f(uniform.field, (fov * w) / h, fov);
      gl.uniform1f(uniform.clock, clock);
      gl.uniform1f(uniform.water, room.water);
      gl.uniform2f(uniform.bounds, room.halfX, room.halfZ);
    }
    const gate = other?.cuts.find((c) => c.dx === tile.i - other.i && c.dz === tile.j - other.j);
    // Only one half of a shared approach may be straight. From its folded
    // counterpart, the far pool is visible before the origin changes. Switch
    // the mirror in the blind turn, keeping waves in the pool's coordinates.
    let pool = tile;
    if (gate?.axial) {
      const near = tile.cuts.find((c) => c.dx === -gate.dx && c.dz === -gate.dz);
      const lateral = near.dx ? z : x;
      if (Math.abs(lateral - near.end) < Math.abs(lateral - near.door)) pool = other;
    }
    function geometry(reflect) {
      camera(stone);
      gl.uniform1f(stone.uniform.exposure, exposure);
      gl.uniform1i(stone.uniform.mirror, reflect);
      gl.uniform1f(stone.uniform.plane, pool.water);
      tile.draw();
      if (other) {
        camera(stone, other);
        other.draw(false, gate.axial ? undefined : gate);
      }
    }
    if (pool.water > -2) {
      begin(mirror);
      geometry(1);
    }
    begin(main);
    geometry(0);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(fb, null);
    camera(surface, pool);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return { upload, draw };
}
