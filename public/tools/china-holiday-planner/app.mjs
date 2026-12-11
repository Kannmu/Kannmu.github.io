import { snapshotQuery } from '../shared/data-query.mjs';
import { createCopyFeedback } from '../shared/copy-feedback.mjs';
import { DEFAULT_BUDGET, findPlans, makeCalendar, sharedPlan } from './core.mjs';

const root = document.querySelector('[data-chp]');
const get = (name, parent = root) => parent.querySelector(`[data-chp-${name}]`);
const results = get('results');
const firstCard = results.querySelector('.chp-plan');
if (firstCard) init(firstCard);

function init(first) {
  const years = JSON.parse(get('data').textContent);
  const ui = JSON.parse(get('ui').textContent);
  const calendar = makeCalendar(years);
  const latest = years.at(-1).year;
  snapshotQuery({
    name: 'kannmu_china_holiday_planner_plan', description: 'Find extended breaks by combining announced China holidays with up to three leave days and accounting for make-up workdays.',
    params: { year: { type: 'integer', enum: years.map((entry) => entry.year) }, leaveDays: { type: 'integer', minimum: 0, maximum: 3 } },
    fields: { start: 10, end: 10, total_days: 'integer', leave_count: 'integer', name_en: 150, name_zh: 100,
      leaveDates: 40, makeUpLeaveDates: 40, nearbyMakeUpDates: 160 },
    metadata: { year: 'integer', officialUrl: 240, publishedOn: 10 },
    context: ({ year = latest }) => ({ year, officialUrl: calendar.byYear.get(year).official_url, publishedOn: calendar.byYear.get(year).published_on }),
    select: ({ year = latest, leaveDays = DEFAULT_BUDGET }) => findPlans(calendar, year, leaveDays),
    row: (plan) => ({ ...plan, leaveDates: plan.leave_dates.join(', '), makeUpLeaveDates: plan.make_up_leave_dates.join(', '), nearbyMakeUpDates: plan.nearby_make_up_dates.join(', ') }),
  });
  const form = get('controls');
  const select = get('year');
  const cardTemplate = first.cloneNode(true);
  const lang = document.documentElement.lang;
  const languageLink = document.querySelector('[data-tool-language]');
  const format = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key]);

  function time(iso, short = false) {
    const node = document.createElement('time');
    node.dateTime = iso;
    node.textContent = short ? iso.slice(5) : iso;
    return node;
  }

  function fillDates(parent, dates) {
    dates.forEach((iso, i) => {
      if (i) parent.append(', ');
      parent.append(time(iso));
    });
  }

  function renderCard(plan, year, budget, pinned) {
    const node = cardTemplate.cloneNode(true);
    node.id = `plan-${plan.start}-${plan.end}`;
    get('shared', node).hidden = !pinned;
    get('name', node).textContent = lang === 'zh-CN' ? plan.name_zh : plan.name_en;
    for (const endpoint of ['start', 'end']) {
      const label = get(endpoint, node);
      label.dateTime = plan[endpoint];
      label.textContent = plan[endpoint];
    }
    get('total', node).textContent = plan.total_days;
    const leave = get('leave', node);
    leave.textContent = plan.leave_count ? `${ui.budget_labels[plan.leave_count]} · ` : ui.no_leave;
    fillDates(leave, plan.leave_dates);
    const makeup = get('makeup', node);
    makeup.replaceChildren();
    for (const [kind, dates] of [['inside', plan.make_up_leave_dates], ['outside', plan.nearby_make_up_dates]]) {
      if (!dates.length) continue;
      const label = document.createElement('span');
      label.dataset.makeup = kind;
      fillDates(label, dates);
      label.append(` · ${ui[kind]}`);
      makeup.append(label);
    }
    if (!makeup.childNodes.length) makeup.textContent = ui.no_leave;

    const days = get('days', node);
    days.replaceChildren(...plan.days.map((day) => {
      const listItem = document.createElement('li');
      listItem.className = 'chp-day';
      listItem.dataset.kind = day.kind;
      const label = document.createElement('span');
      label.textContent = ui.kinds[day.kind];
      listItem.append(time(day.date, true), label);
      return listItem;
    }));
    const feedback = createCopyFeedback({
      status: get('copied', node), field: get('share-url', node), copied: ui.copied,
    });
    get('share-section', node).hidden = false;
    get('share', node).addEventListener('click', () => {
      const url = new URL(location.href);
      url.search = new URLSearchParams({ year, leave: budget, start: plan.start, end: plan.end });
      url.hash = '';
      void feedback.copy(url.href);
    });
    return node;
  }

  function render() {
    const params = new URLSearchParams(location.search);
    const yearParam = params.get('year');
    const budgetParam = params.get('leave');
    const year = /^[1-9]\d{3}$/.test(yearParam ?? '') ? Number(yearParam) : latest;
    const budget = /^[0-3]$/.test(budgetParam ?? '') ? Number(budgetParam) : DEFAULT_BUDGET;
    const schedule = calendar.byYear.get(year);
    select.querySelector('[data-uncovered]')?.remove();
    if (!schedule) {
      const option = new Option(String(year), String(year));
      option.dataset.uncovered = '';
      select.prepend(option);
    }
    select.value = String(year);
    form.querySelector(`input[value="${budget}"]`).checked = true;
    get('results-year').textContent = year;
    const evidence = get('evidence');
    evidence.hidden = !schedule;
    if (schedule) {
      get('notice').href = schedule.official_url;
      get('published').dateTime = schedule.published_on;
      get('published').textContent = schedule.published_on;
    }

    const start = params.get('start');
    const end = params.get('end');
    const pinned = sharedPlan(calendar, year, budget, start, end);
    const plans = findPlans(calendar, year, budget);
    const status = get('status');
    if (!schedule) status.textContent = format(ui.no_calendar, { year });
    else if ((start !== null || end !== null) && !pinned) status.textContent = ui.bad_share;
    else status.textContent = '';
    status.hidden = !status.textContent;
    const cards = plans.filter((plan) => !pinned || plan.start !== pinned.start || plan.end !== pinned.end)
      .map((plan) => renderCard(plan, year, budget, false));
    if (pinned) cards.unshift(renderCard(pinned, year, budget, true));
    results.replaceChildren(...cards);
    get('live').textContent = schedule ? format(ui.results_count, { year, count: cards.length }) : '';
    if (languageLink) {
      const target = new URL(languageLink.href);
      target.search = location.search;
      languageLink.href = target.href;
    }
  }

  form.addEventListener('submit', (event) => event.preventDefault());
  form.addEventListener('change', () => {
    const values = new FormData(form);
    const url = new URL(location.href);
    url.search = new URLSearchParams({ year: values.get('year'), leave: values.get('leave') });
    url.hash = '';
    history.pushState(null, '', url);
    render();
  });
  window.addEventListener('popstate', render);
  render();
  form.hidden = false;
}
