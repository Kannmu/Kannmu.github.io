import { DIRECTIONS, LEVEL, SIZE, TILE, WIDTH } from './grid.js';
import { EYE } from './spatial.js';

const fills = {
  street: '#7c917d', court: '#a3a68a', canal: '#3e7888', room: '#536069',
  gallery: '#666e70', bridge: '#a49273', stair: '#aa9267', landing: '#898676',
  terrace: '#83987c', roof: '#415c5d', solid: '#2c424a', tower: '#59666d',
  core: '#cf9a52', deck: '#718e83', canopy: '#415c5d',
};
const walkable = new Set(['street', 'court', 'room', 'tower', 'gallery', 'bridge', 'stair', 'landing', 'terrace', 'core', 'deck']);
const mark = level => (level < 0 ? `B${-level}` : level > 0 ? `L${level}` : 'G');
const route = cell => cell && cell.kind !== 'core' && walkable.has(cell.kind);

export class PlanMap {
  constructor(canvas, north, picker, follow) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.north = north;
    this.picker = picker;
    this.follow = follow;
  }

  layerAt(land, pose) {
    const height = Math.round((pose.fly ? pose.y - EYE : pose.footY) / LEVEL);
    const cx = Math.floor(pose.x / WIDTH), cz = Math.floor(pose.z / WIDTH);
    const lookingDown = pose.fly && pose.pitch < -.22;
    const tx = Math.floor(pose.x / TILE), tz = Math.floor(pose.z / TILE);
    const nearby = `${land.revision}/${cx}/${cz}/${height}/${lookingDown ? `${tx}/${tz}` : ''}`;
    const picker = this.picker;
    if (nearby !== this.nearby) {
      this.nearby = nearby;
      const levels = new Set(), routes = new Set(), underneath = new Set();
      for (const chunk of land.chunks.values()) {
        if (Math.abs(chunk.cx - cx) > 1 || Math.abs(chunk.cz - cz) > 1) continue;
        const x = tx - chunk.cx * SIZE, z = tz - chunk.cz * SIZE;
        for (const [floor, cells] of chunk.map) {
          if (cells.some(cell => walkable.has(cell.kind))) levels.add(floor);
          if (cells.some(route)) routes.add(floor);
          if (!lookingDown || floor > height) continue;
          // Prefer the part of a floor the player is actually looking over,
          // not an isolated higher ledge on the far side of the district.
          for (let dz = Math.max(0, z - 1); dz <= Math.min(SIZE - 1, z + 1); dz++) {
            for (let dx = Math.max(0, x - 1); dx <= Math.min(SIZE - 1, x + 1); dx++) {
              if (route(cells[dz * SIZE + dx])) underneath.add(floor);
            }
          }
        }
      }
      if (!levels.size) levels.add(height);
      const candidates = [...(routes.size ? routes : levels)];
      const below = lookingDown ? candidates.filter(floor => floor <= height) : [];
      const visible = underneath.size ? [...underneath] : below.length ? below : candidates;
      this.nearest = visible.reduce((best, floor) =>
        Math.abs(floor - height) < Math.abs(best - height) ? floor : best, Infinity);
      const signature = [...levels].sort((a, b) => b - a).join(',');
      if (signature !== this.levels) {
        this.levels = signature;
        const selected = picker.value;
        picker.replaceChildren(new Option(this.follow, ''), ...signature.split(',').map(value => new Option(mark(Number(value)), value)));
        picker.value = selected && levels.has(Number(selected)) ? selected : '';
      }
    }
    const level = pose.fly ? this.nearest : height;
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
    const signature = `${land.revision}/${layer}/${level}/${pose.fly}/${pose.x.toFixed(1)}/${pose.z.toFixed(1)}/${pose.yaw.toFixed(2)}/${width}/${height}`;
    if (signature === this.signature) return;
    this.signature = signature;
    const scale = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(width * scale), h = Math.round(height * scale);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
    ctx.fillStyle = '#172b32';
    ctx.fillRect(0, 0, width, height);
    const unit = Math.min(width, height) / (pose.fly ? 104 : 76), tile = TILE * unit;
    const toX = x => (x - pose.x) * unit + width / 2;
    const toZ = z => (z - pose.z) * unit + height / 2;

    for (const c of land.chunks.values()) {
      const ox = toX(c.cx * WIDTH), oz = toZ(c.cz * WIDTH);
      if (ox > width || oz > height || ox + SIZE * tile < 0 || oz + SIZE * tile < 0) continue;
      if (layer !== 0) {
        ctx.fillStyle = '#24383b';
        // A faint neighboring floor gives context to stacked paths without
        // marking that floor as an exit or a route on the selected layer.
        const reference = c.map.get(layer - 1) ?? c.map.get(layer + 1) ?? c.map.get(0);
        reference?.forEach(cell => ctx.fillRect(ox + cell.x * tile, oz + cell.z * tile, tile + .2, tile + .2));
      }
      const slots = c.map.get(layer);
      slots?.forEach(cell => {
        const x = ox + cell.x * tile, z = oz + cell.z * tile;
        ctx.fillStyle = fills[cell.kind] ?? '#324550';
        ctx.fillRect(x, z, tile + .2, tile + .2);
      });
      slots?.forEach(cell => {
        if (!walkable.has(cell.kind)) return;
        const x = ox + (cell.x + .5) * tile, z = oz + (cell.z + .5) * tile;
        if (cell.kind === 'core') {
          const r = tile * .22;
          ctx.strokeStyle = '#fff1be';
          ctx.lineWidth = Math.max(1, tile * .10);
          ctx.beginPath();
          for (const sign of [-1, 1]) {
            ctx.moveTo(x - r, z + sign * .07 * tile);
            ctx.lineTo(x, z + sign * r);
            ctx.lineTo(x + r, z + sign * .07 * tile);
          }
          ctx.stroke();
          if (!cell.ports) return;
        }
        const stairs = cell.kind === 'stair' || cell.kind === 'landing';
        ctx.strokeStyle = stairs || cell.kind === 'core' ? '#fff1be' : cell.kind === 'bridge' || cell.kind === 'deck' ? '#f5cb91' : '#e5f1d77d';
        ctx.lineWidth = Math.max(.8, tile * (stairs ? .15 : .09));
        ctx.beginPath();
        for (let d = 0; d < 4; d++) {
          if (!(cell.ports & (1 << d))) continue;
          const [dx, dz] = DIRECTIONS[d];
          ctx.moveTo(x, z);
          ctx.lineTo(x + dx * tile * .51, z + dz * tile * .51);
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
      const m = c.landmarkCell;
      if (m && layer === m.y) {
        const x = ox + (m.x + .5) * tile, z = oz + (m.z + .5) * tile;
        ctx.fillStyle = '#efc482';
        ctx.beginPath(); ctx.moveTo(x, z - 3); ctx.lineTo(x + 3, z); ctx.lineTo(x, z + 3); ctx.lineTo(x - 3, z); ctx.fill();
      }
    }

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
    if (pose.fly || this.picker.value !== '') {
      const label = mark(layer);
      const size = Math.min(width - 32, Math.ceil(ctx.measureText(label).width) + 10);
      ctx.fillStyle = '#172b32e6';
      ctx.fillRect(width - size - 5, height - 22, size, 17);
      ctx.fillStyle = '#fff0cb';
      ctx.fillText(label, width - size / 2 - 5, height - 10, size - 5);
    }
  }
}
