import { uid, I, mul, inv, point } from './model.mjs';
import * as G from './geometry.mjs';
import { appearance, paintedFill, networkFillFaces } from './appearance.mjs';
import { toNetwork } from './commands.mjs';
// Bake all operands in the top object's parent space. Keep the curves, graph intersections
// and holes, not just a silhouette. A single graph shares its edge appearance.
export function flatten(items, top, t) {
  if (items.length === 1 && !['group', 'text'].includes(top.o.type))
    return top.o.type === 'network' ? top.o : toNetwork(G.flattenObject(top.o));
  const out = {
      type: 'network',
      id: top.o.id,
      name: t('Flattened network', '合并网格'),
      matrix: [...I],
      nodes: [],
      edges: [],
      faces: [],
      style: { ...top.o.style, fill: 'none', fills: [] },
    },
    paints = [];
  function append(o, m) {
    if (o.visible === false) return;
    if (o.type === 'text')
      throw Error(t('Outline text before flattening the group.', '请先将组内文字转曲。'));
    if (o.type === 'group') {
      for (const c of o.children) append(c, mul(m, c.matrix || I));
      return;
    }
    const n = toNetwork(o),
      ids = new Map(n.nodes.map((x) => [x.id, uid()]));
    for (const p of n.nodes) out.nodes.push({ ...p, ...point(m, p), id: ids.get(p.id) });
    for (const e of n.edges)
      out.edges.push({
        id: uid(),
        a: ids.get(e.a),
        b: ids.get(e.b),
        ...(e.c1 ? { c1: point(m, e.c1) } : {}),
        ...(e.c2 ? { c2: point(m, e.c2) } : {}),
      });
    const fill = appearance(o.style).fills.findLast(paintedFill)?.paint;
    function bake(paint) {
      if (paint?.type === 'radial') return { ...paint, matrix: mul(m, paint.matrix || I) };
      if (paint?.type === 'linear') {
        const a = point(m, { x: paint.x1, y: paint.y1 }),
          b = point(m, { x: paint.x2, y: paint.y2 });
        return { ...paint, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
      }
      return paint;
    }
    if (o.type === 'network') {
      const by = new Map((o.faces || []).map((f) => [f.key, f])),
        all = G.networkFaces(o),
        marked = new Set(networkFillFaces(o, all).map((f) => f.key));
      for (const f of all) {
        const a = by.get(f.key),
          color = a?.fill && a.fill !== 'none' ? a.fill : marked.has(f.key) ? fill : null;
        if (color) paints.push({ cs: G.transformContours(f.contours, m), fill: bake(color) });
      }
    } else if (fill) paints.push({ cs: G.transformContours(G.shapeContours(o), m), fill: bake(fill) });
  }
  for (const i of items.slice().sort((x, y) => x.order - y.order)) append(i.o, mul(inv(top.pm), i.m));
  for (const f of G.networkFaces(out)) {
    const c = paints.findLast((p) => G.hasPoint(p.cs, f.interior));
    if (c?.fill) out.faces.push({ key: f.key, fill: c.fill });
  }
  return out;
}
