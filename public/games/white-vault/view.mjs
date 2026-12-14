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
      const unit = ['shadow', 'ripples', 'scene', 'depth', 'reflected', 'bounce', 'picture', 'previous'].indexOf(name);
      if (unit >= 0) gl.uniform1i(uniform[name], unit);
    }
    return { p, uniform };
  }
  const stone = program(shaders.stoneVertex, shaders.stoneFragment);
  const sun = program(shaders.shadowVertex, shaders.shadowFragment);
  const surface = program(shaders.screenVertex, shaders.waterFragment);
  const meter = program(shaders.screenVertex, shaders.meterFragment);
  const film = program(shaders.screenVertex, shaders.filmFragment);
  const tex = gl.TEXTURE_2D,
    fb = gl.FRAMEBUFFER;
  function texture(unit, w, h, isDepth = false, pixels = null) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(tex, t);
    if (isDepth) gl.texImage2D(tex, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    else if (unit === 4 || unit === 6) gl.texStorage2D(tex, 1, gl.RGB10_A2, w, h);
    else gl.texImage2D(tex, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const mode = isDepth && unit !== 0 && unit !== 5 ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(tex, gl.TEXTURE_MIN_FILTER, mode);
    gl.texParameteri(tex, gl.TEXTURE_MAG_FILTER, mode);
    if (pixels) {
      gl.generateMipmap(tex);
      gl.texParameteri(tex, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    } else {
      gl.texParameteri(tex, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(tex, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    if (!unit || unit === 5) gl.texParameteri(tex, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    return t;
  }
  texture(1, 256, 256, false, waveField());
  function target(unit, w, h) {
    const id = gl.createFramebuffer();
    gl.bindFramebuffer(fb, id);
    const shade = unit === 0 || unit === 5;
    const z = unit >= 6 ? null : texture(unit === 2 ? 3 : shade ? unit : 8, w, h, true);
    gl.framebufferTexture2D(fb, gl.DEPTH_ATTACHMENT, tex, z, 0);
    const c = shade ? null : texture(unit, w, h);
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
      c,
      dispose() {
        gl.deleteTexture(c);
        gl.deleteTexture(z);
        gl.deleteFramebuffer(id);
      },
    };
  }
  function basins(uniform, room) {
    gl.uniform1i(uniform.poolCount, room.pools.length);
    if (!room.pools.length) return;
    gl.uniform4fv(uniform['basins[0]'], room.regions);
    gl.uniform1fv(uniform['levels[0]'], room.levels);
  }
  function bind(unit, t) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(tex, t);
  }
  function begin(target) {
    gl.bindFramebuffer(fb, target.id);
    gl.viewport(0, 0, target.w, target.h);
    gl.clearColor(1, 1, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }
  let adapted = target(7, 1, 1),
    next = target(7, 1, 1);
  gl.bindFramebuffer(fb, adapted.id);
  gl.clearColor(0.47, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  let main, mirror, picture;
  function upload(tile, get) {
    const vao = gl.createVertexArray(),
      v = gl.createBuffer(),
      e = gl.createBuffer();
    tile.vertexBuffer = v;
    // Both extended solves have different distant cutoffs. Enforce one
    // shared trace, rather than choosing a different value on each side.
    for (const cut of tile.cuts) {
      cut.energy = Float32Array.from(cut.seam, (k) => tile.verts[k]);
      const other = get(tile.i + cut.dx, tile.j + cut.dz);
      if (!other) continue;
      const peer = other.cuts.find((c) => c.dx === -cut.dx && c.dz === -cut.dz);
      gl.bindBuffer(gl.ARRAY_BUFFER, other.vertexBuffer);
      const value = new Float32Array(1);
      for (let k = 0; k < cut.seam.length; k++) {
        value[0] = tile.verts[cut.seam[k]] = (cut.energy[k] + peer.energy[k]) * 0.5;
        gl.bufferSubData(gl.ARRAY_BUFFER, peer.seam[k] * 4, value);
      }
    }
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
    tile.draw = (shadow = false) => {
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES, shadow ? count : tile.visible, gl.UNSIGNED_INT, 0);
    };
    tile.regions = new Float32Array(tile.pools.flatMap(({ x, z, X, Z }) => [x, z, X, Z]));
    tile.levels = new Float32Array(tile.pools.map((p) => p.level));
    // Both maps are immutable, including while crossing the local origin.
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(sun.p);
    basins(sun.uniform, tile);
    tile.shadow = target(0, 2048, 2048);
    tile.returnLight = target(5, tile.pools.length ? 1024 : 1, tile.pools.length ? 1024 : 1);
    begin(tile.shadow);
    gl.uniform1i(sun.uniform.upward, 0);
    tile.draw(true);
    if (tile.pools.length) {
      begin(tile.returnLight);
      gl.uniform1i(sun.uniform.upward, 1);
      tile.draw();
    }
    tile.dispose = () => {
      tile.shadow.dispose();
      tile.returnLight.dispose();
      gl.deleteBuffer(v);
      gl.deleteBuffer(e);
      gl.deleteVertexArray(vao);
    };
  }
  function draw(tile, player, clock, get, dt) {
    const ratio = devicePixelRatio;
    const w = Math.round(canvas.clientWidth * ratio),
      h = Math.round(canvas.clientHeight * ratio);
    if (!w || !h) return;
    if (!main || w !== main.w || h !== main.h) {
      main?.dispose();
      mirror?.dispose();
      picture?.dispose();
      canvas.width = w;
      canvas.height = h;
      main = target(2, w, h);
      mirror = target(4, w, h);
      picture = target(6, w, h);
    }
    const { x, z, eye, yaw, pitch } = player;
    const s = Math.sin(yaw),
      c = Math.cos(yaw),
      t = Math.sin(pitch),
      u = Math.cos(pitch);
    const fy = Math.max(0.71, (0.56 * h) / w),
      fx = (fy * w) / h;
    const basis = [c, 0, s, -s * t, u, c * t, s * u, t, -c * u];
    function camera({ p, uniform }, room = tile) {
      gl.useProgram(p);
      gl.uniform3f(uniform.eye, x + (tile.i - room.i) * 64, eye + tile.base - room.base, z + (tile.j - room.j) * 64);
      gl.uniformMatrix3fv(uniform.basis, false, basis);
      gl.uniform2f(uniform.field, fx, fy);
      gl.uniform1f(uniform.clock, clock);
    }
    // Project a convex aperture. Clip its four sides against the near plane
    // before taking the bounding box, including when standing in the opening.
    const full = [0, 0, w, h];
    function windowOf(points, clip = full, pad = 2) {
      const corners = points.map(([X, Y, Z]) => {
        const a = X - x,
          b = Y - eye,
          d = Z - z,
          f = s * a - c * d;
        return [c * a + s * d, u * b - t * f, u * f + t * b];
      });
      let left = w,
        right = 0,
        bottom = h,
        top = 0;
      function include([a, b, d]) {
        const X = w * 0.5 * (1 + a / (fx * d)),
          Y = h * 0.5 * (1 + b / (fy * d));
        left = Math.min(left, X);
        right = Math.max(right, X);
        bottom = Math.min(bottom, Y);
        top = Math.max(top, Y);
      }
      for (let i = 0; i < 4; i++) {
        const a = corners[i],
          b = corners[(i + 1) % 4];
        if (a[2] > 0.001) include(a);
        if (a[2] > 0.001 !== b[2] > 0.001) {
          const q = (0.001 - a[2]) / (b[2] - a[2]);
          include([a[0] + q * (b[0] - a[0]), a[1] + q * (b[1] - a[1]), 0.001]);
        }
      }
      left = Math.max(clip[0], Math.floor(left) - pad);
      bottom = Math.max(clip[1], Math.floor(bottom) - pad);
      right = Math.min(clip[2], Math.ceil(right) + pad);
      top = Math.min(clip[3], Math.ceil(top) + pad);
      return left < right && bottom < top ? [left, bottom, right, top] : null;
    }
    function scissor([l, b, r, t], pad = 0) {
      gl.scissor(l - pad, b - pad, r - l + pad * 2, t - b + pad * 2);
    }
    const neighbors = [];
    for (const cut of tile.cuts) {
      const { dx, dz, end, w, sill, height } = cut;
      const room = get(tile.i + dx, tile.j + dz);
      if (!room) continue;
      const point = (a, b) => [dx * 32 + (dz ? end + a : 0), sill + b, dz * 32 + (dx ? end + a : 0)];
      const gate = [point(-w, 0), point(w, 0), point(w, height), point(-w, height)];
      const clip = dx * x + dz * z > 31.92 ? full : windowOf(gate);
      neighbors.push({ room, gate, clip, cut });
    }
    function geometry(plane, area = full, owner = tile) {
      const reflected = plane != null;
      gl.enable(gl.DEPTH_TEST);
      begin(reflected ? mirror : main);
      gl.enable(gl.SCISSOR_TEST);
      function submit(room, clip) {
        scissor(clip, reflected ? Math.ceil(w * 0.026) : 0);
        camera(stone, room);
        bind(0, room.shadow.z);
        bind(5, room.returnLight.z);
        basins(stone.uniform, room);
        gl.uniform1i(stone.uniform.mirror, reflected);
        gl.uniform1f(stone.uniform.plane, reflected ? plane + tile.base - room.base : 0);
        room.draw();
      }
      submit(tile, area);
      for (const { room, gate, clip, cut } of neighbors) {
        const mask =
          owner === room
            ? area
            : reflected && cut.dx * x + cut.dz * z <= 31.92
              ? windowOf(
                  gate.map(([X, Y, Z]) => [X, 2 * plane - Y, Z]),
                  area,
                )
              : clip;
        if (mask) submit(room, mask);
      }
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(null);
    }
    function quad() {
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    geometry(null);
    gl.bindFramebuffer(fb, picture.id);
    camera(surface);
    gl.uniform1i(surface.uniform.overlay, 0);
    quad();
    // One planar mirror per visible water level, never switching a global
    // plane as the observer crosses a threshold. A near pool wins overlaps.
    const pools = [];
    for (const { room, clip, cut } of [{ room: tile, clip: full }, ...neighbors]) {
      if (!clip) continue;
      const dx = (room.i - tile.i) * 64,
        dz = (room.j - tile.j) * 64;
      for (const pool of room.pools) {
        const plane = pool.level + room.base - tile.base;
        if (eye <= plane) continue;
        const small = Math.abs(pool.x) > room.halfX && Math.abs(pool.z) > room.halfZ;
        // Side pools lie beyond a transverse landing; no straight ray from
        // the nave can reach them without crossing the solid corner pier.
        if (small && (cut || (Math.abs(x) < tile.halfX && Math.abs(z) < tile.halfZ))) continue;
        if (cut && eye <= Math.max(cut.sill, room.base - tile.base)) continue;
        const l = pool.x + dx,
          r = pool.X + dx,
          b = pool.z + dz,
          a = pool.Z + dz;
        const area = windowOf(
          [
            [l, plane, b],
            [r, plane, b],
            [r, plane, a],
            [l, plane, a],
          ],
          clip,
        );
        if (area) pools.push({ room, plane, area, box: [l, b, r, a] });
      }
    }
    pools.sort((a, b) => a.plane - b.plane);
    for (const { room, plane, area, box } of pools) {
      geometry(plane, area, room);
      gl.bindFramebuffer(fb, picture.id);
      camera(surface);
      gl.uniform1i(surface.uniform.overlay, 1);
      gl.uniform1f(surface.uniform.water, plane);
      gl.uniform4fv(surface.uniform.bounds, box);
      gl.enable(gl.SCISSOR_TEST);
      scissor(area);
      quad();
      gl.disable(gl.SCISSOR_TEST);
    }
    bind(7, adapted.c);
    gl.useProgram(meter.p);
    gl.uniform1f(meter.uniform.dt, dt);
    gl.bindFramebuffer(fb, next.id);
    gl.viewport(0, 0, 1, 1);
    quad();
    [adapted, next] = [next, adapted];
    gl.bindFramebuffer(fb, null);
    gl.viewport(0, 0, w, h);
    gl.useProgram(film.p);
    bind(7, adapted.c);
    quad();
  }
  return { upload, draw };
}
