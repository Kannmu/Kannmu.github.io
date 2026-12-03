import { WIDTH, BAND_HEIGHT, bandAt, bandBase, coord } from './legacy/grid.js';

export const EYE = 1.65;
export const RADIUS = .24, HEAD = 1.8, CROUCH_HEAD = 1.16, STEP = .31;
export const CONTACT = .018, GEOMETRY_EPSILON = .0001;
export const BODY_RADIUS = RADIUS - GEOMETRY_EPSILON, RADIUS_SQUARED = BODY_RADIUS ** 2;
export const SWEEP_EPSILON = 1e-10, CHECKPOINT_DISTANCE = .8, HISTORY_LIMIT = 12;
const GRAVITY = 18, JUMP_SPEED = 5.85, JUMP_BUFFER = .11, COYOTE = .08;
const TIMESTEP = 1 / 120, CAMERA_EPSILON = .0015;
const groundBlend = 1 - Math.exp(-TIMESTEP * 27);
const airBlend = 1 - Math.exp(-TIMESTEP * 6);
const motion = globalThis.matchMedia?.('(prefers-reduced-motion: no-preference)');
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const footingReach = RADIUS * .65;
const landingOffsets = [[0, 0]], footingOffsets = [[footingReach, 0], [-footingReach, 0], [0, footingReach], [0, -footingReach]];
for (const distance of [.65, 1.2, 2.2]) for (let i = 0; i < 8; i++) {
  landingOffsets.push([Math.cos(i * Math.PI / 4) * distance, Math.sin(i * Math.PI / 4) * distance]);
}

export function distanceSquared(x, z, x0, z0, x1, z1) {
  const dx = x - clamp(x, x0, x1), dz = z - clamp(z, z0, z1);
  return dx * dx + dz * dz;
}

// A moving disk first meets a side or one of the rounded corners of the expanded box.
// Separate the cheap slab test from the quadratic, which is only needed near corners.
export function diskHit(x, z, dx, dz, x0, z0, x1, z1, end) {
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

const bandOfFoot = y => bandAt(y + GEOMETRY_EPSILON);
const bandOfHead = y => bandAt(y - GEOMETRY_EPSILON);

export class WalkingLand {
  chunks = new Map();
  columns = new Map();
  revision = 0;

  detailed(stack, cy) { return Boolean(stack?.get(cy)?.detail); }
  fallLimit(x, z, checkpoint) { return checkpoint - BAND_HEIGHT * 1.5; }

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

  clear(x, foot, z, head = foot + HEAD) {
    return this.trace(x, z, 0, 0, foot, head) === 1;
  }

  hasCollision(x, z, cy) {
    const maxX = Math.floor((x + RADIUS) / WIDTH), maxZ = Math.floor((z + RADIUS) / WIDTH);
    for (let iz = Math.floor((z - RADIUS) / WIDTH); iz <= maxZ; iz++) {
      for (let ix = Math.floor((x - RADIUS) / WIDTH); ix <= maxX; ix++) {
        const u = x - ix * WIDTH, v = z - iz * WIDTH;
        if (distanceSquared(u, v, 0, 0, WIDTH, WIDTH) < RADIUS_SQUARED - SWEEP_EPSILON &&
            !this.detailed(this.columns.get(coord(ix, iz)), cy)) return false;
      }
    }
    return true;
  }

  missingBand(x, z, foot, head) {
    const first = bandOfFoot(foot), last = bandOfHead(head);
    for (let cy = first; cy <= last; cy++) if (!this.hasCollision(x, z, cy)) return cy;
    return undefined;
  }

  // Streaming outlines are not collision. Hold at the last known vertical
  // boundary without grounding, so landing can continue in place on upgrade.
  limitVertical(x, z, from, to) {
    const first = bandOfFoot(from), last = bandOfFoot(to);
    const down = last < first;
    for (let cy = first + (down ? -1 : 1); down ? cy >= last : cy <= last; cy += down ? -1 : 1) {
      if (this.hasCollision(x, z, cy)) continue;
      return down ? Math.min(from, bandBase(cy + 1)) : Math.max(from, bandBase(cy) - 2 * GEOMETRY_EPSILON);
    }
    return to;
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
  constructor(land, pose, { recoverFromFall = true } = {}) {
    this.land = land;
    this.recoverFromFall = recoverFromFall;
    this.history = [];
    this.place(pose);
  }

  place(pose) {
    Object.assign(this, pose);
    this.height = HEAD;
    this.footY = this.y - EYE;
    this.grounded = this.pending = false;
    this.waitingForBand = undefined;
    this.crouched = this.crouchInput = this.wantsCrouch = this.recovered = false;
    this.vy = this.coyote = 0;
    this.checkedRevision = -1;
    this.recoveryHeight = this.footY;
    if (this.land.clear(this.x, this.footY, this.z)) {
      this.checkedRevision = this.land.revision;
      this.ground();
      this.y = this.footY + EYE;
      this.checkpoint();
    } else {
      const cy = this.land.missingBand(this.x, this.z, this.footY, this.footY + HEAD);
      if (cy !== undefined) {
        this.pending = true;
        this.waitingForBand = cy;
        this.checkedRevision = this.land.revision;
      }
    }
    this.stop();
  }

  stop() {
    this.vx = this.vz = this.lag = this.jumpBuffer = 0;
    if (this.grounded) this.vy = 0;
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
    if (this.grounded) {
      this.footY = support;
      this.vy = 0;
    }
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
      this.cameraX !== this.x || this.cameraY !== this.y || this.cameraZ !== this.z || !this.grounded);
  }

  update(dt, input) {
    dt = clamp(dt, 0, .075);
    this.recovered = false;
    this.wantsCrouch = Boolean(input.crouch);
    if (input.jump) this.jumpBuffer = JUMP_BUFFER;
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
    if (motion?.matches === false) this.cameraY = this.y;
    else if (!this.grounded) this.cameraY = interpolate(this.prevY, this.y, blend);
    else {
      // Remove abrupt changes on risers without moving the eye outside cleared headroom.
      const offset = clamp((this.cameraY - this.y) * Math.exp(-dt * 22), -.075, .02);
      this.cameraY = Math.abs(offset) > CAMERA_EPSILON ? this.y + offset : this.y;
    }
  }

  step(input) {
    const dt = TIMESTEP;
    if (input.turn || input.tilt) this.look(input.turn * dt * 2.45, -input.tilt * dt * 1.95);
    if (this.checkedRevision !== this.land.revision) {
      this.checkedRevision = this.land.revision;
      const waiting = this.waitingForBand;
      if (waiting !== undefined) {
        if (this.land.missingBand(this.x, this.z, this.footY, this.footY + this.collisionHeight) !== undefined ||
            !this.land.hasCollision(this.x, this.z, waiting)) {
          this.jumpBuffer = this.coyote = 0;
          return;
        }
        this.pending = false;
        this.waitingForBand = undefined;
      }
      if (this.pending || !this.land.clear(this.x, this.footY, this.z, this.footY + this.collisionHeight)) {
        this.recover();
        return;
      }
      if (this.grounded || waiting !== undefined) this.ground();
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

    const speed = (this.crouched ? 2.15 : input.run ? 6.8 : 4.1) / Math.max(1, Math.hypot(input.side, input.forward));
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const blend = this.grounded ? groundBlend : airBlend;
    this.vx = accelerate(this.vx, (input.side * c - input.forward * s) * speed, blend);
    this.vz = accelerate(this.vz, (-input.forward * c - input.side * s) * speed, blend);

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
    const threshold = this.recoverFromFall ? this.land.fallLimit(this.x, this.z, this.safeY ?? this.recoveryHeight) : -Infinity;
    if (this.footY < threshold) this.recover();
    else if (this.grounded && this.height === HEAD && (this.safeY === undefined ||
      (this.x - this.safeX) ** 2 + (this.z - this.safeZ) ** 2 + (this.footY - this.safeY) ** 2 > CHECKPOINT_DISTANCE ** 2)) {
      this.checkpoint();
    }
  }

  vertical(dt) {
    const { x, z, footY: foot, collisionHeight: height } = this;
    this.vy = Math.max(-21, this.vy - GRAVITY * dt);
    const goal = foot + this.vy * dt;
    const target = this.land.limitVertical(x, z, foot, goal);
    if (this.vy > 0) {
      const head = foot + height;
      const top = this.land.limitVertical(x, z, head, target + height);
      const ceiling = this.land.trace(x, z, 0, 0, head, top, 1);
      this.footY = Math.min(target, Math.max(foot, Math.min(top, ceiling) - height));
      if (ceiling !== Infinity || top < target + height || target < goal) this.vy = 0;
    } else {
      const support = this.land.support(x, z, target, foot);
      if (support >= target - GEOMETRY_EPSILON) {
        this.footY = support;
        this.grounded = true;
        this.vy = 0;
      } else {
        this.footY = target;
        if (target > goal) {
          this.waitingForBand = bandOfFoot(goal);
          this.pending = true;
          this.vx = this.vz = 0;
          if (this.recoverFromFall) this.vy = 0;
        }
      }
    }
  }

  walk(dx, dz) {
    if (!dx && !dz) return true;
    const { x, z, footY: foot, collisionHeight: height, land } = this;
    const hit = land.trace(x, z, dx, dz, foot, foot + height);
    let floor;
    if (this.grounded) {
      floor = land.floor(x + dx, z + dz, foot + STEP, 0, foot);
      if (hit < 1 && !(floor > foot + GEOMETRY_EPSILON)) {
        // Catch a real step under the leading edge, not the top of an arbitrary obstruction.
        floor = land.floor(x + dx, z + dz, foot + STEP, BODY_RADIUS, foot);
      }
      if (floor > foot + GEOMETRY_EPSILON) {
        // Stay on the loaded part of a flight until the next band has headroom data.
        if (land.limitVertical(x + dx, z + dz, foot + height, floor + height) !== floor + height) return false;
        if (land.clear(x, foot, z, floor + height) && land.trace(x, z, dx, dz, floor, floor + height) === 1) {
          this.x += dx;
          this.z += dz;
          this.footY = floor;
          this.y = floor + EYE + (this.height - HEAD);
          return true;
        }
      }
    }
    const t = hit === 1 ? 1 : Math.max(0, hit - GEOMETRY_EPSILON / Math.hypot(dx, dz));
    this.x += dx * t;
    this.z += dz * t;
    if (this.grounded && t && !(hit === 1 && Math.abs(floor - foot) <= GEOMETRY_EPSILON)) {
      const support = land.support(this.x, this.z, foot - STEP, foot);
      if (support >= foot - STEP - GEOMETRY_EPSILON &&
          land.limitVertical(this.x, this.z, foot, support) === support) this.footY = support;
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
