import { DEFAULT_USAGE, rankApi } from './compare.mjs';

const page = document.querySelector('[data-deepseek-prices]');
if (page) mount(page);

function mount(root) {
  const find = selector => root.querySelector(selector);
  const { api_offers: offers } = JSON.parse(find('[data-price-snapshot]').textContent);
  const labels = JSON.parse(find('[data-price-labels]').textContent);
  const form = find('[data-controls]');
  const input = name => form.elements.namedItem(name);
  const tbody = find('[data-api-rows]');
  const rows = new Map([...tbody.rows].map(row => [row.dataset.offer, row]));
  const more = find('[data-more]');
  const bestPrice = find('[data-best-price]');
  const bestLink = find('[data-best-route]');
  const formatter = new Intl.NumberFormat(document.documentElement.lang, { maximumFractionDigits: 9 });
  for (const amount of root.querySelectorAll('[data-quota]')) amount.textContent = formatter.format(Number(amount.dataset.quota));
  let expanded = false;
  const limit = 7;

  const money = (amount, currency) => amount == null ? '—' : `${currency === 'CNY' ? '¥' : '$'}${formatter.format(amount)}`;
  const range = (low, high, currency) => low == null || low === high ? money(low, currency) : `${money(low, currency)}–${money(high, currency)}`;
  const usageFromForm = () => ({
    input: input('input').valueAsNumber, output: input('output').valueAsNumber, cached: input('cached').valueAsNumber,
    currency: input('currency').value, mode: input('mode').value, period: input('period').value, source: input('source').value,
  });

  function render() {
    const usage = usageFromForm();
    const valid = form.checkValidity() && usage.input + usage.output > 0;
    const api = rankApi(offers, valid ? usage : { ...usage, input: DEFAULT_USAGE.input, output: DEFAULT_USAGE.output, cached: DEFAULT_USAGE.cached });
    const winner = valid && api[0]?.high != null ? api[0] : null;
    const shown = expanded ? api : api.slice(0, limit);
    const visible = new Set(shown.map(({ offer }) => offer.id));
    for (const [id, row] of rows) {
      row.hidden = !visible.has(id);
      row.toggleAttribute('data-first', id === winner?.offer.id);
    }
    for (const { offer, rates, low, high } of shown) {
      const row = rows.get(offer.id);
      for (const cell of row.querySelectorAll('[data-rate]')) {
        const key = cell.dataset.rate;
        cell.textContent = range(rates[key], offer.schedule === 'range' ? offer.peakRates[key] : rates[key], usage.currency);
      }
      row.querySelector('[data-estimate]').textContent = valid ? range(low, high, usage.currency) : '—';
      tbody.append(row);
    }
    bestPrice.textContent = range(winner?.low, winner?.high, usage.currency);
    bestLink.hidden = !winner;
    if (winner) {
      const { offer } = winner;
      bestLink.textContent = [offer.publisher, offer.name].filter(Boolean).join(' / ');
      bestLink.href = `#${offer.id}`;
    }
    find('[data-invalid]').hidden = valid;
    find('[data-empty]').hidden = api.length > 0;
    find('[data-table]').hidden = api.length === 0;
    more.hidden = api.length <= limit;
    const moreLabel = expanded ? labels.fewer : `${labels.more} (${formatter.format(api.length)})`;
    more.querySelector('span').textContent = moreLabel;
    more.setAttribute('aria-expanded', String(expanded));
    more.setAttribute('aria-label', moreLabel);
    more.title = moreLabel;
  }

  // A linked route should remain reachable even if it is outside the initial seven rows.
  function revealLinkedRoute() {
    const offer = offers.find(row => `#${row.id}` === location.hash);
    if (!offer) return false;
    input('mode').value = offer.mode;
    input('currency').value = offer.currency;
    if (input('source').value && input('source').value !== offer.source) input('source').value = '';
    expanded = true;
    return true;
  }

  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('input', event => {
    if (event.target.matches('select')) expanded = false;
    render();
  });
  more.addEventListener('click', () => { expanded = !expanded; render(); });
  const linked = revealLinkedRoute();
  if (!input('currency').value) input('currency').value = DEFAULT_USAGE.currency;
  form.hidden = false;
  render();
  if (linked) rows.get(location.hash.slice(1))?.scrollIntoView();
}
