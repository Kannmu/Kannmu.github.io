import { ATRIUM, HALL, TIMBER, OPEN_WALK, COVERED_WALK, FLOOR_JOIN } from './sdf-lattice.js';
import { inspectionPalettes, moduleFamilies, parseInspection, primitiveKinds, rayEnds } from './sdf-inspection.js';

const missing = '—';
const faces = ['+X', '−X', '+Y', '−Y', '+Z', '−Z'];
const pageStates = ['resident', 'queued', 'working', 'unavailable'];
const materialKeys = ['wood', 'lacquer', 'paper', 'tile', 'brass', 'lamp', 'stone', 'tatami'];
const socketIndex = port => port === 0 ? 1 : port === OPEN_WALK ? 2 : port === HALL ? 3 : port === TIMBER ? 5 : port === ATRIUM ? 6 : port === COVERED_WALK ? 9 : port === FLOOR_JOIN ? 10 : 4;

export class CastleDebugHud {
  constructor(root, copy, lang) {
    this.root = root;
    this.document = root.ownerDocument;
    this.words = copy;
    this.number = new Intl.NumberFormat(lang, { maximumFractionDigits: 3 });
    const find = id => root.querySelector(`#${id}`);
    this.toggle = find('debug-toggle');
    this.panel = find('debug-panel');
    this.sampleButton = find('debug-sample');
    this.copyButton = find('debug-copy');
    this.status = find('debug-status');
    this.report = find('debug-report');
    this.inspect = find('inspect');
    this.viewNames = Object.fromEntries([...this.inspect.options].map(option => [option.value, option.text]));
    this.legends = [find('inspect-legend'), find('inspect-legend-paused')];
    this.model = find('debug-model').querySelector('.castle-debug-detail');
    this.world = find('debug-world');
    this.render = find('debug-render');
    for (const section of [this.world, this.render]) {
      section.addEventListener('toggle', () => this.updateLive());
    }
    this.setSample(null);
  }

  setOpen(open) {
    if (!open && this.panel.contains(this.document.activeElement) && this.root.dataset.session === 'playing') this.toggle.focus();
    this.panel.hidden = !open;
    this.toggle.setAttribute('aria-expanded', String(open));
    this.root.dataset.debug = String(open);
    if (open) this.updateLive();
  }

  prepareCopy() {
    if (this.copySetup) return;
    this.copyPending = true;
    // Load in the background when Debug opens, never from the activation handler.
    this.copySetup = import('../../tools/shared/copy-feedback.mjs').then(({ createCopyFeedback }) => {
      this.copyFeedback = createCopyFeedback({
        status: this.status, field: this.report, reveal: this.report.parentElement,
        copied: this.words.status.copied, manual: this.words.status.copyFallback,
      });
      this.report.hidden = false; // The wrapper now controls the whole disclosure.
    }).catch(() => {
      // A blocked module still leaves the sampled JSON available for manual copy.
    }).finally(() => {
      this.copyPending = false;
      this.syncButtons();
    });
    this.syncButtons();
  }

  copyReport() {
    if (this.copyButton.disabled || !this.lastSample) return;
    const text = JSON.stringify(this.lastSample, null, 2);
    if (this.copyFeedback) {
      void this.copyFeedback.copy(text, { retainManual: true });
    } else {
      this.showReport(text);
      this.setStatus('copyFallback');
    }
  }

  setView(view) {
    view = parseInspection(view);
    this.inspect.value = view;
    for (const [i, legend] of this.legends.entries()) {
      if (legend.dataset.mode === view) continue;
      legend.dataset.mode = view;
      legend.hidden = view === 'lit';
      const content = legend.hidden ? [] : this.legend(view);
      if (i) content.shift(); // The selected option already names this view in the pause dialog.
      legend.replaceChildren(...content);
    }
  }

  update({ world, render, pose }) {
    if (this.panel.hidden) return;
    this.liveWorld = world;
    this.liveRender = render;
    this.livePose = pose;
    this.updateLive();
  }

  setSample(report) {
    this.lastSample = report;
    if (!report) this.liveWorld = this.liveRender = this.livePose = null;
    this.showReport(null);
    this.model.replaceChildren(...this.modelContent(report));
    this.syncButtons();
    this.updateLive();
  }

  setStatus(key) {
    if (key === 'sampling') this.copyFeedback?.reset({ manualValue: this.report.value });
    delete this.status.dataset.copyState;
    this.status.textContent = this.words.status[key] ?? '';
    this.sampling = key === 'sampling';
    this.syncButtons();
  }

  showReport(text) {
    const hide = text == null;
    if (hide && this.document.activeElement === this.report) {
      const target = !this.copyButton.disabled ? this.copyButton : !this.sampleButton.disabled ? this.sampleButton : this.toggle;
      target.focus();
    }
    if (hide && this.copyFeedback) {
      this.copyFeedback.reset();
      return;
    }
    this.report.value = text ?? '';
    this.report.hidden = hide;
    this.report.parentElement.hidden = hide;
    if (!hide && !this.panel.hidden) {
      this.report.focus();
      this.report.select();
    }
  }

  syncButtons() {
    this.sampleButton.disabled = !!this.sampling;
    this.copyButton.disabled = !!this.sampling || !!this.copyPending || !this.lastSample;
  }

  node(tag, content, className) {
    const node = this.document.createElement(tag);
    if (className) node.className = className;
    if (content != null) node.textContent = content;
    return node;
  }

  swatches(items) {
    const list = this.node('ul', null, 'castle-debug-swatches');
    list.setAttribute('role', 'list');
    for (const [label, color, marker] of items) {
      const item = this.node('li');
      const swatch = this.node('span', marker, 'castle-debug-swatch');
      swatch.setAttribute('aria-hidden', 'true');
      if (color) swatch.style.setProperty('--swatch', color);
      item.append(swatch, this.node('span', label));
      list.append(item);
    }
    return list;
  }

  ramp(colors, ticks) {
    const scale = this.node('div', null, 'castle-debug-scale');
    const bar = this.node('span', null, 'castle-debug-ramp');
    bar.style.setProperty('--stops', colors.join(', '));
    bar.setAttribute('aria-hidden', 'true');
    const labels = this.node('div', null, 'castle-debug-ticks');
    labels.append(...ticks.map(tick => this.node('span', tick)));
    scale.append(bar, labels);
    return scale;
  }

  legend(view) {
    const words = this.words.legends;
    const colors = inspectionPalettes[view];
    const title = this.node('strong', this.viewNames[view], 'castle-legend-title');
    const note = text => this.node('p', text, 'castle-debug-note');
    const chips = (labels, palette = colors) => this.swatches(labels.map((label, i) => [label, palette[i]]));
    const categorical = labels => [title, chips(labels)];
    const gradient = (labels, hint) => [title, this.ramp(colors, labels), ...(hint ? [note(hint)] : [])];
    switch (view) {
      case 'parts': return [title, chips(colors.map((_, slot) => `#${slot}`)), note(words.parts)];
      case 'albedo': return [title, note(words.albedo)];
      case 'cells': return [title, chips([words.cells[1]], [colors[1]]), note(words.cells[0])];
      case 'solids': return categorical(primitiveKinds.map(key => this.words.primitives[key]));
      case 'modules': return categorical(moduleFamilies.slice(1).map(key => this.words.families[key]));
      case 'ray-end': return categorical(rayEnds.map(key => this.words.rayEnds[key]));
      case 'overlap':
      case 'shadow': return [...categorical(words[view]), note(words[`${view}Note`])];
      case 'roughness': return [title, this.ramp(colors.slice(1), words.roughness.slice(1)), chips(words.roughness.slice(0, 1))];
      case 'atlas':
      case 'occlusion':
      case 'reconstruct': return gradient(words[view], words[`${view}Note`]);
      case 'direct':
      case 'indirect':
      case 'specular': return gradient(words[view], words.lightNote);
      case 'density':
      case 'depth':
      case 'emission':
      case 'steps': return gradient(words[view]);
      default: return categorical(words[view]);
    }
  }

  value(value) {
    if (value == null || value === '') return missing;
    if (typeof value === 'boolean') return this.words.toggles[Number(value)];
    if (typeof value === 'number') return Number.isFinite(value) ? this.number.format(value) : missing;
    if (Array.isArray(value)) return value.length ? value.map(item => Array.isArray(item) ? `(${this.value(item)})` : this.value(item)).join(', ') : missing;
    return String(value);
  }

  unit(value, unit) {
    return value == null ? missing : `${this.value(value)}${unit === '°' ? '' : ' '}${unit}`;
  }

  fields(rows) {
    const list = this.node('dl', null, 'castle-debug-fields');
    for (const [key, data] of rows) {
      if (data === undefined) continue;
      const row = this.node('div');
      row.append(this.node('dt', this.words.labels[key]), this.node('dd', this.value(data)));
      list.append(row);
    }
    return list;
  }

  group(key, ...content) {
    const section = this.node('section');
    section.append(this.node('h3', this.words.labels[key]), ...content);
    return section;
  }

  table(caption, keys, rows) {
    const table = this.node('table', null, 'castle-debug-table');
    table.createCaption().textContent = this.words.labels[caption];
    const headings = table.createTHead().insertRow();
    for (const key of keys) {
      const heading = this.node('th', this.words.labels[key]);
      heading.scope = 'col';
      headings.append(heading);
    }
    const body = table.createTBody();
    for (const [heading, ...values] of rows) {
      const row = body.insertRow();
      const cell = this.node('th', this.value(heading));
      cell.scope = 'row';
      row.append(cell);
      for (const value of values) row.insertCell().textContent = this.value(value);
    }
    return table;
  }

  modelContent(report) {
    if (!report) return [this.node('p', this.words.empty, 'castle-debug-note')];
    const m = report.model;
    const rows = [['sampledView', this.viewNames[report.view] ?? report.view]];
    if (!m) return [this.fields(rows)];
    const note = report.world?.matchesSample === false ? [this.node('p', this.words.changedSample, 'castle-debug-note')] : [];
    rows.push(['rayEnd', this.words.rayEnds[m.termination] ?? m.termination], ['steps', m.steps],
      ['distance', m.distance == null ? undefined : this.unit(m.distance, 'm')], ['travel', m.distance != null || m.travel == null ? undefined : this.unit(m.travel, 'm')],
      ['pixel', m.pixel], ['cell', m.cell]);
    if (m.point) rows.push(['point', m.point], ['local', m.local], ['normal', m.normal], ['facing', m.facing]);
    if (m.part) {
      const { slot, index, kind, material, fixture } = m.part;
      rows.push(['part', `${this.value(slot)} / #${this.value(index)} (${this.words.primitives[kind] ?? kind})`], ['material', this.words.legends.clay[materialKeys.indexOf(material)] ?? material], ['fixture', fixture]);
    }
    if (m.module) {
      const { shape, family, rotation, upperJoin, lowerJoin, partCount, word, assembly, lamp } = m.module;
      rows.push(['module', shape], ['family', this.words.families[family] ?? family], ['rotation', this.unit(rotation == null ? null : rotation * 90, '°')], ['variant', this.words.legends.variants[Number(!!upperJoin) + 2 * Number(!!lowerJoin)]], ['partCount', partCount], ['topology', word], ['assembly', assembly], ['lamp', lamp]);
    }
    if (m.samples) {
      const sample = m.samples;
      rows.push(['atlasDistance', this.unit(sample.atlasDistance, 'm')],
        ['collisionDistance', this.unit(sample.collisionDistance, 'm')],
        ...['overlapInside', 'overlapOutside', 'density', 'albedo', 'emission', 'roughness', 'ambientFactor'].map(key => [key, sample[key]]));
    }
    return [...note, this.fields(rows)];
  }

  updateLive() {
    if (this.panel.hidden) return;
    if (this.world.open) this.world.querySelector('.castle-debug-detail').replaceChildren(...this.worldContent(this.liveWorld));
    if (this.render.open) this.render.querySelector('.castle-debug-detail').replaceChildren(...this.renderContent(this.liveRender, this.livePose));
  }

  sliceContent(slice, center) {
    const { origin, side, cells } = slice;
    const figure = this.node('figure', null, 'castle-debug-slice');
    const caption = this.node('figcaption', this.words.labels.slice.replace('{y}', this.value(origin[1])));
    const map = this.node('table', null, 'castle-debug-map');
    const axes = map.createTHead().insertRow();
    axes.append(this.node('td', 'Z / X'));
    for (let x = 0; x < side; x++) {
      const heading = this.node('th', this.value(origin[0] + x));
      heading.scope = 'col';
      axes.append(heading);
    }
    const body = map.createTBody();
    for (let z = 0; z < side; z++) {
      const row = body.insertRow();
      const heading = this.node('th', this.value(origin[2] + z));
      heading.scope = 'row';
      row.append(heading);
      for (let x = 0; x < side; x++) {
        const state = cells[z * side + x];
        const focus = origin[0] + x === center?.[0] && origin[2] + z === center?.[2];
        const cell = row.insertCell();
        cell.dataset.state = state;
        cell.toggleAttribute('data-focus', focus);
        cell.textContent = this.words.markers[state];
        cell.setAttribute('aria-label', this.words.states[state] + (focus ? ` (${this.words.labels.focus})` : ''));
      }
    }
    figure.append(caption, map, this.swatches([...pageStates.map(state => [this.words.states[state], undefined, this.words.markers[state]]), [this.words.labels.focus, undefined, '□']]));
    return figure;
  }

  pageContent(page, title) {
    const borders = page.borders && `${this.value(page.borders.total)} (${page.borders.faces.map((count, i) => `${faces[i]} ${this.value(count)}`).join(', ')})`;
    const rows = [['state', this.words.states[page.state]], ['solveMs', this.unit(page.solveMs, 'ms')],
      ['roundTripMs', this.unit(page.roundTripMs, 'ms')], ['borders', borders]];
    if (title === 'pickedPage') rows.unshift(['pagePosition', page.position]);
    const stats = this.group(title, this.fields(rows));
    if (page.wfc) {
      const keys = ['solves', 'decisions', 'backtracks', 'contradictions'];
      stats.append(this.fields(keys.map(key=>[key,page.wfc.topology?.[key]])));
    }
    return stats;
  }

  worldContent(world) {
    const result = [];
    const state = value => this.words.states[value] ?? value;
    const family = value => this.words.families[value] ?? value;
    const { stream, page, slice } = world ?? {};
    if (stream) result.push(this.group('streaming', this.fields(['center', 'resident', 'queued', 'working', 'workers', 'completed', 'discarded', 'evicted', 'canceled', 'failed'].map(key => [key, stream[key]]))));
    if (slice?.cells.length) result.push(this.sliceContent(slice, stream?.center));
    if (page) result.push(this.pageContent(page, 'page'));
    const picked = this.lastSample?.world;
    const cell = picked?.cell;
    if (cell && picked.page && !page?.position.every((value, i) => value === picked.page.position[i])) {
      result.push(this.pageContent(picked.page, 'pickedPage'));
    }
    if (cell) {
      const port = value => value == null ? missing : this.words.legends.sockets[socketIndex(value)] + (value > HALL && value < TIMBER ? ` ${value}` : '');
      result.push(this.group('pickedCell', this.fields([['cell', cell.position], ['topology', cell.word], ['geometry', cell.geometry], ['family', family(cell.family)]])));
      if (cell.neighbors?.length) result.push(this.table('neighbors', ['face', 'pair', 'state', 'borderSocket'], cell.neighbors.map(n => [faces[n.face], `${port(n.port)} → ${port(n.oppositePort)}`, state(n.status), port(n.expectedSocket ?? n.borderSocket)])));
    }
    return result;
  }

  renderContent(render, pose) {
    if (!render) return [];
    const { bake, cascade } = render;
    const size = values => values == null ? missing : values.map(value => this.value(value)).join(' × ');
    const angle = radians => radians == null ? undefined : this.unit(radians * 180 / Math.PI, '°');
    const fields = [['path', this.words.paths[render.path] ?? render.path], ['viewport', size(render.viewport)], ['halfLight', size(render.halfLight)],
      ['passes', render.passes?.map(pass => this.words.passes[pass] ?? pass)], ['history', render.history], ['jitter', render.jitter], ['bloom', render.bloom], ['adaptive', render.adaptive],
      ['queuedDraws', render.queuedDraws], ['skippedDraws', render.skippedDraws], ['range', this.unit(render.range, 'm')], ['budget', render.budget],
      ['yaw', angle(pose?.yaw)], ['pitch', angle(pose?.pitch)]];
    const result = [this.fields(fields)];
    if (bake) result.push(this.group('bake', this.fields([['variants', bake.variants], ['parts', bake.parts], ['atlasDimensions', size(bake.atlasDimensions)], ['brickSize', Array.isArray(bake.brickSize) ? size(bake.brickSize) : bake.brickSize], ['bvhNodes', bake.bvhNodes]])));
    if (cascade) result.push(this.group('cascade', this.fields([['levels', cascade.levels], ['gridSize', cascade.gridSize], ['nextLevel', cascade.nextLevel], ['sweep', cascade.queued], ['bounceRemaining', cascade.bounceRemaining], ['origins', cascade.origins]])));
    return result;
  }
}
