export function readFilters(params, materials, periods) {
  const material = params.get('material') || '';
  const period = params.get('period') || '';
  return {
    material: materials.has(material) ? material : '',
    period: periods.has(period) ? period : '',
  };
}

export function matches(item, { material, period }) {
  return (!material || item.material === material) && (!period || item.period === period);
}

export function writeFilters(params, { material, period }) {
  for (const [key, value] of Object.entries({ material, period })) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
}

function setup() {
  const controls = document.querySelector('[data-met-filters]');
  const gallery = document.querySelector('[data-met-gallery]');
  if (!controls || !gallery) return;
  const materialSelect = controls.querySelector('[data-met-material]');
  const periodSelect = controls.querySelector('[data-met-period]');
  const reset = controls.querySelector('[data-met-reset]');
  const count = document.querySelector('[data-met-count]');
  const empty = document.querySelector('[data-met-empty]');
  const language = document.querySelector('[data-tool-language]');
  const cards = [...gallery.querySelectorAll('[data-met-object]')];
  const allowed = (select) => new Set([...select.options].map(({ value }) => value));
  const materials = allowed(materialSelect);
  const periods = allowed(periodSelect);

  const render = (state) => {
    materialSelect.value = state.material;
    periodSelect.value = state.period;
    let shown = 0;
    for (const card of cards) {
      const visible = matches(card.dataset, state);
      card.hidden = !visible;
      if (visible) shown += 1;
    }
    count.textContent = count.dataset.template.replace('__shown__', shown).replace('__total__', cards.length);
    empty.hidden = shown !== 0;
    if (language) {
      const other = new URL(language.href);
      writeFilters(other.searchParams, state);
      language.href = other.href;
    }
  };
  const fromLocation = () => render(readFilters(new URLSearchParams(window.location.search), materials, periods));
  const update = (state) => {
    const url = new URL(window.location.href);
    writeFilters(url.searchParams, state);
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
    render(state);
  };
  const onChange = () => update({ material: materialSelect.value, period: periodSelect.value });

  materialSelect.addEventListener('change', onChange);
  periodSelect.addEventListener('change', onChange);
  reset.addEventListener('click', () => update({ material: '', period: '' }));
  window.addEventListener('popstate', fromLocation);
  fromLocation();
  controls.hidden = false;
}

if (typeof document !== 'undefined') setup();
