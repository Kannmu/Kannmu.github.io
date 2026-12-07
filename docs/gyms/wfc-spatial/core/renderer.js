// One triangle stream, camera, and hardware depth test for every channel.
// Machine readback uses an RGBA8 framebuffer, never a CSS-filtered preview.
import { EYE_HEIGHT } from "./physics.js";
export { EYE_HEIGHT };
export const CAMERA_DEFAULTS = Object.freeze({
  width: 320,
  height: 240,
  fov: 66,
  near: 0.08,
  far: 64,
  camera_height: EYE_HEIGHT,
});
export const SEMANTIC_IDS = Object.freeze({
  floor: 1,
  wall: 2,
  ceiling: 3,
  ramp: 4,
  pillar: 5,
  landmark: 6,
  marker: 7,
  beacon: 8,
  door: 9,
  rail: 10,
  obstacle: 11,
  platform: 12,
  window: 13,
  stairs: 14,
  glass: 15,
  other: 16,
  partition: 17,
  skybridge: 18,
  marker_detail: 19,
});
const channelList = ["rgb", "depth", "normal", "semantic"];
const palettes = {
  floor: [0.62, 0.67, 0.67],
  wall: [0.82, 0.81, 0.74],
  ceiling: [0.83, 0.87, 0.86],
  ramp: [0.68, 0.48, 0.3],
  pillar: [0.63, 0.38, 0.27],
  landmark: [0.17, 0.56, 0.58],
  marker: [0.89, 0.34, 0.19],
  beacon: [0.56, 0.38, 0.88],
  door: [0.32, 0.53, 0.52],
  railing: [0.27, 0.38, 0.44],
  obstacle: [0.52, 0.4, 0.34],
  platform: [0.56, 0.66, 0.65],
  window: [0.59, 0.73, 0.75],
  stairs: [0.67, 0.51, 0.34],
  glass: [0.63, 0.76, 0.8],
  rail: [0.27, 0.38, 0.44],
  partition: [0.64, 0.58, 0.49],
  skybridge: [0.53, 0.62, 0.62],
  marker_detail: [0.16, 0.18, 0.18],
  other: [0.65, 0.65, 0.65],
};
const colors = {
  amber: [0.99, 0.67, 0.18],
  blue: [0.2, 0.6, 0.92],
  coral: [0.94, 0.35, 0.27],
  cyan: [0.11, 0.72, 0.76],
  green: [0.24, 0.76, 0.45],
  orange: [0.95, 0.5, 0.18],
  pink: [0.92, 0.38, 0.68],
  purple: [0.62, 0.41, 0.88],
  red: [0.92, 0.28, 0.22],
  teal: [0.14, 0.58, 0.56],
  violet: [0.61, 0.38, 0.87],
  vermillion: [0.9, 0.31, 0.22],
  white: [0.89, 0.91, 0.86],
  yellow: [0.94, 0.77, 0.23],
};
const radians = Math.PI / 180;
export function cameraFrame(pose, opts = {}) {
  const width = opts.width ?? opts.res?.[0] ?? CAMERA_DEFAULTS.width,
    height = opts.height ?? opts.res?.[1] ?? CAMERA_DEFAULTS.height;
  const yaw = (pose.yaw + (opts.angle ?? opts.yaw_offset ?? 0)) * radians,
    pitch = (pose.pitch ?? 0) * radians;
  const sx = Math.sin(yaw),
    cx = Math.cos(yaw),
    sp = Math.sin(pitch),
    cp = Math.cos(pitch);
  return {
    width,
    height,
    near: opts.near ?? CAMERA_DEFAULTS.near,
    far: opts.far ?? CAMERA_DEFAULTS.far,
    eye: [
      pose.x,
      pose.y + (opts.camera_height ?? opts.eye_height ?? EYE_HEIGHT),
      pose.z,
    ],
    right: [cx, 0, sx],
    up: [-sx * sp, cp, cx * sp],
    forward: [sx * cp, sp, -cx * cp],
    slopeY: Math.tan(((opts.fov ?? CAMERA_DEFAULTS.fov) * radians) / 2),
    aspect: width / height,
  };
}
export function markerBoxes(marker, index = 0) {
  const { x, y, z } = marker.position ?? marker;
  const beacon =
    marker.kind === "beacon" ||
    (marker.kind == null && marker.radius != null && marker.height != null);
  const id =
      marker.instanceId ??
      (beacon && Number.isInteger(marker.id)
        ? marker.id
        : (beacon ? 0xf00000 : 0xe00000) + 1 + index),
    semantic = beacon ? "beacon" : "marker",
    color = colors[marker.color] ?? palettes[semantic],
    out = [];
  const box = (dx, cy, dz, hx, hy, hz, tint = color, boxSemantic = semantic) =>
    out.push({
      minX: x + dx - hx,
      maxX: x + dx + hx,
      minY: y + cy - hy,
      maxY: y + cy + hy,
      minZ: z + dz - hz,
      maxZ: z + dz + hz,
      semantic: boxSemantic,
      instanceId: id,
      color: tint,
      cellId: marker.cellId ?? null,
    });
  if (beacon) {
    const r = marker.radius ?? 0.12,
      h = marker.height ?? 0.38;
    box(0, 0.41 * h, 0, 0.6 * r, 0.41 * h, 0.6 * r);
    box(0, 0.87 * h, 0, r, 0.13 * h, r);
    return out;
  }
  box(0, 0.065, 0, 0.32, 0.065, 0.32, [0.29, 0.34, 0.39]);
  const pipCount = Math.max(1, Math.min(8, id - 0xe00000));
  for (let i = 0; i < pipCount; i++)
    box(
      (i - (pipCount - 1) / 2) * 0.055,
      0.17,
      0,
      0.022,
      0.035,
      0.055,
      palettes.marker_detail,
      "marker_detail",
    );
  box(0, 0.64, 0, 0.085, 0.52, 0.085, [0.42, 0.46, 0.48]);
  const shape = marker.shape ?? "single";
  if (shape === "arch") {
    for (const sign of [-1, 1])
      box(
        sign * 0.23,
        1.37,
        0,
        0.095,
        0.3,
        0.15,
        palettes.marker_detail,
        "marker_detail",
      );
    box(
      0,
      1.68,
      0,
      0.325,
      0.075,
      0.15,
      palettes.marker_detail,
      "marker_detail",
    );
  } else if (shape === "cross") {
    box(0, 1.4, 0, 0.095, 0.315, 0.16, palettes.marker_detail, "marker_detail");
    for (const sign of [-1, 1])
      box(
        sign * 0.205,
        1.4,
        0,
        0.11,
        0.09,
        0.16,
        palettes.marker_detail,
        "marker_detail",
      );
  } else {
    const count = shape === "double" ? 2 : shape === "triple" ? 3 : 1;
    for (let i = 0; i < count; i++)
      box(
        (i - (count - 1) / 2) * 0.24,
        1.39,
        0,
        count === 1 ? 0.23 : 0.085,
        0.245,
        0.18,
        palettes.marker_detail,
        "marker_detail",
      );
  }
  return out;
}
function point(v) {
  return Array.isArray(v) ? v : [v.x, v.y, v.z];
}
function appendFace(
  data,
  vertices,
  material,
  semantic,
  instance,
  colorOverride,
) {
  const p = vertices.map(point),
    a = p[1].map((x, i) => x - p[0][i]),
    b = p[2].map((x, i) => x - p[0][i]),
    n = [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ],
    norm = Math.hypot(...n);
  if (!norm) return;
  const normal = n.map((x) => x / norm),
    color =
      colorOverride ??
      colors[material] ??
      palettes[material] ??
      palettes[semantic] ??
      palettes.other,
    semanticId = SEMANTIC_IDS[semantic] ?? SEMANTIC_IDS.other,
    privateId = instance || semanticId;
  for (let k = 1; k + 1 < p.length; k++)
    for (const v of [p[0], p[k], p[k + 1]])
      data.push(...v, ...normal, ...color, semanticId, privateId);
}
function appendBox(data, b) {
  const v = [
    [b.minX, b.maxX],
    [b.minY, b.maxY],
    [b.minZ, b.maxZ],
  ];
  for (let axis = 0; axis < 3; axis++)
    for (const side of [0, 1]) {
      const face = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ].map(([u, w]) => {
        const p = [];
        p[axis] = v[axis][side];
        p[(axis + 1) % 3] = v[(axis + 1) % 3][u];
        p[(axis + 2) % 3] = v[(axis + 2) % 3][w];
        return p;
      });
      if (!side) face.reverse();
      appendFace(data, face, b.semantic, b.semantic, b.instanceId, b.color);
    }
}
const vertexSource = `#version 300 es
precision highp float;
precision highp int;

layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 tint;
layout(location=3) in vec2 ids;

uniform vec3 eye;
uniform mat3 basis;
uniform vec4 lens;

out vec3 viewPosition;
out vec3 worldPosition;
flat out vec3 worldNormal;
flat out vec3 viewNormal;
flat out vec3 material;
flat out uvec2 surfaceIds;

void main() {
  viewPosition = basis * (position - eye);
  worldPosition = position;
  worldNormal = normal;
  viewNormal = basis * normal;
  material = tint;
  surfaceIds = uvec2(ids);
  gl_Position = vec4(viewPosition.xy * lens.xy,
                     viewPosition.z * lens.z + lens.w,
                     -viewPosition.z);
}`;
const fragmentSource = `#version 300 es
precision highp float;
precision highp int;

in vec3 viewPosition;
in vec3 worldPosition;
flat in vec3 worldNormal;
flat in vec3 viewNormal;
flat in vec3 material;
flat in uvec2 surfaceIds;

uniform int channel;
uniform bool readback;
uniform bool aliasSurfaces;
uniform vec2 depthRange;
uniform vec3 lightDir;
uniform float fogDensity;
uniform int blockerCount;
uniform vec3 blockerMin[8];
uniform vec3 blockerMax[8];
uniform uint blockerIds[8];
uniform float noiseStd;
uniform uint noiseSeed;
out vec4 fragment;

vec3 packed24(uint id) {
  return vec3(float(id & 255u), float((id >> 8u) & 255u), float((id >> 16u) & 255u)) / 255.0;
}
uint mixBits(uint x) {
  x ^= x >> 16u;
  x *= 2246822519u;
  x ^= x >> 13u;
  x *= 3266489917u;
  return x ^ (x >> 16u);
}
float boxDistance(vec3 p, vec3 lo, vec3 hi) {
  vec3 q = max(max(lo - p, p - hi), vec3(0.0));
  return length(q);
}
float rayBox(vec3 origin, vec3 direction, vec3 lo, vec3 hi) {
  vec3 signs = mix(vec3(-1.0), vec3(1.0), greaterThanEqual(direction, vec3(0.0)));
  vec3 inv = signs / max(abs(direction), vec3(0.00001));
  vec3 t0 = (lo - origin) * inv, t1 = (hi - origin) * inv;
  vec3 enter = min(t0, t1), exit = max(t0, t1);
  float nearHit = max(max(enter.x, enter.y), enter.z);
  float farHit = min(min(exit.x, exit.y), exit.z);
  return farHit >= max(nearHit, 0.0) ? max(nearHit, 0.0) : -1.0;
}
vec3 neutralMaterial(uint id){
  if(id==1u) return vec3(.66);
  if(id==2u) return vec3(.70);
  if(id==3u) return vec3(.80);
  if(id==4u) return vec3(.61);
  if(id==5u || id==6u) return vec3(.58);
  if(id==7u) return vec3(.84);
  if(id==8u) return vec3(.76);
  if(id==19u) return vec3(.16);
  return vec3(.68);
}
float localContact(vec3 p, vec3 n, uint ownId) {
  float ao = 1.0, shadow = 1.0;
  for (int i = 0; i < 8; i++) {
    if (i >= blockerCount) break;
    if (blockerIds[i] == ownId) continue;
    float d = boxDistance(p, blockerMin[i], blockerMax[i]);
    ao *= 1.0 - 0.16 * (1.0 - smoothstep(0.12, 1.8, d));
    if (dot(n, lightDir) > 0.02 && d > 0.035) {
      float hit = rayBox(p + n * 0.035, lightDir, blockerMin[i], blockerMax[i]);
      if (hit > 0.0 && hit < 14.0) shadow = min(shadow, 0.70);
    }
  }
  return ao * shadow;
}
float surfaceTexture(uint id, vec3 p, vec3 n) {
  if (id == 1u) {
    vec2 coord = p.xz / 1.5;
    vec2 pixel = max(fwidth(coord), vec2(0.0001));
    vec2 edge = abs(fract(coord + vec2(0.5)) - vec2(0.5)) / pixel;
    float seam = 1.0 - smoothstep(0.55, 1.15, min(edge.x, edge.y));
    return 1.0 - 0.075 * seam;
  }
  if (id == 4u) {
    vec2 axis = normalize(n.xz + vec2(0.000001));
    float coord = dot(p.xz, axis) / 0.36;
    float phase = abs(fract(coord) - 0.5) / max(fwidth(coord), 0.0001);
    float tread = 1.0 - smoothstep(0.42, 1.0, phase);
    return 1.0 - 0.11 * tread;
  }
  return 1.0;
}
float exponentialFog(float d) {
  return 1.0 - exp(-max(fogDensity, 0.0) * d);
}
float noise(uint key) {
  uint a = mixBits(key), b = mixBits(key + 0x9e3779b9u);
  return (float(a & 65535u) + float(a >> 16u) + float(b & 65535u) + float(b >> 16u) - 131070.0) * (1.7320508 / 65535.0);
}
void main() {
  float facing = gl_FrontFacing ? 1.0 : -1.0;
  float distanceM = length(viewPosition);
  if (channel == 1) {
    float scaled = clamp((distanceM - depthRange.x) / (depthRange.y - depthRange.x), 0.0, 1.0);
    uint code = uint(round(scaled * 65534.0));
    vec3 visual = mix(vec3(.90, .95, .89), vec3(.09, .24, .31), sqrt(scaled));
    fragment = vec4(readback ? packed24(code) : visual, 1.0);
  } else if (channel == 2) {
    fragment = vec4(normalize(viewNormal) * facing * .5 + .5, 1.0);
  } else if (channel == 3) {
    uint id = aliasSurfaces ? surfaceIds.x : surfaceIds.y;
    uint hue = id * 2654435761u;
    fragment = vec4(readback ? packed24(id) : .24 + packed24(hue) * .64, 1.0);
  } else {
    vec3 n = normalize(worldNormal) * facing;
    float hemisphere = .30 + .38 * (n.y * .5 + .5);
    float direct = .42 + .48 * max(0.0, dot(n, lightDir));
    float light = clamp(hemisphere + direct, .20, 1.15);
    float contact = localContact(worldPosition, n, surfaceIds.y);
    float fog = exponentialFog(distanceM);
    vec3 base = aliasSurfaces ? neutralMaterial(surfaceIds.x) : material;
    float patternFactor = surfaceTexture(surfaceIds.x, worldPosition, n);
    vec3 shaded = mix(base * light * contact * patternFactor, vec3(.76), fog);
    if (noiseStd > 0.0) {
      uint key = (uint(gl_FragCoord.x) * 65537u + uint(gl_FragCoord.y)) * 2246822519u + noiseSeed;
      if (aliasSurfaces) shaded += vec3(noiseStd * noise(key));
      else shaded += noiseStd * vec3(noise(key), noise(key + 1013904223u), noise(key + 374761393u));
    }
    fragment = vec4(clamp(shaded, 0.0, 1.0), 1.0);
  }
}`;
function makeProgram(gl) {
  const program = gl.createProgram();
  try {
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertexSource],
      [gl.FRAGMENT_SHADER, fragmentSource],
    ]) {
      const shader = gl.createShader(type);
      try {
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
          throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
      } finally {
        gl.deleteShader(shader);
      }
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program));
    return program;
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  }
}
function noiseSeed(opts) {
  const key = `${opts.seed ?? ""}|${opts.step_index ?? 0}|${opts.angle ?? 0}`;
  let out = 2166136261;
  for (let i = 0; i < key.length; i++)
    out = Math.imul(out ^ key.charCodeAt(i), 16777619);
  return out >>> 0;
}
function base64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x4000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x4000));
  return btoa(binary);
}
function boxDistanceSquared(point, box) {
  const dx = Math.max(box.minX - point[0], 0, point[0] - box.maxX),
    dy = Math.max(box.minY - point[1], 0, point[1] - box.maxY),
    dz = Math.max(box.minZ - point[2], 0, point[2] - box.maxZ);
  return dx * dx + dy * dy + dz * dz;
}
function localBlockers(world, eye, markers) {
  const radius = 14,
    from = {
      x: eye[0] - radius,
      y: eye[1] - radius,
      z: eye[2] - radius,
    },
    to = {
      x: eye[0] + radius,
      y: eye[1] + radius,
      z: eye[2] + radius,
    },
    staticBoxes = world.queryGeometry
      ? (world.queryGeometry(from, to).blockers ?? [])
      : (world.geometry?.blockers ?? []),
    dynamicBoxes = markers.flatMap((marker, index) =>
      markerBoxes(marker, index),
    );
  const boxes = [...staticBoxes, ...dynamicBoxes].filter(
    (box) =>
      Number.isFinite(box.minX) &&
      Number.isFinite(box.maxX) &&
      Number.isFinite(box.minY) &&
      Number.isFinite(box.maxY) &&
      Number.isFinite(box.minZ) &&
      Number.isFinite(box.maxZ) &&
      box.maxX >= eye[0] - radius &&
      box.minX <= eye[0] + radius &&
      box.maxY >= eye[1] - radius &&
      box.minY <= eye[1] + radius &&
      box.maxZ >= eye[2] - radius &&
      box.minZ <= eye[2] + radius,
  );
  boxes.sort(
    (a, b) =>
      boxDistanceSquared(eye, a) - boxDistanceSquared(eye, b) ||
      Number(a.instanceId ?? 0) - Number(b.instanceId ?? 0),
  );
  return boxes.slice(0, 8);
}
function blockerUniforms(boxes) {
  const min = new Float32Array(24),
    max = new Float32Array(24),
    ids = new Uint32Array(8);
  boxes.forEach((box, index) => {
    min.set([box.minX, box.minY, box.minZ], index * 3);
    max.set([box.maxX, box.maxY, box.maxZ], index * 3);
    ids[index] = Number.isFinite(Number(box.instanceId))
      ? Number(box.instanceId) >>> 0
      : 0;
  });
  return {
    min,
    max,
    ids,
  };
}
export function createRenderer(canvas) {
  const gl = canvas?.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: true,
    stencil: false,
  });
  if (!gl) throw Error("WebGL2 is required for WFC-Spatial sensor capture.");
  const program = makeProgram(gl),
    u = Object.fromEntries(
      [
        "eye",
        "basis",
        "lens",
        "channel",
        "readback",
        "aliasSurfaces",
        "depthRange",
        "lightDir",
        "fogDensity",
        "blockerCount",
        "blockerMin",
        "blockerMax",
        "blockerIds",
        "noiseStd",
        "noiseSeed",
      ].map((name) => [name, gl.getUniformLocation(program, name)]),
    ),
    stride = 11;
  const buffers = [gl.STATIC_DRAW, gl.DYNAMIC_DRAW].map((usage) => {
    const vao = gl.createVertexArray(),
      vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    for (const [loc, len, offset] of [
      [0, 3, 0],
      [1, 3, 3],
      [2, 3, 6],
      [3, 2, 9],
    ]) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, len, gl.FLOAT, false, stride * 4, offset * 4);
    }
    return {
      vao,
      vbo,
      usage,
      count: 0,
    };
  });
  gl.bindVertexArray(null);
  const framebuffer = gl.createFramebuffer(),
    picture = gl.createRenderbuffer(),
    depth = gl.createRenderbuffer(),
    maxSize = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
  let targetWidth = 0,
    targetHeight = 0,
    previousWorld,
    previousRevision,
    previousMarkers,
    readBuffer,
    previousBlockerWorld,
    previousBlockerKey,
    previousBlockers = [];
  function update(buffer, data) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(data), buffer.usage);
    buffer.count = data.length / stride;
  }
  function bindTarget(width, height) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    if (targetWidth === width && targetHeight === height) return;
    gl.bindRenderbuffer(gl.RENDERBUFFER, picture);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, width, height);
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.RENDERBUFFER,
      picture,
    );
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(
      gl.RENDERBUFFER,
      gl.DEPTH_COMPONENT24,
      width,
      height,
    );
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.RENDERBUFFER,
      depth,
    );
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error("Could not allocate WFC-Spatial sensor framebuffer.");
    targetWidth = width;
    targetHeight = height;
    readBuffer = new Uint8Array(width * height * 4);
  }
  function paint(world, pose, markers, opts, readback) {
    const camera = cameraFrame(pose, opts),
      { width, height, near, far, eye, right, up, forward, slopeY, aspect } =
        camera,
      channel = opts.channel ?? "rgb",
      mode = channelList.indexOf(channel);
    if (mode < 0)
      throw RangeError(`Unsupported visual sensor channel: ${channel}`);
    if (
      ![width, height].every(
        (x) => Number.isSafeInteger(x) && x > 0 && x <= maxSize,
      ) ||
      !(near > 0 && far > near && slopeY > 0)
    )
      throw RangeError("Invalid WFC-Spatial sensor dimensions or lens.");
    if (gl.isContextLost()) throw Error("WFC-Spatial WebGL2 context is lost.");
    if (readback) bindTarget(width, height);
    else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
    }
    if (world !== previousWorld || world.revision !== previousRevision) {
      const data = [];
      for (const f of world.geometry.surfaces)
        appendFace(
          data,
          f.vertices,
          f.material,
          f.semantic,
          f.instanceId,
          Array.isArray(f.color) ? f.color : colors[f.color],
        );
      update(buffers[0], data);
      previousWorld = world;
      previousRevision = world.revision;
    }
    const markerKey = JSON.stringify(markers);
    if (markerKey !== previousMarkers) {
      const data = [];
      markers.forEach((m, i) =>
        markerBoxes(m, i).forEach((b) => appendBox(data, b)),
      );
      update(buffers[1], data);
      previousMarkers = markerKey;
    }
    let blockerList = [];
    if (mode === 0) {
      const qEye = eye.map((value) => Math.round(value * 4) / 4);
      const blockerKey = `${world.revision ?? 0}|${qEye.join(",")}|${markerKey}`;
      if (world !== previousBlockerWorld || blockerKey !== previousBlockerKey) {
        previousBlockers = localBlockers(world, qEye, markers);
        previousBlockerWorld = world;
        previousBlockerKey = blockerKey;
      }
      blockerList = previousBlockers;
    }
    const blocker = blockerUniforms(blockerList);
    gl.useProgram(program);
    gl.viewport(0, 0, width, height);
    gl.disable(gl.DITHER);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
    gl.uniform3fv(u.eye, eye);
    gl.uniformMatrix3fv(
      u.basis,
      false,
      right.flatMap((x, i) => [x, up[i], -forward[i]]),
    );
    gl.uniform4f(
      u.lens,
      1 / (slopeY * aspect),
      1 / slopeY,
      (far + near) / (near - far),
      (2 * far * near) / (near - far),
    );
    gl.uniform2f(u.depthRange, near, far);
    gl.uniform1i(u.channel, mode);
    gl.uniform1i(u.readback, Number(readback));
    const azimuth = (opts.light_azimuth ?? 39) * radians;
    gl.uniform3f(
      u.lightDir,
      0.47 * Math.cos(azimuth),
      Math.sqrt(1 - 0.47 ** 2),
      0.47 * Math.sin(azimuth),
    );
    gl.uniform1f(
      u.fogDensity,
      Math.max(0, Number(opts.fog_density ?? 0.018) || 0),
    );
    gl.uniform1i(u.blockerCount, previousBlockers.length);
    gl.uniform3fv(u.blockerMin, blocker.min);
    gl.uniform3fv(u.blockerMax, blocker.max);
    gl.uniform1uiv(u.blockerIds, blocker.ids);
    gl.uniform1i(u.aliasSurfaces, Number(opts.aliasing === 1));
    gl.uniform1f(u.noiseStd, Math.max(0, Number(opts.noise_std) || 0));
    gl.uniform1ui(u.noiseSeed, noiseSeed(opts));
    const background =
      mode === 0
        ? opts.aliasing === 1
          ? [0.76, 0.76, 0.76]
          : [0.76, 0.8, 0.79]
        : mode === 1
          ? readback
            ? [1, 1, 0]
            : [0.06, 0.12, 0.17]
          : [0, 0, 0];
    gl.clearColor(...background, 1);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const { vao, count } of buffers)
      if (count) {
        gl.bindVertexArray(vao);
        gl.drawArrays(gl.TRIANGLES, 0, count);
      }
    gl.bindVertexArray(null);
    return {
      channel,
      width,
      height,
      near,
      far,
    };
  }
  return {
    draw(world, pose, markers = [], opts = {}) {
      paint(world, pose, markers, opts, false);
    },
    capture(world, pose, markers = [], opts = {}) {
      try {
        const { channel, width, height, near, far } = paint(
          world,
          pose,
          markers,
          opts,
          true,
        );
        gl.readPixels(
          0,
          0,
          width,
          height,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          readBuffer,
        );
        const depthChannel = channel === "depth",
          pixelBytes = depthChannel ? 2 : 3,
          raw = new Uint8Array(width * height * pixelBytes);
        for (let y = 0, dst = 0; y < height; y++)
          for (
            let x = 0, src = (height - 1 - y) * width * 4;
            x < width;
            x++, src += 4
          ) {
            raw[dst++] = readBuffer[src];
            raw[dst++] = readBuffer[src + 1];
            if (!depthChannel) raw[dst++] = readBuffer[src + 2];
          }
        return {
          channel,
          width,
          height,
          encoding: depthChannel ? "u16le-base64" : "rgb8-base64",
          data: base64(raw),
          ...(depthChannel
            ? {
                near_m: near,
                far_m: far,
                no_hit: 65535,
                quantization_max: 65534,
                distance: "euclidean",
              }
            : channel === "semantic"
              ? {
                  id_order: "r+256g+65536b",
                }
              : channel === "normal"
                ? {
                    normal_space: "camera",
                    decode: "unorm8-signed",
                  }
                : {}),
        };
      } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
    },
    dispose() {
      for (const { vao, vbo } of buffers) {
        gl.deleteVertexArray(vao);
        gl.deleteBuffer(vbo);
      }
      gl.deleteFramebuffer(framebuffer);
      gl.deleteRenderbuffer(picture);
      gl.deleteRenderbuffer(depth);
      gl.deleteProgram(program);
    },
  };
}
