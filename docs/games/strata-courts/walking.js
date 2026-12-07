import { WIDTH, bandAt, bandBase, coord } from './world-native-grid.js';
import { KIT_WATER, KIT_WATER_BED } from './kit-catalog.js';
const POOL_DEPTH=KIT_WATER-KIT_WATER_BED;
const WALK = { speed: 1.85, spacing: .96 }, RUN = { speed: 3.15, spacing: 1.18 }, CROUCH = { speed: 1.15, spacing: .72 };
const gait = (crouched, running) => crouched ? CROUCH : running ? RUN : WALK;
export function gaitSpeed(crouched, running, depth = 0) {
  const dry = gait(crouched, running).speed, wade = clamp(depth / POOL_DEPTH, 0, 1);
  return dry + (Math.min(dry, 1.25) - dry) * wade*wade*(3-2*wade);
}

export const EYE = 1.65;
export const RADIUS = .24, HEAD = 1.8, CROUCH_HEAD = 1.16, STEP = .31;
export const CONTACT = .018, GEOMETRY_EPSILON = .0001;
export const BODY_RADIUS = RADIUS - GEOMETRY_EPSILON, RADIUS_SQUARED = BODY_RADIUS ** 2;
export const SWEEP_EPSILON = 1e-10;
const GRAVITY = 9.81, TERMINAL_SPEED = 15;
const TIMESTEP = 1 / 120, CAMERA_EPSILON = .0015;
const groundBlend = 1 - Math.exp(-TIMESTEP * 27);
const airBlend = 1 - Math.exp(-TIMESTEP * 6);
const motion = globalThis.matchMedia?.('(prefers-reduced-motion: no-preference)');
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const landingOffsets = [[0, 0]];
for (const distance of [.65, 1.2, 2.2]) for (let i = 0; i < 8; i++) {
  landingOffsets.push([Math.cos(i * Math.PI / 4) * distance, Math.sin(i * Math.PI / 4) * distance]);
}

export function distanceSquared(x, z, x0, z0, x1, z1) {
  const dx = x - clamp(x, x0, x1), dz = z - clamp(z, z0, z1);
  return dx * dx + dz * dz;
}

const bandOfFoot = y => bandAt(y + GEOMETRY_EPSILON);
const bandOfHead = y => bandAt(y - GEOMETRY_EPSILON);

export class WalkingLand {
  chunks = new Map();
  columns = new Map();
  revision = 0;

  detailed(stack, cy) { return Boolean(stack?.get(cy)?.detail); }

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
    return this.chunks.get(coord(bandAt(x), bandAt(z), bandAt(y + GEOMETRY_EPSILON)));
  }

  clear(x, foot, z, head = foot + HEAD) {
    return this.trace(x, z, 0, 0, foot, head) === 1;
  }

  hasCollision(x, z, cy) {
    const maxX = bandAt(x + RADIUS), maxZ = bandAt(z + RADIUS);
    for (let iz = bandAt(z - RADIUS); iz <= maxZ; iz++) {
      for (let ix = bandAt(x - RADIUS); ix <= maxX; ix++) {
        const u = x - bandBase(ix), v = z - bandBase(iz);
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
    this.place(pose);
  }

  place(pose) {
    Object.assign(this, pose);
    this.height = HEAD;
    this.footY = this.y - EYE;
    this.grounded = this.pending = false;
    this.waitingForBand = undefined;
    this.crouched = this.crouchInput = this.wantsCrouch = false;
    this.vy = 0;
    this.checkedRevision = -1;
    this.waterY = this.land.waterSurface?.(this.x, this.footY, this.z);
    this.stride = this.wetSteps = 0;
    if (this.land.clear(this.x, this.footY, this.z)) {
      this.checkedRevision = this.land.revision;
      this.ground();
      this.y = this.footY + EYE;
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
    this.vx = this.vz = this.lag = 0;
    if (this.grounded) this.vy = 0;
    this.wantsCrouch = this.crouchInput;
    this.cameraX = this.prevX = this.x;
    this.cameraY = this.baseEye = this.prevY = this.y;
    this.stepVelocity = 0;
    this.cameraZ = this.prevZ = this.z;
  }

  ground() {
    const support = this.land.support(this.x, this.z, this.footY, this.footY);
    this.grounded = support >= this.footY - GEOMETRY_EPSILON &&
      this.land.clear(this.x, support, this.z, support + this.collisionHeight);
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
    return Boolean(this.vx || this.vy || this.vz || this.crouchInput !== this.wantsCrouch ||
      this.height !== (this.crouched ? CROUCH_HEAD : HEAD) ||
      this.cameraX !== this.x || this.cameraY !== this.y || this.cameraZ !== this.z || !this.grounded);
  }

  update(dt, input) {
    dt = clamp(dt, 0, .075);
    this.wantsCrouch = Boolean(input.crouch);
    // Look input responds on every animation frame, even when no physics tick is due.
    if (input.turn || input.tilt) this.look(input.turn * dt * 2.45, -input.tilt * dt * 1.95);
    this.lag += dt;
    while (this.lag + 1e-10 >= TIMESTEP) {
      this.lag = Math.max(0, this.lag - TIMESTEP);
      this.prevX = this.x;
      this.prevY = this.y;
      this.prevZ = this.z;
      this.step(input);
    }
    const blend = this.lag / TIMESTEP;
    this.cameraX = interpolate(this.prevX, this.x, blend);
    this.cameraZ = interpolate(this.prevZ, this.z, blend);
    if (motion?.matches !== true) this.baseEye = this.y;
    else if (!this.grounded) this.baseEye = interpolate(this.prevY, this.y, blend);
    else {
      // Smooth risers independently from gait so decorative motion never accumulates.
      const offset = clamp((this.baseEye - this.y) * Math.exp(-dt * 22), -.075, .02);
      this.baseEye = Math.abs(offset) > CAMERA_EPSILON ? this.y + offset : this.y;
    }
    this.cameraY = this.baseEye + (motion?.matches && this.grounded && !this.pending ?
      .008 * Math.sin(2 * Math.PI * this.stride) * Math.min(1, this.stepVelocity) : 0);
  }

  step(input) {
    const dt = TIMESTEP;
    if (this.pending && this.checkedRevision !== this.land.revision) {
      this.checkedRevision = this.land.revision;
      const waiting = this.waitingForBand;
      if (waiting !== undefined) {
        if (this.land.missingBand(this.x, this.z, this.footY, this.footY + this.collisionHeight) !== undefined ||
            !this.land.hasCollision(this.x, this.z, waiting)) {
          return;
        }
        this.pending = false;
        this.waitingForBand = undefined;
      }
      this.ground();
    }
    if (this.pending) return;
    this.crouchInput = this.wantsCrouch;
    if (this.wantsCrouch) this.crouched = true;
    else if (this.crouched && this.land.clear(this.x, this.footY, this.z)) this.crouched = false;
    const target = this.crouched ? CROUCH_HEAD : HEAD;
    this.height = motion?.matches === false || Math.abs(this.height - target) < .006 ? target :
      this.height + (target - this.height) * groundBlend;
    this.waterY = this.land.waterSurface?.(this.x, this.footY, this.z);
    this.waterDepth = this.waterY === undefined ? 0 : Math.max(0, this.waterY - this.footY);
    // The shallow submerged tread slows the player less than the actual bed.
    // Fixed-step acceleration eases into and out of drag without a speed snap.
    const speed = gaitSpeed(this.crouched, input.run, this.waterDepth) / Math.max(1, Math.hypot(input.side, input.forward));
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const blend = this.grounded ? groundBlend : airBlend;
    const targetX=(input.side*c-input.forward*s)*speed,targetZ=(-input.forward*c-input.side*s)*speed;
    this.vx=accelerate(this.vx,targetX,blend);
    this.vz=accelerate(this.vz,targetZ,blend);

    const corrected = this.land.depenetrate?.(this.x, this.z, this.footY, this.footY + this.collisionHeight);
    if (corrected && (corrected.x !== this.x || corrected.z !== this.z)) {
      this.x = corrected.x;
      this.z = corrected.z;
      if (this.grounded) this.ground();
    }
    const fromX = this.x, fromZ = this.z; // Do not count collision correction as a footfall.
    const tx = this.x + this.vx * dt, tz = this.z + this.vz * dt;
    if (!this.walk(tx - this.x, tz - this.z)) {
      // Project residual travel onto the SDF tangent, without changing up or gravity.
      const rx=tx-this.x,rz=tz-this.z,e=.001,lo=this.footY,hi=lo+this.collisionHeight;
      const nx=this.land.clearance(this.x+e,this.z,lo,hi)-this.land.clearance(this.x-e,this.z,lo,hi);
      const nz=this.land.clearance(this.x,this.z+e,lo,hi)-this.land.clearance(this.x,this.z-e,lo,hi);
      const inward=Math.min(0,rx*nx+rz*nz)/Math.max(1e-12,nx*nx+nz*nz);
      if(!this.walk(rx-inward*nx,rz-inward*nz)){this.vx=0;this.vz=0;}
    }
    if (!this.grounded) this.vertical(dt);
    this.y = this.footY + EYE + (this.height - HEAD);
    this.waterY = this.land.waterSurface?.(this.x, this.footY, this.z);
    if (this.waterY !== undefined) this.wetSteps = 6;
    if (!this.grounded) { this.stride = this.stepVelocity = 0; return; }
    const travel = Math.hypot(this.x - fromX, this.z - fromZ);
    this.stepVelocity = travel / dt;
    this.stride += travel / gait(this.crouched, input.run).spacing;
    if (this.stride >= 1) {
      this.stride -= 1;
      this.onStep?.(this, this.wetSteps / 6);
      if (this.waterY === undefined && this.wetSteps) this.wetSteps--;
    }
  }

  vertical(dt) {
    const { x, z, footY: foot, collisionHeight: height } = this;
    this.vy = Math.max(-TERMINAL_SPEED, this.vy - GRAVITY * dt);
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
      if (support >= target - GEOMETRY_EPSILON && this.land.clear(x, support, z, support + height)) {
        this.footY = support;
        this.grounded = true;
        this.vy = 0;
      } else {
        if (this.land.clear(x, target, z, target + height)) this.footY = target;
        else if (target === goal) this.vy = 0;
        if (target > goal) {
          this.waitingForBand = bandOfFoot(goal);
          this.pending = true;
          this.vx = this.vz = 0;
        }
      }
    }
  }

  walk(dx, dz) {
    const travel=Math.hypot(dx,dz);if(travel<=SWEEP_EPSILON)return true;
    const { x, z, footY: foot, collisionHeight: height, land } = this;
    const hit = land.trace(x, z, dx, dz, foot, foot + height);
    let floor;
    if (this.grounded) {
      const tread = (u,v) => land.stepFloor ? land.stepFloor(u,v,foot + STEP,foot) : land.floor(u,v,foot + STEP,0,foot);
      floor = tread(x + dx, z + dz);
      if ((hit < 1 || floor === undefined) && !(floor > foot + GEOMETRY_EPSILON)) {
        // Until the centre reaches a riser, a rounded nosing may support just
        // the toe. Keep checking that toe after the first successful step.
        const lead = BODY_RADIUS / travel;
        const toe = tread(x + dx * (1 + lead), z + dz * (1 + lead));
        if (toe !== undefined) floor = toe;
      }
      if (floor > foot + GEOMETRY_EPSILON) {
        // Stay on the loaded part of a flight until the next band has headroom data.
        if (land.limitVertical(x + dx, z + dz, foot + height, floor + height) !== floor + height) return false;
        if (land.clear(x, foot, z, floor + height) && land.trace(x, z, dx, dz, floor, floor + height) === 1 &&
            land.clear(x+dx,floor,z+dz,floor+height)) {
          this.x += dx;
          this.z += dz;
          this.footY = floor;
          this.y = floor + EYE + (this.height - HEAD);
          return true;
        }
      }
    }
    const t = hit === 1 ? 1 : Math.max(0, hit - GEOMETRY_EPSILON / travel);
    this.x += dx * t;
    this.z += dz * t;
    if (this.grounded && t && !(hit === 1 && Math.abs(floor - foot) <= GEOMETRY_EPSILON)) {
      const support = land.support(this.x, this.z, foot - STEP, foot);
      if (support >= foot - STEP - GEOMETRY_EPSILON &&
           land.limitVertical(this.x, this.z, foot, support) === support &&
           land.clear(this.x, support, this.z, support + height)) this.footY = support;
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
