import assert from 'node:assert/strict';
import { readFile, readdir, realpath } from 'node:fs/promises';
import { basename, isAbsolute, join, relative, resolve } from 'node:path';
import { digest, json, privateExisting, safeName, SHA256, within } from './lib.mjs';

function orientation(exif) {
  if (exif.length < 14 || !exif.subarray(0, 6).equals(Buffer.from('Exif\0\0'))) return undefined;
  const tiff = exif.subarray(6);
  const endian = tiff.subarray(0, 2).toString();
  if (!['II', 'MM'].includes(endian)) return undefined;
  const u16 = endian === 'II' ? tiff.readUInt16LE.bind(tiff) : tiff.readUInt16BE.bind(tiff);
  const u32 = endian === 'II' ? tiff.readUInt32LE.bind(tiff) : tiff.readUInt32BE.bind(tiff);
  if (u16(2) !== 42) return undefined;
  const at = u32(4);
  if (at + 2 > tiff.length) return undefined;
  const count = u16(at);
  for (let i = 0, pos = at + 2; i < count && pos + 12 <= tiff.length; i++, pos += 12) {
    if (u16(pos) === 274 && u16(pos + 2) === 3 && u32(pos + 4) === 1) {
      const value = u16(pos + 8);
      if (value >= 1 && value <= 8) return value;
    }
  }
  return undefined;
}

const area = ([a, b, c]) => Math.abs(a[0]*(b[1]-c[1]) + b[0]*(c[1]-a[1]) + c[0]*(a[1]-b[1])) / 2;
function relativeGamut(profile) {
  if (profile.length < 132 || profile.toString('ascii', 36, 40) !== 'acsp') return null;
  const count = profile.readUInt32BE(128);
  if (count > (profile.length - 132) / 12) return null;
  const set = {};
  for (let i = 0; i < count; i++) {
    const offset = 132 + i * 12;
    const tag = profile.toString('ascii', offset, offset + 4);
    if (!['rXYZ', 'gXYZ', 'bXYZ'].includes(tag)) continue;
    const start = profile.readUInt32BE(offset + 4);
    if (start + 20 > profile.length || profile.toString('ascii', start, start + 4) !== 'XYZ ') continue;
    const xyz = [8, 12, 16].map(k => profile.readInt32BE(start + k) / 65536);
    const sum = xyz.reduce((a, b) => a + b);
    if (sum > 0) set[tag] = [xyz[0] / sum, xyz[1] / sum];
  }
  if (!set.rXYZ || !set.gXYZ || !set.bXYZ) return null;
  const srgbD50 = [[.43607,.22249,.01392],[.38506,.71689,.09708],[.14308,.06062,.71410]]
    .map(xyz => xyz.slice(0, 2).map(x => x / xyz.reduce((a, b) => a + b)));
  return area([set.rXYZ, set.gXYZ, set.bXYZ]) / area(srgbD50);
}

export function jpegFacts(bytes) {
  if (bytes.length < 4 || bytes.readUInt16BE(0) !== 0xffd8) throw new Error('Not an original JPEG file');
  let width, height, exif, iccTotal;
  const iccParts = new Map();
  const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
  for (let i = 2; i + 3 < bytes.length;) {
    if (bytes[i++] !== 0xff) break;
    while (bytes[i] === 0xff) i++;
    const type = bytes[i++];
    if (type === 0xda || type === 0xd9 || i + 2 > bytes.length) break;
    const length = bytes.readUInt16BE(i);
    if (length < 2 || i + length > bytes.length) break;
    const part = bytes.subarray(i + 2, i + length);
    if (SOF.has(type) && part.length >= 5) { height = part.readUInt16BE(1); width = part.readUInt16BE(3); }
    if (type === 0xe1) exif ??= orientation(part);
    if (type === 0xe2 && part.length >= 15 && part.subarray(0, 12).equals(Buffer.from('ICC_PROFILE\0'))) {
      iccTotal ??= part[13];
      if (iccTotal === part[13]) iccParts.set(part[12], part.subarray(14));
    }
    i += length;
  }
  if (!width || !height) throw new Error('Original JPEG dimensions are unreadable');
  if (exif >= 5) [width, height] = [height, width];
  const parts = Array.from({ length: iccTotal ?? 0 }, (_, i) => iccParts.get(i + 1));
  const profile = parts.length && parts.every(Boolean) ? Buffer.concat(parts) : undefined;
  return { width, height, exif_orientation: exif ?? 1,
    icc_sha256: profile?.toString('ascii', 36, 40) === 'acsp' ? digest(profile) : null,
    gamut_triangle_ratio_to_srgb: profile ? relativeGamut(profile) : null };
}

async function mapLimited(items, apply, concurrency = 6) {
  let next = 0;
  const out = Array(items.length);
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    for (let i = next++; i < items.length; i = next++) out[i] = await apply(items[i], i);
  }));
  return out;
}

function unique(rows, key, label) {
  assert.equal(new Set(rows.map(row => row[key])).size, rows.length, `${label} must have distinct ${key}`);
}

async function photo(row, { relativeTo, needId = true } = {}) {
  assert.ok(row && SHA256.test(row.sha256), 'Every original needs its locked SHA-256');
  if (needId) assert.match(row.id, /^[A-Za-z0-9_.-]{1,120}$/u, 'Use stable opaque fixture IDs');
  assert.ok(typeof row.path === 'string' && (relativeTo ? safeName(row.path) : isAbsolute(row.path)) &&
    /\.(jpe?g|jfif)$/iu.test(row.path), 'Use the locked JPEG path (relative to folder root for L3)');
  const lexical = relativeTo ? resolve(relativeTo, row.path) : resolve(row.path);
  const canonical = await realpath(lexical);
  if (relativeTo) {
    assert.ok(within(relativeTo, canonical) && canonical === lexical, 'No folder aliases or nested symlinks');
  }
  const bytes = await readFile(canonical);
  assert.equal(digest(bytes), row.sha256, 'Original JPEG changed after fixture lock');
  const facts = jpegFacts(bytes);
  const measuredGamut = facts.gamut_triangle_ratio_to_srgb;
  const wide = measuredGamut !== null ? measuredGamut >= 1.08 : (row.wide_gamut_icc === true &&
    facts.icc_sha256 !== null && row.icc_sha256 === facts.icc_sha256);
  return { ...row, absolute: canonical, file_bytes: bytes.length, file_name: basename(canonical), ...facts, wide_gamut_icc: wide };
}

async function walk(directory, base = directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(absolute, base));
    else if (entry.isFile()) files.push(relative(base, absolute));
    else throw new Error('L3 folder contains a symlink or special file');
  }
  return files;
}

export async function lockedFixtures(root, path, ema) {
  const file = await privateExisting(root, path);
  const raw = await readFile(file);
  const lock = JSON.parse(raw);
  assert.equal(lock.provenance, 'nonblind-stage-a');
  assert.equal(lock.fp32_ema_sha256, ema, 'P2 FP32 scores must come from the deployed EMA');
  assert.ok(Array.isArray(lock.parity) && lock.parity.length === 50, 'P2 needs exactly 50 original JPEGs');
  assert.ok(Array.isArray(lock.latency) && lock.latency.length === 58, 'L1/L2 need exactly 58 original JPEGs');
  assert.ok(Array.isArray(lock.warmup) && lock.warmup.length === 3, 'Provide three independent original JPEGs for warmup');
  assert.ok(Array.isArray(lock.folder?.files) && lock.folder.files.length === 1001, 'L3 needs exactly 1,001 originals');
  assert.ok(lock.webmcp === undefined || (Array.isArray(lock.webmcp) && lock.webmcp.length >= 4 && lock.webmcp.length <= 13),
    'Optional P3 list must provide three to twelve explicit original JPEGs plus a last page-only sentinel');
  assert.ok(typeof lock.folder.root === 'string' && lock.folder.root.length > 0);
  const [parity, latency, warmup, webmcp] = await Promise.all([lock.parity, lock.latency, lock.warmup, lock.webmcp ?? []].map(rows => mapLimited(rows, row => photo(row))));
  for (const [label, rows] of Object.entries({ parity, latency, warmup, webmcp })) {
    unique(rows, 'id', label); unique(rows, 'sha256', label);
  }
  unique([...latency, ...warmup], 'sha256', 'combined latency and warmup');
  const p2Latency = new Set([...parity, ...latency].map(row => row.sha256));
  assert.ok(webmcp.every(row => !p2Latency.has(row.sha256)), 'Dedicated P3 originals must be disjoint from P2 and L1');
  assert.ok(parity.every(row => Number.isFinite(row.python_score) && row.python_score >= 0 && row.python_score <= 100), 'Every P2 fixture needs an FP32 score');
  const coverage = {
    landscape: parity.filter(({ width, height }) => width > height).length,
    portrait: parity.filter(({ width, height }) => width < height).length,
    exif_rotation: parity.filter(({ exif_orientation }) => exif_orientation === 3 || exif_orientation >= 5).length,
    wide_gamut_icc: parity.filter(row => row.wide_gamut_icc).length,
  };
  assert.ok(Object.values(coverage).every(n => n > 0), 'P2 originals must cover orientation, EXIF rotation and a wide-gamut ICC profile');

  const folder = await privateExisting(root, lock.folder.root);
  assert.equal(folder, resolve(root, lock.folder.root), 'L3 folder root cannot be a symbolic link');
  assert.notEqual(root, folder, 'Use a distinct private directory with only the L3 originals');
  const listed = (await walk(folder)).sort();
  assert.deepEqual(listed, lock.folder.files.map(row => row.path).sort(), 'Native folder must contain exactly the locked originals');
  assert.ok(listed.some(path => path.includes('/')), 'The L3 folder must actually contain subdirectories');
  const folderFiles = await mapLimited(lock.folder.files, row => photo(row, { relativeTo: folder, needId: false }));
  unique(folderFiles, 'sha256', 'nested L3 folder');
  return { parity, coverage, latency, warmup, webmcp, folder: { root: folder, files: folderFiles }, sha256: digest(raw) };
}
