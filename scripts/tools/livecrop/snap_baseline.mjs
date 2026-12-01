// Offline adapter for the deployed model. Requires Node 18+; does not use HTTP.
import {createHash, webcrypto} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {readFile, writeFile} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {suggestAuto} from '../../../docs/tools/livecrop/auto-search.mjs';
import {SIDE} from '../../../docs/tools/livecrop/engine.mjs';

const site = new URL('../../../docs/tools/livecrop/', import.meta.url);
const manifestUrl = new URL('auto-model.json', site);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const digestPattern = /^[a-f0-9]{64}$/;
const releasedSha = '8cddf8f30c7b6161aa3aa9719ec4910c585bfd4104b9b1e4d534fb4df4ead765';

async function run(input, output) {
  const manifest = await readFile(manifestUrl);
  const meta = JSON.parse(manifest);
  if (meta.sha256 !== releasedSha || meta.artifact !== `auto-critic-${releasedSha.slice(0, 12)}.bin`) {
    throw Error('local manifest does not point to the frozen v3.0.0 baseline');
  }
  const weightsUrl = new URL(meta.artifact, site);
  if (!globalThis.crypto) Object.defineProperty(globalThis, 'crypto', {value: webcrypto});
  // Use the browser loader (including its validation) with strictly local files.
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (url.href === manifestUrl.href) return new Response(manifest);
    if (url.href === weightsUrl.href) return new Response(await readFile(weightsUrl));
    throw Error(`unexpected baseline resource: ${url}`);
  };
  const seen = new Set(), rows = [];
  let lineNo = 0;
  try {
    const lines = createInterface({input: createReadStream(input, {encoding: 'utf8'}), crlfDelay: Infinity});
    for await (const line of lines) {
      lineNo++;
      if (!line.trim()) continue;
      try {
        const {id, w, h, rgba, sha256: sourceSha, proxy_sha256: proxySha} = JSON.parse(line);
        if (typeof id !== 'string' || !id.trim() || seen.has(id)) throw Error('invalid or duplicate id');
        if (typeof sourceSha !== 'string' || !digestPattern.test(sourceSha)) throw Error('missing source SHA-256');
        if (typeof rgba !== 'string') throw Error('missing RGBA proxy');
        const pixels = Buffer.from(rgba, 'base64');
        if (pixels.length !== SIDE * SIDE * 4 || pixels.toString('base64') !== rgba) throw Error('invalid RGBA base64');
        if (proxySha !== undefined && sha256(pixels) !== proxySha) throw Error('proxy SHA-256 mismatch');
        const {choices, candidates} = await suggestAuto(pixels, w, h);
        seen.add(id);
        rows.push(JSON.stringify({id, sha256: sourceSha, model_sha256: releasedSha, candidates,
          choices: choices.map(({quad, ratio, score}) => ({quad, ratio, score}))}));
      } catch (error) {
        throw Error(`${input}:${lineNo}: ${error.message}`);
      }
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
  if (!rows.length) throw Error('proxy manifest is empty');
  await writeFile(output, `${rows.join('\n')}\n`, {encoding: 'utf8', flag: 'wx'});
  console.error(`Scored ${rows.length} photos with deployed model ${releasedSha.slice(0, 12)}`);
}

const args = process.argv.slice(2);
if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) {
  console.log('Usage: node snap_baseline.mjs PROXIES.jsonl BASELINE.jsonl');
} else if (args.length !== 2) {
  console.error('Usage: node snap_baseline.mjs PROXIES.jsonl BASELINE.jsonl');
  process.exitCode = 2;
} else {
  try { await run(...args); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
