import { readFileSync } from 'node:fs';
import { parseSync } from 'rolldown/utils';
import { versioned } from './asset-url.js';

const origin = 'https://kannmu.com';
const cache = new Map();

// Follow static ESM edges only. Dynamic charts, workers, models and other
// optional resources must still be requested by the user-facing action.
function inspect(path) {
  if (cache.has(path)) return cache.get(path);
  const source = readFileSync('public' + path, 'utf8');
  const { module, errors } = parseSync(path, source);
  if (errors.length) throw new Error(`Invalid module ${path}: ${errors[0].message}`);
  const requests = [...module.staticImports, ...module.staticExports.flatMap(item => item.entries)]
    .map(item => item.moduleRequest?.value).filter(Boolean);
  // Only short-circuit pure compatibility shims. Old import paths remain
  // available for offline clients and browsers without import maps.
  const shim = path.startsWith('/tools/shared/') && /^export \* from ['"]\.\.\/\.\.\/js\/[\w-]+\.mjs['"];\s*$/.test(source);
  const result = { requests, shim };
  if (process.env.NODE_ENV === 'production') cache.set(path, result);
  return result;
}

export function startupModules(entry, files = [], fingerprint) {
  const aliases = {};
  const urls = new Set();
  const visited = new Set();
  function visit(specifier, parent) {
    if (!/^[./]/.test(specifier)) return;
    const url = new URL(specifier, parent);
    if (url.origin !== origin || !/^\/(tools|js)\/[\w./-]+\.m?js$/.test(url.pathname)) return;
    const path = url.pathname + url.search + url.hash;
    if (visited.has(path)) return;
    visited.add(path);
    const { requests, shim } = inspect(url.pathname);
    if (shim && !files.includes(path) && !url.search && !url.hash) {
      const target = new URL(requests[0], url).pathname;
      aliases[path] = files.includes(target) ? versioned(target, fingerprint) : target;
    } else {
      urls.add(files.includes(path) ? versioned(path, fingerprint) : path);
    }
    for (const request of requests) visit(request, url);
  }
  visit(entry, origin);
  return { urls: [...urls], aliases };
}
