import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, realpath, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';

export const TOOL_PATH = '/tools/kannmu-culling/';
export const STAGE_SCHEMA = 'culling-private-web-stage/1';
export const SHA256 = /^[a-f0-9]{64}$/u;

export async function json(path) { return JSON.parse(await readFile(path, 'utf8')); }
export const digest = data => createHash('sha256').update(data).digest('hex');

export async function fileDigest(path) {
  const sha = createHash('sha256');
  for await (const chunk of createReadStream(path)) sha.update(chunk);
  return sha.digest('hex');
}

export function within(root, path) {
  const rel = relative(root, path);
  return rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel);
}

export async function privateRoot(path) {
  const root = await realpath(resolve(path));
  const dir = await stat(root);
  if (!dir.isDirectory() || (dir.mode & 0o077) || (process.getuid && dir.uid !== process.getuid())) {
    throw new Error('Use an owner-only private run directory on Niu-Lab');
  }
  return root;
}

export async function privateExisting(root, path) {
  const absolute = await realpath(resolve(root, path));
  if (!within(root, absolute)) throw new Error('Path must remain in the private run directory');
  return absolute;
}

export async function putPrivate(root, path, value) {
  const dest = resolve(root, path);
  if (!within(root, dest) || dest === root) throw new Error('Output must remain in the private run directory');
  // Check each parent before descending so an existing symlink cannot redirect a write.
  let parent = root;
  for (const part of relative(root, dirname(dest)).split(sep).filter(Boolean)) {
    parent = resolve(parent, part);
    try { await mkdir(parent, { mode: 0o700 }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    if (await realpath(parent) !== parent || !(await stat(parent)).isDirectory()) throw new Error('Invalid private output directory');
  }
  const temporary = resolve(parent, `.${randomUUID()}.tmp`);
  await writeFile(temporary, value, { flag: 'wx', mode: 0o600 });
  await rename(temporary, dest);
}

export function stageLocation(diagnostic) {
  return diagnostic ? 'preflight/browser-diagnostic/web-stage' : 'web-stage';
}

export const serialize = value => JSON.stringify(value, null, 2) + '\n';

export function safeName(path) {
  return /^[\w./-]+$/u.test(path) && !path.startsWith('/') &&
    path.split('/').every(part => part && part !== '.' && part !== '..' && !part.startsWith('.'));
}

export function replaceExactly(input, old, updated) {
  const matches = typeof old === 'string' ? input.split(old).length - 1 : [...input.matchAll(old)].length;
  if (matches !== 1) throw new Error(`Private overlay patch expected 1 match, found ${matches}: ${old}`);
  return input.replace(old, updated);
}
