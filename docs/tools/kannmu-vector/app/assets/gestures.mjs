import * as G from './geometry.mjs';
import { uid, I, mul, inv, translate, around, point, box, center, clamp, overlap } from './model.mjs';
import { shapeHandles, moveShapeHandle } from './shape-handles.mjs';
import { gradientHandles, moveGradientHandle, paintTopFill, appearance } from './appearance.mjs';
import { make } from './art.mjs';
import { world, screen, editPoints, edges, bez, handles, geom } from './render.mjs';
import { trans, update, toNetwork } from './commands.mjs';
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
  plus = (a, b) => ({ x: a.x + b.x, y: a.y + b.y }),
  minus = (a, b) => ({ x: a.x - b.x, y: a.y - b.y }),
  angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x),
  clampAngle = (a, b) => {
    const l = dist(a, b),
      r = (Math.round(angle(a, b) / (Math.PI / 4)) * Math.PI) / 4;
    return { x: a.x + Math.cos(r) * l, y: a.y + Math.sin(r) * l };
  };
function openStyle(style) {
  const st = {
    ...style,
    fill: 'none',
    fills: [],
    stroke: style.stroke && style.stroke !== 'none' ? style.stroke : '#342d48',
    strokeWidth: style.strokeWidth || 2,
  };
  if (!st.strokes?.some((x) => x.enabled !== false && x.width > 0)) delete st.strokes;
  return st;
}
function shape(k, a, b, shift, t, style, id) {
  if (shift && ['arrow', 'line'].includes(k)) b = clampAngle(a, b);
  else if (shift) {
    const d = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    b = { x: a.x + (b.x < a.x ? -d : d), y: a.y + (b.y < a.y ? -d : d) };
  }
  const q = box(a.x, a.y, b.x, b.y),
    x = q.x,
    y = q.y,
    width = Math.max(0.001, q.X - x),
    height = Math.max(0.001, q.Y - y);
  const names = {
    rect: ['Rectangle', '矩形'],
    frame: ['Frame', '画框'],
    ellipse: ['Ellipse', '椭圆'],
    line: ['Line', '直线'],
    arrow: ['Arrow', '箭头'],
    star: ['Star', '星形'],
    polygon: ['Polygon', '多边形'],
  };
  let o;
  if (k === 'line' || k === 'arrow') {
    const r = angle(a, b),
      l = Math.min(dist(a, b) * 0.32, 18),
      tip = (f) => ({ x: b.x - l * Math.cos(r + f), y: b.y - l * Math.sin(r + f) });
    o = make(
      'path',
      t(...names[k]),
      k === 'line'
        ? { nodes: [a, b], closed: false }
        : {
            contours: [
              { nodes: [a, b], closed: false },
              { nodes: [tip(0.5), b, tip(-0.5)], closed: false },
            ],
          },
      openStyle(style),
    );
  } else
    o = make(
      k,
      t(...names[k]),
      {
        x,
        y,
        width,
        height,
        ...(['rect', 'frame'].includes(k)
          ? { radii: [0, 0, 0, 0] }
          : k === 'ellipse'
            ? { startAngle: 0, endAngle: 360, innerRadius: 0, arcMode: 'sector' }
            : k === 'star'
              ? { points: 5, innerRadius: 0.45 }
              : { sides: 5 }),
      },
      k === 'frame' ? { fill: '#ffffff', stroke: '#9ba1b1', strokeWidth: 1 } : style,
    );
  o.id = id;
  return o;
}
export function bindGestures(ed) {
  const { s, q, t } = ed,
    c = q('.kv-overlay'),
    ctx = ed.renderer.ov,
    kit = ed.kit,
    pts = new Map();
  let g = null,
    pinch = null,
    raf = 0,
    pending = null,
    space = false;
  const local = (e) => {
      const r = c.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    },
    sp = (p) => screen(s.v, p),
    wp = (p) => world(s.v, p),
    tol = () => 8 / s.v.s,
    round = (p) => (s.snap ? { x: Math.round(p.x), y: Math.round(p.y) } : p);
  function closestNode(i, p) {
    if (!i || !['path', 'network'].includes(i.o.type)) return null;
    const hs = editPoints(i);
    return hs.reverse().find((h) => dist(h.p, p) <= tol());
  }
  function nearest(i, p) {
    if (!i || i.o.type !== 'network') return null;
    const a = point(inv(i.m), p),
      h = G.nearestEdge(i.o, a);
    if (!h || dist(point(i.m, h.point), p) > tol()) return null;
    return h;
  }
  function drag(kind, e, p, extra = {}) {
    g = {
      kind,
      id: e.pointerId,
      start: p,
      screen: local(e),
      doc: s.doc,
      scene: s.scene,
      v: { ...s.v },
      items: s.scene.selection(s.sel),
      bounds: s.scene.bounds(s.sel),
      ...extra,
    };
  }
  function putObject(d, o) {
    return update(d, o.id, () => o);
  }
  function preview(d) {
    ed.preview(d, g);
  }
  function snapMove(b, delta, g, shift) {
    let { x: dx, y: dy } = delta;
    if (shift) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
    if (!b) return { x: dx, y: dy };
    if (s.snap) {
      dx = Math.round(b.x + dx) - b.x;
      dy = Math.round(b.y + dy) - b.y;
    }
    s.guides = [];
    if (!s.align) return { x: dx, y: dy };
    const r = 6 / s.v.s,
      probe = box(
        b.x + dx - 160 / s.v.s,
        b.y + dy - 160 / s.v.s,
        b.X + dx + 160 / s.v.s,
        b.Y + dy + 160 / s.v.s,
      ),
      items = g.scene.index.query(probe).filter((i) => !g.items.some((j) => j.o.id === i.o.id));
    for (const axis of ['x', 'y']) {
      const other = axis === 'x' ? 'y' : 'x',
        end = axis === 'x' ? 'X' : 'Y',
        oe = other === 'x' ? 'X' : 'Y',
        delta = axis === 'x' ? dx : dy,
        min = b[axis] + delta,
        max = b[end] + delta,
        lo = b[other] + (axis === 'x' ? dy : dx),
        hi = b[oe] + (axis === 'x' ? dy : dx);
      let best = r + 0.0001,
        off = 0,
        guide = null;
      for (const i of items) {
        const z = i.bb;
        for (const value of [z[axis], (z[axis] + z[end]) / 2, z[end]])
          for (const source of [min, (min + max) / 2, max]) {
            const e = value - source;
            if (Math.abs(e) < best) {
              best = Math.abs(e);
              off = e;
              guide = {
                a: { [axis]: value, [other]: Math.min(lo, z[other]) - 6 / s.v.s },
                b: { [axis]: value, [other]: Math.max(hi, z[oe]) + 6 / s.v.s },
              };
            }
          }
      }
      const near = items.filter((i) => i.bb[other] < hi && i.bb[oe] > lo),
        left = near.filter((i) => i.bb[end] <= min).sort((a, b) => b.bb[end] - a.bb[end])[0],
        right = near.filter((i) => i.bb[axis] >= max).sort((a, b) => a.bb[axis] - b.bb[axis])[0];
      if (left && right) {
        const gapL = min - left.bb[end],
          gapR = right.bb[axis] - max,
          e = (gapR - gapL) / 2;
        if (Math.abs(e) < best) {
          off = e;
          const mid = (hi + lo) / 2,
            label = String(Math.round((gapL + gapR) / 2));
          s.guides.push({
            a: { [axis]: left.bb[end], [other]: mid },
            b: { [axis]: min + e, [other]: mid },
            label,
          });
          guide = {
            a: { [axis]: max + e, [other]: mid },
            b: { [axis]: right.bb[axis], [other]: mid },
            label,
          };
        }
      }
      if (guide) s.guides.push(guide);
      if (axis === 'x') dx += off;
      else dy += off;
    }
    return { x: dx, y: dy };
  }
  function shapeHandle(p) {
    if (s.edit || s.gradient || s.sel.size !== 1) return null;
    const it = s.scene.selection(s.sel)[0];
    if (!it) return null;
    const px = 1 / (s.v.s * Math.max(0.0001, Math.hypot(it.m[0], it.m[1])));
    return shapeHandles(it.o, px)
      .map((h) => ({ it, h, d: dist(point(it.m, h.p), p) }))
      .filter((x) => x.d <= 6.5 / s.v.s)
      .sort((a, b) => a.d - b.d)[0];
  }
  function onDown(e) {
    if (e.button > 1) return;
    const sc = local(e),
      p = wp(sc);
    pts.set(e.pointerId, sc);
    c.setPointerCapture(e.pointerId);
    c.focus({ preventScroll: true });
    q('.kv-menu').hidden = true;
    e.preventDefault();
    if (pts.size === 2) {
      if (g) cancel();
      const [a, b] = [...pts.values()];
      pinch = { d: Math.max(1, dist(a, b)), s: s.v.s, w: wp({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }) };
      return;
    }
    if (e.button === 1 || space || s.tool === 'hand') {
      drag('pan', e, p);
      return;
    }
    if (s.tool === 'zoom') {
      drag('zoom', e, p);
      return;
    }
    if (s.tool === 'text') {
      kit.cmd('text-new', { p: s.scope ? point(inv(s.scene.all.get(s.scope).m), p) : p }).catch(ed.error);
      return;
    }
    let hit = s.scene.hit(p, tol(), ctx, s.tool === 'bucket'),
      i = s.scene.all.get(s.edit || s.drawing?.id);
    if (s.tool === 'bucket') {
      if (!hit) return;
      const o = hit.o,
        style =
          appearance(s.style)
            .fills.filter((f) => f.enabled !== false && f.paint !== 'none' && f.opacity > 0)
            .at(-1)?.paint || '#ee835c';
      if (o.type === 'network') {
        const local = point(inv(hit.m), p),
          f = geom(o).faces.find((z) => G.hasPoint(z.contours, local));
        if (!f) return ed.notice(t('Connect the edges to close this region.', '请连接边线，形成闭合区域。'));
        const current = (o.faces || []).find((v) => v.key === f.key),
          others = (o.faces || []).filter((v) => v.key !== f.key);
        if (typeof current?.appearance === 'boolean') {
          others.push({ key: f.key, appearance: !current.appearance });
        } else if (current?.fill && current.fill !== 'none') {
          if (o.style.fills?.some((x) => x.enabled !== false && x.paint !== 'none'))
            others.push({ key: f.key, appearance: false });
        } else if (o.style.fills?.some((x) => x.enabled !== false && x.paint !== 'none')) {
          others.push({ key: f.key, appearance: false });
        } else others.push({ key: f.key, fill: style });
        ed.commit(putObject(s.doc, { ...o, faces: others }), 'fill face');
      } else if (o.type !== 'group') {
        ed.commit(
          putObject(
            s.doc,
            paintTopFill(
              o,
              appearance(o.style).fills.some(
                (f) => f.enabled !== false && f.opacity > 0 && f.paint !== 'none',
              )
                ? 'none'
                : style,
            ),
          ),
          'fill',
        );
      }
      return;
    }
    if (s.tool === 'pen') {
      if (!kit.gate()) return;
      let network = i?.o.type === 'network' ? i : null;
      const candidate =
        network ||
        s.scene.index
          .query(box(p.x - tol(), p.y - tol(), p.x + tol(), p.y + tol()))
          .reverse()
          .find((i) => i.o.type === 'network' && closestNode(i, p));
      network = candidate || null;
      const anchor = network && closestNode(network, p),
        at = anchor?.kind === 'node' ? anchor : null,
        old = s.drawing;
      let o = network
        ? structuredClone(network.o)
        : make(
            'network',
            t('Pen network', '钢笔网格'),
            { nodes: [], edges: [], faces: [] },
            openStyle(s.style),
          );
      const pm = network?.m || (s.scope ? s.scene.all.get(s.scope).m : I),
        prev = old?.id === o.id ? o.nodes.find((n) => n.id === old.last) : null,
        cursor = point(inv(pm), p),
        lp = round(e.shiftKey && prev && !at ? clampAngle(prev, cursor) : cursor),
        id = at?.id || uid(),
        n = at ? o.nodes.find((x) => x.id === at.id) : { id, ...lp, mode: 'corner' };
      if (!at) o.nodes.push(n);
      let edge = null;
      if (old?.id === o.id && old.last !== id) {
        edge = { id: uid(), a: old.last, b: id, ...(old.out ? { c1: old.out } : {}) };
        if (!o.edges.some((e) => (e.a === edge.a && e.b === edge.b) || (e.a === edge.b && e.b === edge.a)))
          o.edges.push(edge);
        else edge = null;
      }
      if (old?.last === id && old.id === o.id) {
        kit.finish();
        return;
      }
      s.sel = new Set([o.id]);
      s.edit = o.id;
      s.node = { id };
      drag('pen', e, p, {
        o,
        pm,
        edge,
        nodeId: id,
        finish: !!(at && old),
        origin: structuredClone(n),
        was: old,
        newObject: !network,
      });
      s.drawing = { id: o.id, last: id };
      preview(network ? putObject(g.doc, o) : kit.add(g.doc, o));
      return;
    }
    if (!['select', 'hand', 'zoom'].includes(s.tool)) {
      if (!kit.gate()) return;
      drag('shape', e, p, { tool: s.tool, oid: uid(), pm: s.scope ? s.scene.all.get(s.scope).m : I });
      s.sel = new Set([g.oid]);
      return;
    }
    if (s.gradient && s.sel.size === 1) {
      const it = s.scene.selection(s.sel)[0];
      if (it)
        for (const h of gradientHandles(it.o, s.gradient)) {
          if (dist(point(it.m, h.p), p) < tol()) {
            drag('gradient', e, p, { it, k: h.key });
            return;
          }
        }
    }
    if (i && s.edit) {
      const h = closestNode(i, p);
      if (h) {
        s.node = { id: h.kind === 'node' ? h.id : h.node, ci: h.ci };
        drag(h.kind === 'node' ? 'node' : 'handle', e, p, { it: i, h });
        ed.panels.inspector();
        ed.renderer.request(false);
        return;
      }
      const near = nearest(i, p);
      if (near) {
        const mid = point(i.m, G.edgePoint(i.o, near.edgeId, 0.5));
        if (e.ctrlKey || e.metaKey) {
          drag('bend', e, p, { it: i, near });
          return;
        }
        if (dist(mid, p) <= tol()) {
          const o = structuredClone(i.o),
            id = G.splitEdge(o, near.edgeId, 0.5);
          s.node = { id };
          ed.commit(putObject(s.doc, o), 'split');
          return;
        }
      }
      s.edit = null;
      s.node = null;
    }
    const shapeHit = shapeHandle(p);
    if (shapeHit) {
      drag('parameter', e, p, { it: shapeHit.it, k: shapeHit.h.key });
      return;
    }
    const b = s.scene.bounds(s.sel);
    if (b) {
      const hs = handles(b),
        rot = { x: (b.x + b.X) / 2, y: b.y - 22 / s.v.s };
      if (dist(rot, p) <= tol()) {
        drag('rotate', e, p);
        return;
      }
      const n = hs.findIndex((h) => dist(h, p) <= tol());
      if (n !== -1) {
        drag('scale', e, p, { handle: n, native: true });
        return;
      }
    }
    if (hit) {
      const was = s.sel.has(hit.o.id);
      if (e.shiftKey && was) {
        s.sel.delete(hit.o.id);
        ed.refresh();
        return;
      }
      if (!was) {
        if (!e.shiftKey) s.sel.clear();
        s.sel.add(hit.o.id);
      }
      s.layer = hit.layer.id;
      s.propsOn = true;
      s.expanded.add(s.layer);
      if (e.altKey) {
        const original = s.doc,
          d = kit.duplicate({ x: 0, y: 0 }, false);
        ed.replace(d);
        drag('move', e, p, { alt: true, original });
      } else drag('move', e, p);
      ed.refresh();
    } else {
      const before = new Set(e.shiftKey ? s.sel : []);
      s.sel = before;
      drag('marquee', e, p, { before });
      ed.refresh();
    }
  }
  function perform(e) {
    const sc = local(e),
      p = wp(sc);
    s.hover = p;
    if (e.shiftKey && s.drawing && !g) {
      const i = s.scene.all.get(s.drawing.id),
        last = i?.o.nodes.find((n) => n.id === s.drawing.last);
      if (last) s.hover = point(i.m, clampAngle(last, point(inv(i.m), p)));
    }
    q('.kv-axis').textContent = `X ${Math.round(p.x)}   Y ${Math.round(p.y)}`;
    if (!g) {
      s.mid = null;
      s.guides = [];
      const param = s.tool === 'select' && shapeHandle(p);
      c.title = param ? t(param.h.en, param.h.zh) : '';
      const it = s.scene.all.get(s.edit);
      if (it && it.o.type === 'network') {
        const nr = nearest(it, p);
        if (nr) s.mid = point(it.m, G.edgePoint(it.o, nr.edgeId, 0.5));
      }
      if (e.altKey && s.sel.size) {
        const b = s.scene.bounds(s.sel),
          j = s.scene.hit(p, tol(), ctx);
        if (b && j && !s.sel.has(j.o.id)) {
          const a = j.bb;
          for (const [ax, en, oth] of [
            ['x', 'X', 'y'],
            ['y', 'Y', 'x'],
          ]) {
            const v = b[en] < a[ax] ? [b[en], a[ax]] : a[en] < b[ax] ? [a[en], b[ax]] : null;
            if (v)
              s.guides.push({
                a: { [ax]: v[0], [oth]: p[oth] },
                b: { [ax]: v[1], [oth]: p[oth] },
                label: String(Math.round(v[1] - v[0])),
              });
          }
        } else if (b) {
          const mid = center(b),
            line = (a, z) => ({ a, b: z, label: String(Math.round(dist(a, z))) });
          s.guides.push(
            line({ x: 0, y: mid.y }, { x: b.x, y: mid.y }),
            line({ x: b.X, y: mid.y }, { x: s.doc.width, y: mid.y }),
            line({ x: mid.x, y: 0 }, { x: mid.x, y: b.y }),
            line({ x: mid.x, y: b.Y }, { x: mid.x, y: s.doc.height }),
          );
        }
      }
      ed.renderer.request(false);
      return;
    }
    const moved = dist(sc, g.screen) > 2;
    if (moved) g.moved = true;
    if (!g.moved && g.kind !== 'marquee') return;
    const delta = minus(p, g.start);
    if (g.kind === 'pan') {
      s.v.x = g.v.x + sc.x - g.screen.x;
      s.v.y = g.v.y + sc.y - g.screen.y;
      ed.renderer.request();
      return;
    }
    if (['marquee', 'zoom'].includes(g.kind)) {
      s.marquee = box(g.start.x, g.start.y, p.x, p.y);
      if (g.kind === 'marquee')
        s.sel = new Set([...g.before, ...g.scene.index.query(s.marquee).map((i) => i.o.id)]);
      ed.renderer.request(false);
      return;
    }
    if (g.kind === 'shape') {
      const m = inv(g.pm),
        o = shape(g.tool, round(point(m, g.start)), round(point(m, p)), e.shiftKey, t, s.style, g.oid);
      preview(kit.add(g.doc, o));
      return;
    }
    if (g.kind === 'move') {
      const v = snapMove(g.bounds, delta, g, e.shiftKey);
      g.delta = v;
      preview(trans(g.doc, g.items, translate(v.x, v.y)));
      return;
    }
    if (g.kind === 'rotate' || g.kind === 'scale') {
      const b = g.bounds,
        middle = center(b);
      let m;
      if (g.kind === 'rotate') {
        let r = angle(middle, p) - angle(middle, g.start);
        if (e.shiftKey) r = (Math.round(r / (Math.PI / 4)) * Math.PI) / 4;
        m = around(middle, [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]);
      } else {
        const hs = handles(b),
          i = g.handle,
          a = e.altKey ? middle : hs[[2, 3, 0, 1, 6, 7, 4, 5][i]],
          start = hs[i];
        let x = i === 4 || i === 6 || start.x === a.x ? 1 : (p.x - a.x) / (start.x - a.x),
          y = i === 5 || i === 7 || start.y === a.y ? 1 : (p.y - a.y) / (start.y - a.y);
        if (e.shiftKey) {
          const scale = Math.max(Math.abs(x), Math.abs(y));
          x = Math.sign(x || 1) * scale;
          y = Math.sign(y || 1) * scale;
        }
        m = around(a, [Math.abs(x) < 0.001 ? 0.001 : x, 0, 0, Math.abs(y) < 0.001 ? 0.001 : y, 0, 0]);
      }
      g.transform = m;
      preview(trans(g.doc, g.items, m));
      return;
    }
    if (g.kind === 'pen') {
      const n = structuredClone(g.o),
        cursor = point(inv(g.pm), p),
        lp = e.shiftKey ? clampAngle(g.origin, cursor) : cursor,
        v = minus(lp, g.origin),
        edge = g.edge && n.edges.find((e) => e.id === g.edge.id);
      n.nodes.find((x) => x.id === g.nodeId).mode = e.altKey ? 'independent' : 'mirror';
      if (edge) {
        edge.c2 = e.altKey ? lp : minus(g.origin, v);
      }
      s.drawing = { id: n.id, last: g.nodeId, out: e.altKey ? null : lp };
      preview(g.newObject ? kit.add(g.doc, n) : putObject(g.doc, n));
      return;
    }
    const it = g.it,
      lp = point(inv(it.m), p);
    if (g.kind === 'parameter') {
      preview(
        putObject(
          g.doc,
          moveShapeHandle(it.o, g.k, lp, point(inv(it.m), g.start), sc.y - g.screen.y, e.shiftKey),
        ),
      );
      return;
    }
    if (g.kind === 'node') {
      const original = it.o.nodes.find((n) => n.id === g.h.id),
        dx = minus(lp, point(inv(it.m), g.start)),
        q = round(plus(original, dx));
      preview(putObject(g.doc, G.withMovedNode(it.o, original.id, q.x, q.y)));
      return;
    }
    const o = structuredClone(it.o);
    if (g.kind === 'handle') {
      const id = g.h.node,
        node = o.nodes.find((x) => x.id === id);
      G.setHandle(
        o,
        g.h.id,
        g.h.kind,
        e.shiftKey ? clampAngle(node, lp) : lp,
        e.altKey ? 'independent' : node.mode === 'corner' ? 'mirror' : node.mode,
      );
    } else if (g.kind === 'bend') G.bendEdge(o, g.near.edgeId, clamp(g.near.t, 0.02, 0.98), lp);
    else if (g.kind === 'gradient') {
      preview(putObject(g.doc, moveGradientHandle(it.o, g.k, lp)));
      return;
    }
    preview(putObject(g.doc, o));
  }
  function onMove(e) {
    const sc = local(e);
    if (pts.has(e.pointerId)) pts.set(e.pointerId, sc);
    if (pinch && pts.size >= 2) {
      const [a, b] = [...pts.values()],
        v = s.v;
      v.s = clamp((pinch.s * dist(a, b)) / pinch.d, 0.02, 256);
      v.x = (a.x + b.x) / 2 - pinch.w.x * v.s;
      v.y = (a.y + b.y) / 2 - pinch.w.y * v.s;
      q('.kv-percent').textContent = Math.round(v.s * 100) + '%';
      ed.renderer.request();
      return;
    }
    if (g && g.id !== e.pointerId) return;
    pending = e;
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (pending) {
          const p = pending;
          pending = null;
          perform(p);
        }
      });
  }
  function cancel() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    pending = null;
    if (g) {
      ed.replace(g.original || g.doc);
      if (g.kind === 'pen') s.drawing = g.was || null;
      g = null;
    }
    s.guides = [];
    s.marquee = null;
    ed.refresh();
  }
  function onUp(e) {
    pts.delete(e.pointerId);
    if (pinch) {
      if (pts.size === 0) pinch = null;
      return;
    }
    if (!g || g.id !== e.pointerId) return;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    pending = null;
    perform(e);
    const d = g;
    g = null;
    s.guides = [];
    s.marquee = null;
    if (d.kind === 'zoom') {
      if (d.moved) {
        const p = wp(local(e)),
          b = box(d.start.x, d.start.y, p.x, p.y),
          v = s.v;
        v.s = clamp(
          Math.min((v.w - 36) / Math.max(1, b.X - b.x), (v.h - 36) / Math.max(1, b.Y - b.y)),
          0.02,
          256,
        );
        v.x = v.w / 2 - center(b).x * v.s;
        v.y = v.h / 2 - center(b).y * v.s;
      } else kit.zoom(s.v.s * (e.altKey ? 0.5 : 2), local(e));
    } else if (d.kind === 'shape') {
      if (!d.moved) {
        const a = point(inv(d.pm), d.start),
          o = shape(
            d.tool,
            a,
            { x: a.x + 96, y: a.y + (d.tool === 'line' || d.tool === 'arrow' ? 0 : 72) },
            e.shiftKey,
            t,
            s.style,
            d.oid,
          );
        ed.replace(kit.add(d.doc, o));
      }
      s.tool = 'select';
      ed.commit(s.doc, 'draw ' + d.tool);
    } else if (d.kind === 'pen') {
      ed.commit(s.doc, 'pen');
      if (d.finish) kit.finish();
    } else if (d.kind === 'move' && d.delta) {
      s.lastStep = d.delta;
      ed.commit(s.doc, d.kind);
      kit.repeat(translate(d.delta.x, d.delta.y));
    } else if (!['pan', 'marquee'].includes(d.kind) && s.doc !== s.history.doc) {
      ed.commit(s.doc, d.kind);
      if (d.transform) kit.repeat(d.transform);
    }
    ed.refresh();
  }
  c.addEventListener('pointerdown', onDown);
  c.addEventListener('pointermove', onMove);
  c.addEventListener('pointerup', onUp);
  c.addEventListener('pointercancel', (e) => {
    pts.delete(e.pointerId);
    pinch = null;
    cancel();
  });
  c.addEventListener('dblclick', (e) => {
    if (s.tool === 'pen') {
      kit.finish();
      return;
    }
    if (s.tool === 'select' && s.sel.size === 1) kit.cmd('enter').catch(ed.error);
  });
  c.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const p = local(e),
        precise =
          e.deltaMode === 0 &&
          (Math.abs(e.deltaX) > 0 || !Number.isInteger(e.deltaY) || Math.abs(e.deltaY) < 48);
      if (e.ctrlKey || e.metaKey || !precise) {
        const k = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? s.v.h : 1;
        kit.zoom(s.v.s * Math.exp(-clamp(e.deltaY * k, -400, 400) * (e.ctrlKey ? 0.012 : 0.0025)), p);
      } else {
        s.v.x -= e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
        s.v.y -= e.shiftKey && !e.deltaX ? 0 : e.deltaY;
        ed.renderer.request();
      }
    },
    { passive: false },
  );
  c.addEventListener('contextmenu', (e) => e.preventDefault());
  return {
    cancel,
    space: (on) => {
      space = on;
      c.style.cursor = on ? 'grab' : '';
    },
    busy: () => !!g,
  };
}
