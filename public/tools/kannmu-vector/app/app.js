import { blank, defaultStyle, drafts, History, translate } from './assets/model.mjs';
import { Scene, Renderer } from './assets/render.mjs';
import { scaffold } from './assets/ui.mjs';
import { panels } from './assets/panels.mjs';
import { commandKit, trans } from './assets/commands.mjs';
import { bindGestures } from './assets/gestures.mjs';
import { contoursData } from './assets/geometry.mjs';
import { parsePath } from './assets/exchange.mjs';
import { registerWebMCP, schema } from '../../shared/webmcp.mjs';
registerWebMCP({
  name: 'kannmu_vector_normalize_svg_path',
  description: 'Parse SVG path data and return Kannmu Vector’s normalized contour path, node count and closed contour count. Only accepts the path d string; does not open or modify the canvas.',
  inputSchema: schema({ path: { type: 'string', minLength: 1, maxLength: 4096, pattern: '\\S' } }),
  outputSchema: schema({ path: { type: 'string', maxLength: 16000 }, contours: { type: 'integer' }, closedContours: { type: 'integer' }, nodes: { type: 'integer' } }),
  execute({ path }) {
    const contours = parsePath(path);
    return { path: contoursData(contours), contours: contours.length, closedContours: contours.filter(c => c.closed).length,
      nodes: contours.reduce((count, c) => count + c.nodes.length, 0) };
  },
});
export async function mount(env) {
  const { root, lang } = env,
    t = (en, zh) => (lang === 'zh-CN' ? zh : en),
    q = (s) => root.querySelector(s),
    store = drafts();
  scaffold(root, t);
  const s = {
    doc: blank(t('Untitled', '未命名'), t('Layer 1', '图层 1')),
    v: { x: 0, y: 0, s: 1, w: 1, h: 1, d: 1 },
    sel: new Set(),
    scope: null,
    edit: null,
    node: null,
    tool: 'select',
    guides: [],
    expanded: new Set(),
    layersOn: window.innerWidth > 720,
    propsOn: true,
    snap: env.storage?.get('snap', false) ?? false,
    align: env.storage?.get('align', true) ?? true,
    style: defaultStyle(),
  };
  let timer = 0,
    revision = 0,
    saved = 0,
    sceneDoc = null,
    sceneScope = null,
    restoreError = null,
    loadError = null;
  try {
    const d = await store.read();
    if (d?.version === 1 && d.layers?.length) s.doc = d;
  } catch (e) {
    restoreError = e;
  }
  s.history = new History(s.doc);
  s.layer = s.doc.layers.at(-1).id;
  const ed = { s, t, q, env };
  const renderer = (ed.renderer = new Renderer(q('.kv-base'), q('.kv-overlay'), s));
  let toastTimer = 0;
  function notify(message) {
    env.report?.(message);
    const toast = q('.kv-toast');
    toast.textContent = message;
    toast.hidden = !message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast.hidden = true), 5200);
  }
  function error(e) {
    if (e?.name === 'AbortError') return;
    notify(t('Could not complete the action: ', '未能完成操作：') + (e?.message || String(e)));
  }
  ed.error = error;
  ed.notice = notify;
  function rebuild() {
    s.scene = new Scene(s.doc, s.scope);
    sceneDoc = s.doc;
    sceneScope = s.scope;
  }
  function replace(d) {
    s.doc = d;
    if (!s.doc.layers.some((x) => x.id === s.layer)) s.layer = s.doc.layers.at(-1).id;
    rebuild();
    if (s.scope && !s.scene.all.has(s.scope)) {
      s.scope = null;
      rebuild();
    }
    for (const id of s.sel) {
      const i = s.scene.all.get(id);
      if (!i || !i.visible || i.locked) s.sel.delete(id);
    }
    if (s.edit && !s.sel.has(s.edit)) {
      s.edit = null;
      s.node = null;
      s.drawing = null;
    }
    renderer.request();
  }
  let pendingWrite = null,
    queuedRevision = 0;
  function save() {
    clearTimeout(timer);
    if (queuedRevision === revision) return pendingWrite || Promise.resolve();
    const generation = revision,
      d = s.history.doc;
    queuedRevision = generation;
    pendingWrite = store.save(d).then(
      () => {
        saved = Math.max(generation, saved);
        if (revision === generation) {
          q('.kv-save').textContent = t('Saved locally', '已存本机');
          q('.kv-save').title = t('This draft reopens in this browser.', '本机浏览器将自动恢复此画稿。');
        }
      },
      (e) => {
        if (queuedRevision === generation) queuedRevision = -1;
        q('.kv-save').textContent = t('Not saved', '未保存');
        notify(t('The browser could not save this draft. Use Save project to keep a copy.', '浏览器没能保存画稿。请用「保存工程」留一份副本。'));
      },
    );
    return pendingWrite;
  }
  function schedule() {
    revision++;
    clearTimeout(timer);
    q('.kv-save').textContent = t('Saving…', '正在保存…');
    if (s.scene.all.size < 300) void save();
    else timer = setTimeout(save, 140);
  }
  function refresh() {
    if (sceneDoc !== s.doc || sceneScope !== s.scope) rebuild();
    ed.panels.refresh();
    renderer.request();
  }
  function commit(d, label) {
    if (!s.history.commit(d, label)) return;
    replace(d);
    schedule();
    refresh();
  }
  function preview(d, g) {
    s.doc = d;
    // Preserve the static spatial index during a drag. Rebuild only changed root subtrees.
    const byLayer = [],
      omit = new Set();
    let patchSize = 0;
    for (let j = 0; j < d.layers.length; j++) {
      const l = d.layers[j],
        base = g.doc.layers[j];
      if (l === base) continue;
      g.baseObjects ??= new Map();
      let old = g.baseObjects.get(base);
      if (!old) {
        old = new Map(base.objects.map((o) => [o.id, o]));
        g.baseObjects.set(base, old);
      }
      const changed = l.objects.filter((o) => old.get(o.id) !== o);
      for (const o of changed) {
        omit.add(o.id);
        patchSize++;
      }
      byLayer.push({ ...l, objects: changed });
    }
    if (g.scene?.roots && patchSize < 128) {
      const changes = new Scene({ ...d, layers: byLayer }, s.scope),
        base = g.scene,
        patch = Object.create(base);
      for (const i of changes.all.values()) {
        const old = base.all.get(i.o.id);
        i.order = old?.order ?? base.all.size + i.order;
      }
      patch.all = {
        get: (id) => changes.all.get(id) || base.all.get(id),
        has: (id) => changes.all.has(id) || base.all.has(id),
        size: base.all.size + changes.roots.filter((i) => !base.all.has(i.o.id)).length,
      };
      patch.renderIndex = {
        query: (b) =>
          base.renderIndex
            .query(b)
            .filter((i) => !omit.has(i.o.id))
            .concat(changes.renderIndex.query(b))
            .sort((a, b) => a.order - b.order),
      };
      s.scene = patch;
    } else rebuild();
    sceneDoc = d;
    sceneScope = s.scope;
    renderer.request();
  }
  Object.assign(ed, { rebuild, replace, refresh, commit, preview, schedule });
  try {
    rebuild();
  } catch (e) {
    loadError = e;
    s.doc = blank(t('Untitled', '未命名'), t('Layer 1', '图层 1'));
    s.history = new History(s.doc);
    s.layer = s.doc.layers[0].id;
    rebuild();
  }
  ed.panels = panels(ed);
  const kit = (ed.kit = commandKit(ed)),
    gest = bindGestures(ed);
  root.addEventListener('click', (e) => {
    const target = e.target.closest('[data-cmd]');
    if (!target || target.disabled) return;
    kit.cmd(target.dataset.cmd, e).catch(error);
  });
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.kv-menuwrap')) q('.kv-menu').hidden = true;
  });
  root.addEventListener('change', (e) => {
    try {
      if (e.target.matches('[data-file]')) {
        const f = e.target.files[0];
        e.target.value = '';
        kit.openFile(f).catch(error);
      } else if (e.target.matches('.kv-fields [data-prop]') && e.target.checkValidity())
        kit.prop(e.target.dataset.prop, e.target.value);
    } catch (err) {
      error(err);
    }
  });
  const surface = q('.kv-stage');
  surface.addEventListener('dragover', (e) => {
    if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
  });
  surface.addEventListener('drop', (e) => {
    if (e.dataTransfer?.files.length) {
      e.preventDefault();
      kit.openFile(e.dataTransfer.files[0]).catch(error);
    }
  });
  const clipOK = (e) =>
    !q('dialog').open &&
    !e.target?.closest?.('input,textarea,select,[contenteditable=true]') &&
    (root.contains(document.activeElement) || document.activeElement === document.body);
  document.addEventListener('paste', async (e) => {
    if (!clipOK(e) || !e.clipboardData) return;
    const data = e.clipboardData,
      src = data.getData('image/svg+xml') || data.getData('text/plain'),
      f = Array.from(data.files || []).find((f) => f.type === 'image/svg+xml' || /\.svg$/i.test(f.name));
    if (!f && !/^\s*(?:<\?xml[\s\S]*?\?>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(src)) return;
    e.preventDefault();
    try {
      if (f && f.size > 32 * 1024 * 1024) throw Error(t('File exceeds 32 MB.', '文件超过 32 MB。'));
      await kit.pasteSVG(f ? await f.text() : src);
    } catch (err) {
      error(err);
    }
  });
  for (const type of ['copy', 'cut'])
    document.addEventListener(type, async (e) => {
      if (!clipOK(e) || !s.sel.size || !e.clipboardData || document.getSelection()?.toString()) return;
      try {
        const data = kit.copySelection(),
          doc = s.doc,
          ids = [...s.sel];
        e.preventDefault();
        if (typeof data === 'string') {
          e.clipboardData.setData('text/plain', data);
          e.clipboardData.setData('image/svg+xml', data);
        } else {
          // The synchronous ClipboardEvent expires before a cold module import resolves.
          // Reserve clipboard permission now; supply the SVG when the encoder finishes.
          try {
            if (navigator.clipboard?.write && typeof ClipboardItem === 'function') {
              await navigator.clipboard.write([
                new ClipboardItem({ 'text/plain': data.then((s) => new Blob([s], { type: 'text/plain' })) }),
              ]);
            } else await env.copyText(await data);
          } catch {
            const svg = await data;
            const el = document.createElement('textarea');
            el.readOnly = true;
            el.textContent = svg;
            el.setAttribute('aria-label', 'SVG');
            await kit.ask(t('Copy SVG', '复制 SVG'), el.outerHTML, t('Done', '完成'));
            return; // A cancelled or manual copy must never delete the selection.
          }
        }
        if (type === 'cut' && doc === s.doc && ids.length === s.sel.size && ids.every((id) => s.sel.has(id)))
          kit.cmd('delete').catch(error);
      } catch (err) {
        error(err);
      }
    });
  const key = (e) => {
    if (e.isComposing || q('dialog').open || e.target.closest('input,textarea,select,[contenteditable=true]'))
      return;
    if (!root.contains(document.activeElement) && document.activeElement !== document.body) return;
    const mod = e.ctrlKey || e.metaKey,
      k = e.key.toLowerCase(),
      code = e.code,
      shift = e.shiftKey;
    let cmd = null;
    if (mod) {
      cmd =
        k === 'z'
          ? shift
            ? 'redo'
            : 'undo'
          : k === 'y'
            ? 'redo'
            : k === 'd'
              ? 'duplicate'
              : k === 'g'
                ? shift
                  ? 'ungroup'
                  : 'group'
                : k === 'e'
                  ? shift
                    ? 'export'
                    : 'flatten'
                  : k === 's'
                    ? 'save'
                    : k === 'o'
                      ? shift
                        ? 'outline'
                        : 'open'
                      : k === 'a'
                        ? 'all'
                        : k === 'c' && shift
                          ? 'copy-svg'
                          : code === 'Backslash'
                            ? 'hide'
                            : null;
    } else if (shift && ['Digit0', 'Digit1', 'Digit2'].includes(code))
      cmd = { Digit0: 'zoom100', Digit1: 'fit', Digit2: 'fit-selection' }[code];
    else if (k === 'escape') {
      if (!q('.kv-menu').hidden) {
        q('.kv-menu').hidden = true;
        return;
      }
      if (gest.busy()) gest.cancel();
      cmd = 'escape';
    } else if (k === 'enter' && !e.target.closest('button')) cmd = s.drawing ? 'finish' : 'enter';
    else if (k === 'backspace' || k === 'delete') cmd = 'delete';
    else if (code === 'Space' && !e.target.closest('button')) {
      e.preventDefault();
      gest.space(true);
      return;
    } else if (k === 'x' && shift) cmd = 'swap';
    else if (k === '?') cmd = 'guide';
    else if (k === '[' || k === ']') cmd = k === '[' ? 'back' : 'front';
    else if (k.startsWith('arrow') && s.sel.size) {
      const n = shift ? 10 : 1,
        v = { arrowleft: [-n, 0], arrowright: [n, 0], arrowup: [0, -n], arrowdown: [0, n] }[k];
      if (v) {
        e.preventDefault();
        commit(trans(s.doc, s.scene.selection(s.sel), translate(...v)), 'nudge');
      }
      return;
    } else {
      const id = {
        v: 'select',
        f: 'frame',
        r: 'rect',
        o: 'ellipse',
        l: shift ? 'arrow' : 'line',
        p: 'pen',
        t: 'text',
        h: 'hand',
        b: 'bucket',
        z: 'zoom',
      }[k];
      if (id) cmd = 'tool:' + id;
    }
    if (cmd) {
      e.preventDefault();
      kit.cmd(cmd, e).catch(error);
    }
  };
  document.addEventListener('keydown', key);
  document.addEventListener('keyup', (e) => {
    if (e.code === 'Space') gest.space(false);
    if (e.key === 'Alt') {
      s.guides = [];
      renderer.request(false);
    }
  });
  window.addEventListener('blur', () => gest.space(false));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void save();
  });
  window.addEventListener('pagehide', save);
  document.addEventListener(
    'click',
    (e) => {
      const a = e.target.closest?.('a[hreflang],a[data-tool-language]');
      if (
        !a ||
        saved === revision ||
        e.defaultPrevented ||
        e.button !== 0 ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        e.altKey ||
        a.target === '_blank'
      )
        return;
      e.preventDefault();
      const url = a.href;
      void save().then(() => {
        if (saved === revision) location.assign(url);
      });
    },
    true,
  );
  let lastW = 0,
    lastH = 0;
  const obs = new ResizeObserver(() => {
    const v = s.v,
      old = { x: v.x, y: v.y };
    renderer.resize();
    if (!lastW || !lastH) kit.fit();
    else {
      v.x = old.x + (v.w - lastW) / 2;
      v.y = old.y + (v.h - lastH) / 2;
    }
    lastW = v.w;
    lastH = v.h;
  });
  obs.observe(surface);
  s.expanded.add(s.layer);
  renderer.resize();
  kit.fit();
  refresh();
  if (loadError || restoreError)
    notify(t('Could not reopen the local draft. If you saved a project file, use Open file to open it.', '没能打开本机画稿。如果之前保存过工程文件，可以用「打开文件」找回。'));
  else q('.kv-save').textContent = t('Local draft', '本机画稿');
}
