import { BAND_HEIGHT, BAND_LEVELS, LEVEL, LOWEST_LEVEL, ROCK_DEPTH, SIZE, TILE, WIDTH, bandAt, coord } from './grid.js';

export const EYE = 1.65;
const RADIUS = .24, HEAD = 1.8, CROUCH_HEAD = 1.16, STEP = .31;
const CONTACT = .018, GEOMETRY_EPSILON = .0001;
const BODY_RADIUS = RADIUS - GEOMETRY_EPSILON, RADIUS_SQUARED = BODY_RADIUS ** 2;
const SWEEP_EPSILON = 1e-10, CHECKPOINT_DISTANCE = .8, HISTORY_LIMIT = 12;
const LEGACY_FLOOR = LOWEST_LEVEL * LEVEL - ROCK_DEPTH + .10;
const BAND_HALO = 1.65; // Low edges of slabs, roofs and skyway girders cross the band datum.
const GRAVITY = 18, JUMP_SPEED = 5.85, JUMP_BUFFER = .11, COYOTE = .08;
const TIMESTEP = 1 / 120, CAMERA_EPSILON = .0015;
const groundBlend = 1 - Math.exp(-TIMESTEP * 27);
const airBlend = 1 - Math.exp(-TIMESTEP * 6);
const flightBlend = 1 - Math.exp(-TIMESTEP * 9);
const motion = globalThis.matchMedia?.('(prefers-reduced-motion: no-preference)');
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const bin = value => clamp(Math.floor(value / TILE), 0, SIZE - 1);
const footingReach = RADIUS * .65;
const landingOffsets = [[0, 0]], footingOffsets = [[footingReach, 0], [-footingReach, 0], [0, footingReach], [0, -footingReach]];
for (const distance of [.65, 1.2, 2.2]) for (let i = 0; i < 8; i++) {
  landingOffsets.push([Math.cos(i * Math.PI / 4) * distance, Math.sin(i * Math.PI / 4) * distance]);
}

// Bucket local geometry (expanded for the body) so a short trace normally reads one tile.
function* binsFor(data, stride, isFloor) {
  const bins = Array.from({ length: SIZE * SIZE }, () => []);
  for (let i = 0; i < data.length; i += stride) {
    const lowZ = data[i + (isFloor ? 1 : 2)], highZ = data[i + (isFloor ? 3 : 5)];
    const x0 = bin(data[i] - RADIUS), x1 = bin(data[i + (isFloor ? 2 : 3)] + RADIUS);
    const z0 = bin(lowZ - RADIUS), z1 = bin(highZ + RADIUS);
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) bins[z * SIZE + x].push(i);
    if ((i / stride & 127) === 127) yield;
  }
  return bins;
}

export function* prepareChunkSteps(data) {
  const { cx, cz, cy = 0, detail, cells, style, spawn, focus, landmarkId, landmarkCell, geometry } = data;
  const offset = cy * BAND_LEVELS;
  const map = new Map();
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i], level = cell.y + offset;
    if (!map.has(level)) map.set(level, new Array(SIZE * SIZE));
    map.get(level)[cell.z * SIZE + cell.x] = cell;
    if ((i & 127) === 127) yield;
  }
  const chunk = { cx, cz, cy, detail, map, style, spawn, focus, landmarkId, landmarkCell: landmarkCell && { ...landmarkCell, y: landmarkCell.y + offset },
    ...(data.cy === undefined ? { legacy: true } : {}) };
  if (detail) {
    chunk.floors = geometry.floors;
    chunk.boxes = geometry.boxes;
    chunk.floorBins = yield* binsFor(chunk.floors, 7, true);
    chunk.boxBins = yield* binsFor(chunk.boxes, 6, false);
  }
  return chunk;
}

function distanceSquared(x, z, x0, z0, x1, z1) {
  const dx = x - clamp(x, x0, x1), dz = z - clamp(z, z0, z1);
  return dx * dx + dz * dz;
}

// A moving disk first meets a side or one of the rounded corners of the expanded box.
// Separate the cheap slab test from the quadratic, which is only needed near corners.
function diskHit(x, z, dx, dz, x0, z0, x1, z1, end) {
  if (distanceSquared(x, z, x0, z0, x1, z1) < RADIUS_SQUARED - SWEEP_EPSILON) return 0;
  const l = x0 - BODY_RADIUS, r = x1 + BODY_RADIUS;
  const n = z0 - BODY_RADIUS, s = z1 + BODY_RADIUS;
  if ((!dx && (x <= l || x >= r)) || (!dz && (z <= n || z >= s)) || (!dx && !dz)) return end;
  const enter = Math.max(0, dx ? ((dx > 0 ? l : r) - x) / dx : 0, dz ? ((dz > 0 ? n : s) - z) / dz : 0);
  const exit = Math.min(end, dx ? ((dx > 0 ? r : l) - x) / dx : end, dz ? ((dz > 0 ? s : n) - z) / dz : end);
  if (enter >= exit) return end;
  const px = x + dx * enter, pz = z + dz * enter;
  const vx = px - clamp(px, x0, x1), vz = pz - clamp(pz, z0, z1);
  if (vx * vx + vz * vz <= RADIUS_SQUARED + SWEEP_EPSILON && vx * dx + vz * dz < -SWEEP_EPSILON) return enter;
  const a = dx * dx + dz * dz;
  for (let j = 0; j < 4; j++) {
    const u = x - (j & 1 ? x1 : x0), v = z - (j & 2 ? z1 : z0);
    const b = u * dx + v * dz;
    const c = u * u + v * v - RADIUS_SQUARED;
    const discriminant = b * b - a * c;
    if (b >= 0 || discriminant <= 0) continue;
    const t = c / (Math.sqrt(discriminant) - b);
    if (t >= -SWEEP_EPSILON && t <= exit && t < end) end = Math.max(0, t);
  }
  return end;
}

export class Land {
  chunks = new Map();
  columns = new Map();
  revision = 0;

  put(data) {
    const steps = prepareChunkSteps(data);
    let step;
    do step = steps.next(); while (!step.done);
    return this.install(step.value);
  }

  install(chunk) {
    const { cx, cz, cy = 0 } = chunk, column = coord(cx, cz);
    this.chunks.set(coord(cx, cz, cy), chunk);
    if (!this.columns.has(column)) this.columns.set(column, new Map());
    this.columns.get(column).set(cy, chunk);
    this.revision++;
    return chunk;
  }

  drop(key) {
    const chunk = this.chunks.get(key);
    if (!chunk) return;
    this.chunks.delete(key);
    const column = coord(chunk.cx, chunk.cz), stack = this.columns.get(column);
    stack.delete(chunk.cy ?? 0);
    if (!stack.size) this.columns.delete(column);
    this.revision++;
  }

  at(x, z, y = 0) {
    return this.chunks.get(coord(Math.floor(x / WIDTH), Math.floor(z / WIDTH), bandAt(y + GEOMETRY_EPSILON)));
  }

  floor(x, z, limit = Infinity, radius = 0, bottom = -Infinity) {
    const reach = radius || GEOMETRY_EPSILON;
    const topBand = bandAt(limit + BAND_HALO), bottomBand = bandAt(bottom - BAND_HALO);
    let highest = -Infinity;
    for (let iz = Math.floor((z - reach) / WIDTH); iz <= Math.floor((z + reach) / WIDTH); iz++) {
      for (let ix = Math.floor((x - reach) / WIDTH); ix <= Math.floor((x + reach) / WIDTH); ix++) {
        const stack = this.columns.get(coord(ix, iz));
        if (!stack) continue;
        const u = x - ix * WIDTH, v = z - iz * WIDTH, binID = bin(v) * SIZE + bin(u);
        for (const [cy, chunk] of stack) {
          if (cy < bottomBand || cy > topBand || !chunk.detail) continue;
          const f = chunk.floors, origin = cy * BAND_HEIGHT;
          for (const i of chunk.floorBins[binID]) {
            const px = clamp(u, f[i], f[i + 2]), pz = clamp(v, f[i + 1], f[i + 3]);
            const du = px - u, dv = pz - v;
            if (du * du + dv * dv > reach * reach) continue;
            let h = f[i + 4];
            if (h !== f[i + 5]) {
              const dir = f[i + 6], axis = dir & 1 ? 0 : 1;
              const fraction = ((axis ? pz : px) - f[i + axis]) / (f[i + axis + 2] - f[i + axis]);
              h += (dir === 0 || dir === 3 ? 1 - fraction : fraction) * (f[i + 5] - h);
            }
            h += origin;
            if (h <= limit + GEOMETRY_EPSILON && h >= bottom - GEOMETRY_EPSILON && h > highest) highest = h;
          }
        }
      }
    }
    return highest === -Infinity ? undefined : highest;
  }

  clear(x, foot, z, head = foot + HEAD) {
    return this.trace(x, z, 0, 0, foot, head) === 1;
  }

  // Horizontal sweep at body height, or a vertical sweep for the first top/bottom
  // actually crossed. In particular a wall above the old foot is never support.
  trace(x, z, dx, dz, low, high, vertical = 0) {
    const xa = Math.min(x, x + dx), xb = Math.max(x, x + dx);
    const za = Math.min(z, z + dz), zb = Math.max(z, z + dz);
    let hit = vertical > 0 ? Infinity : vertical < 0 ? -Infinity : 1;
    const first = bandAt(low - BAND_HALO), last = bandAt(high + BAND_HALO);
    const walkingBand = bandAt(low + GEOMETRY_EPSILON);
    for (let iz = Math.floor((za - RADIUS) / WIDTH); iz <= Math.floor((zb + RADIUS) / WIDTH); iz++) {
      for (let ix = Math.floor((xa - RADIUS) / WIDTH); ix <= Math.floor((xb + RADIUS) / WIDTH); ix++) {
        const stack = this.columns.get(coord(ix, iz));
        const ox = ix * WIDTH, oz = iz * WIDTH, u = x - ox, v = z - oz;
        if (!vertical && !stack?.get(walkingBand)?.detail && !(walkingBand < 0 && stack?.get(0)?.legacy)) {
          hit = diskHit(u, v, dx, dz, 0, 0, WIDTH, WIDTH, hit);
          if (hit === 0) return 0;
        }
        if (!stack) continue;
        const bx = bin(xb - ox), bz = bin(zb - oz), ax = bin(xa - ox), az = bin(za - oz);
        for (const [cy, chunk] of stack) {
          if (cy < first || cy > last || !chunk.detail) continue;
          const b = chunk.boxes, bins = chunk.boxBins, origin = cy * BAND_HEIGHT;
          const lower = low - origin, upper = high - origin;
          for (let j = az; j <= bz; j++) for (let k = ax; k <= bx; k++) {
            for (const i of bins[j * SIZE + k]) {
              if (vertical) {
                const edge = b[i + (vertical > 0 ? 1 : 4)] + origin;
                if (edge < low - GEOMETRY_EPSILON || edge > high + GEOMETRY_EPSILON ||
                    (vertical > 0 ? edge >= hit : edge <= hit) ||
                    distanceSquared(u, v, b[i], b[i + 2], b[i + 3], b[i + 5]) >= RADIUS_SQUARED - SWEEP_EPSILON) continue;
                hit = edge;
              } else if (b[i + 4] > lower + GEOMETRY_EPSILON && b[i + 1] < upper - GEOMETRY_EPSILON &&
                  b[i] < xb - ox + RADIUS && b[i + 3] > xa - ox - RADIUS &&
                  b[i + 2] < zb - oz + RADIUS && b[i + 5] > za - oz - RADIUS) {
                hit = diskHit(u, v, dx, dz, b[i], b[i + 2], b[i + 3], b[i + 5], hit);
                if (hit === 0) return 0;
              }
            }
          }
        }
      }
    }
    return hit;
  }

  support(x, z, low, high) {
    const boxes = this.trace(x, z, 0, 0, low, high, -1);
    const floor = this.floor(x, z, high, BODY_RADIUS, low) ?? -Infinity;
    const support = Math.max(boxes, floor);
    return support >= low - GEOMETRY_EPSILON ? support : -Infinity;
  }

  safeFloor(x, foot, z) {
    const limit = foot + CONTACT;
    const floor = this.floor(x, z, limit);
    if (floor === undefined || floor < foot - CONTACT || !this.clear(x, floor, z)) return;
    // Don't put checkpoints on the last sliver of a platform or on a prop's collider.
    const min = floor - STEP, max = floor + STEP;
    for (const [dx, dz] of footingOffsets) {
      if ((this.floor(x + dx, z + dz, max) ?? -Infinity) < min) return;
    }
    return floor;
  }

  insetLanding(x, foot, z) {
    const inset = RADIUS + footingReach + .02;
    const insetAxis = value => {
      const edge = Math.floor(value / WIDTH) * WIDTH;
      return clamp(value, edge + inset, edge + WIDTH - inset);
    };
    const tx = insetAxis(x), tz = insetAxis(z), floor = this.safeFloor(tx, foot, tz);
    if (floor !== undefined) return { x: tx, y: floor + EYE, z: tz };
  }

  landing(x, z, height) {
    for (const [dx, dz] of landingOffsets) {
      const tx = x + dx, tz = z + dz;
      const foot = this.floor(tx, tz, height + .25);
      if (foot === undefined || !this.clear(tx, foot, tz, Math.max(foot, height) + HEAD)) continue;
      if ((dx || dz) && this.trace(x, z, dx, dz, height, height + HEAD) < 1) continue;
      return { x: tx, y: foot + EYE, z: tz };
    }
    return null;
  }
}


export class Explorer {
  constructor(land, pose) {
    this.land = land;
    this.history = [];
    this.place(pose);
  }

  place(pose) {
    Object.assign(this, pose);
    this.height = HEAD;
    this.footY = this.y - EYE;
    this.grounded = this.pending = false;
    this.crouched = this.crouchInput = this.wantsCrouch = this.recovered = false;
    this.vy = this.coyote = 0;
    this.checkedRevision = -1;
    if (!this.fly) {
      this.recoveryHeight = this.footY;
      if (this.land.clear(this.x, this.footY, this.z)) {
        this.checkedRevision = this.land.revision;
        this.ground();
        this.y = this.footY + EYE;
        this.checkpoint();
      }
    }
    this.stop();
  }

  stop() {
    this.vx = this.vz = this.lag = this.jumpBuffer = 0;
    if (this.fly || this.grounded) this.vy = 0;
    this.wantsCrouch = this.crouchInput;
    this.cameraX = this.prevX = this.x;
    this.cameraY = this.prevY = this.y;
    this.cameraZ = this.prevZ = this.z;
  }

  checkpoint() {
    if (!this.grounded) return;
    const floor = this.land.safeFloor(this.x, this.footY, this.z);
    if (floor === undefined) return;
    const point = [this.x, floor, this.z];
    const last = this.history.at(-1);
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1], point[2] - last[2]) >= CHECKPOINT_DISTANCE) {
      this.history.push(point);
      if (this.history.length > HISTORY_LIMIT) this.history.splice(1, 1);
    }
    [this.safeX, this.safeY, this.safeZ] = point;
  }

  recover() {
    // Streamed detail can change after a checkpoint. Only use a still clear, supported pose.
    const restore = (x, foot, z) => {
      const floor = this.land.safeFloor(x, foot, z);
      if (floor === undefined) return false;
      this.place({ x, y: floor + EYE, z });
      this.recovered = true;
      return true;
    };
    if (this.safeY !== undefined && restore(this.safeX, this.safeY, this.safeZ)) return;
    for (let i = this.history.length - 1; i >= 0; i--) if (restore(...this.history[i])) return;
    for (const [dx, dz] of landingOffsets) {
      const x = this.x + dx, z = this.z + dz;
      const floor = this.land.floor(x, z, Math.max(this.footY, this.safeY ?? this.recoveryHeight) + STEP);
      if (floor !== undefined && restore(x, floor, z)) return;
    }
    // Nothing valid is loaded. Pause the fall and try again when collision data changes.
    this.pending = true;
    this.grounded = false;
    this.vy = this.coyote = 0;
    this.stop();
  }

  ground() {
    const support = this.land.support(this.x, this.z, this.footY, this.footY);
    this.grounded = support >= this.footY - GEOMETRY_EPSILON;
    if (this.grounded) this.footY = support;
  }

  look(dx, dy) {
    this.yaw = (this.yaw - dx) % (Math.PI * 2);
    this.pitch = clamp(this.pitch - dy, -1.49, 1.49);
  }

  get collisionHeight() {
    // Reserve full headroom as soon as the player stands, even while the eye is easing up.
    return this.crouched ? this.height : HEAD;
  }

  moving() {
    if (this.pending) return false;
    return Boolean(this.vx || this.vy || this.vz || this.jumpBuffer || this.crouchInput !== this.wantsCrouch ||
      this.height !== (this.crouched ? CROUCH_HEAD : HEAD) ||
      this.cameraX !== this.x || this.cameraY !== this.y || this.cameraZ !== this.z ||
      (!this.fly && !this.grounded));
  }

  update(dt, input) {
    dt = clamp(dt, 0, .075);
    this.recovered = false;
    this.wantsCrouch = !this.fly && Boolean(input.crouch);
    if (!this.fly && input.jump) this.jumpBuffer = JUMP_BUFFER;
    this.lag += dt;
    while (this.lag + 1e-10 >= TIMESTEP) {
      this.lag = Math.max(0, this.lag - TIMESTEP);
      this.prevX = this.x;
      this.prevY = this.y;
      this.prevZ = this.z;
      this.step(input);
      if (this.recovered) break;
    }
    const blend = this.lag / TIMESTEP;
    this.cameraX = interpolate(this.prevX, this.x, blend);
    this.cameraZ = interpolate(this.prevZ, this.z, blend);
    if (this.fly || motion?.matches === false) this.cameraY = this.y;
    else if (!this.grounded) this.cameraY = interpolate(this.prevY, this.y, blend);
    else {
      // Remove abrupt changes on risers without moving the eye outside cleared headroom.
      const offset = clamp((this.cameraY - this.y) * Math.exp(-dt * 22), -.075, .075);
      this.cameraY = Math.abs(offset) > CAMERA_EPSILON ? this.y + offset : this.y;
    }
  }

  step(input) {
    const dt = TIMESTEP;
    if (input.turn || input.tilt) this.look(input.turn * dt * 2.45, -input.tilt * dt * 1.95);
    if (!this.fly) {
      if (this.checkedRevision !== this.land.revision) {
        this.checkedRevision = this.land.revision;
        if (this.pending || !this.land.clear(this.x, this.footY, this.z, this.footY + this.collisionHeight)) {
          this.recover();
          return;
        }
        if (this.grounded) this.ground();
      }
      if (this.pending) {
        this.jumpBuffer = this.coyote = 0;
        return;
      }
      this.crouchInput = this.wantsCrouch;
      if (this.wantsCrouch) this.crouched = true;
      else if (this.crouched && this.land.clear(this.x, this.footY, this.z)) this.crouched = false;
      const target = this.crouched ? CROUCH_HEAD : HEAD;
      this.height = motion?.matches === false || Math.abs(this.height - target) < .006 ? target :
        this.height + (target - this.height) * groundBlend;
      this.coyote = this.grounded ? COYOTE : Math.max(0, this.coyote - dt);
      if (this.jumpBuffer > 0 && this.coyote > 0 && !this.crouched) {
        this.grounded = false;
        this.jumpBuffer = this.coyote = 0;
        this.vy = JUMP_SPEED;
      } else this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    }

    const speed = (this.fly ? (input.run ? 27 : 13) : this.crouched ? 2.15 : input.run ? 6.8 : 4.1) /
      Math.max(1, Math.hypot(input.side, input.forward));
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const blend = this.fly ? flightBlend : this.grounded ? groundBlend : airBlend;
    this.vx = accelerate(this.vx, (input.side * c - input.forward * s) * speed, blend);
    this.vz = accelerate(this.vz, (-input.forward * c - input.side * s) * speed, blend);
    if (this.fly) {
      this.vy = accelerate(this.vy, input.vertical * (input.run ? 16 : 8.5), blend);
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      this.y += this.vy * dt;
      return;
    }

    const tx = this.x + this.vx * dt, tz = this.z + this.vz * dt;
    if (!this.walk(tx - this.x, tz - this.z)) {
      // Advance to the contact first, then use the remaining distance to slide.
      const dx = tx - this.x, dz = tz - this.z;
      if (Math.abs(dx) >= Math.abs(dz)) {
        if (!this.walk(dx, 0)) this.vx = 0;
        if (!this.walk(0, dz)) this.vz = 0;
      } else {
        if (!this.walk(0, dz)) this.vz = 0;
        if (!this.walk(dx, 0)) this.vx = 0;
      }
    }
    if (!this.grounded) this.vertical(dt);
    this.y = this.footY + EYE + (this.height - HEAD);
    const threshold = this.land.at(this.x, this.z)?.legacy ? LEGACY_FLOOR :
      (this.safeY ?? this.recoveryHeight) - BAND_HEIGHT * 1.5;
    if (this.footY < threshold) this.recover();
    else if (this.grounded && this.height === HEAD && (this.safeY === undefined ||
      (this.x - this.safeX) ** 2 + (this.z - this.safeZ) ** 2 + (this.footY - this.safeY) ** 2 > CHECKPOINT_DISTANCE ** 2)) {
      this.checkpoint();
    }
  }

  vertical(dt) {
    const { x, z, footY: foot, collisionHeight: height } = this;
    this.vy = Math.max(-21, this.vy - GRAVITY * dt);
    const target = foot + this.vy * dt;
    if (this.vy > 0) {
      const ceiling = this.land.trace(x, z, 0, 0, foot + height, target + height, 1);
      this.footY = Math.min(target, Math.max(foot, ceiling - height));
      if (ceiling !== Infinity) this.vy = 0;
    } else {
      const support = this.land.support(x, z, target, foot);
      if (support >= target - GEOMETRY_EPSILON) {
        this.footY = support;
        this.grounded = true;
        this.vy = 0;
      } else this.footY = target;
    }
  }

  walk(dx, dz) {
    if (!dx && !dz) return true;
    const { x, z, footY: foot, collisionHeight: height, land } = this;
    const hit = land.trace(x, z, dx, dz, foot, foot + height);
    let floor;
    if (this.grounded) {
      floor = land.floor(x + dx, z + dz, foot + STEP);
      if (hit < 1 && !(floor > foot + GEOMETRY_EPSILON)) {
        // Catch a real step under the leading edge, not the top of an arbitrary obstruction.
        floor = land.floor(x + dx, z + dz, foot + STEP, BODY_RADIUS);
      }
      if (floor > foot + GEOMETRY_EPSILON && land.clear(x, foot, z, floor + height) &&
          land.trace(x, z, dx, dz, floor, floor + height) === 1) {
        this.x += dx;
        this.z += dz;
        this.footY = floor;
        this.y = floor + EYE + (this.height - HEAD);
        return true;
      }
    }
    const t = hit === 1 ? 1 : Math.max(0, hit - GEOMETRY_EPSILON / Math.hypot(dx, dz));
    this.x += dx * t;
    this.z += dz * t;
    if (this.grounded && t && !(hit === 1 && Math.abs(floor - foot) <= GEOMETRY_EPSILON)) {
      const support = land.support(this.x, this.z, foot - STEP, foot);
      if (support >= foot - STEP - GEOMETRY_EPSILON) this.footY = support;
      else this.grounded = false;
    }
    if (this.grounded) this.y = this.footY + EYE + (this.height - HEAD);
    return hit === 1;
  }
}

function accelerate(value, target, blend) {
  const next = value + (target - value) * blend;
  return Math.abs(next) < .008 && target === 0 ? 0 : next;
}

function interpolate(previous, current, blend) {
  return Math.abs(previous - current) > CAMERA_EPSILON ? previous + (current - previous) * blend : current;
}
