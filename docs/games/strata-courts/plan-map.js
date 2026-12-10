import { mapLayer } from './spatial-map.js';
import { KIT_MODULES, WALL, WATER_BANK, ARCH_NARROW, ARCADE_VOID, BRIDGE_PORTAL, NAVE_PORTAL, GALLERY_GUARD, FACADE_BLIND, FACADE_TERRACE, FACADE_TALL_LO, ARCH_RADIUS, WALL_THICK } from './kit-catalog.js';
import { BANK_WIDTH } from './sdf-kit.js';
import { DIRECTIONS, SIZE, TILE, bandAt, bandBase, cellAt, tileId } from './world-native-grid.js';

const fills = {
  street: '#78828b', court: '#acb1b5', canal: '#344751', room: '#46545d', gallery: '#69757e',
  bridge: '#8e969c', stair: '#9299a1', landing: '#7b8590', terrace: '#969fa6', roof: '#36424a',
  solid: '#28343c',
};
const mark = level => (level < 0 ? `B${-level}` : level > 0 ? `L${level}` : 'G');
const TRAIL_SIZE = 2048;

// Draw an inward-facing strip in metres, not a grid line straddling a neighbour.
function strip(ctx, x, z, unit, face, from, to, depth) {
  const [u,v,w,h] = [[from,0,to-from,depth],[TILE-depth,from,depth,to-from],
    [from,TILE-depth,to-from,depth],[0,from,depth,to-from]][face];
  ctx.fillRect(x+u*unit,z+v*unit,w*unit,h*unit);
}
function footprint(ctx, cell, x, z, unit) {
  const jamb = TILE/2-ARCH_RADIUS;
  for(let d=0; d<4; d++) {
    const f=cell.faces[d];
    if(f===WATER_BANK && cell.wetMask) {
      ctx.fillStyle=fills.terrace;strip(ctx,x,z,unit,d,0,TILE,BANK_WIDTH);
    } else if ([WALL,ARCADE_VOID,GALLERY_GUARD,FACADE_BLIND,FACADE_TERRACE,FACADE_TALL_LO].includes(f)) {
      ctx.fillStyle=fills.solid;strip(ctx,x,z,unit,d,0,TILE,f===FACADE_BLIND?.58:f===WALL?WALL_THICK:.30);
    } else if ([ARCH_NARROW,BRIDGE_PORTAL,NAVE_PORTAL].includes(f)) {
      ctx.fillStyle=fills.solid;strip(ctx,x,z,unit,d,0,jamb,WALL_THICK);strip(ctx,x,z,unit,d,TILE-jamb,TILE,WALL_THICK);
    }
  }
}

export class PlanMap {
  constructor(canvas, north, picker, follow) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.north = north;
    this.picker = picker;
    this.follow = follow;
  }

  trail = Array(TRAIL_SIZE);
  steps = 0;
  segmentStart = true;

  breakTrail() { this.segmentStart = true; }

  record({ x, z, footY }) {
    const level = cellAt(footY), last = this.trail[(this.steps - 1) & (TRAIL_SIZE - 1)];
    const gap = last ? Math.hypot(x - last.x, z - last.z) : Infinity;
    if (!this.segmentStart && level === last?.level && gap < 1.15) return;
    this.trail[this.steps++ & (TRAIL_SIZE - 1)] = { x, z, level, join: !this.segmentStart && gap < 10 };
    this.segmentStart = false;
  }

  *trailAt() {
    for (let i = Math.max(0, this.steps - TRAIL_SIZE); i < this.steps; i++) yield this.trail[i & (TRAIL_SIZE - 1)];
  }

  layerAt(land, pose) {
    const height = cellAt(pose.footY);
    const cx = bandAt(pose.x), cz = bandAt(pose.z);
    const nearby = `${land.revision}/${cx}/${cz}/${height}`;
    const picker = this.picker;
    if (nearby !== this.nearby) {
      this.nearby = nearby;
      const levels = new Set([height]);
      for (const chunk of land.chunks.values()) {
        if (Math.abs(chunk.cx - cx) > 1 || Math.abs(chunk.cz - cz) > 1) continue;
        if (chunk.skyline && !chunk.detail) continue;
        for (let y = 0; y < SIZE; y++) {
          for (let i = y * SIZE ** 2, end = i + SIZE ** 2; i < end; i++) {
            const word = chunk.tiles[i];
            if (word && (chunk.heads || KIT_MODULES[tileId(word)].ports)) { levels.add(chunk.cy * SIZE + y); break; }
          }
        }
      }
      const signature = [...levels].sort((a, b) => b - a).join(',');
      if (signature !== this.levels) {
        this.levels = signature;
        const selected = picker.value;
        picker.replaceChildren(new Option(this.follow, ''), ...signature.split(',').map(value => new Option(mark(Number(value)), value)));
        picker.value = selected && levels.has(Number(selected)) ? selected : '';
      }
    }
    const level = height;
    const label = `${this.follow} (${mark(level)})`;
    if (picker.options[0].text !== label) picker.options[0].text = label;
    return { level, layer: picker.value === '' ? level : Number(picker.value) };
  }

  draw(land, pose) {
    const { canvas, context: ctx } = this;
    if (!ctx) return;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const { level, layer } = this.layerAt(land, pose);
    const signature = `${land.revision}/${layer}/${level}/${pose.x.toFixed(1)}/${pose.z.toFixed(1)}/${pose.yaw.toFixed(2)}/${width}/${height}/${this.steps}`;
    if (signature === this.signature) return;
    this.signature = signature;
    const scale = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(width * scale), h = Math.round(height * scale);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
    ctx.fillStyle = '#172b32';
    ctx.fillRect(0, 0, width, height);
    const unit = Math.min(width, height) / 76, tile = TILE * unit;
    const toX = x => (x - pose.x) * unit + width / 2;
    const toZ = z => (z - pose.z) * unit + height / 2;

    for (const c of land.chunks.values()) {
      const ox = toX(bandBase(c.cx)), oz = toZ(bandBase(c.cz));
      if (ox > width || oz > height || ox + SIZE * tile < 0 || oz + SIZE * tile < 0) continue;
      const slots = mapLayer(c, layer);
      slots?.forEach(cell => {
        const x = ox + cell.x * tile, z = oz + cell.z * tile;
        for (let q = 0; q < 4; q++) {
          const bit=1<<q, floor=cell.floorMask&bit, wall=cell.role==='solid';
          if(!floor&&!wall) continue;
          ctx.fillStyle = wall ? fills.solid : cell.wetMask&bit ? fills.canal : cell.kind==='canal' ? fills.terrace : fills[cell.kind] ?? fills.street;
          ctx.fillRect(x + (q & 1)*tile/2, z + (q >> 1)*tile/2, tile/2+.15, tile/2+.15);
        }
        if (cell.floorMask) footprint(ctx,cell,x,z,unit);
      });
      slots?.forEach(cell => {
        if (!cell.ports) return;
        const x = ox + (cell.x + .5) * tile, z = oz + (cell.z + .5) * tile;
        const stairs = cell.kind === 'stair' || cell.kind === 'landing';
        ctx.strokeStyle = stairs ? '#fff1be' : cell.kind === 'bridge' ? '#f5cb91' : '#e5f1d77d';
        ctx.lineWidth = Math.max(.8, tile * (stairs ? .15 : .09));
        ctx.beginPath();
        for (let d = 0; d < 4; d++) {
          if (!(cell.ports & (1 << d))) continue;
          const [dx, dz] = DIRECTIONS[d];
          // A half-width port is centered on its open half-face, not the wall edge.
          const lane=cell.lanes[d], skew=lane===3?0:lane===1?-.25:.25;
          const u=x+Math.abs(dz)*tile*skew, v=z+Math.abs(dx)*tile*skew;
          ctx.moveTo(u, v);
          ctx.lineTo(u + dx * tile * .5, v + dz * tile * .5);
        }
        ctx.stroke();
        if (stairs) {
          const [dx, dz] = DIRECTIONS[(cell.dir + (cell.kind === 'landing' ? 2 : 0)) & 3];
          ctx.strokeStyle = cell.kind === 'stair' ? '#ffd38a' : '#9fe5dc';
          ctx.beginPath();
          ctx.moveTo(x - dz * tile * .2, z + dx * tile * .2);
          ctx.lineTo(x + dx * tile * .26, z + dz * tile * .26);
          ctx.lineTo(x + dz * tile * .2, z - dx * tile * .2);
          ctx.stroke();
        }
      });

    }

    ctx.beginPath();
    ctx.strokeStyle = '#f6dfaa9e';
    ctx.lineWidth = Math.max(1.05, tile * .115);
    ctx.lineCap = ctx.lineJoin = 'round';
    let previous;
    for (const point of this.trailAt()) {
      if (point.level !== layer) { previous = undefined; continue; }
      const x = toX(point.x), z = toZ(point.z);
      if (previous && point.join && Math.max(x, previous.x) >= 0 && Math.min(x, previous.x) <= width &&
          Math.max(z, previous.z) >= 0 && Math.min(z, previous.z) <= height) {
        ctx.moveTo(previous.x, previous.z);
        ctx.lineTo(x, z);
      }
      previous = { x, z };
    }
    ctx.stroke();

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(-pose.yaw);
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3.5); ctx.lineTo(-5.5, 6); ctx.closePath();
    ctx.fillStyle = level === layer ? '#fcf2d3' : '#cdd2c291'; ctx.strokeStyle = '#233642'; ctx.lineWidth = 1.4;
    ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#172b32e6'; ctx.fillRect(5, 5, 18, 17);
    ctx.fillStyle = '#fff0cb'; ctx.font = '600 10px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText(this.north, 14, 17);
    if (this.picker.value !== '') {
      const label = mark(layer);
      const size = Math.min(width - 32, Math.ceil(ctx.measureText(label).width) + 10);
      ctx.fillStyle = '#172b32e6';
      ctx.fillRect(width - size - 5, height - 22, size, 17);
      ctx.fillStyle = '#fff0cb';
      ctx.fillText(label, width - size / 2 - 5, height - 10, size - 5);
    }
  }
}
