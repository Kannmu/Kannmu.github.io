import { DIRECTIONS, LEVEL, SIZE, TILE, WIDTH } from './grid.js';
import { EYE } from './spatial.js';

const fills = {
  street: '#7c917d', court: '#a3a68a', canal: '#3e7888', room: '#536069',
  gallery: '#666e70', bridge: '#a49273', stair: '#aa9267', landing: '#898676',
  terrace: '#83987c', roof: '#415c5d', solid: '#2c424a', tower: '#59666d',
};
const walkable = new Set(['street', 'court', 'room', 'tower', 'gallery', 'bridge', 'stair', 'landing', 'terrace']);
const mark = level => (level < 0 ? `B${-level}` : level > 0 ? `L${level}` : 'G');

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
    const floors = land.at(pose.x, pose.z)?.map.get(height);
    // At skyline altitude show the street plan rather than an empty section of sky.
    const level = !pose.fly || floors?.some(cell => walkable.has(cell.kind)) ? height : 0;
    const cx = Math.floor(pose.x / WIDTH), cz = Math.floor(pose.z / WIDTH);
    const nearby = `${land.revision}/${cx}/${cz}`;
    const picker = this.picker;
    if (nearby !== this.nearby) {
      this.nearby = nearby;
      const levels = new Set([0]);
      for (const chunk of land.chunks.values()) {
        if (Math.abs(chunk.cx - cx) > 1 || Math.abs(chunk.cz - cz) > 1) continue;
        for (const floor of chunk.map.keys()) levels.add(floor);
      }
      const signature = [...levels].sort((a, b) => b - a).join(',');
      if (signature !== this.levels) {
        this.levels = signature;
        const selected = picker.value;
        picker.replaceChildren(new Option(this.follow, ''), ...signature.split(',').map(value => new Option(mark(Number(value)), value)));
        picker.value = selected && levels.has(Number(selected)) ? selected : '';
      }
    }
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
        c.map.get(0)?.forEach(cell => ctx.fillRect(ox + cell.x * tile, oz + cell.z * tile, tile + .2, tile + .2));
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
        const stairs = cell.kind === 'stair' || cell.kind === 'landing';
        ctx.strokeStyle = stairs ? '#fff1be' : cell.kind === 'bridge' ? '#f5cb91' : '#e5f1d77d';
        ctx.lineWidth = Math.max(.8, tile * (stairs ? .15 : .09));
        ctx.beginPath();
        for (let d = 0; d < 4; d++) {
          if (!(cell.ports & (1 << d)) && !stairs) continue;
          if (stairs && d !== cell.dir && d !== ((cell.dir + 2) & 3)) continue;
          const [dx, dz] = DIRECTIONS[d];
          ctx.moveTo(x, z);
          ctx.lineTo(x + dx * tile * .51, z + dz * tile * .51);
        }
        if (stairs) {
          const [dx, dz] = DIRECTIONS[(cell.dir + (cell.kind === 'landing' ? 2 : 0)) & 3];
          ctx.moveTo(x - dz * tile * .2, z + dx * tile * .2);
          ctx.lineTo(x + dx * tile * .26, z + dz * tile * .26);
          ctx.lineTo(x + dz * tile * .2, z - dx * tile * .2);
        }
        ctx.stroke();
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
  }
}
