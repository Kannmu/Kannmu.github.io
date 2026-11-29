import { execFileSync } from 'node:child_process';
import { lstatSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readJson } from '../catalog.mjs';

const workspace = fileURLToPath(new URL('../../../', import.meta.url));
const snapshots = Object.freeze({
  'china-holiday-planner': 'docs/_data/china_holiday_planner.json',
  'china-trip-weather': 'docs/_data/china_trip_weather.json',
  'china-photo-light': 'docs/_data/china_photo_light.json',
  'rmb-trip-fx': 'docs/_data/rmb_trip_fx.json',
  'met-chinese-art': 'docs/_data/met_chinese_art.json',
});
const metId = 'met-chinese-art';
const metDir = `docs/tools/${metId}`;
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value) => typeof value === 'string' && value.trim().length > 0;
const date = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const rows = (value) => Array.isArray(value) && value.length > 0;
const positiveInt = (value) => Number.isSafeInteger(value) && value > 0;
function httpsUrl(value) {
  if (typeof value !== 'string' || !value.startsWith('https://')) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password;
  } catch {
    return false;
  }
}

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function metThumbnailPaths(snapshot) {
  requireThat(rows(snapshot.objects), 'Expected at least one Met object.');
  const objectIds = new Set();
  return snapshot.objects.map((item) => {
    const image = item?.thumbnail;
    requireThat(positiveInt(item?.object_id) && !objectIds.has(item.object_id), 'Expected unique positive Met object IDs.');
    objectIds.add(item.object_id);
    requireThat(object(image) && typeof image.sha256 === 'string' && /^[a-f0-9]{64}$/.test(image.sha256)
      && image.path === `thumbs/${item.object_id}-${image.sha256}.jpg`
      && positiveInt(image.width) && positiveInt(image.height), `Invalid thumbnail for Met object ${item.object_id}.`);
    return `${metDir}/${image.path}`;
  });
}

export function validateSnapshot(id, snapshot) {
  requireThat(Object.hasOwn(snapshots, id), `Unknown travel and culture tool: ${id}.`);
  requireThat(object(snapshot) && snapshot.schema_version === 1 && snapshot.id === id,
    'Expected the tool ID and schema version 1.');
  requireThat(date(snapshot.as_of), 'Expected a valid as_of date (YYYY-MM-DD).');
  requireThat(rows(snapshot.sources) && snapshot.sources.every((source) => text(source?.name) && httpsUrl(source.url)),
    'Expected sources with a name and HTTPS URL.');
  if (id !== metId) {
    requireThat(date(snapshot.coverage_start) && date(snapshot.coverage_end) && snapshot.coverage_start <= snapshot.coverage_end,
      'Expected ordered coverage_start and coverage_end dates.');
  }
  if (id === 'china-holiday-planner') {
    requireThat(rows(snapshot.years) && snapshot.years.every((year) => positiveInt(year?.year)
      && date(year.published_on) && httpsUrl(year.official_url) && httpsUrl(year.data_url) && rows(year.events)),
    'Expected holiday years with publication dates, source URLs and events.');
  } else if (id === 'china-trip-weather') {
    requireThat(rows(snapshot.cities) && snapshot.cities.every((city) => text(city?.id)
      && httpsUrl(city.api_url) && Array.isArray(city.months) && city.months.length === 12),
    'Expected weather cities with a source URL and 12 months.');
  } else if (id === 'china-photo-light') {
    requireThat(rows(snapshot.cities) && rows(snapshot.dates) && snapshot.dates.every((day) => date(day)
      && day >= snapshot.coverage_start && day <= snapshot.coverage_end && object(snapshot.days?.[day])),
    'Expected photo-light cities, covered dates and corresponding daily results.');
  } else if (id === 'rmb-trip-fx') {
    const positiveRate = (rate) => Number.isFinite(rate) && rate > 0;
    requireThat(rows(snapshot.currencies) && snapshot.currencies.every((currency) => /^[A-Z]{3}$/.test(currency?.code ?? '')
      && positiveRate(currency.rate?.cny_per_unit) && positiveRate(currency.rate?.units_per_cny)) && rows(snapshot.observations)
      && snapshot.observations.every((observation) => date(observation?.date) && object(observation.rates)
        && typeof observation.rates.CNY === 'string' && positiveRate(Number(observation.rates.CNY))),
    'Expected currency rates and dated FX observations.');
  } else if (id === metId) {
    metThumbnailPaths(snapshot);
    requireThat(snapshot.objects.every((item) => text(item.accession_number) && httpsUrl(item.object_url)),
      'Expected museum accession numbers and object URLs.');
  }
}

// Only admit current references and actual deletions of previously published references.
export function selectMetThumbnails(current, previous, tracked, fileKind) {
  const selected = new Set(metThumbnailPaths(current));
  for (const path of selected) {
    requireThat(fileKind(path) === 'file', `Expected a regular Met thumbnail: ${path}`);
  }
  if (previous) {
    for (const path of metThumbnailPaths(previous)) {
      if (!selected.has(path) && tracked.has(path) && fileKind(path) === 'missing') selected.add(path);
    }
  }
  return [...selected].sort();
}

function readSnapshot(id) {
  const file = resolve(workspace, snapshots[id]);
  requireThat(lstatSync(file).isFile(), 'Expected a regular snapshot file.');
  const snapshot = readJson(file);
  validateSnapshot(id, snapshot);
  return snapshot;
}

function metHistory() {
  const snapshotPath = snapshots[metId];
  const git = (...args) => execFileSync('git', args, { cwd: workspace, encoding: 'utf8' });
  const tracked = new Set(git('ls-tree', '-rz', '--name-only', 'HEAD', '--', snapshotPath, `${metDir}/thumbs/`).split('\0'));
  const previous = tracked.has(snapshotPath) ? JSON.parse(git('show', `HEAD:${snapshotPath}`).replace(/^\uFEFF/, '')) : null;
  return { previous, tracked };
}

function metThumbnailsForPublish() {
  const latest = readSnapshot(metId);
  const { previous, tracked } = metHistory();
  requireThat(lstatSync(resolve(workspace, `${metDir}/thumbs`)).isDirectory(), 'Expected a regular Met thumbs directory.');
  const fileKind = (path) => {
    const stat = lstatSync(resolve(workspace, path), { throwIfNoEntry: false });
    return !stat ? 'missing' : stat.isFile() ? 'file' : 'other';
  };
  return selectMetThumbnails(latest, previous, tracked, fileKind);
}

function main(args) {
  if (args.length === 1 && args[0] === '--met-previous-thumbnails') {
    const { previous, tracked } = metHistory();
    const thumbnails = previous ? metThumbnailPaths(previous).filter((path) => tracked.has(path)) : [];
    console.log(thumbnails.join(' '));
    return;
  }
  if (args.length === 1 && args[0] === '--met-thumbnails') {
    console.log(metThumbnailsForPublish().join(' '));
    return;
  }
  const ids = args.length ? [...new Set(args)] : Object.keys(snapshots);
  requireThat(ids.every((id) => Object.hasOwn(snapshots, id)),
    `Usage: node scripts/tools/china-life-data/validate.mjs [${Object.keys(snapshots).join(' | ')} ... | --met-thumbnails]`);
  for (const id of ids) {
    try {
      readSnapshot(id);
      console.log(`${id}: snapshot contract verified.`);
    } catch (error) {
      console.error(`${id}: ${error.message}`);
      process.exitCode = 1;
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
