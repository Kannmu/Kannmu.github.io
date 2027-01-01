import * as G from './geometry.mjs';
import {
  uid,
  I,
  mul,
  inv,
  translate,
  around,
  center,
  clamp,
  cloneObject,
  layer,
  blank,
  mapDoc,
  changeList,
} from './model.mjs';
import { applyAppearance, appearance, swapAppearance } from './appearance.mjs';
import { make } from './art.mjs';
import { geom } from './render.mjs';
import { field, btn, esc } from './ui.mjs';
let codecs, loading;
function exchange() {
  return (loading ??= import('./exchange.mjs').then(
    (mod) => (codecs = mod),
    (error) => {
      loading = null;
      throw error;
    },
  ));
}
export const update = (doc, id, fn) => mapDoc(doc, (o) => (o.id === id ? fn(o) : o));
export function trans(doc, items, m) {
  const by = new Map(items.map((i) => [i.o.id, i]));
  return mapDoc(doc, (o) => {
    const i = by.get(o.id);
    return i ? { ...o, matrix: mul(inv(i.pm), mul(m, i.m)) } : o;
  });
}
export function toNetwork(o) {
  if (o.type === 'network') return o;
  const cs = G.shapeContours(o),
    nodes = [],
    edges = [];
  for (const c of cs) {
    const ns = c.nodes.map((n) => ({
      id: uid(),
      x: n.x,
      y: n.y,
      mode: n.in || n.out ? 'independent' : 'corner',
      radius: 0,
    }));
    nodes.push(...ns);
    for (let i = 0; i < (c.closed ? ns.length : ns.length - 1); i++) {
      const j = (i + 1) % ns.length;
      edges.push({
        id: uid(),
        a: ns[i].id,
        b: ns[j].id,
        ...(c.nodes[i].out ? { c1: c.nodes[i].out } : {}),
        ...(c.nodes[j].in ? { c2: c.nodes[j].in } : {}),
      });
    }
  }
  const n = {
    id: o.id,
    name: o.name,
    type: 'network',
    nodes,
    edges,
    faces: [],
    matrix: o.matrix || I,
    style: { ...o.style, fills: appearance(o.style).fills },
  };
  if (n.style.fills.length)
    n.faces = G.networkFaces(n).map((z) => ({ key: z.key, appearance: G.hasPoint(cs, z.interior) }));
  return n;
}
function selectedDoc(s) {
  const a = s.scene.selection(s.sel);
  if (!a.length) return s.doc;
  const b = a.reduce(
    (r, i) => ({
      x: Math.min(r.x, i.b.x),
      y: Math.min(r.y, i.b.y),
      X: Math.max(r.X, i.b.X),
      Y: Math.max(r.Y, i.b.Y),
    }),
    { x: Infinity, y: Infinity, X: -Infinity, Y: -Infinity },
  );
  return {
    ...s.doc,
    width: Math.max(0.001, b.X - b.x),
    height: Math.max(0.001, b.Y - b.y),
    layers: [
      {
        id: uid(),
        name: s.doc.name,
        visible: true,
        locked: false,
        objects: a
          .sort((x, y) => x.order - y.order)
          .map((i) => ({ ...i.o, matrix: mul(translate(-b.x, -b.y), i.m) })),
      },
    ],
  };
}
export function commandKit(ed) {
  const { s, q, t, env } = ed;
  const act = (d, label) => ed.commit(d, label),
    R = () => ed.refresh(),
    arr = () => s.scene.selection(s.sel),
    one = () => arr()[0],
    box = () => s.scene.bounds(s.sel),
    layerAt = () => s.doc.layers.find((l) => l.id === s.layer),
    allMap = (fn) => {
      const ids = new Set(arr().map((i) => i.o.id));
      return mapDoc(s.doc, (o) => (ids.has(o.id) ? fn(o) : o));
    };
  let fileHandle = null;
  const notice = (en, zh) => ed.notice(t(en, zh));
  function ask(title, body, ok = t('Apply', '应用'), safe = false) {
    const d = q('dialog');
    if (d.open) return Promise.resolve(null);
    d.innerHTML = `<form method="dialog"><h1>${esc(title)}</h1>${body}<div class="kv-dialog-actions"><button value="cancel" formnovalidate ${safe ? 'autofocus' : ''}>${t('Cancel', '取消')}</button><button value="ok">${esc(ok)}</button></div></form>`;
    const format = d.querySelector('[data-prop="format"]'),
      scale = d.querySelector('[data-prop="scale"]');
    if (format && scale) {
      const sync = () => (scale.closest('label').hidden = format.value !== 'png');
      format.onchange = sync;
      sync();
    }
    d.setAttribute('aria-label', title);
    d.returnValue = '';
    d.showModal();
    return new Promise((yes) =>
      d.addEventListener(
        'close',
        () => {
          const v = {};
          for (const e of d.querySelectorAll('[data-prop]')) v[e.dataset.prop] = e.value;
          yes(d.returnValue === 'ok' ? v : null);
        },
        { once: true },
      ),
    );
  }
  function pick(id, add = false) {
    const i = s.scene.all.get(id);
    if (!i || !i.visible || i.locked) return;
    const scope = i.parent === i.layer.id ? null : i.parent;
    if (s.scope !== scope) add = false;
    s.scope = scope;
    s.layer = i.layer.id;
    s.edit = null;
    s.node = null;
    s.drawing = null;
    s.gradient = false;
    s.tool = 'select';
    s.sel = add ? new Set(s.sel) : new Set();
    if (add && s.sel.has(id)) s.sel.delete(id);
    else s.sel.add(id);
    ed.rebuild();
    R();
  }
  function zoom(scale, anchor = { x: s.v.w / 2, y: s.v.h / 2 }) {
    const v = s.v,
      ns = clamp(scale, 0.02, 256),
      f = ns / v.s;
    v.x = anchor.x - (anchor.x - v.x) * f;
    v.y = anchor.y - (anchor.y - v.y) * f;
    v.s = ns;
    q('.kv-percent').textContent = Math.round(ns * 100) + '%';
    ed.renderer.request();
  }
  function fit(selection = false) {
    const b = selection
      ? box()
      : s.scene.roots.reduce(
          (r, i) => ({
            x: Math.min(r.x, i.b.x),
            y: Math.min(r.y, i.b.y),
            X: Math.max(r.X, i.b.X),
            Y: Math.max(r.Y, i.b.Y),
          }),
          { x: 0, y: 0, X: s.doc.width, Y: s.doc.height },
        );
    if (!b) return;
    const v = s.v,
      wide = v.w > 900,
      left = wide && s.layersOn ? 184 : 16,
      right = wide && s.sel.size && s.propsOn ? 220 : 16;
    v.s = clamp(
      Math.min((v.w - left - right - 40) / Math.max(1, b.X - b.x), (v.h - 108) / Math.max(1, b.Y - b.y)),
      0.02,
      256,
    );
    v.x = (v.w + left - right) / 2 - center(b).x * v.s;
    v.y = (v.h - 26) / 2 - center(b).y * v.s;
    q('.kv-percent').textContent = Math.round(v.s * 100) + '%';
    ed.renderer.request();
  }
  function tool(id) {
    if (s.drawing) finish();
    s.tool = id;
    s.gradient = false;
    if (id !== 'pen') {
      s.edit = null;
      s.node = null;
    }
    R();
  }
  function finish() {
    s.drawing = null;
    s.edit = null;
    s.node = null;
    s.mid = null;
    s.tool = 'select';
    ed.renderer.request(false);
    R();
  }
  function gate() {
    const l = layerAt(),
      g = s.scope && s.scene.all.get(s.scope);
    if (!l || l.locked || l.visible === false || (g && (g.locked || !g.visible))) {
      notice('Choose an unlocked, visible layer.', '请选择可见且未锁定的图层。');
      return false;
    }
    return true;
  }
  function add(doc, o) {
    const p = s.scope || s.layer;
    return changeList(doc, p, (os) => [...os, o]);
  }
  function repeat(m) {
    const first = arr()[0],
      ref = s.repeatBase;
    if (ref && first && ref.id === first.o.id) {
      s.lastMatrix = mul(first.m, inv(ref.matrix));
    } else {
      s.lastMatrix = m;
    }
    s.lastIds = new Set(s.sel);
  }
  function duplicate(delta = null, commit = true) {
    const items = arr(),
      ids = new Set(),
      by = new Map(),
      same = s.lastIds?.size === s.sel.size && [...s.sel].every((id) => s.lastIds.has(id)),
      m = delta ? translate(delta.x, delta.y) : same && s.lastMatrix ? s.lastMatrix : translate(16, 16);
    let base = null;
    for (const i of items) {
      const o = cloneObject(i.o);
      o.matrix = mul(inv(i.pm), mul(m, i.m));
      if (!base) base = { id: o.id, matrix: i.m };
      by.set(i.o.id, o);
      ids.add(o.id);
    }
    s.repeatBase = base;
    s.lastMatrix = m;
    s.lastIds = ids;
    let d = s.doc;
    for (const p of new Set(items.map((i) => i.parent)))
      d = changeList(d, p, (ls) => ls.flatMap((o) => (by.has(o.id) ? [o, by.get(o.id)] : [o])));
    s.sel = ids;
    s.edit = null;
    s.node = null;
    if (commit) act(d, 'duplicate');
    return d;
  }
  async function cmd(raw, e = {}) {
    const colon = raw.indexOf(':'),
      k = colon < 0 ? raw : raw.slice(0, colon),
      id = colon < 0 ? '' : raw.slice(colon + 1);
    if (k !== 'menu') q('.kv-menu').hidden = true;
    if (k === 'appearance-gradient') {
      const which = id;
      s.gradient = s.gradient === which ? false : which;
      ed.panels.inspector();
      ed.renderer.request(false);
      return;
    }
    if (k.startsWith('appearance-')) {
      const d = allMap((o) => applyAppearance(o, raw, undefined, geom(o).b) || o);
      act(d, k);
      return;
    }
    if (k === 'tool') return tool(id);
    if (k === 'menu') {
      q('.kv-menu').hidden = !q('.kv-menu').hidden;
      return;
    }
    if (k === 'pick') return pick(id, e.shiftKey);
    if (k === 'expand') {
      if (s.expanded.has(id)) s.expanded.delete(id);
      else s.expanded.add(id);
      ed.panels.tree();
      return;
    }
    if (k === 'layer') {
      s.layer = id;
      s.scope = null;
      s.sel.clear();
      s.edit = null;
      s.drawing = null;
      s.expanded.add(id);
      ed.rebuild();
      R();
      return;
    }
    if (k === 'layers' || k === 'props') {
      const p = k === 'props' ? 'propsOn' : 'layersOn';
      s[p] = !s[p];
      R();
      return;
    }
    if (k === 'more-rows') {
      ed.panels.more();
      return;
    }
    if (k === 'vis' || k === 'lock') {
      const key = k === 'vis' ? 'visible' : 'locked',
        toggle = (o) => ({ ...o, [key]: key === 'visible' ? o.visible === false : !o.locked });
      const l = s.doc.layers.find((l) => l.id === id);
      if (!l && s.scene.all.get(id)?.layer.locked) return;
      act(
        l
          ? { ...s.doc, layers: s.doc.layers.map((x) => (x === l ? toggle(x) : x)) }
          : update(s.doc, id, toggle),
        k,
      );
      return;
    }
    if (['fit', 'fit-selection'].includes(k)) return fit(k === 'fit-selection');
    if (['zoom100', 'zoomin', 'zoomout'].includes(k))
      return zoom(k === 'zoom100' ? 1 : s.v.s * (k === 'zoomin' ? 1.25 : 0.8));
    if (k === 'hide') {
      s.quiet = !s.quiet;
      R();
      return;
    }
    if (k === 'full') {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await q('.kv').requestFullscreen();
      } catch {
        s.full = !s.full;
        q('.kv').classList.toggle('kv-expanded', s.full);
      }
      return;
    }
    if (k === 'grid' || k === 'align') {
      const key = k === 'grid' ? 'snap' : 'align';
      s[key] = !s[key];
      env.storage?.set(key, s[key]);
      R();
      return;
    }
    if (k === 'undo' || k === 'redo') {
      if (s.history[k]()) {
        s.drawing = null;
        s.edit = null;
        s.node = null;
        s.scope = null;
        ed.replace(s.history.doc);
        ed.schedule();
        R();
      }
      return;
    }
    if (k === 'sample') {
      const { sample } = await import('./art.mjs');
      const doc = sample(t);
      s.scope = null;
      s.edit = null;
      s.sel.clear();
      s.drawing = null;
      s.tool = 'select';
      fileHandle = null;
      act(doc, 'sample');
      fit();
      return;
    }
    if (k === 'new' || k === 'document') {
      const isnew = k === 'new',
        v = await ask(
          t(isnew ? 'New document' : 'Document settings', isnew ? '新建文档' : '文档设置'),
          field('name', t('Name', '名称'), isnew ? t('Untitled', '未命名') : s.doc.name, { type: 'text' }) +
            field('width', t('Width (px)', '宽度 (px)'), isnew ? 800 : s.doc.width, { min: 1, max: 16384 }) +
            field('height', t('Height (px)', '高度 (px)'), isnew ? 560 : s.doc.height, {
              min: 1,
              max: 16384,
            }),
        );
      if (v) {
        const d = isnew ? blank(v.name || t('Untitled', '未命名'), t('Layer 1', '图层 1')) : { ...s.doc };
        d.name = v.name.trim() || t('Untitled', '未命名');
        d.width = clamp(+v.width || 800, 1, 16384);
        d.height = clamp(+v.height || 560, 1, 16384);
        if (isnew) {
          s.scope = null;
          s.edit = null;
          s.sel.clear();
          fileHandle = null;
        }
        act(d, k);
        fit();
      }
      return;
    }
    if (k === 'open') {
      q('[data-file]').click();
      return;
    }
    if (k === 'save') {
      const doc = s.doc;
      const name = doc.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').slice(0, 160) + '.kvec.svg';
      // Open the picker in the original click/keyboard handler, before awaiting the cold import.
      let handle = fileHandle;
      if (!handle && typeof globalThis.showSaveFilePicker === 'function') {
        try {
          handle = await globalThis.showSaveFilePicker({
            suggestedName: name,
            types: [{ description: 'SVG', accept: { 'image/svg+xml': ['.svg'] } }],
          });
        } catch (error) {
          if (error.name !== 'SecurityError') throw error;
        }
      }
      const { exportProject, saveFile } = await exchange();
      const blob = new Blob([exportProject(doc)], { type: 'image/svg+xml' });
      fileHandle = await saveFile(blob, name, { handle, picker: false, downloadFile: env.downloadFile });
      return;
    }
    if (k === 'export') {
      const v = await ask(
        t('Export artwork', '导出作品'),
        field('area', t('Area', '区域'), s.sel.size ? 'selection' : 'page', {
          choices: [
            ['page', t('Artboard', '整张画板')],
            ...(s.sel.size ? [['selection', t('Selection', '所选对象')]] : []),
          ],
        }) +
          field('format', t('Format', '格式'), 'svg', {
            choices: [
              ['svg', 'SVG'],
              ['png', 'PNG'],
              ['pdf', 'PDF'],
              ['project', 'Kannmu Vector (.kvec.svg)'],
            ],
          }) +
          field('scale', t('PNG scale', 'PNG 倍率'), '1', { choices: [1, 2, 3, 4].map((v) => [v, `${v}×`]) }),
        t('Export', '导出'),
      );
      if (!v) return;
      const { exportSVG, exportProject, exportPNG, exportPDF } = await exchange();
      const fmt = v.format,
        doc = v.area === 'selection' ? selectedDoc(s) : s.doc,
        ext = fmt === 'project' ? 'kvec.svg' : fmt,
        blob =
          fmt === 'png'
            ? await exportPNG(doc, +v.scale)
            : fmt === 'pdf'
              ? exportPDF(doc)
              : new Blob([fmt === 'project' ? exportProject(doc) : exportSVG(doc)], {
                  type: 'image/svg+xml',
                });
      env.downloadFile(blob, s.doc.name + '.' + ext);
      return;
    }
    if (k === 'copy-svg') {
      const doc = selectedDoc(s),
        { exportSVG } = await exchange();
      const data = exportSVG(doc);
      try {
        await env.copyText(data);
        notice('SVG copied.', '已复制 SVG。');
      } catch {
        await ask(
          t('Copy SVG', '复制 SVG'),
          `<textarea readonly aria-label="SVG">${esc(data)}</textarea>`,
          t('Done', '完成'),
        );
      }
      return;
    }
    if (k === 'guide') {
      await ask(
        t('Quick guide', '快速入门'),
        `<ol>${[
          t('Choose a shape tool and drag on the canvas. Hold Shift to keep the proportions.', '选一个形状工具，在画布上拖出形状。拖动时按住 Shift 可以保持比例。'),
          t('Select a shape and drag it to move it. Drag its handles to resize or rotate it. Double-click a shape to edit its points or double-click a group to work inside it.', '选中形状后拖动就能移动它。用手柄调整大小或转动。双击形状可以编辑锚点，双击组可以编辑组内的对象。'),
          t('With the Pen, click to connect points. Drag to make matching handles on both sides of a point, or hold Alt while dragging to break that symmetry. Connect back to an existing point to close the outline, then use the Paint bucket to fill it.', '用钢笔单击可连接锚点。拖动可在锚点两侧拉出对称的手柄，按住 Alt 拖动可以解除对称。连回已有锚点形成闭合区域后，用填色桶填色。'),
          t('Use the mouse wheel to zoom or two fingers on a trackpad to pan. You can also hold Space and drag to pan.', '用鼠标滚轮缩放，用触控板双指平移。也可以按住空格拖动画布。'),
          t('Use Export to make an image file. Use Save project to keep a copy with shapes you can edit later.', '用「导出」生成图片文件。用「保存工程」留一份副本，以后还可以编辑里面的形状。'),
        ].map((a) => `<li>${a}</li>`).join('')}</ol>`,
        t('Done', '完成'),
      );
      return;
    }
    if (k === 'add-layer') {
      const l = layer(t('Layer ', '图层 ') + (s.doc.layers.length + 1));
      s.layer = l.id;
      s.scope = null;
      s.sel.clear();
      s.edit = null;
      s.drawing = null;
      act({ ...s.doc, layers: [...s.doc.layers, l] }, k);
      return;
    }
    if (k.startsWith('layer-')) {
      const l = layerAt(),
        ls = [...s.doc.layers],
        i = ls.indexOf(l);
      if (!l) return;
      if (k === 'layer-name') {
        const v = await ask(
          t('Rename layer', '重命名图层'),
          field('name', t('Name', '名称'), l.name, { type: 'text' }),
        );
        if (!v?.name.trim()) return;
        ls[i] = { ...l, name: v.name.trim() };
      } else if (k === 'layer-delete') {
        if (l.locked || ls.length === 1)
          return notice(
            'Keep at least one unlocked drawing layer.',
            '请保留至少一个图层，并解锁要删除的图层。',
          );
        ls.splice(i, 1);
        s.layer = ls.at(-1).id;
      } else {
        const j = clamp(i + (k === 'layer-up' ? 1 : -1), 0, ls.length - 1);
        if (j === i) return;
        [ls[i], ls[j]] = [ls[j], ls[i]];
      }
      act({ ...s.doc, layers: ls }, k);
      return;
    }
    if (k === 'all') {
      s.sel = new Set(s.scene.items.map((i) => i.o.id));
      R();
      return;
    }
    if (k === 'escape') {
      if (s.drawing || s.edit) {
        finish();
        return;
      }
      if (s.scope) {
        const group = s.scene.all.get(s.scope);
        if (group) pick(group.o.id);
        else s.scope = null;
      } else s.sel.clear();
      R();
      return;
    }
    if (k === 'finish') return finish();
    if (k === 'text-new') {
      if (!gate()) return;
      const p = e.p || { x: 40, y: 80 },
        v = await ask(
          t('Add text', '添加文字'),
          `<textarea autofocus data-prop="text" aria-label="${t('Text', '文字')}"></textarea>`,
        );
      if (v?.text) {
        const o = make(
          'text',
          v.text.slice(0, 32),
          { x: p.x, y: p.y, text: v.text, fontSize: 36, fontFamily: 'sans-serif' },
          {
            ...s.style,
            fill: typeof s.style.fill === 'string' && s.style.fill !== 'none' ? s.style.fill : '#342d48',
          },
        );
        s.sel = new Set([o.id]);
        s.tool = 'select';
        act(add(s.doc, o), k);
      }
      return;
    }
    const a = arr(),
      i = one(),
      o = i?.o;
    if (!o) return;
    if (k === 'enter') {
      if (s.drawing) return finish();
      if (o.children) {
        s.scope = o.id;
        s.layer = i.layer.id;
        s.expanded.add(o.id);
        s.expanded.add(i.layer.id);
        s.edit = null;
        s.sel.clear();
        ed.rebuild();
        R();
      } else if (o.type === 'text') return cmd('edit-text');
      else {
        const net = toNetwork(o);
        s.edit = o.id;
        s.node = null;
        s.tool = 'select';
        if (net !== o)
          act(
            update(s.doc, o.id, () => net),
            'edit nodes',
          );
        else R();
      }
      return;
    }
    if (k === 'edit-text') {
      const v = await ask(
        t('Edit text', '编辑文字'),
        `<textarea autofocus data-prop="text" aria-label="${t('Text', '文字')}">${esc(o.text)}</textarea>`,
      );
      if (v?.text)
        act(
          update(s.doc, o.id, (x) => ({ ...x, text: v.text, name: v.text.slice(0, 32) })),
          k,
        );
      return;
    }
    if (k === 'delete' && s.edit && s.node) return cmd('node-delete');
    if (k === 'delete') {
      s.sel.clear();
      const ids = new Set(a.map((i) => i.o.id));
      s.edit = null;
      act(
        mapDoc(s.doc, (o) => (ids.has(o.id) ? null : o)),
        k,
      );
      return;
    }
    if (k === 'node-delete' && s.node && o.type === 'network') {
      const id = s.node.id,
        n = structuredClone(o);
      n.nodes = n.nodes.filter((a) => a.id !== id);
      n.edges = n.edges.filter((e) => e.a !== id && e.b !== id);
      s.node = null;
      act(
        update(s.doc, o.id, () => n),
        k,
      );
      return;
    }
    if (k === 'duplicate') return duplicate();
    if (k === 'swap') {
      act(allMap(swapAppearance), k);
      return;
    }
    if (k === 'front' || k === 'back') {
      let d = s.doc;
      for (const pid of new Set(a.map((i) => i.parent)))
        d = changeList(d, pid, (ls) => {
          const m = [...ls],
            f = k === 'front' ? 1 : -1;
          for (let j = f === 1 ? m.length - 2 : 1; j >= 0 && j < m.length; j -= f) {
            const h = j + f;
            if (h >= 0 && h < m.length && s.sel.has(m[j].id) && !s.sel.has(m[h].id))
              [m[j], m[h]] = [m[h], m[j]];
          }
          return m;
        });
      act(d, k);
      return;
    }
    if (['group', 'union', 'subtract', 'intersect', 'exclude'].includes(k)) {
      if (a.length < 2) return notice('Select at least two objects.', '请至少选择两个对象。');
      if (k !== 'group' && a.some((i) => i.o.type === 'text'))
        return notice('Use Outline text before combining text with other shapes.', '要把文字和其他形状一起做布尔运算，请先用「文字转曲」。');
      const ordered = a.sort((a, b) => a.order - b.order),
        top = ordered.at(-1),
        children = ordered.map((i) => ({ ...i.o, matrix: mul(inv(top.pm), i.m) })),
        g = make(
          k === 'group' ? 'group' : 'boolean',
          t(k === 'group' ? 'Group' : 'Boolean', k === 'group' ? '组合' : '布尔形状'),
          { children, ...(k === 'group' ? {} : { op: k }) },
          k === 'group' ? { opacity: 1 } : children[0].style,
        );
      if (k !== 'group') G.shapeContours(g);
      const ids = new Set(children.map((c) => c.id)),
        d = mapDoc(s.doc, (o) => (o.id === top.o.id ? g : ids.has(o.id) ? null : o));
      s.sel = new Set([g.id]);
      s.layer = top.layer.id;
      s.expanded.add(g.id);
      act(d, k);
      return;
    }
    if (k === 'ungroup' && o.children) {
      const next = o.children.map((c) => ({ ...c, matrix: mul(o.matrix || I, c.matrix || I) }));
      s.sel = new Set(next.map((c) => c.id));
      act(
        changeList(s.doc, i.parent, (ls) => ls.flatMap((x) => (x.id === o.id ? next : [x]))),
        k,
      );
      return;
    }
    if (k === 'outline' || (k === 'flatten' && o.type === 'text')) {
      if (!a.every((i) => i.o.type === 'text'))
        return notice('Select only text objects.', '请只选择文字对象。');
      const val = await ask(
        t('Outline with matching font', '使用匹配字体转曲'),
        `<label>${t('Matching static TrueType (.ttf)', '与文字匹配的静态 TrueType 字体 (.ttf)')}<input type="file" required accept=".ttf" data-font></label>`,
      );
      const f = q('[data-font]')?.files?.[0];
      if (!val || !f) return;
      try {
        const { outlineText } = await import('./outline.mjs');
        let d = s.doc;
        for (const i of a) {
          const n = await outlineText(i.o, f);
          d = update(d, i.o.id, () => n);
        }
        act(d, 'outline');
      } catch (e) {
        ed.notice(t('Could not outline with this font: ', '该字体无法转曲：') + e.message);
      }
      return;
    }
    if (k === 'flatten') {
      const { flatten } = await import('./flatten.mjs');
      const top = a
        .slice()
        .sort((x, y) => x.order - y.order)
        .at(-1);
      const next = flatten(a, top, t);
      const ids = new Set(a.map((i) => i.o.id));
      let d = mapDoc(s.doc, (o) => (o.id === top.o.id ? next : ids.has(o.id) ? null : o));
      s.sel = new Set([next.id]);
      s.edit = null;
      s.node = null;
      act(d, k);
      return;
    }
    if (k === 'gradient') {
      s.gradient = !s.gradient;
      ed.renderer.request(false);
    }
  }
  async function pasteSVG(source) {
    const { importSVG } = await exchange();
    if (!gate()) return;
    const { document: d, warnings } = importSVG(source),
      local = s.scope ? inv(s.scene.all.get(s.scope).m) : I,
      tip = s.hover || { x: (s.v.w / 2 - s.v.x) / s.v.s, y: (s.v.h / 2 - s.v.y) / s.v.s },
      m = mul(local, translate(tip.x - d.width / 2, tip.y - d.height / 2));
    const os = d.layers.flatMap((l) =>
      l.visible === false
        ? []
        : l.objects
            .filter((o) => o.visible !== false)
            .map((o) => {
              const n = cloneObject(o);
              n.matrix = mul(m, n.matrix || I);
              return n;
            }),
    );
    if (!os.length) return notice('No visible artwork to paste.', '没有可粘贴的可见图形。');
    s.sel = new Set(os.map((o) => o.id));
    s.tool = 'select';
    s.edit = null;
    s.drawing = null;
    s.node = null;
    act(
      changeList(s.doc, s.scope || s.layer, (ls) => [...ls, ...os]),
      'paste SVG',
    );
    if (warnings.length) ed.notice(t('Pasted with notes: ', '粘贴提示：') + warnings.join('; '));
  }
  function copySelection() {
    const doc = selectedDoc(s);
    return codecs ? codecs.exportProject(doc) : exchange().then((mod) => mod.exportProject(doc));
  }
  async function openFile(file) {
    if (!file) return;
    if (file.size > 32 * 1024 * 1024) throw Error(t('File exceeds 32 MB.', '文件超过 32 MB。'));
    const [{ importSVG }, source] = await Promise.all([exchange(), file.text()]);
    const { document: d, warnings } = importSVG(source);
    s.sel.clear();
    s.scope = null;
    s.edit = null;
    s.drawing = null;
    s.tool = 'select';
    fileHandle = null;
    act(d, 'open');
    fit();
    if (warnings.length) ed.notice(t('Imported with notes: ', '导入提示：') + warnings.join('; '));
  }
  function prop(k, v) {
    const a = arr(),
      i = one();
    if (!i) return;
    const o = i.o,
      b = box(),
      num = +v,
      style = (fn) => allMap((o) => ({ ...o, style: fn({ ...o.style }, o) }));
    let d = s.doc;
    if (k.startsWith('appearance:')) {
      d = allMap((o) => applyAppearance(o, k, v, geom(o).b) || o);
      act(d, k);
      const st = s.scene.all.get(o.id)?.o.style;
      if (st) s.style = { ...st };
      return;
    }
    if (['x', 'y', 'w', 'h', 'turn'].includes(k)) {
      if (!Number.isFinite(num)) return;
      let m;
      if (k === 'x' || k === 'y') m = translate(k === 'x' ? num - b.x : 0, k === 'y' ? num - b.y : 0);
      else if (k === 'turn') {
        const h = (num * Math.PI) / 180;
        m = around(center(b), [Math.cos(h), Math.sin(h), -Math.sin(h), Math.cos(h), 0, 0]);
      } else
        m = around({ x: b.x, y: b.y }, [
          k === 'w' ? Math.max(0.0001, num) / Math.max(0.0001, b.X - b.x) : 1,
          0,
          0,
          k === 'h' ? Math.max(0.0001, num) / Math.max(0.0001, b.Y - b.y) : 1,
          0,
          0,
        ]);
      d = trans(d, a, m);
    } else if (k === 'target-layer') {
      const l = s.doc.layers.find((l) => l.id === v && !l.locked && l.visible !== false);
      if (!l || l.id === i.layer.id) return;
      d = update(d, o.id, () => null);
      s.scope = null;
      s.layer = l.id;
      d = changeList(d, l.id, (ls) => [...ls, { ...o, matrix: i.m }]);
    } else if (['nodeMode', 'nodeX', 'nodeY', 'radius'].includes(k)) {
      if (!s.node || o.type !== 'network') return;
      const net = structuredClone(o),
        id = s.node.id,
        n = net.nodes.find((n) => n.id === id);
      if (!n) return;
      if (k === 'nodeMode') G.setNodeMode(net, id, v);
      else if (k === 'nodeX' || k === 'nodeY')
        G.moveNode(net, id, k === 'nodeX' ? num : n.x, k === 'nodeY' ? num : n.y);
      else n.radius = Math.max(0, num);
      d = update(d, o.id, () => net);
    } else if (k === 'fillMode') {
      s.gradient = v === 'linear';
      d = style((st, o) => {
        const b = geom(o).b,
          c = typeof st.fill === 'string' && st.fill !== 'none' ? st.fill : '#f68d69';
        st.fill =
          v === 'solid'
            ? c
            : v === 'none'
              ? 'none'
              : {
                  type: 'linear',
                  x1: b.x,
                  y1: b.y,
                  x2: b.X || b.x + 1,
                  y2: b.Y,
                  stops: [
                    { offset: 0, color: c },
                    { offset: 1, color: '#665ac7' },
                  ],
                };
        return st;
      });
    } else if (
      ['fill', 'gradientEnd', 'stroke', 'strokeWidth', 'opacity', 'dash', 'lineCap', 'lineJoin'].includes(k)
    ) {
      d = style((st) => {
        if ((k === 'fill' || k === 'gradientEnd') && st.fill?.type === 'linear') {
          st.fill = structuredClone(st.fill);
          st.fill.stops[k === 'fill' ? 0 : st.fill.stops.length - 1].color = v;
        } else if (k === 'opacity') st.opacity = clamp(num / 100, 0, 1);
        else if (k === 'strokeWidth') st[k] = clamp(num, 0, 2048);
        else if (k === 'dash')
          st.dash = v
            .trim()
            .split(/[ ,]+/)
            .filter(Boolean)
            .map(Number)
            .filter((x) => Number.isFinite(x) && x >= 0)
            .slice(0, 32);
        else {
          st[k] = v;
          if (k === 'stroke' && !st.strokeWidth) st.strokeWidth = 1;
        }
        return st;
      });
    } else if (/^r[0-3]$/.test(k)) {
      d = allMap((o) => {
        const radii = [...(o.radii || [0, 0, 0, 0])];
        radii[+k[1]] = Math.max(0, num);
        return { ...o, radii };
      });
    } else if (k === 'arcMode')
      d = allMap((o) => {
        const n = { ...o, arcMode: v };
        if (v === 'ring' && !n.innerRadius) n.innerRadius = 0.5;
        if (v === 'arc') {
          const a = appearance(o.style);
          n.style = {
            ...o.style,
            fill: 'none',
            fills: [],
            strokes: a.strokes.length
              ? a.strokes
              : [
                  {
                    paint: a.fills.at(-1)?.paint || '#342d48',
                    enabled: true,
                    opacity: 1,
                    width: 2,
                    lineCap: 'round',
                    lineJoin: 'round',
                    align: 'center',
                    dash: [],
                  },
                ],
          };
        }
        return n;
      });
    else if (['name', 'fontFamily', 'op'].includes(k)) d = allMap((o) => ({ ...o, [k]: v }));
    else if (
      ['innerRadius', 'sides', 'points', 'startAngle', 'endAngle', 'fontWeight', 'fontSize'].includes(k)
    )
      d = allMap((o) => ({
        ...o,
        [k]:
          k === 'innerRadius'
            ? clamp(num / 100, 0, 0.99)
            : k === 'points' || k === 'sides'
              ? clamp(Math.round(num), 3, 128)
              : num,
      }));
    if (d !== s.doc) {
      const oldMatrix = i.m;
      act(d, k);
      if (['x', 'y', 'w', 'h', 'turn'].includes(k)) {
        const fresh = s.scene.all.get(o.id);
        if (fresh) repeat(mul(fresh.m, inv(oldMatrix)));
      }
      const st = s.scene.all.get(o.id)?.o.style;
      if (st) s.style = { ...st };
    }
  }
  return {
    cmd,
    pick,
    zoom,
    fit,
    tool,
    gate,
    add,
    repeat,
    duplicate,
    finish,
    ask,
    openFile,
    pasteSVG,
    copySelection,
    prop,
  };
}
