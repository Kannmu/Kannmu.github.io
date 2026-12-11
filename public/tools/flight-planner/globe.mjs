import * as THREE from '../../assets/vendor/three/three.module.js';
import { createAirportLabels } from './globe-labels.mjs';

const RAD = Math.PI / 180;
const POINT_RADIUS = 1.004;
const HORIZON = 0.022;
const FIT_SPAN = 1.13;
const MIN_SPAN = 0.01;
const MAX_SPAN = 1.7;
const LABEL_SPAN = 0.17;
const MAX_PITCH = 88 * RAD;
const NORTH = new THREE.Vector3(0, 1, 0);
const EAST = new THREE.Vector3(1, 0, 0);
const FRONT = new THREE.Vector3(0, 0, 1);
const MINT = new THREE.Color('#82f4cb');
const AMBER = new THREE.Color('#ffc47c');
const clamp = THREE.MathUtils.clamp;

// These axes match the default SphereGeometry UVs and the local map's -180..+180 seam.
function direction(lat, lon) {
  const y = lat * RAD;
  const x = lon * RAD;
  return new THREE.Vector3(Math.cos(y) * Math.cos(x), Math.sin(y), -Math.cos(y) * Math.sin(x));
}

function located(place) {
  return Number.isFinite(place?.lat) && Math.abs(place.lat) <= 90 && Number.isFinite(place.lon);
}

function atlasGrid() {
  const positions = [];
  function row(count, at) {
    let previous = at(0);
    for (let i = 1; i <= count; i++) {
      const point = at(i);
      positions.push(...previous, ...point);
      previous = point;
    }
  }
  for (let lat = -60; lat <= 60; lat += 15) {
    row(144, (i) => direction(lat, -180 + i * 2.5).multiplyScalar(1.0018));
  }
  for (let lon = -180; lon < 180; lon += 15) {
    row(72, (i) => direction(-90 + i * 2.5, lon).multiplyScalar(1.0018));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
    color: '#7dacaa', transparent: true, opacity: 0.23, depthWrite: false,
  }));
}

function atlasMaterial(map) {
  return new THREE.ShaderMaterial({
    uniforms: { atlas: { value: map }, rim: { value: new THREE.Color('#598a88') } },
    vertexShader: `
      varying vec2 atlasUv;
      varying vec3 viewNormal;
      void main() {
        atlasUv = uv;
        viewNormal = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D atlas;
      uniform vec3 rim;
      varying vec2 atlasUv;
      varying vec3 viewNormal;
      void main() {
        float front = clamp(normalize(viewNormal).z, 0.0, 1.0);
        vec3 ink = texture2D(atlas, atlasUv).rgb * mix(0.80, 1.18, front);
        gl_FragColor = vec4(mix(ink, rim, 0.55 * (1.0 - smoothstep(0.005, 0.12, front))), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

function pointMaterial(color, endpoint = false) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ink: { value: color }, pixelRatio: { value: 1 }, horizon: { value: HORIZON }, detail: { value: 0 } },
    vertexShader: `
      attribute float weight;
      uniform float pixelRatio;
      uniform float detail;
      varying float front;
      varying float prominence;
      void main() {
        front = normalize((modelViewMatrix * vec4(position, 0.0)).xyz).z;
        prominence = weight;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = ${endpoint ? '15.0' : '(mix(2.0, 3.5, weight) + 2.0 * detail)'} * pixelRatio;
      }`,
    fragmentShader: `
      uniform vec3 ink;
      uniform float horizon;
      varying float front;
      varying float prominence;
      void main() {
        if (front <= horizon) discard;
        float r = length(gl_PointCoord - 0.5);
        ${endpoint ? `
        float ring = smoothstep(0.30, 0.35, r) * (1.0 - smoothstep(0.41, 0.49, r));
        float center = 1.0 - smoothstep(0.16, 0.24, r);
        float alpha = max(ring * 0.78, center);` : `
        float alpha = (1.0 - smoothstep(0.16, 0.49, r)) * mix(0.43, 0.82, prominence);
        alpha *= mix(0.45, 1.0, smoothstep(horizon, 0.4, front));`}
        gl_FragColor = vec4(ink, alpha);
        #include <colorspace_fragment>
      }`,
  });
}

function makePoints(positions, weights, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('weight', new THREE.BufferAttribute(weights, 1));
  return new THREE.Points(geometry, material);
}

function arcBetween(a, b) {
  const angle = Math.acos(clamp(a.dot(b), -1, 1));
  if (angle < 1e-6) return null;
  const tangent = b.clone().addScaledVector(a, -a.dot(b));
  if (tangent.lengthSq() < 1e-12) {
    tangent.crossVectors(Math.abs(a.y) < 0.9 ? NORTH : EAST, a);
  }
  tangent.normalize();
  const peak = clamp(angle * 0.09, 0.009, 0.21);
  const route = new THREE.Curve();
  route.getPoint = (t, target = new THREE.Vector3()) => target.copy(a)
    .multiplyScalar(Math.cos(t * angle)).addScaledVector(tangent, Math.sin(t * angle))
    .multiplyScalar(POINT_RADIUS + Math.sin(t * Math.PI) * peak);
  return { angle, route, normal: new THREE.Vector3().crossVectors(a, tangent).normalize() };
}

function routeTube(arc) {
  const segments = Math.max(28, Math.ceil(arc.angle * 40));
  const sides = 6;
  const geometry = new THREE.TubeGeometry(arc.route, segments, 0.0064, sides, false);
  const colors = [];
  const centers = [];
  const color = new THREE.Color();
  const center = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    color.copy(MINT).lerp(AMBER, i / segments);
    arc.route.getPointAt(i / segments, center);
    for (let j = 0; j <= sides; j++) {
      colors.push(color.r, color.g, color.b);
      centers.push(center.x, center.y, center.z);
    }
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('center', new THREE.Float32BufferAttribute(centers, 3));
  return new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    vertexColors: true,
    uniforms: { thickness: { value: 1 } },
    vertexShader: `
      attribute vec3 center;
      uniform float thickness;
      varying vec3 ink;
      void main() {
        ink = color;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(mix(center, position, thickness), 1.0);
      }`,
    fragmentShader: `
      varying vec3 ink;
      void main() {
        gl_FragColor = vec4(ink, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
}

function wrapAngle(angle) {
  return THREE.MathUtils.euclideanModulo(angle + Math.PI, 2 * Math.PI) - Math.PI;
}

function facing(front, fallbackYaw) {
  const horizontal = Math.hypot(front.x, front.z);
  return {
    yaw: horizontal > 1e-8 ? Math.atan2(-front.x, front.z) : fallbackYaw,
    pitch: clamp(Math.atan2(front.y, horizontal), -MAX_PITCH, MAX_PITCH),
  };
}

function overlay(className) {
  const node = document.createElement('span');
  node.className = className;
  node.setAttribute('aria-hidden', 'true');
  Object.assign(node.style, {
    position: 'absolute', top: '0', left: '0', display: 'none', pointerEvents: 'none',
    boxSizing: 'border-box', width: 'max-content', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
  });
  return node;
}

function removeMesh(mesh) {
  if (!mesh) return;
  mesh.removeFromParent();
  mesh.geometry.dispose();
  mesh.material.dispose();
}

export async function createGlobe(stage, { airports, onPick, describe, describeAirport, avoid = [], signal, image, onAvailability }) {
  // When the page already loaded the poster, upload that same image to WebGL.
  const texture = image ? new THREE.Texture(image)
    : await new THREE.TextureLoader().loadAsync(new URL('./earth.webp', import.meta.url).href);
  if (image) texture.needsUpdate = true;
  let renderer;
  try {
    // Do not create a WebGL context after the planner has shown its fallback.
    if (signal?.aborted) throw signal.reason;
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  } catch (error) {
    texture.dispose();
    throw error;
  }
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.tabIndex = -1;
  Object.assign(canvas.style, {
    position: 'absolute', inset: '0', display: 'block', width: '100%', height: '100%', pointerEvents: 'none',
  });
  const labels = [overlay('fp-map-label fp-map-label--from'), overlay('fp-map-label fp-map-label--to')];
  const tip = overlay('fp-map-tip');
  stage.append(canvas, ...labels, tip);
  const captions = createAirportLabels(stage, describeAirport);

  const scene = new THREE.Scene();
  const globe = new THREE.Group();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 12);
  camera.position.z = 4;
  scene.add(globe);
  globe.add(new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), atlasMaterial(texture)), atlasGrid());

  const entries = airports.filter(located);
  const airportCodes = new Set(entries.map(({ code }) => code));
  const positions = new Float32Array(entries.length * 3);
  const weights = new Float32Array(entries.length);
  entries.forEach((airport, index) => {
    direction(airport.lat, airport.lon).multiplyScalar(POINT_RADIUS).toArray(positions, index * 3);
    weights[index] = clamp((airport.tier ?? 1) / 3, 0, 1);
  });
  const points = makePoints(positions, weights, pointMaterial(new THREE.Color('#9bdbcb')));
  points.renderOrder = 1;
  const endpointPoints = [MINT, AMBER].map((color) => {
    const marker = makePoints(new Float32Array(3), new Float32Array([1]), pointMaterial(color, true));
    marker.frustumCulled = false;
    marker.visible = false;
    marker.renderOrder = 2;
    return marker;
  });
  globe.add(points, ...endpointPoints);

  const initialFront = direction(32, 118);
  const view = facing(initialFront, 0);
  const target = { ...view };
  // Longitude about geographic north, then latitude about screen-right. No roll.
  const angles = new THREE.Euler(view.pitch, view.yaw, 0, 'XYZ');
  globe.quaternion.setFromEuler(angles);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const initialTouchAction = stage.style.touchAction;
  const initialCursor = stage.style.cursor;
  stage.style.touchAction = 'none';
  stage.style.cursor = 'grab';
  let width = 0, height = 0, pixelRatio = 0, scale = 1;
  let span = FIT_SPAN, targetSpan = FIT_SPAN;
  let frame = 0, previousTime = 0, disposed = false, contextLost = false;
  let viewFrom = null, viewTo = null, arc = null, tube = null;
  let routePlaces = [null, null];
  let drag = null, hover = null, hoveredAirport = null;
  let viewDirty = true;
  const visibleAirports = [];
  const inverse = new THREE.Quaternion();
  const zoomSurface = new THREE.Vector3();
  const projected = new THREE.Vector3();
  const labelsAt = [new THREE.Vector3(), new THREE.Vector3()];
  const localRight = new THREE.Vector3(), localUp = new THREE.Vector3(), localFront = new THREE.Vector3();

  function requestDraw() {
    if (!frame && !disposed && !contextLost) frame = requestAnimationFrame(draw);
  }

  function syncSize() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return false;
    const ratio = Math.min(window.devicePixelRatio || 1, 2, 1800 / Math.max(w, h));
    if (w !== width || h !== height || ratio !== pixelRatio) {
      width = w;
      height = h;
      pixelRatio = ratio;
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      viewDirty = true;
      for (const node of [...labels, tip]) node.style.maxWidth = `${Math.max(0, width - 12)}px`;
      for (const marker of [points, ...endpointPoints]) marker.material.uniforms.pixelRatio.value = ratio;
    }
    return true;
  }

  function tipText(airport) {
    const name = describeAirport?.(airport) || airport.name;
    return name ? `${airport.code} \u00b7 ${name}` : airport.code;
  }

  function labelText(place, detail) {
    if (detail && place?.code) return tipText(place);
    if (detail && place) return describe?.(place) || place.name;
    return place?.code || (place?.codes?.length === 1 ? place.codes[0] : describe?.(place) || place?.name || '');
  }

  function positionOverlay(node, x, y, above, centered = true, gap = 11) {
    if (node.style.display === 'none') node.style.display = 'block';
    const w = node.offsetWidth, h = node.offsetHeight;
    const left = clamp(centered ? x - w / 2 : x + 12, 6, Math.max(6, width - w - 6));
    let top = above ? y - h - gap : y + gap;
    if (top < 6 || top + h > height - 6) top = above ? y + gap : y - h - gap;
    const rect = { x: Math.round(left), y: Math.round(clamp(top, 6, Math.max(6, height - h - 6))), w, h };
    node.style.transform = `translate(${rect.x}px,${rect.y}px)`;
    return rect;
  }

  function screenPosition(unit, output) {
    output.copy(unit).applyQuaternion(globe.quaternion);
    output.x = width / 2 + output.x * POINT_RADIUS * scale;
    output.y = height / 2 - output.y * POINT_RADIUS * scale;
    return output.z > HORIZON && output.x >= 0 && output.x <= width && output.y >= 0 && output.y <= height;
  }

  function projectAirports() {
    visibleAirports.length = 0;
    inverse.copy(globe.quaternion).invert();
    localRight.copy(EAST).applyQuaternion(inverse);
    localUp.copy(NORTH).applyQuaternion(inverse);
    localFront.copy(FRONT).applyQuaternion(inverse);
    for (let i = 0; i < entries.length; i++) {
      const index = i * 3;
      const px = positions[index], py = positions[index + 1], pz = positions[index + 2];
      if (px * localFront.x + py * localFront.y + pz * localFront.z <= HORIZON * POINT_RADIUS) continue;
      const sx = width / 2 + scale * (px * localRight.x + py * localRight.y + pz * localRight.z);
      if (sx < 0 || sx > width) continue;
      const sy = height / 2 - scale * (px * localUp.x + py * localUp.y + pz * localUp.z);
      if (sy >= 0 && sy <= height) visibleAirports.push({ airport: entries[i], x: sx, y: sy });
    }
  }

  function airportAt(x, y, radius) {
    const hit = captions.hit(x, y);
    if (hit) return hit;
    let selected = null, best = radius * radius;
    for (const point of visibleAirports) {
      const distance = (point.x - x) ** 2 + (point.y - y) ** 2;
      if (distance < best) {
        selected = point.airport;
        best = distance;
      }
    }
    return selected;
  }

  function renderView() {
    angles.set(view.pitch, view.yaw, 0);
    globe.quaternion.setFromEuler(angles);
    scale = Math.min(width, height) / (2 * span);
    camera.left = -width / (2 * scale);
    camera.right = -camera.left;
    camera.bottom = -height / (2 * scale);
    camera.top = -camera.bottom;
    camera.updateProjectionMatrix();
    const detail = span <= LABEL_SPAN;
    points.material.uniforms.detail.value = Number(detail);
    if (tube) tube.material.uniforms.thickness.value = Math.min(1, 240 / scale);
    renderer.render(scene, camera);
    projectAirports();

    const visibleFrom = viewFrom && screenPosition(viewFrom, labelsAt[0]);
    const visibleTo = viewTo && screenPosition(viewTo, labelsAt[1]);
    const endpoints = new Map();
    const blocked = [];
    if (detail && avoid.length) {
      const bounds = stage.getBoundingClientRect();
      for (const element of avoid) {
        const rect = element.getBoundingClientRect();
        if (rect.width && rect.height) blocked.push({ x: rect.left - bounds.left, y: rect.top - bounds.top, w: rect.width, h: rect.height });
      }
    }
    const shown = [visibleFrom, visibleTo];
    const obstructed = ({ x, y, w, h }) => blocked.some((r) => x < r.x + r.w + 3 && r.x < x + w + 3 && y < r.y + r.h + 3 && r.y < y + h + 3)
      || visibleAirports.some((point) => point.x > x - 4 && point.x < x + w + 4 && point.y > y - 4 && point.y < y + h + 4);
    const close = visibleFrom && visibleTo && Math.abs(labelsAt[0].x - labelsAt[1].x) < (detail ? 300 : 112);
    shown.forEach((visible, i) => {
      const node = labels[i];
      const place = routePlaces[i];
      const text = labelText(place, detail);
      if (node.textContent !== text) node.textContent = text;
      if (!visible || !text) { node.style.display = 'none'; return; }
      if (detail && airportCodes.has(place.code)) {
        endpoints.set(place.code, i ? 'to' : 'from');
        node.style.display = 'none';
        return;
      }
      const p = labelsAt[i];
      const above = !close || (p.y === labelsAt[1 - i].y ? i === 0 : p.y < labelsAt[1 - i].y);
      const gap = detail ? 15 : 11;
      let rect = positionOverlay(node, p.x, p.y, above, true, gap);
      if (detail && obstructed(rect)) {
        rect = positionOverlay(node, p.x, p.y, !above, true, gap);
        if (obstructed(rect)) { node.style.display = 'none'; return; }
      }
      blocked.push(rect);
      blocked.push({ x: p.x - 8, y: p.y - 8, w: 16, h: 16 });
    });
    if (detail && visibleAirports.length) {
      captions.update(visibleAirports, { width, height, avoid: blocked, endpoints });
    } else captions.clear();
  }

  function draw(time) {
    frame = 0;
    if (!syncSize()) return;
    const dt = previousTime ? clamp(time - previousTime, 1, 50) : 16;
    previousTime = time;
    const yawDelta = wrapAngle(target.yaw - view.yaw);
    const pitchDelta = target.pitch - view.pitch;
    const spanDelta = targetSpan - span;
    const moving = !drag && (Math.max(Math.abs(yawDelta), Math.abs(pitchDelta)) * scale > 0.25 || Math.abs(spanDelta) > targetSpan * 0.002);
    const blend = moving && !reduceMotion.matches ? 1 - Math.exp(-dt / 78) : 1;
    if (viewDirty || yawDelta || pitchDelta || spanDelta) {
      view.yaw = blend === 1 ? target.yaw : wrapAngle(view.yaw + yawDelta * blend);
      view.pitch = blend === 1 ? target.pitch : view.pitch + pitchDelta * blend;
      span = blend === 1 ? targetSpan : span + spanDelta * blend;
      renderView();
      viewDirty = false;
    }
    const airport = !moving && !drag && hover ? airportAt(hover.x, hover.y, 7) : null;
    captions.hover(airport);
    if (airport && !captions.hasFullLabel(airport)) {
      if (airport !== hoveredAirport) tip.textContent = tipText(airport);
      screenPosition(direction(airport.lat, airport.lon), projected);
      positionOverlay(tip, projected.x, projected.y, true, false);
    } else tip.style.display = 'none';
    hoveredAirport = airport;
    stage.style.cursor = drag ? 'grabbing' : airport ? 'pointer' : 'grab';
    if (blend !== 1) requestDraw();
    else previousTime = 0;
  }

  function fit() {
    const front = arc ? arc.route.getPoint(0.5).normalize() : viewFrom || viewTo || initialFront;
    if (arc) {
      // Viewing the route plane exactly edge-on would make even a raised arc look straight.
      // Keep short routes centered enough for close-up zoom.
      const tilt = Math.min(arc.angle * 0.9, clamp(0.13 + arc.angle * 0.21, 0.15, 0.49));
      const side = arc.normal.y >= 0 ? -1 : 1;
      front.multiplyScalar(Math.cos(tilt)).addScaledVector(arc.normal, side * Math.sin(tilt)).normalize();
    }
    Object.assign(target, facing(front, view.yaw));
    // Even a nearby trip keeps the whole map comfortably inside the short viewport axis.
    targetSpan = arc && arc.angle < 0.4 ? 1.07 : FIT_SPAN;
    requestDraw();
  }

  function setRoute(from, to, { fit: shouldFit = true } = {}) {
    const nextFrom = located(from) ? direction(from.lat, from.lon) : null;
    const nextTo = located(to) ? direction(to.lat, to.lon) : null;
    const same = (a, b) => a === b || (a && b && a.distanceToSquared(b) < 1e-14);
    if (!same(viewFrom, nextFrom) || !same(viewTo, nextTo)) {
      viewFrom = nextFrom;
      viewTo = nextTo;
      removeMesh(tube);
      arc = viewFrom && viewTo ? arcBetween(viewFrom, viewTo) : null;
      tube = arc ? routeTube(arc) : null;
      if (tube) globe.add(tube);
      [viewFrom, viewTo].forEach((unit, index) => {
        const marker = endpointPoints[index];
        marker.visible = Boolean(unit);
        if (!unit) return;
        const attribute = marker.geometry.getAttribute('position');
        attribute.setXYZ(0, unit.x * POINT_RADIUS, unit.y * POINT_RADIUS, unit.z * POINT_RADIUS);
        attribute.needsUpdate = true;
      });
      if (shouldFit) fit();
    }
    routePlaces = [from, to];
    hoveredAirport = null;
    viewDirty = true;
    requestDraw();
  }

  // Preserve the geographic point under the pointer, while keeping the north-up rotation.
  function anchorZoom(point, next) {
    const previousScale = Math.min(width, height) / (2 * targetSpan);
    const x = (point.x - width / 2) / previousScale, y = (height / 2 - point.y) / previousScale;
    const nextX = x * next / targetSpan, nextY = y * next / targetSpan;
    // Match the airport marker sphere, which sits just above the texture.
    const radius2 = POINT_RADIUS * POINT_RADIUS;
    const z2 = radius2 - x * x - y * y, nextZ2 = radius2 - nextX * nextX - nextY * nextY;
    if (z2 <= 0 || nextZ2 <= 0) return;
    inverse.setFromEuler(angles.set(target.pitch, target.yaw, 0)).invert();
    const surface = zoomSurface.set(x, y, Math.sqrt(z2)).applyQuaternion(inverse);
    const horizontal = Math.hypot(surface.x, surface.z);
    if (horizontal < 1e-8 || Math.abs(nextX) > horizontal) return;
    const base = Math.atan2(-surface.x, surface.z);
    const angle = Math.asin(nextX / horizontal);
    const offsets = [angle, Math.PI - angle].sort((a, b) => Math.abs(wrapAngle(base + a - target.yaw)) - Math.abs(wrapAngle(base + b - target.yaw)));
    for (const offset of offsets) {
      const pitch = wrapAngle(Math.atan2(surface.y, horizontal * Math.cos(offset)) - Math.atan2(nextY, Math.sqrt(nextZ2)));
      if (Math.abs(pitch) > MAX_PITCH) continue;
      target.yaw = wrapAngle(base + offset);
      target.pitch = pitch;
      return;
    }
  }

  function zoom(increment, anchor) {
    if (!Number.isFinite(increment) || !increment) return false;
    const next = clamp(targetSpan * 0.8 ** increment, MIN_SPAN, MAX_SPAN);
    if (next === targetSpan) return false;
    if (anchor) anchorZoom(anchor, next);
    targetSpan = next;
    requestDraw();
    return true;
  }

  function coordinates(event) {
    const rect = stage.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * (width / rect.width || 1), y: (event.clientY - rect.top) * (height / rect.height || 1) };
  }

  function wheel(event) {
    if (!width || contextLost || !event.cancelable || event.ctrlKey || event.metaKey) return;
    const { deltaMode, deltaX, deltaY } = event;
    if (Math.abs(deltaY) <= Math.abs(deltaX)) return;
    const anchor = coordinates(event);
    if (Math.hypot(anchor.x - width / 2, anchor.y - height / 2) > scale) return;
    // Wheel delta can be expressed in pixels, lines, or pages.
    const unit = deltaMode === 1 ? 16 : deltaMode === 2 ? height : 1;
    const step = clamp(-deltaY * unit / 100, -2, 2);
    if (zoom(step, anchor)) event.preventDefault();
  }

  function pointerDown(event) {
    if (drag) {
      if (event.pointerId !== drag.id) drag.moved = true;
      return;
    }
    if (!event.isPrimary || event.button !== 0 || contextLost || !width || event.target !== stage) return;
    const { x, y } = coordinates(event);
    const airport = airportAt(x, y, event.pointerType === 'touch' ? 12 : 8);
    drag = { id: event.pointerId, x, y, startX: x, startY: y, moved: false, airport };
    stage.setPointerCapture(event.pointerId);
    target.yaw = view.yaw;
    target.pitch = view.pitch;
    targetSpan = span;
    hover = null;
    requestDraw();
  }

  function pointerMove(event) {
    if (!drag && event.target !== stage) return;
    const { x, y } = coordinates(event);
    if (!drag) {
      if (event.pointerType === 'mouse' || event.pointerType === 'pen') hover = { x, y };
    } else {
      if (event.pointerId !== drag.id) return;
      if (!drag.moved && Math.hypot(x - drag.startX, y - drag.startY) < 5) return;
      drag.moved = true;
      const sensitivity = 0.8 / scale;
      target.yaw = wrapAngle(target.yaw + (x - drag.x) * sensitivity);
      target.pitch = clamp(target.pitch + (y - drag.y) * sensitivity, -MAX_PITCH, MAX_PITCH);
      drag.x = x;
      drag.y = y;
    }
    requestDraw();
  }

  function endPointer(event) {
    if (event.pointerId !== drag?.id) return;
    const press = drag;
    drag = null;
    if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
    if (event.type === 'pointerup') {
      const { x, y } = coordinates(event);
      if (event.pointerType !== 'touch') hover = { x, y };
      if (press.airport && !press.moved && Math.hypot(x - press.startX, y - press.startY) < 5) {
        onPick?.(press.airport);
      }
    }
    requestDraw();
  }

  function clearHover() {
    hover = null;
    requestDraw();
  }

  function loseContext(event) {
    event.preventDefault();
    contextLost = true;
    cancelAnimationFrame(frame);
    frame = 0;
    canvas.style.visibility = 'hidden';
    for (const node of [...labels, tip]) node.style.display = 'none';
    captions.clear();
    stage.style.cursor = initialCursor;
    stage.style.touchAction = initialTouchAction;
    const pointerId = drag?.id;
    drag = null;
    hover = null;
    if (pointerId != null && stage.hasPointerCapture(pointerId)) stage.releasePointerCapture(pointerId);
    onAvailability?.(false);
  }

  function restoreContext() {
    contextLost = false;
    canvas.style.visibility = '';
    stage.style.touchAction = 'none';
    stage.style.cursor = 'grab';
    onAvailability?.(true);
    // Renderer resources are re-created by Three; force the drawing buffer size to be reapplied.
    pixelRatio = 0;
    requestDraw();
  }

  const listeners = {
    pointerdown: pointerDown, pointermove: pointerMove, pointerup: endPointer,
    pointercancel: endPointer, lostpointercapture: endPointer, pointerleave: clearHover,
  };
  for (const [type, listener] of Object.entries(listeners)) stage.addEventListener(type, listener);
  stage.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('webglcontextlost', loseContext);
  canvas.addEventListener('webglcontextrestored', restoreContext);
  const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { viewDirty = true; requestDraw(); }) : null;
  resize?.observe(stage);
  for (const element of avoid) resize?.observe(element);
  window.addEventListener('resize', requestDraw);
  reduceMotion.addEventListener('change', requestDraw);
  requestDraw();

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    resize?.disconnect();
    window.removeEventListener('resize', requestDraw);
    reduceMotion.removeEventListener('change', requestDraw);
    for (const [type, listener] of Object.entries(listeners)) stage.removeEventListener(type, listener);
    stage.removeEventListener('wheel', wheel);
    canvas.removeEventListener('webglcontextlost', loseContext);
    canvas.removeEventListener('webglcontextrestored', restoreContext);
    if (drag && stage.hasPointerCapture(drag.id)) stage.releasePointerCapture(drag.id);
    stage.style.cursor = initialCursor;
    stage.style.touchAction = initialTouchAction;
    for (const child of [...globe.children]) removeMesh(child);
    texture.dispose();
    renderer.dispose();
    if (!contextLost) renderer.forceContextLoss();
    for (const node of [canvas, ...labels, tip]) node.remove();
    captions.dispose();
  }

  return { setRoute, zoom, fit, dispose };
}
