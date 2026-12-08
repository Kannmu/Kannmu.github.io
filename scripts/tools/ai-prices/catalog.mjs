export const site = 'https://kannmu.com/tools/ai-prices/';
export const maxQuoteAgeDays = 3;
export const maxFxAgeDays = 7;

export const providers = [
  { id: 'gemini', name: 'Gemini', company: 'Google', defaultPlan: 'gemini-pro',
    url: 'https://gemini.google/subscriptions/',
    plans: [
      ['gemini-plus', 'Google AI Plus'], ['gemini-pro', 'Google AI Pro'],
      ['gemini-ultra-5', 'Google AI Ultra 5×'], ['gemini-ultra-20', 'Google AI Ultra 20×'],
    ] },
  { id: 'claude', name: 'Claude', company: 'Anthropic', defaultPlan: 'claude-pro',
    url: 'https://claude.com/pricing',
    plans: [['claude-pro', 'Claude Pro'], ['claude-max', 'Claude Max'], ['claude-ultra', 'Claude Ultra']] },
  // Preserve the published IDs used in shared URLs, CSV, and historical data.
  { id: 'codex', name: 'ChatGPT', company: 'OpenAI', defaultPlan: 'codex-plus',
    url: 'https://chatgpt.com/pricing/',
    plans: [
      ['chatgpt-go', 'ChatGPT Go'], ['codex-plus', 'ChatGPT Plus'], ['codex-pro-100', 'ChatGPT Pro 100'],
      ['codex-pro-200', 'ChatGPT Pro 200'], ['codex-pro-500', 'ChatGPT Pro 500'],
    ] },
].map(({ plans, ...provider }) => ({ ...provider, plans: plans.map(([id, name]) => ({ id, name })) }));

// Each target must preserve its storefront path AND match its expected currency.
// Membership here is not evidence that a plan is offered in that country.
export const targets = Object.fromEntries(`
US USD en-US; CA CAD en-CA; GB GBP en-GB; IE EUR en-GB; AU AUD en-AU; NZ NZD en-AU;
DE EUR de; FR EUR fr; ES EUR es; IT EUR it; PT EUR pt-PT; NL EUR nl; BE EUR fr;
AT EUR de; CH CHF de; SE SEK sv; NO NOK no; DK DKK da; FI EUR fi; PL PLN pl;
CZ CZK cs; RO RON ro; TR TRY tr; UA UAH uk; ZA ZAR en; IL ILS he; AE AED en;
SA SAR ar; EG EGP ar; IN INR en-IN; ID IDR id; PH PHP en; MY MYR en;
SG SGD en; TH THB th; VN VND vi; JP JPY ja; KR KRW ko; TW TWD zh-TW;
HK HKD zh-HK; BR BRL pt-BR; MX MXN es-419; CL CLP es-419; CO COP es-419;
PE PEN es-419; AR ARS es-419; PK PKR en; BD BDT en; NG NGN en; KE KES en
`.trim().split(';').map((entry) => {
  const [market, currency, language] = entry.trim().split(/\s+/);
  return [market, { currency, language }];
}));

// ISO 3166-1 code list. Unmonitored entries are explicitly unknown, never estimated.
export const marketCodes = `
AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ
CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR
GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP
KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ
NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ
TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW
`.trim().split(/\s+/);

const en = new Intl.DisplayNames(['en'], { type: 'region' });
const zh = new Intl.DisplayNames(['zh-CN'], { type: 'region' });
export const markets = marketCodes.map((code) => ({ code, en: en.of(code), zh: zh.of(code) }));

export const fxSource = 'https://frankfurter.dev/';
export const fxUrl = `https://api.frankfurter.dev/v2/rates?base=USD&quotes=${
  [...new Set(['CNY', ...Object.values(targets).map(({ currency }) => currency)])].filter((code) => code !== 'USD').sort().join(',')}`;

export const geminiUrl = (market) => market === 'US' ? providers[0].url
  : `https://gemini.google/${market.toLowerCase()}/subscriptions/?hl=${targets[market].language}`;

export const help = {
  'claude-pro': 'https://support.claude.com/en/articles/8325606-what-is-the-pro-plan',
  'claude-pricing': 'https://claude.com/pricing',
  'claude-max': 'https://support.claude.com/en/articles/11049741-what-is-the-max-plan',
  'claude-ultra': 'https://support.claude.com/en/articles/17728952-what-is-the-ultra-plan',
  'chatgpt-go': 'https://learn.chatgpt.com/docs/pricing.md?surface=cli',
  'codex-plus': 'https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus',
  'codex-pro': 'https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers',
};

export const appIds = { claude: '6473753684', codex: '6448311069' };
export const appleUrl = (provider, market) =>
  `https://apps.apple.com/${market.toLowerCase()}/app/id${appIds[provider]}?l=en`;

const googleBlog = 'https://blog.google/products-and-platforms/products/google-one/';
const historical = [
  ['gemini-plus', 'US', 'USD', 7.99, '2026-01-27', `${googleBlog}google-ai-plus-availability/`],
  ['gemini-plus', 'JP', 'JPY', 1200, '2026-01-28', 'https://blog.google/intl/ja-jp/company-news/technology/google-ai-plus/'],
  ['gemini-ultra-20', 'US', 'USD', 249.99, '2025-05-20', `${googleBlog}google-ai-ultra/`],
  ['claude-pro', 'US', 'USD', 20, '2023-09-07', 'https://www.anthropic.com/news/claude-pro'],
  ['claude-pro', 'GB', 'GBP', 18, '2023-09-07', 'https://www.anthropic.com/news/claude-pro'],
  ['codex-pro-200', null, 'USD', 200, '2024-12-05', 'https://openai.com/index/introducing-chatgpt-pro/'],
  ['chatgpt-go', 'US', 'USD', 8, '2026-01-16', 'https://openai.com/index/introducing-chatgpt-go/'],
];
export const documentedHistory = historical.map(([plan, market, currency, amount, date, source]) => ({
  plan, market, currency, amount, date, source, channel: 'web', cycle: 'month', event: 'announcement',
}));
