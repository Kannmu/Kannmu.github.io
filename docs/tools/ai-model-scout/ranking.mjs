export const views = ['writing', 'coding', 'value'];
export const defaults = Object.freeze({ view: 'writing', input: 10, output: 2, gap: 8, q: '' });
export const gaps = [4, 8, 15];

const tokenCount = (value, fallback) => {
  if (value === null || value === '' || !Number.isInteger(Number(value))) return fallback;
  return Math.max(1, Math.min(1000, Number(value)));
};

export function settings(params) {
  const view = params.get('view');
  const gap = Number(params.get('gap'));
  return {
    view: views.includes(view) ? view : defaults.view,
    input: tokenCount(params.get('in'), defaults.input),
    output: tokenCount(params.get('out'), defaults.output),
    gap: gaps.includes(gap) ? gap : defaults.gap,
    q: (params.get('q') || '').trim().slice(0, 80),
  };
}

export function updateQuery(params, current) {
  for (const [key, parameter] of Object.entries({ view: 'view', input: 'in', output: 'out', gap: 'gap', q: 'q' })) {
    if (current[key] === defaults[key]) params.delete(parameter);
    else params.set(parameter, current[key]);
  }
  return params;
}

export const estimate = (price, input, output) => {
  if (!price || ![price.input, price.output].every((rate) => Number.isFinite(rate) && rate >= 0)) return null;
  // Tokens are in thousands per task; API rates are USD per million tokens.
  return (price.input * input + price.output * output) / 10;
};

export function rankModels(models, current) {
  const best = models.reduce((score, row) => Math.max(score, row.codingScore ?? 0), 0);
  const cutoff = Math.max(0, best - current.gap);
  const query = current.q.toLowerCase();
  const ranked = models.map((model) => ({ model, cost: estimate(model.price, current.input, current.output) }));
  const compareID = (a, b) => (a.model.id > b.model.id) - (a.model.id < b.model.id);
  const writing = (a, b) => b.model.writing.rating - a.model.writing.rating;
  const coding = (a, b) => b.model.codingScore - a.model.codingScore;

  const sorted = current.view === 'writing'
    ? ranked.filter(({ model }) => model.writing !== null).sort((a, b) => writing(a, b) || compareID(a, b))
    : current.view === 'coding'
      ? ranked.filter(({ model }) => model.codingScore !== null).sort((a, b) => coding(a, b) || compareID(a, b))
      : ranked.filter(({ model, cost }) => model.codingScore !== null && model.codingScore >= cutoff - 1e-9 && cost !== null)
        .sort((a, b) => (Math.abs(a.cost - b.cost) > 1e-9 ? a.cost - b.cost : coding(a, b) || compareID(a, b)));

  return {
    cutoff,
    eligible: sorted.length,
    rows: sorted.map((row, i) => ({ ...row, rank: i + 1 }))
      .filter(({ model }) => !query || `${model.name} ${model.maker} ${model.id}`.toLowerCase().includes(query)),
  };
}

export const outdated = (dates, now = Date.now()) => Object.entries(dates).some(([source, date]) => {
  const days = source === 'pricing' ? 7 : 14;
  return now - Date.parse(date) > days * 86_400_000;
});

export function csvCell(value) {
  let text = String(value ?? '');
  if (/^[\t\r\n]|^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
