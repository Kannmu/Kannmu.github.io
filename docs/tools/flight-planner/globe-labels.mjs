const CELL = 4;
const EDGE = 6;
const DOT = 5;
const GAP = 10;
const HEIGHT = 22;
const MAX_WIDTH = 300;
const PAD = 14;

const pin = (coord, max) => Math.max(EDGE, Math.min(coord, max - EDGE));

export function placeAirportLabels(points, { width, height, avoid = [], endpoints = new Map(), measure }) {
  const cols = Math.ceil(width / CELL);
  const rows = Math.ceil(height / CELL);
  const grid = new Uint8Array(cols * rows);
  const cells = ({ x, y, w, h }, occupy, gap = 0) => {
    const left = Math.max(0, Math.floor((x - gap) / CELL));
    const top = Math.max(0, Math.floor((y - gap) / CELL));
    const right = Math.min(cols, Math.ceil((x + w + gap) / CELL));
    const bottom = Math.min(rows, Math.ceil((y + h + gap) / CELL));
    if (left >= right || top >= bottom) return true;
    for (let row = top; row < bottom; row++) {
      const start = row * cols + left, end = row * cols + right;
      if (occupy) grid.fill(1, start, end);
      else for (let i = start; i < end; i++) if (grid[i]) return false;
    }
    return true;
  };

  for (const rect of avoid) cells(rect, true, 4);
  for (const { x, y, airport } of points) {
    const radius = endpoints.has(airport.code) ? 8 : DOT;
    cells({ x: x - radius, y: y - radius, w: 2 * radius, h: 2 * radius }, true);
  }
  const maxWidth = Math.min(MAX_WIDTH, Math.floor(width * 0.82));
  const distance = ({ x, y }) => (x - width / 2) ** 2 + (y - height / 2) ** 2;
  const priority = ({ airport }) => endpoints.has(airport.code) ? 4 : (airport.tier ?? 0);
  const ordered = [...points].sort((a, b) => priority(b) - priority(a) || distance(a) - distance(b));
  const labels = [];
  for (const { airport, x, y } of ordered) {
    const endpoint = endpoints.get(airport.code);
    const gap = endpoint ? 15 : GAP;
    const naturalWidth = Math.ceil(measure(airport)) + PAD;
    const w = Math.min(maxWidth, naturalWidth), h = HEIGHT;
    const horizontal = pin(x - w / 2, width - w), vertical = pin(y - h / 2, height - h);
    const choices = [
      [x + gap, vertical, 'right'], [x - w - gap, vertical, 'left'],
      [horizontal, y - h - gap, 'top'], [horizontal, y + gap, 'bottom'],
      [pin(x - w * 0.28, width - w), y - h - gap, 'top'],
      [pin(x - w * 0.28, width - w), y + gap, 'bottom'],
      [pin(x - w * 0.72, width - w), y - h - gap, 'top'],
      [pin(x - w * 0.72, width - w), y + gap, 'bottom'],
    ];
    for (const [left, top, side] of choices) {
      const rect = { x: Math.round(left), y: Math.round(top), w, h };
      if (rect.x < EDGE || rect.y < EDGE || rect.x + w > width - EDGE || rect.y + h > height - EDGE) continue;
      if (!cells(rect, false)) continue;
      cells(rect, true, 4);
      const aboveOrBelow = side === 'top' || side === 'bottom';
      const leader = pin(aboveOrBelow ? x - rect.x : y - rect.y, aboveOrBelow ? w : h);
      labels.push({ ...rect, side, leader, airport, endpoint, clipped: w < naturalWidth });
      break;
    }
  }
  return labels;
}

export function createAirportLabels(stage, describe) {
  const layer = document.createElement('div');
  layer.className = 'fp-airport-labels';
  layer.setAttribute('aria-hidden', 'true');
  stage.append(layer);
  const ruler = document.createElement('canvas').getContext('2d');
  if (ruler) ruler.font = '600 12px system-ui, sans-serif';
  const cached = new Map();
  const pool = [];
  let visible = [];
  let hovered = null;

  function caption(airport) {
    if (!cached.has(airport)) {
      const name = describe?.(airport) || airport.name;
      const text = `${airport.code} \u00b7 ${name}`;
      cached.set(airport, { text, width: ruler?.measureText(text).width ?? text.length * 8 });
    }
    return cached.get(airport);
  }

  function paint(labels) {
    visible = labels;
    for (const [i, { x, y, w, side, leader, airport, endpoint }] of labels.entries()) {
      if (!pool[i]) {
        const outer = document.createElement('span');
        outer.className = 'fp-airport-label';
        outer.append(document.createElement('span'));
        layer.append(outer);
        pool.push(outer);
      }
      const node = pool[i];
      node.hidden = false;
      if (node.dataset.airport !== airport.code) {
        node.dataset.airport = airport.code;
        node.firstChild.textContent = caption(airport).text;
      }
      node.dataset.side = side;
      node.dataset.endpoint = endpoint ?? '';
      node.style.width = `${w}px`;
      node.style.setProperty('--fp-leader-offset', `${leader}px`);
      node.style.transform = `translate(${x}px, ${y}px)`;
      node.classList.toggle('is-hovered', airport === hovered);
    }
    for (let i = labels.length; i < pool.length; i++) pool[i].hidden = true;
  }

  return {
    update(points, bounds) { paint(placeAirportLabels(points, { ...bounds, measure: (airport) => caption(airport).width })); },
    clear() { if (visible.length) paint([]); },
    hit(x, y) { return visible.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h)?.airport; },
    hasFullLabel(airport) { return visible.some((r) => r.airport === airport && !r.clipped); },
    hover(airport) {
      if (airport === hovered) return;
      hovered = airport;
      visible.forEach((r, i) => pool[i].classList.toggle('is-hovered', r.airport === hovered));
    },
    dispose() { layer.remove(); },
  };
}
