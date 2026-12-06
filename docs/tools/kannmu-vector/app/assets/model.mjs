const uid = () =>
  globalThis.crypto?.randomUUID?.() || `v${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
export { uid };
export const I = [1, 0, 0, 1, 0, 0];
export const mul = (a = I, b = I) => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];
export function inv(m = I) {
  const [a, b, c, d, e, f] = m,
    k = a * d - b * c;
  return k ? [d / k, -b / k, -c / k, a / k, (c * f - d * e) / k, (b * e - a * f) / k] : I;
}
export const point = (m, p) => ({ x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] });
export const translate = (x, y) => [1, 0, 0, 1, x, y];
export const around = (p, m) => mul(translate(p.x, p.y), mul(m, translate(-p.x, -p.y)));
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
export const box = (x, y, X, Y) => ({
  x: Math.min(x, X),
  y: Math.min(y, Y),
  X: Math.max(x, X),
  Y: Math.max(y, Y),
});
export const union = (a, b) =>
  a && b ? box(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.X, b.X), Math.max(a.Y, b.Y)) : a || b;
export const overlap = (a, b) => !!a && !!b && a.x <= b.X && a.X >= b.x && a.y <= b.Y && a.Y >= b.y;
export const center = (b) => ({ x: (b.x + b.X) / 2, y: (b.y + b.Y) / 2 });
export const corners = (b) => [
  { x: b.x, y: b.y },
  { x: b.X, y: b.y },
  { x: b.X, y: b.Y },
  { x: b.x, y: b.Y },
];
export function transformBox(b, m) {
  return corners(b)
    .map((p) => point(m, p))
    .reduce((a, p) => union(a, box(p.x, p.y, p.x, p.y)), null);
}
export const defaultStyle = () => ({
  fill: '#f68d69',
  stroke: '#342d48',
  strokeWidth: 0,
  opacity: 1,
  lineCap: 'round',
  lineJoin: 'round',
  dash: [],
});
export const layer = (name) => ({ id: uid(), name, visible: true, locked: false, objects: [] });
export const blank = (name = 'Untitled', layerName = 'Layer 1') => ({
  version: 1,
  name,
  width: 800,
  height: 560,
  layers: [layer(layerName)],
});
export function cloneObject(o) {
  const n = structuredClone(o);
  function visit(x) {
    x.id = uid();
    x.children?.forEach(visit);
  }
  visit(n);
  return n;
}
// Documents are immutable. Old revisions share unchanged layers, objects and node arrays.
export class History {
  constructor(doc, limit = 256) {
    this.doc = doc;
    this.past = [];
    this.future = [];
    this.limit = limit;
  }
  commit(next, label) {
    if (next === this.doc) return false;
    this.past.push({ doc: this.doc, label });
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
    this.doc = next;
    return true;
  }
  undo() {
    const x = this.past.pop();
    if (!x) return false;
    this.future.push({ doc: this.doc, label: x.label });
    this.doc = x.doc;
    return true;
  }
  redo() {
    const x = this.future.pop();
    if (!x) return false;
    this.past.push({ doc: this.doc, label: x.label });
    this.doc = x.doc;
    return true;
  }
}
export function mapList(list, fn) {
  let changed = false;
  const out = [];
  for (const old of list) {
    let o = fn(old);
    if (o === old && old.children) {
      const children = mapList(old.children, fn);
      if (children !== old.children) o = { ...old, children };
    }
    if (o !== old) changed = true;
    if (o) out.push(o);
  }
  return changed ? out : list;
}
export function mapDoc(doc, fn) {
  let changed = false;
  const layers = doc.layers.map((l) => {
    const objects = mapList(l.objects, fn);
    if (objects === l.objects) return l;
    changed = true;
    return { ...l, objects };
  });
  return changed ? { ...doc, layers } : doc;
}
export function changeList(doc, id, fn) {
  const group = (l) => (l.id === id ? { ...l, objects: fn(l.objects) } : l);
  if (doc.layers.some((l) => l.id === id)) return { ...doc, layers: doc.layers.map(group) };
  return mapDoc(doc, (o) => (o.id === id && o.children ? { ...o, children: fn(o.children) } : o));
}
// Hash cells bound common pointer/viewport queries; enormous objects occupy a separate bucket.
export class SpatialIndex {
  constructor(items, size = 192) {
    this.size = size;
    this.items = items;
    this.cells = new Map();
    this.large = [];
    for (const item of items) {
      const r = this.range(item.b);
      if ((r[2] - r[0] + 1) * (r[3] - r[1] + 1) > 64) {
        this.large.push(item);
        continue;
      }
      for (let x = r[0]; x <= r[2]; x++)
        for (let y = r[1]; y <= r[3]; y++) {
          const key = x + ':' + y,
            arr = this.cells.get(key);
          if (arr) arr.push(item);
          else this.cells.set(key, [item]);
        }
    }
  }
  range(b) {
    return [b.x, b.y, b.X, b.Y].map((v) => Math.floor(v / this.size));
  }
  query(b) {
    const r = this.range(b);
    if ((r[2] - r[0] + 1) * (r[3] - r[1] + 1) > 512) return this.items.filter((i) => overlap(i.b, b));
    const set = new Set(this.large);
    for (let x = r[0]; x <= r[2]; x++)
      for (let y = r[1]; y <= r[3]; y++) for (const i of this.cells.get(x + ':' + y) || []) set.add(i);
    return [...set].filter((i) => overlap(i.b, b)).sort((a, b) => a.order - b.order);
  }
}
export function drafts() {
  let opening, live;
  function open() {
    if (!opening)
      opening = new Promise((yes, no) => {
        const r = indexedDB.open('kannmu-vector-studio', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('documents');
        r.onsuccess = () => {
          live = r.result;
          live.onversionchange = () => {
            live.close();
            live = null;
            opening = null;
          };
          yes(live);
        };
        r.onerror = () => no(r.error);
        r.onblocked = () => no(Error('blocked'));
      });
    return opening;
  }
  const WAL = 'kannmu-vector:pending:v1';
  let latest = 0;
  function small(doc) {
    let slots = 0,
      chars = 0;
    function check(v) {
      if (++slots > 6500) return false;
      if (typeof v === 'string') {
        chars += v.length;
        return chars < 90000;
      }
      if (!v || typeof v !== 'object') return true;
      if (Array.isArray(v)) return v.length <= 320 && v.every(check);
      return Object.values(v).every(check);
    }
    return doc.layers.length <= 16 && check(doc);
  }
  function write(db, doc, stamp) {
    return new Promise((yes, no) => {
      const tx = db.transaction('documents', 'readwrite');
      tx.oncomplete = () => {
        if (latest === stamp) {
          try {
            sessionStorage.removeItem(WAL);
          } catch {}
        }
        yes();
      };
      tx.onerror = tx.onabort = () => no(tx.error);
      const os = tx.objectStore('documents');
      os.put(doc, 'current');
      os.put(stamp, 'currentStamp');
      tx.commit?.();
    });
  }
  return {
    async read() {
      let wal;
      try {
        wal = JSON.parse(sessionStorage.getItem(WAL));
      } catch {}
      let db;
      try {
        db = await open();
      } catch (e) {
        if (wal?.doc) return wal.doc;
        throw e;
      }
      const [doc, stamp] = await new Promise((yes, no) => {
        const tx = db.transaction('documents'),
          os = tx.objectStore('documents'),
          a = os.get('current'),
          b = os.get('currentStamp');
        tx.oncomplete = () => yes([a.result, b.result || 0]);
        tx.onerror = () => no(tx.error);
      });
      latest = Math.max(stamp, wal?.stamp || 0);
      if (wal?.doc && wal.stamp > stamp) {
        await write(db, wal.doc, wal.stamp);
        return wal.doc;
      }
      if (wal)
        try {
          sessionStorage.removeItem(WAL);
        } catch {}
      return doc;
    },
    save(doc) {
      const stamp = (latest = Math.max(latest + 0.001, performance.timeOrigin + performance.now()));
      if (small(doc))
        try {
          const json = JSON.stringify({ stamp, doc });
          if (json.length < 350000) sessionStorage.setItem(WAL, json);
          else sessionStorage.removeItem(WAL);
        } catch {}
      else
        try {
          sessionStorage.removeItem(WAL);
        } catch {}
      return live ? write(live, doc, stamp) : open().then((db) => write(db, doc, stamp));
    },
  };
}
