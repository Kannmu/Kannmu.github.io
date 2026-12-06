const board = document.querySelector('.board');
if (!board) throw new Error('WFC-Spatial leaderboard markup is missing.');

document.documentElement.classList.add('has-leaderboard-js');

const tierInputs = [...board.querySelectorAll('input[name="board-tier"]')];
const runButtons = [...board.querySelectorAll('[data-run-toggle]')];

for (const button of runButtons) {
  const details = document.getElementById(button.getAttribute('aria-controls'));
  if (!details) continue;
  button.hidden = false;
  const sync = () => { button.setAttribute('aria-expanded', String(details.open)); };
  sync();
  details.addEventListener('toggle', sync);
  button.addEventListener('click', () => {
    details.open = !details.open;
    sync();
  });
}

function setTier(tier) {
  for (const row of board.querySelectorAll('tbody tr[data-board-tier]')) {
    row.hidden = row.dataset.boardTier !== tier;
  }
  for (const item of board.querySelectorAll('[data-board-tier].run-details, [data-board-tier].board-empty')) {
    const visible = item.dataset.boardTier === tier;
    item.hidden = !visible;
    if (!visible && item.matches('details')) item.open = false;
  }
}

for (const input of tierInputs) {
  input.addEventListener('change', () => {
    if (input.checked) setTier(input.value);
  });
}

const selected = tierInputs.find(input => input.checked) ?? tierInputs[0];
if (selected) setTier(selected.value);

board.addEventListener('click', event => {
  const row = event.target.closest('tbody tr[data-board-tier]');
  if (!row || !board.contains(row) || window.getSelection()?.toString() || event.target.closest('a,button,input,select,textarea')) return;
  row.querySelector('[data-run-toggle]:not([hidden])')?.click();
});

function positionMetricTip(wrap) {
  const tip = wrap.querySelector('.metric-help');
  if (!tip) return;
  const anchor = wrap.getBoundingClientRect();
  const margin = 8;
  const tipBox = tip.getBoundingClientRect();
  const left = Math.max(margin, Math.min(anchor.left, innerWidth - tipBox.width - margin));
  // Keep the edge touching the trigger so a mouse can cross onto the help
  // without briefly leaving both hover targets and dismissing it.
  const below = anchor.bottom;
  const top = below + tipBox.height <= innerHeight - margin
    ? below
    : Math.max(margin, anchor.top - tipBox.height);
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

for (const wrap of document.querySelectorAll('.metric-help-wrap')) {
  const show = () => {
    wrap.removeAttribute('data-tip-dismissed');
    positionMetricTip(wrap);
  };
  wrap.addEventListener('pointerenter', show);
  wrap.addEventListener('focusin', show);
}

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  const active = [...document.querySelectorAll('.metric-help-wrap')].find(wrap =>
    wrap.matches(':hover') || wrap.contains(document.activeElement));
  if (!active) return;
  active.dataset.tipDismissed = 'true';
  event.preventDefault();
});

function repositionVisibleTips() {
  for (const wrap of document.querySelectorAll('.metric-help-wrap:hover, .metric-help-wrap:focus-within')) {
    if (!wrap.hasAttribute('data-tip-dismissed')) positionMetricTip(wrap);
  }
}

addEventListener('resize', repositionVisibleTips, {passive: true});
addEventListener('scroll', repositionVisibleTips, {capture: true, passive: true});
