import { copyText, syncToolLanguageLinks } from '../shared/runtime.js';
import { parseAmount, quote, readState, stateURL } from './core.mjs';

const byId = id => document.getElementById(id);
const bootstrap = byId('fx-bootstrap');
if (bootstrap) setup(JSON.parse(bootstrap.textContent));

function setup({ bounds, currencies, windows, copy }) {
  if (!currencies.length) return;
  const form = byId('fx-form');
  const currency = byId('fx-currency');
  const mode = byId('fx-mode');
  const amount = byId('fx-amount');
  const days = byId('fx-days');
  const readout = byId('fx-readout');
  const error = byId('fx-error');
  const share = byId('fx-share');
  const shareField = byId('fx-share-field');
  const copyButton = byId('fx-copy');
  const copyStatus = byId('fx-copy-status');
  const locale = document.documentElement.lang;
  const money = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const digits = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const rates = new Intl.NumberFormat(locale, { maximumFractionDigits: 8 });
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  const valueText = n => n > 0 && n < .005 ? `<${money.format(.01)}` : money.format(n);
  const row = () => currencies.find(entry => entry.code === currency.value);

  function loadParams() {
    const state = readState(new URLSearchParams(window.location.search), currencies, bounds);
    currency.value = state.currency;
    mode.value = state.mode;
    amount.value = state.amount;
    days.value = state.days;
  }

  function render() {
    const value = parseAmount(amount.value, bounds);
    const isValid = value !== null && amount.validity.valid;
    byId('fx-unit').textContent = mode.value === 'to-cny' ? currency.value : 'CNY';
    // Keep the error available as an input description when users return to the field.
    amount.setAttribute('aria-invalid', String(!isValid));
    amount.setAttribute('aria-describedby', isValid ? 'fx-bounds' : 'fx-bounds fx-error');
    if (error.hidden !== isValid) {
      error.hidden = isValid;
      error.textContent = isValid ? '' : copy.invalid;
    }
    readout.hidden = !isValid;
    copyButton.disabled = !isValid;
    share.hidden = !isValid;
    shareField.hidden = true;
    copyStatus.textContent = '';
    if (!isValid) return;

    const result = quote(row(), value, mode.value, days.value);
    const windowData = windows[days.value];
    const { outputUnit, inputUnit } = result;
    byId('fx-result').textContent = `${valueText(result.current)} ${outputUnit}`;
    byId('fx-equation').textContent = `${digits.format(value)} ${inputUnit} × ${rates.format(result.rate)} ${outputUnit}/${inputUnit}`;
    byId('fx-range').textContent = `${valueText(result.min)} – ${valueText(result.max)} ${outputUnit}`;
    byId('fx-marker').style.insetInlineStart = `${result.position}%`;
    const template = mode.value === 'to-cny' ? copy.cheaper : copy.buyingPower;
    byId('fx-gap').textContent = result.min === result.max ? copy.stable
      : result.gap === 0 ? '' : template.replace('{gap}', `${valueText(result.gap)} ${outputUnit}`);
    const count = `${digits.format(windowData.observation_count)} ${copy.observations}`;
    const start = new Date(windowData.start);
    const end = new Date(windowData.end);
    const range = dates.formatRange?.(start, end) ?? `${dates.format(start)} – ${dates.format(end)}`;
    byId('fx-window').textContent = `${range} (${count})`;

    const state = { currency: currency.value, mode: mode.value, days: days.value, amount: value };
    const link = stateURL(window.location.href, state);
    share.href = link.href;
    syncToolLanguageLinks(link);
    if (link.href !== window.location.href) {
      try {
        window.history.replaceState(window.history.state, '', link);
      } catch {
        // The share and language links still work if history writes are limited.
      }
    }
  }

  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('input', render);
  byId('fx-swap').addEventListener('click', () => {
    mode.value = mode.value === 'to-cny' ? 'from-cny' : 'to-cny';
    render();
  });
  for (const button of form.querySelectorAll('[data-fx-sample]')) {
    button.addEventListener('click', () => {
      mode.value = 'to-cny';
      amount.value = row().sample[button.dataset.fxSample].local;
      render();
    });
  }
  copyButton.addEventListener('click', async () => {
    try {
      await copyText(share.href);
      copyStatus.textContent = copy.copied;
    } catch {
      shareField.value = share.href;
      shareField.hidden = false;
      shareField.focus();
      shareField.select();
    }
  });
  window.addEventListener('popstate', () => {
    loadParams();
    render();
  });
  window.addEventListener('hashchange', () => {
    share.href = window.location.href;
    syncToolLanguageLinks(new URL(window.location.href));
  });
  loadParams();
  render();
  byId('fx-calculator').hidden = false;
}
