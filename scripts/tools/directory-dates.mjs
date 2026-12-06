import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const catalogPath = 'docs/_data/tools.json';
const outputPath = 'docs/_data/tool_updates.json';
const historyRoots = ['docs/tools/', 'docs/_data/', 'docs/_includes/', 'docs/_layouts/'];
const directoryFiles = new Set([catalogPath, outputPath, 'docs/_data/tool_editorial_en.yml']);

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
}

function isoSeconds(date) {
  return date.toISOString().replace(/\.000Z$/, 'Z');
}

function publishedRoute(url) {
  const path = url?.split(/[?#]/, 1)[0];
  if (path?.startsWith('/') && !path.startsWith('//') && path.length > 1) return `docs${path}`;
}

function trackedPaths(tools) {
  const ids = new Set(tools.map(tool => tool.id));
  const additionalPaths = new Map();
  for (const tool of tools) {
    const routes = [tool.url, ...Object.values(tool.localized_urls ?? {})].map(publishedRoute).filter(Boolean);
    for (const path of new Set([...routes, ...(tool.update_paths ?? [])])) {
      if (!additionalPaths.has(path)) additionalPaths.set(path, new Set());
      additionalPaths.get(path).add(tool.id);
    }
  }

  function owners(path) {
    if (directoryFiles.has(path) || /^docs\/tools\/[^/]+\/README\.md$/.test(path)) return [];
    const result = new Set(additionalPaths.get(path));
    const slashes = path.matchAll(/\//g);
    for (const { index } of slashes) {
      for (const id of additionalPaths.get(path.slice(0, index + 1)) ?? []) result.add(id);
    }

    const routeId = /^docs\/tools\/([^/]+)\//.exec(path)?.[1];
    if (ids.has(routeId)) result.add(routeId);

    // Jekyll data uses underscored names at the root and dash-separated names
    // in sections such as research and AI Radar; includes/layouts use tool IDs.
    const data = /^docs\/_data\/(?:[^/]+\/)*([^/]+)\.(?:json|ya?ml|csv|tsv)$/.exec(path)?.[1];
    if (data) {
      const dataId = data.replaceAll('_', '-');
      if (ids.has(dataId)) result.add(dataId);
      else {
        const copyId = data.replace(/_(?:copy|ui)$/, '').replaceAll('_', '-');
        if (ids.has(copyId)) result.add(copyId);
      }
    }
    const template = /^docs\/_(?:includes|layouts)\/(?:[^/]+\/)*([^/]+)\.[^./]+$/.exec(path)?.[1];
    if (ids.has(template)) result.add(template);
    return result;
  }

  return { owners, pathspecs: [...new Set([...historyRoots, ...additionalPaths.keys()])] };
}

export function collectUpdates(root, tools, stagedAt) {
  if (git(root, 'rev-parse', '--is-shallow-repository').trim() === 'true') {
    throw new Error('Tool update dates require a full Git history (checkout fetch-depth: 0).');
  }
  const { owners, pathspecs } = trackedPaths(tools);
  const dates = new Map();
  if (stagedAt !== undefined) {
    const date = new Date(stagedAt);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(stagedAt) || Number.isNaN(date.valueOf()) || isoSeconds(date) !== stagedAt) {
      throw new Error('--staged-at requires a whole-second UTC timestamp (YYYY-MM-DDTHH:mm:ssZ).');
    }
    // The index, not the worktree, holds the snapshots verified by the workflow.
    for (const path of git(root, 'diff', '--cached', '--name-only', '-z', '--no-renames').split('\0')) {
      for (const id of owners(path)) dates.set(id, stagedAt);
    }
  }

  // Scan once for every tool. Compare merges to the first parent: a merge only
  // counts if it actually changed a tool on the site's publication branch.
  const history = git(root, '--literal-pathspecs', 'log', '--first-parent', '--diff-merges=first-parent',
    '--root', '--format=%x00@%ct', '--name-only', '-z', '--no-renames', 'HEAD', '--', ...pathspecs);
  let timestamp;
  for (const record of history.split('\0')) {
    if (record.startsWith('@')) {
      timestamp = isoSeconds(new Date(Number(record.slice(1)) * 1000));
    } else if (record) {
      for (const id of owners(record.replace(/^\n/, ''))) {
        if (!dates.has(id)) dates.set(id, timestamp);
      }
      if (dates.size === tools.length) break;
    }
  }
  return Object.fromEntries([...dates.keys()].sort().map(id => [id, dates.get(id)]));
}

function main(args) {
  if (args.length && (args.length !== 2 || args[0] !== '--staged-at')) {
    throw new Error('Usage: node scripts/tools/directory-dates.mjs [--staged-at YYYY-MM-DDTHH:mm:ssZ]');
  }
  const root = git(process.cwd(), 'rev-parse', '--show-toplevel').trim();
  const { tools } = JSON.parse(readFileSync(resolve(root, catalogPath), 'utf8'));
  const dates = collectUpdates(root, tools, args[1]);
  const output = resolve(root, outputPath);
  const contents = `${JSON.stringify(dates, null, 2)}\n`;
  if (!existsSync(output) || readFileSync(output, 'utf8').replaceAll('\r\n', '\n') !== contents) {
    writeFileSync(output, contents);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2));
}
