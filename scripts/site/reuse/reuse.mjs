#!/usr/bin/env node
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const catalogPath = new URL('./catalog.json', import.meta.url);
const kinds = ['layout', 'component', 'style', 'browser', 'algorithm', 'build'];
const fields = ['id', 'kind', 'summary', 'keywords', 'source', 'usage', 'examples', 'tests'];
// These flat directories are exclusively site-owned reusable code. Other directories are
// mixed with product, generated or vendor code; register reusable entry points there explicitly.
const managed = {
  'src/layouts': /\.astro$/,
  'public/games/shared': /\.(?:css|html|js|mjs|svg)$/,
  'public/tools/shared': /\.(?:css|html|js|mjs|svg)$/,
};
const nonempty = (value) => typeof value === 'string' && value.trim() !== '';
const values = (value) => Array.isArray(value) && value.length > 0 && value.every(nonempty) && new Set(value).size === value.length;
const repoPath = /^(?:[\w.-]+\/)*[\w.-]+$/u;
const isRepoPath = (path) => repoPath.test(path) && !path.split('/').some((part) => part === '.' || part === '..');
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const normalize = (text) => text.normalize('NFKC').toLowerCase();
const loadCatalog = () => JSON.parse(readFileSync(catalogPath, 'utf8'));

export function findEntries(entries, query) {
  const terms = normalize(query).trim().split(/\s+/u).filter(Boolean);
  if (!terms.length) return [];
  return entries.filter(({ id, kind, summary, keywords, source, usage }) => {
    const searchable = normalize([id, kind, summary, ...keywords, ...source, usage].join('\n'));
    return terms.every((term) => searchable.includes(term));
  });
}

export function checkEntries(entries, directory = root) {
  if (!Array.isArray(entries) || !entries.length) return ['Catalog must be a non-empty array.'];
  const errors = [];
  const ids = new Set();
  const sources = new Map();
  const directoryNames = new Map();

  function isExactFile(path) {
    if (!statSync(resolve(directory, path), { throwIfNoEntry: false })?.isFile()) return false;
    let parent = directory;
    for (const part of path.split('/')) {
      // Compare directory entries directly on case-insensitive file systems.
      if (!directoryNames.has(parent)) directoryNames.set(parent, new Set(readdirSync(parent)));
      if (!directoryNames.get(parent).has(part)) return false;
      parent = resolve(parent, part);
    }
    return true;
  }

  let previous = '';
  for (const [index, entry] of entries.entries()) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`Entry ${index + 1} must be an object.`);
      continue;
    }
    const { id, kind, summary, keywords, source, usage, examples, tests } = entry;
    const label = nonempty(id) ? id : `Entry ${index + 1}`;
    for (const key of Object.keys(entry)) if (!fields.includes(key)) errors.push(`${label}: unknown field ${key}.`);
    if (typeof id !== 'string' || !idPattern.test(id)) errors.push(`${label}: use a stable kebab-case id.`);
    else {
      if (ids.has(id)) errors.push(`${label}: duplicate id.`);
      else if (id < previous) errors.push(`${label}: sort entries by id.`);
      ids.add(id);
      previous = id;
    }
    if (!kinds.includes(kind)) errors.push(`${label}: invalid kind; choose ${kinds.join(', ')}.`);
    for (const [key, valid] of Object.entries({ summary: nonempty(summary), usage: nonempty(usage), keywords: values(keywords) })) {
      if (!valid) errors.push(`${label}: invalid ${key}.`);
    }
    for (const [key, paths] of Object.entries({ source, examples, tests })) {
      if (!values(paths)) {
        errors.push(`${label}: ${key} must list unique repository file paths.`);
        continue;
      }
      for (const path of paths) {
        if (!isRepoPath(path)) {
          errors.push(`${label}: invalid repository path in ${key}: ${path}.`);
          continue;
        }
        if (!isExactFile(path)) {
          errors.push(`${label}: ${key} file not found: ${path}.`);
        }
        if (key === 'source') {
          if (sources.has(path)) errors.push(`${label}: ${path} is already owned by ${sources.get(path)}.`);
          sources.set(path, label);
        }
      }
    }
  }
  for (const [folder, pattern] of Object.entries(managed)) {
    for (const file of readdirSync(resolve(directory, folder), { withFileTypes: true })) {
      const path = `${folder}/${file.name}`;
      if (file.isFile() && pattern.test(file.name) && !sources.has(path)) errors.push(`Register shared source: ${path}.`);
    }
  }
  return errors;
}

function render(entry) {
  return [
    `${entry.id} [${entry.kind}] — ${entry.summary}`,
    `  Usage: ${entry.usage}`,
    ...['source', 'examples', 'tests'].map((key) => `  ${key}: ${entry[key].join(', ')}`),
  ].join('\n');
}

const help = `Usage (from repository root):
  node scripts/site/reuse/reuse.mjs list [--json]
  node scripts/site/reuse/reuse.mjs find <keywords ...> [--json]
  node scripts/site/reuse/reuse.mjs show <id> [--json]
  node scripts/site/reuse/reuse.mjs check`;

function main([command, ...args]) {
  if (command === undefined || command === '--help') {
    console.log(help);
    return 0;
  }
  const json = args.at(-1) === '--json';
  if (json) args.pop();
  const entries = loadCatalog();
  if (command === 'check' && !args.length && !json) {
    const errors = checkEntries(entries);
    if (errors.length) {
      console.error(errors.join('\n'));
      return 1;
    }
    console.log(`Reuse catalog: ${entries.length} entries validated.`);
    return 0;
  }
  if (command === 'list' && !args.length) {
    console.log(json ? JSON.stringify(entries, null, 2) : entries.map(({ id, summary }) => `${id} — ${summary}`).join('\n'));
    return 0;
  }
  if (command === 'find' && args.length && args.join(' ').trim()) {
    const matches = findEntries(entries, args.join(' '));
    console.log(json ? JSON.stringify(matches, null, 2) : matches.length ? matches.map(render).join('\n\n') : 'No matches. Try a related term, then search the repository source.');
    return 0;
  }
  if (command === 'show' && args.length === 1) {
    const entry = entries.find(({ id }) => id === args[0]);
    if (entry) {
      console.log(json ? JSON.stringify(entry, null, 2) : render(entry));
      return 0;
    }
    console.error(`Unknown reusable entry: ${args[0]}`);
    return 1;
  }
  console.error(help);
  return 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (error) {
    console.error(`Reuse catalog: ${error.message}`);
    process.exitCode = 1;
  }
}
