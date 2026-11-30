import { load } from 'cheerio';
import { appIds, geminiUrl, targets } from './catalog.mjs';

const tidy = (value) => value.normalize('NFKC').replace(/[\u061c\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim();

export function readAmount(value) {
  const normalized = tidy(value).replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15))
    .replace(/٫/g, '.').replace(/٬/g, ',').replace(/[’']/g, ' ');
  const chunks = normalized.match(/\d[\d., ]*/g);
  if (chunks?.length !== 1 || /[-−]|%/.test(normalized)) return null;
  let digits = chunks[0].trim();
  const decimal = /[.,](\d{1,2})$/.exec(digits);
  if (decimal) digits = digits.slice(0, decimal.index);
  if (!/^\d+$|^\d{1,3}([., ])(?:\d{2,3}\1)*\d{3}$/.test(digits)) return null;
  const result = Number(digits.replace(/\D/g, '') + (decimal ? `.${decimal[1]}` : ''));
  return Number.isFinite(result) && result > 0 && result < 1e9 ? result : null;
}

function readStoreAmount(value, currency) {
  if (currency === 'IDR') {
    const compact = /^(?:Rp|IDR)\s*(\d+(?:,\d{1,3})?)\s*(ribu|juta)$/i.exec(tidy(value));
    if (compact) {
      const amount = Math.round(Number(compact[1].replace(',', '.')) * (compact[2].toLowerCase() === 'juta' ? 1e6 : 1e3));
      return amount > 0 && amount < 1e9 ? amount : null;
    }
    if (/ribu|juta/i.test(value)) return null;
  }
  return readAmount(value);
}

const currencySigns = {
  USD: /\$|US\s?\$/i, CAD: /(?:CA\$|C\$|\$CA)/i, AUD: /(?:AU\$|A\$|\$AU)/i,
  NZD: /(?:NZ\$|\$NZ)/i, SGD: /S(?:G)?\$|\$S(?:G)?/i, HKD: /HK\$|\$HK/i,
  TWD: /NT\$|\$NT/i, MXN: /MX\$|\$MX/i, EUR: /€/, GBP: /£/, CHF: /\bFr\.?\s*\d/i,
  SEK: /\bkr\b/i, NOK: /\bkr\b/i, DKK: /\bkr\b/i, PLN: /zł/i, CZK: /Kč/i,
  RON: /\blei\b/i, TRY: /₺/, UAH: /₴/, ZAR: /\bR\s*\d/, ILS: /₪/,
  AED: /د\.\s?إ/, SAR: /ر\.\s?س/, EGP: /ج\.\s?م/,
  INR: /₹/, IDR: /\bRp\s*\d/i, PHP: /₱/, MYR: /\bRM\s*\d/i, THB: /฿/,
  VND: /[₫đ]/i, JPY: /¥|円/, KRW: /₩|원/, BRL: /R\$/i, PEN: /S\//i,
  PKR: /₨/, BDT: /৳/, NGN: /₦/, KES: /\bKSh/i,
};

// Apple sometimes drops the local dollar prefix; only trust bare $ in known
// dollar storefronts, with the app ID and storefront verified separately.
const appleBareDollar = new Set(['US', 'CA', 'AU', 'NZ', 'SG', 'HK', 'TW', 'MX', 'CL', 'CO']);
function hasCurrency(raw, currency, appleMarket) {
  const value = tidy(raw);
  const codes = value.match(/(?<![A-Z])[A-Z]{3}(?![A-Z])/g) || [];
  const conflicting = codes.some((code) => code !== currency && Object.values(targets).some((target) => target.currency === code));
  if (conflicting) return false;
  return codes.includes(currency) || Boolean(currencySigns[currency]?.test(value)) ||
    (appleBareDollar.has(appleMarket) && /^\$\s*\d[\d., ]*$/.test(value));
}

const samePage = (url, expected) => {
  try {
    const actual = new URL(url);
    return actual.origin === expected.origin && actual.pathname.replace(/\/$/, '') === expected.pathname.replace(/\/$/, '');
  } catch { return false; }
};

function goodPrice(offer) {
  return offer && Number.isFinite(offer.amount) && offer.amount > 0;
}

const monthly = /\/\s*(?:month|mois|m[eê]s|monat|maand|mese|bulan|ay\b|månad|måned|mnd|md\.|mies|měs|lun|kk\b|hónap|tháng|місяц|міс\.|เดือน|月|個月|개월|월|شهر)|\b(?:ayda|monthly|per month|por mes)\b|per måned|pr\.\s*måned|měsíčně|kuukaudessa|на місяць|شهري|في الشهر|每月|月額|חודש/u;
const offer = (plan, market, currency, amount, cycle = 'month', channel = 'web') => ({ plan, market, currency, amount, cycle, channel });

export function parseGemini(html, url, market) {
  const expected = new URL(geminiUrl(market));
  const $ = load(html);
  const storefront = $('a[href="#select-region"] img[src*="/region-flags/svg/"]').first().attr('src');
  if (!samePage(url, expected) || !samePage($('link[rel="canonical"]').attr('href'), expected) ||
      !storefront?.endsWith(`/${market}.svg`)) throw new Error('market or canonical did not match');
  const { currency } = targets[market];
  function amountAt(price, context) {
    if (!price.length || !monthly.test(tidy(context).toLowerCase()) || !hasCurrency(context, currency)) return null;
    if (price.closest('s, del, strike, [hidden]').length) return null;
    return readAmount(price.find('.price-amount').text());
  }
  const quotes = [];
  $('[class*="_cardPricing_"]').each((_, section) => {
    const card = $(section).closest('[class^="_card_"], [class*=" _card_"]');
    const title = tidy(card.find('[class*="_cardLogoText_"]').first().contents().filter((_, child) => child.type === 'text').text());
    const plan = /^Google AI (Plus|Pro|Ultra)$/i.exec(title)?.[1]?.toLowerCase();
    if (!plan) return;
    if (plan !== 'ultra') {
      const tag = $(section).find('[class*="_cardPricingTitle_"]');
      const price = tag.find('.price');
      const eyebrow = tidy($(section).find('[class*="_cardPricingEyebrow_"]').text());
      if (tag.length === 1 && price.length === 1 && !eyebrow && $(section).find('.price').length === 1) {
        quotes.push(offer(`gemini-${plan}`, market, currency, amountAt(price, tag.text())));
      }
      return;
    }
    // The headline is "starting at". Read the labeled tiers below it instead.
    $(section).find('.price').each((__, element) => {
      const price = $(element);
      if (price.closest('[class*="_cardPricingTitle_"]').length) return;
      let suffix = '';
      for (let sibling = element.next; sibling && sibling.name !== 'br'; sibling = sibling.next) {
        if ($(sibling).hasClass('price')) break;
        suffix += sibling.type === 'text' ? sibling.data : $(sibling).text();
      }
      const label = tidy(suffix.toLowerCase());
      const tier = /(?:^|[^\d])(20|5)\s*(?:x|×|倍|배|gấp|-?mal|раз|fold|kali|uli|kat|เท่า|daha|tijden|veces|ganger|مرات?|مرة)|(?:gấp| פי)\s*(20|5)\b|\b(20|5)\s+разів/u.exec(label);
      if (tier) quotes.push(offer(`gemini-ultra-${tier[1] || tier[2] || tier[3]}`, market, currency, amountAt(price, price.text() + suffix)));
    });
  });
  return unique(quotes.filter(goodPrice));
}

function unique(quotes) {
  const groups = new Map();
  for (const row of quotes) {
    const key = `${row.plan}/${row.cycle}`;
    const group = groups.get(key) || new Map();
    group.set(row.amount, row);
    groups.set(key, group);
  }
  return [...groups.values()].flatMap((group) => group.size === 1 ? [...group.values()] : []);
}

const applePlans = {
  claude: new Map([
    ['Claude Pro - Monthly', ['claude-pro', 'month']], ['Claude Pro - Annual', ['claude-pro', 'year']],
    ['Claude Max - Monthly', ['claude-max', 'month']], ['Claude Ultra - Monthly', ['claude-ultra', 'month']],
  ]),
  codex: new Map([
    ['ChatGPT Go', ['chatgpt-go', 'listed']],
    ['ChatGPT Plus', ['codex-plus', 'listed']], ['ChatGPT Pro 100', ['codex-pro-100', 'listed']],
    ['ChatGPT Pro 200', ['codex-pro-200', 'listed']], ['ChatGPT Pro 500', ['codex-pro-500', 'listed']],
  ]),
};

export function parseApple(html, url, market, provider) {
  const $ = load(html);
  const path = new RegExp(`^/${market.toLowerCase()}/app/(?:[^/]+/)?id${appIds[provider]}/?$`);
  const canonical = $('link[rel="canonical"]').attr('href');
  if (![url, canonical].every((candidate) => {
    try { const parsed = new URL(candidate); return parsed.origin === 'https://apps.apple.com' && path.test(parsed.pathname); }
    catch { return false; }
  })) throw new Error('Apple storefront or app ID did not match');

  const quotes = [];
  const { currency } = targets[market];
  $('details').filter((_, item) => $(item).children('summary').length).find('ul > li .text-pair').each((_, item) => {
    const fields = $(item).children('span');
    const name = tidy(fields.eq(0).text());
    const price = tidy(fields.eq(1).text());
    const plan = applePlans[provider].get(name);
    if (fields.length !== 2 || !plan || !hasCurrency(price, currency, market)) return;
    const amount = readStoreAmount(price, currency);
    if (amount !== null) quotes.push(offer(plan[0], market, currency, amount, plan[1], 'ios'));
  });
  if (provider === 'claude') return unique(quotes);
  return [...new Set(quotes.map(({ plan }) => plan))].map((plan) => {
    const matches = quotes.filter((item) => item.plan === plan);
    const amounts = [...new Set(matches.map(({ amount }) => amount))].sort((a, b) => a - b);
    // The store may list two identically named Plus purchases without periods.
    // Keep both storefront amounts, with no monthly inference or rank.
    return { ...matches[0], amount: amounts.length === 1 ? amounts[0] : null, amounts };
  });
}

function pageText($, node) {
  const block = $(node);
  block.find('script, style, template').remove();
  return tidy(block.text());
}

export function parseHelp(html, id) {
  const $ = load(html);
  if (id === 'chatgpt-go') {
    const checkout = new URL('https://chatgpt.com/plans/go/');
    const quotes = $('pricingcard[name="Go"][interval="/month"]').map((_, card) => {
      const price = $(card).attr('price') ?? '';
      if (samePage($(card).attr('ctahref'), checkout) && /^\$\d+(?:\.\d{1,2})?$/.test(price)) {
        return offer(id, null, 'USD', readAmount(price));
      }
    }).get();
    return unique(quotes.filter(goodPrice));
  }
  const main = $('main').first();
  const text = pageText($, main.length ? main : $('body'));
  const usd = (plan, price, market = null, cycle = 'month') => offer(plan, market, 'USD', price && readAmount(price), cycle);
  const money = '(\\d+(?:\\.\\d{1,2})?)';
  const capture = (regex) => regex.exec(text)?.[1];
  switch (id) {
    case 'claude-pro':
      return [usd(id, capture(new RegExp(`Pro plan is available for \\$${money} per month \\(US\\)`, 'i')), 'US')].filter(goodPrice);
    case 'claude-pricing':
      return [usd('claude-pro', capture(new RegExp(`annual subscription(?: discount)?\\s*\\(\\$${money} billed up[ -]?front`, 'i')), null, 'year')].filter(goodPrice);
    case 'claude-max':
    case 'claude-ultra': {
      const tier = id.split('-')[1];
      return [usd(id, capture(new RegExp(`${tier} plan is available for \\$${money} per month`, 'i')))].filter(goodPrice);
    }
    case 'codex-plus':
      return [usd(id, capture(new RegExp(`Price:\\s*\\$${money}/month\\s*\\(billed monthly\\)`, 'i')))].filter(goodPrice);
    case 'codex-pro': {
      const quotes = [];
      $('table').filter((_, table) => /monthly price\s*\(USD\)/i.test($(table).text())).find('tr').each((_, row) => {
        const cells = $(row).find('td');
        const tier = /^Pro (100|200|500)$/.exec(tidy(cells.eq(0).text()))?.[1];
        const price = tidy(cells.eq(1).text());
        if (tier && /^\$\d+(?:\.\d{1,2})?$/.test(price)) quotes.push(usd(`codex-pro-${tier}`, price));
      });
      return unique(quotes.filter(goodPrice));
    }
    default: throw new Error(`Unsupported source: ${id}`);
  }
}
