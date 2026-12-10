const paths = {
  select: 'M5 3l14 10-7 1-3 7z',
  frame: 'M7 3v18m10-18v18M3 7h18M3 17h18',
  rect: 'M4 5h16v14H4z',
  ellipse: 'M21 12a9 8 0 1 1-18 0 9 8 0 1 1 18 0z',
  polygon: 'M12 3l9 7-4 10H7L3 10z',
  star: 'M12 2l3 7 7 1-5.5 5.2 1.4 7L12 18l-6 4 1.3-7L2 10l7-1z',
  line: 'M4 20L20 4',
  arrow: 'M3 21L20 4M10 4h10v10',
  pen: 'M4 21l3-10L17 2l5 5-9 10zM7 11l6 6M4 21l6-7',
  text: 'M3 5h18M12 5v15M8 20h8',
  hand: 'M7 12V6a1.5 1.5 0 013 0v5-7a1.5 1.5 0 013 0v7-6a1.5 1.5 0 013 0v7-4a1.5 1.5 0 013 0v7c0 5-2 7-6 7h-1c-3 0-5-3-7-6l-2-3c-1-2 1-3 3-1l2 2',
  bucket: 'M3 11l8-8 9 9-8 8zM3 12h16M8 2l5 5m7 8c0 0-3 4-2 5s4 1 3-1z',
  zoom: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0zm-2 5 6 6',
  layers: 'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
  menu: 'M4 6h16M4 12h16M4 18h16',
  undo: 'M9 5l-6 6 6 5M3 11h10c5 0 8 3 8 8',
  redo: 'M15 5l6 6-6 5m6-5H11c-5 0-8 3-8 8',
  full: 'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5',
  export: 'M12 15V2m-5 5 5-5 5 5M4 14v6h16v-6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0z',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  fit: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5M8 9h8v6H8z',
  props: 'M3 7h10m4 0h4M3 17h3m5 0h10M15 4v6M8 14v6',
  close: 'M5 5l14 14m0-14L5 19',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  copy: 'M8 8h13v13H8zM5 16H3V3h13v2',
  trash: 'M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15',
  curve: 'M2 19C9 19 10 5 22 5M2 16v5h5m10-18h5v5',
  folder: 'M2 6h8l2 3h10v11H2z',
  more: 'M3 12h3m4 0h3m4 0h3',
  file: 'M5 2h10l4 4v16H5zM14 2v5h5',
  grid: 'M8 2v20m8-20v20M2 8h20M2 16h20',
  check: 'M3 13l6 6L21 5',
};
export const svg = (k) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[k] || paths.more}"/></svg>`;
export const esc = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const tools = [
  ['select', 'Select', '选择', 'V'],
  ['frame', 'Frame', '画框', 'F'],
  ['rect', 'Rectangle', '矩形', 'R'],
  ['ellipse', 'Ellipse', '椭圆', 'O'],
  ['line', 'Line', '直线', 'L'],
  ['arrow', 'Arrow', '箭头', '⇧L'],
  ['polygon', 'Polygon', '多边形', ''],
  ['star', 'Star', '星形', ''],
  ['pen', 'Pen', '钢笔', 'P'],
  ['text', 'Text', '文字', 'T'],
  ['bucket', 'Paint bucket', '填色桶', 'B'],
  ['hand', 'Hand', '平移', 'H'],
  ['zoom', 'Zoom', '缩放', 'Z'],
];
export const btn = (id, label, icon, word = '', extra = '') =>
  `<button type="button" data-cmd="${id}" title="${esc(label)}" aria-label="${esc(label)}" ${extra}>${icon ? svg(icon) : ''}${word ? `<span>${esc(word)}</span>` : ''}</button>`;
export function scaffold(root, t) {
  const B = (id, en, zh, icon, visible = false) => btn(id, t(en, zh), icon, visible ? t(en, zh) : '');
  root.innerHTML = `<div class="kv"><header class="kv-top"><div class="kv-brand">${svg('pen')}<strong>Kannmu Vector</strong></div><div class="kv-menuwrap">${B('menu', 'Commands', '命令', 'menu')}<div class="kv-menu" hidden></div></div><button type="button" class="kv-docname" data-cmd="document"></button><span class="kv-save"></span><div class="kv-trail">${B('undo', 'Undo', '撤销', 'undo')}${B('redo', 'Redo', '重做', 'redo')}${B('open', 'Open file', '打开文件', 'folder')}${B('export', 'Export', '导出', 'export', true)}${B('full', 'Full screen', '全屏', 'full')}</div></header><div class="kv-stage"><canvas class="kv-base" aria-hidden="true"></canvas><canvas class="kv-overlay" tabindex="0" aria-label="${t('Vector drawing canvas', '矢量绘图画布')}"></canvas><div class="kv-side kv-left"><div class="kv-layerhead">${B('layers', 'Layers', '图层', 'layers', true)}${B('add-layer', 'Add layer', '新建图层', 'plus')}</div><div class="kv-tree"></div></div><div class="kv-side kv-right" hidden><div class="kv-prophead"><strong></strong>${B('props', 'Collapse inspector', '折叠属性', 'props')}</div><div class="kv-fields"></div></div><div class="kv-dock" aria-label="${t('Drawing tools', '绘图工具')}">${tools.map(([id, en, zh, key]) => btn('tool:' + id, t(en, zh) + (key ? ' (' + key + ')' : ''), id, '', 'aria-pressed="false"')).join('')}</div><div class="kv-navigate">${B('zoomout', 'Zoom out', '缩小', 'minus')}<button type="button" data-cmd="zoom100" class="kv-percent"></button>${B('zoomin', 'Zoom in', '放大', 'plus')}${B('fit', 'Fit artwork', '适合画面', 'fit')}</div><button type="button" class="kv-reveal" data-cmd="hide" hidden>${t('Show controls', '显示控件')}</button><div class="kv-hint"></div><div class="kv-toast" hidden></div></div><div class="kv-foot"><span class="kv-info"></span><span class="kv-axis" aria-hidden="true"></span></div><input hidden type="file" accept=".svg,image/svg+xml" data-file><dialog class="kv-dialog"></dialog></div>`;
}
export function menuItems(t) {
  return [
    [
      t('Document', '文档'),
      [
        ['new', 'New document', '新建文档'],
        ['sample', 'Open sample drawing', '打开示例画稿'],
        ['document', 'Document settings', '文档设置'],
        ['open', 'Open SVG / project', '打开 SVG / 工程'],
        ['save', 'Save project', '保存工程', 'Ctrl S'],
        ['export', 'Export…', '导出…', 'Ctrl ⇧ E'],
        ['copy-svg', 'Copy SVG', '复制 SVG', 'Ctrl ⇧ C'],
      ],
    ],
    [
      t('Edit', '编辑'),
      [
        ['undo', 'Undo', '撤销', 'Ctrl Z'],
        ['redo', 'Redo', '重做', 'Ctrl ⇧ Z'],
        ['all', 'Select all', '全选', 'Ctrl A'],
        ['duplicate', 'Duplicate', '再制', 'Ctrl D'],
        ['delete', 'Delete', '删除', 'Del'],
        ['group', 'Group', '编组', 'Ctrl G'],
        ['ungroup', 'Ungroup', '取消编组', 'Ctrl ⇧ G'],
        ['enter', 'Edit inside', '进入编辑', 'Enter'],
        ['outline', 'Outline text…', '文字转曲…', 'Ctrl ⇧ O'],
        ['flatten', 'Flatten', '转为路径', 'Ctrl E'],
        ['front', 'Raise', '上移一层', ']'],
        ['back', 'Lower', '下移一层', '['],
        ['swap', 'Swap fill & stroke', '交换填充与描边', '⇧ X'],
      ],
    ],
    [
      t('Combine', '布尔运算'),
      [
        ['union', 'Union', '并集'],
        ['subtract', 'Subtract', '减去顶层'],
        ['intersect', 'Intersect', '交集'],
        ['exclude', 'Exclude', '排除重叠'],
      ],
    ],
    [
      t('View', '视图'),
      [
        ['zoom100', 'Actual size', '实际大小', '⇧ 0'],
        ['fit', 'Fit artwork', '适合画面', '⇧ 1'],
        ['fit-selection', 'Fit selection', '选区居中', '⇧ 2'],
        ['grid', 'Pixel snapping', '像素吸附'],
        ['align', 'Alignment guides', '对齐辅助线'],
        ['hide', 'Hide controls', '隐藏控件', 'Ctrl \\'],
        ['guide', 'Quick guide', '快速入门', '?'],
      ],
    ],
  ];
}
export function field(k, label, value, options = {}) {
  const type = options.type || 'number',
    id = 'kv-i-' + k;
  const attrs = `id="${id}" data-prop="${k}"`;
  return `<label class="kv-field" for="${id}"><span>${esc(label)}</span>${options.choices ? `<select ${attrs}>${options.choices.map(([v, n]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>` : `<input ${attrs} type="${type}" value="${esc(value)}" ${type === 'number' ? 'step="any"' : ''} ${options.min != null ? `min="${options.min}"` : ''} ${options.max != null ? `max="${options.max}"` : ''}>`}</label>`;
}
