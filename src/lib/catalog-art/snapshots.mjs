import { ink, fill, p, r, c, dot, solid, faint, round, sparkline, sample, columns, bars } from './svg.mjs';
import holidays from '../../data/site/china_holiday_planner.json' with { type: 'json' };
import weather from '../../data/site/china_trip_weather.json' with { type: 'json' };
import subscriptions from '../../data/site/ai_prices.json' with { type: 'json' };
import scout from '../../data/site/ai_model_scout.json' with { type: 'json' };
import oss from '../../data/site/ai_oss.json' with { type: 'json' };
import onnx from '../../data/site/ai_radar/browser-onnx-payload.json' with { type: 'json' };
import market from '../../data/site/camera_market.json' with { type: 'json' };
import journals from '../../data/site/research/journal-output-trends.json' with { type: 'json' };
import gguf from '../../data/site/ai_radar/gguf-size-planner.json' with { type: 'json' };
import wheels from '../../data/site/ai_radar/ai-wheel-coverage.json' with { type: 'json' };
import benchmarks from '../../data/site/ai_radar/evaluation-dataset-audit.json' with { type: 'json' };
import coverage from '../../data/site/ai_radar/ai-doi-metadata.json' with { type: 'json' };
import releases from '../../data/site/ai_radar/ai-sdk-release-gap.json' with { type: 'json' };
import pricing from '../../data/site/deepseek_prices.json' with { type: 'json' };

// Keep the tool and its article on the same archived camera series.
const prices = market.archive.series['fujifilm-x-pro3'];
const sizes = gguf.rows.filter(row => row.cells.repo === gguf.rows[0].cells.repo).slice(0, 9).map(row => row.cells.total_bytes);
const counts = journals.preview[0].counts;
const platforms = ['linux_x64', 'linux_arm64', 'windows_x64', 'windows_arm64', 'mac_arm64', 'mac_intel'];
const rates = pricing.api_offers.find(offer => Number.isFinite(offer.rates?.cachedInput))?.rates ?? pricing.api_offers[0].rates;
const costs = [rates.cachedInput, rates.input, rates.output].filter(Number.isFinite);
const gaps = releases.chart.slice(0, 4).map(row => row.value);
const months = weather.cities[0].months;
const holiday = holidays.featured[0].days;
const weekday = (new Date(holiday[0].date).getUTCDay() + 6) % 7;
const maxRain = Math.max(...months.map(m => m.rain_days)) || 1;
// Compare like with like: one plan, monthly billing, rankable USD quotes only.
const monthly = subscriptions.quotes.filter(q => q.rankable && q.cycle === 'month' && Number.isFinite(q.usd));
const offers = monthly.filter(q => q.plan === monthly[0].plan).map(q => q.usd).sort((a,b) => a-b);
const payload = onnx.rows.filter(row => row.cells.external_bytes > 0)
  .sort((a, b) => b.cells.payload_bytes - a.cells.payload_bytes)[0]?.cells;
const weight = payload ? round(84 * payload.external_bytes / payload.payload_bytes) : 0;
const models = sample(scout.models.filter(m => Number.isFinite(m.writing?.percentile) && Number.isFinite(m.price?.input)), 28);
const maxPrice = Math.max(...models.map(m => m.price.input)) || 1;

export const snapshots = {
  subscription: offers.length ? columns(sample(offers, 6)) : c(80, 28, 10) + p('M80 26v5m-2-3h4M80 38v8m-25 6v-6h50v6') + r(42, 54, 27, 16, 3) + r(92, 54, 27, 16, 3) + p('M49 62h12m37 0h13', ink),
  scatter: models.length ? p('M27 17v60h107') + models.map((m,i) => {
    const x = 33 + round(m.price.input / maxPrice * 94), y = 71 - round(m.writing.percentile * .51);
    return i ? solid(c(x,y,2.4),.52) : dot(x,y,3.2);
  }).join('') : p('M53 72h54M59 72V39h13v33m2 0V27h15v45m2 0V48h11v24') + p('M78 20h7', ink),
  gaps: columns(oss.projects.map(row => row.gapScore).filter(Number.isFinite).slice(0,7),10,5) + p('M26 80h108'),
  payload: r(30,21,100,54,5) + p('M30 34h100M39 28h2m5 0h2m5 0h2M80 41v11m-5-5 5 5 5-5') +
    solid(r(38,59,84,8,2),.6) + `<g class="${fill}" stroke-width="0">${r(38,59,weight,8,2)}</g>`,
  calendar: r(31,21,98,59,5) + p('M31 33h98M51 15v11m58-11v11') +
    `<g class="${fill}" stroke-width="0">${Array.from({ length: 21 }, (_, i) => {
      const day = holiday[i - weekday];
      const cell = r(37 + (i%7)*13,39 + Math.floor(i/7)*13,9,9,2);
      return day?.kind === 'leave' ? cell : solid(cell, day ? .61 : .1);
    }).join('')}</g>`,
  climate: months.map(({rain_days}, i) => {
    const height = round(32 * rain_days / maxRain);
    return solid(r(28 + i*9,75 - height,6,height,1),.35);
  }).join('') + sparkline(months.map(m => m.high_c),31,56,99,36),

  // Data instruments: each preview is scaled within one series, unit and time range.
  'camera-market': p('M27 38h9l5-8h14l5 8h8v29H27z') + c(48,52,10) + sparkline(prices,75,65,58,33),
  'price-history': faint(p('M30 24h100M30 48h100M30 72h100')) + sparkline(prices),
  annual: columns(counts,12,5) + p('M28 80h104'),
  'token-rates': columns(costs,18,8) + faint(p('M33 24h94M33 49h94M33 75h94')),
  benchmarks: columns(benchmarks.chart.slice(0,10).map(row => row.value),8,4) + p('M22 18v61h116'),
  coverage: bars(coverage.chart.slice(0,4).map(row => row.value), { percent: true }) + p('M27 22v53',ink),
  quants: bars(sizes) + p('M34 14h90m0-3v6m-90-6v6',ink),
  wheels: wheels.rows.slice(0,5).map(({cells}, y) => platforms.map((key,x) =>
    solid(r(34+x*16,17+y*13,12,10,2),cells[key] === 'No wheel' ? .1 : .65)).join('')).join('') + p('M82 12h12',ink),
  'release-gap': gaps.map((value,i) => {
    const end = 38 + round(84 * value / (Math.max(...gaps) || 1)), y = 24 + i*16;
    return faint(p(`M33 ${y}h95`)) + p(`M38 ${y}H${end}`) + solid(c(38,y,3)) + solid(c(end,y,4));
  }).join('') + p('M38 18v60',ink),
};
