import { appendFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkSnapshots, createRequests, isToolId, refreshTools } from './core.mjs';
import { loadCollector as fromManifest, toolIds } from './manifest.mjs';

const usage = 'Usage: node scripts/tools/ai-radar/refresh.mjs [--check | --only id[,id...]]';
const workspace = fileURLToPath(new URL('../../../', import.meta.url));

function selection(args, allIds) {
  if (!args.length || (args.length === 1 && args[0] === '--check')) {
    return { check: args[0] === '--check', ids: allIds };
  }
  if (args.length === 2 && args[0] === '--only') {
    const ids = args[1].split(',');
    if (ids.every((id) => isToolId(id) && allIds.includes(id))) return { check: false, ids: [...new Set(ids)] };
    throw new Error(`Unknown or invalid tool ID in --only. Choose from: ${allIds.join(', ')}.`);
  }
  throw new Error(usage);
}

function safeMessage(value, token) {
  const text = String(value);
  return (token ? text.replaceAll(token, '[redacted]') : text).replace(/[\x00-\x1f\x7f]+/g, ' ').slice(0, 500);
}

export async function run(args, {
  root = workspace, allIds = toolIds, loadCollector = fromManifest, now, requests,
  githubOutput = process.env.GITHUB_OUTPUT, token = process.env.AI_RADAR_GITHUB_TOKEN, log = console,
} = {}) {
  const { check, ids } = selection(args, allIds);
  const results = check ? await checkSnapshots({ root, ids, allIds }) : await refreshTools({
    root, ids, allIds, loadCollector, now, requests: requests ?? createRequests({ token }),
  });
  const changed = [];
  let failures = 0;
  for (const result of results) {
    if (result.status === 'failed') {
      failures += 1;
      const label = `${result.stage}/${safeMessage(result.code, token)}`;
      const previous = result.hasPrevious ? '; kept the last validated snapshot' :
        result.previousProblem ? '; left the invalid previous snapshot untouched' : '';
      log.error(`${result.id}: ${label}: ${safeMessage(result.message, token)}${previous}`);
    } else {
      if (result.status === 'changed') changed.push(result.path);
      const repaired = result.previousProblem ? '; replaced an invalid previous snapshot' : '';
      log.log(`${result.id}: ${result.status} (${result.rows} rows)${repaired}`);
    }
  }
  if (check) {
    log.log(`AI Radar: ${results.length - failures}/${results.length} configurations and snapshots verified offline.`);
  } else {
    log.log(`AI Radar: ${changed.length} changed, ${results.length - changed.length - failures} unchanged, ${failures} failed.`);
    // Output the successful writes even when another collector failed and the CLI exits nonzero.
    if (githubOutput) await appendFile(githubOutput, `changed_paths=${changed.join(' ')}\n`, 'utf8');
  }
  return failures ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  run(process.argv.slice(2)).then((code) => { process.exitCode = code; }).catch((error) => {
    console.error(`AI Radar: ${safeMessage(error.message, process.env.AI_RADAR_GITHUB_TOKEN)}`);
    process.exitCode = 1;
  });
}
