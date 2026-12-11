import { readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseApple, parseGemini, parseHelp } from './adapters.mjs';
import { appleUrl, fxUrl, geminiUrl, help, providers, site, targets } from './catalog.mjs';
import { mergeSnapshot, parseRates, shouldPublish, snapshotText, validateSnapshot } from './snapshot.mjs';

const output = fileURLToPath(new URL('../../../src/data/site/ai_prices.json', import.meta.url));
const ua = `KannmuPriceTracker/1.0 (+${site})`;
const maxPayload = 6 * 1024 * 1024;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchText(url) {
  const initial = new URL(url);
  let target = initial;
  const signal = AbortSignal.timeout(16_000);
  for (let redirects = 0; redirects < 5; redirects += 1) {
    const response = await fetch(target, { redirect: 'manual', signal, headers: { 'User-Agent': ua, 'Accept-Language': 'en-US,en;q=0.8' } });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      const next = new URL(response.headers.get('location') || '', target);
      if (initial.origin !== next.origin || next.href === target.href) throw new Error('Unexpected redirect');
      target = next;
      continue;
    }
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new Error(`HTTP ${response.status}`);
    }
    const buffer = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > maxPayload) throw new Error('Source exceeded size limit');
      buffer.push(chunk);
    }
    return { text: Buffer.concat(buffer).toString('utf8'), url: target.href };
  }
  throw new Error('Too many redirects');
}

async function pull({ id, url, parse }) {
  try {
    const response = await fetchText(url);
    const rows = parse(response.text, response.url);
    if (!rows.length) throw new Error('No unambiguous prices');
    return { id, url: response.url, rows };
  } catch (error) {
    console.warn(`${id}: ${error.message}`);
    return { id, url, rows: [] };
  }
}

async function pool(items, limit) {
  let cursor = 0;
  const results = [];
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await pull(items[index]);
      if (cursor < items.length) await wait(180);
    }
  }));
  return results;
}

async function previousSnapshot() {
  try { return validateSnapshot(JSON.parse(await readFile(output, 'utf8'))); }
  catch (error) { if (error.code !== 'ENOENT') throw error; return null; }
}

async function main() {
  const previous = await previousSnapshot();
  if (process.argv.includes('--check')) {
    if (!previous?.quotes.length) throw new Error('No checked-in subscription snapshot');
    if (JSON.stringify(previous.providers) !== JSON.stringify(providers)) throw new Error('Snapshot provider catalog is out of date');
    console.log(`${previous.quotes.length} current offers and ${previous.history.length} historical observations verified.`);
    return;
  }
  const marketCodes = Object.keys(targets);
  const checkedAt = new Date().toISOString();
  const [google, apple, references, rates] = await Promise.all([
    pool(marketCodes.map((market) => ({ id: `gemini/${market}`, url: geminiUrl(market),
      parse: (html, url) => parseGemini(html, url, market) })), 3),
    pool(marketCodes.flatMap((market) => ['claude', 'codex'].map((provider) => ({ id: `${provider}/ios/${market}`,
      url: appleUrl(provider, market), parse: (html, url) => parseApple(html, url, market, provider) }))), 3),
    pool(Object.entries(help).map(([id, url]) => ({
      id, url, parse: (html) => parseHelp(html, id),
    })), 2),
    fetchText(fxUrl).then(({ text }) => parseRates(JSON.parse(text), checkedAt)).catch((error) => {
      console.warn(`FX: ${error.message}; keeping the last rates`);
      return {};
    }),
  ]);
  const results = [...google, ...apple, ...references];
  if (!results.some((result) => result.rows.length)) throw new Error('No source verified; keeping the published snapshot');
  const next = mergeSnapshot(previous, results, rates, checkedAt);
  const changed = shouldPublish(previous, next);
  if (!process.argv.includes('--dry-run') && changed) {
    const temporary = `${output}.${process.pid}.tmp`;
    await writeFile(temporary, snapshotText(next));
    await rename(temporary, output);
  }
  console.log(`${next.coverage.succeeded}/${next.coverage.attempted} sources verified; ${next.quotes.length} offers; ${next.history.length} history points; ${Object.keys(next.fx.rates).length} FX quotes.`);
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
