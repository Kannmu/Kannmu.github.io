import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { randomUUID } from 'node:crypto';
import { TOOL_PATH } from './lib.mjs';
import { assertNetwork, assertRuntime, browserPage, distribution, done, nativeClient, pickerFiles, spearman, viewRows } from './qa-utils.mjs';

export const thresholds = {
  P2: { n: 50, minimum_spearman: .990, maximum_absolute_score_delta: 2.5 },
  P3: { maximum_absolute_score_delta: 0, required_order_agreement: 1, required_page_file_isolation: true },
  L1: { n: 58, maximum_median_ms: 160, maximum_p95_ms: 240, maximum_ms: 300 },
  L2: { n: 58, maximum_median_ms: 120, maximum_p95_ms: 170 },
  L3: { n: 1001, maximum_crashes: 0, memory_leaks_allowed: false, full_descending_sort_required: true, csv_export_required: true },
};

function gate(id, pass, measured) { return { status: pass ? 'PASS' : 'FAIL', pass: Boolean(pass), measured, threshold: thresholds[id] }; }

export async function parityGate(browser, preview, fixtures) {
  assert.equal(preview.mode, 'stage-a-candidate');
  const start = preview.traffic.length;
  const temp = await browserPage(browser, preview.origin);
  try {
    const { page } = temp;
    await temp.navigate();
    const names = new Map(fixtures.parity.map(row => [row.file_name, row]));
    assert.equal(names.size, fixtures.parity.length, 'P2 source JPEG basenames must be unique in the multi-photo picker');
    await pickerFiles(page, '[data-cull-pick]', fixtures.parity.map(row => row.absolute));
    await done(page, 50);
    const ui = await collectAllRows(page, 50);
    const actualById = new Map(ui.map(row => [row.id, row.score]));
    const scores = fixtures.parity.map(row => {
      const browser_score = actualById.get(row.file_name);
      assert.ok(Number.isFinite(browser_score));
      return { id: row.id, sha256: row.sha256, browser_score, python_score: row.python_score,
        score_delta: browser_score - row.python_score, width: row.width, height: row.height,
        exif_orientation: row.exif_orientation, icc_sha256: row.icc_sha256,
        gamut_triangle_ratio_to_srgb: row.gamut_triangle_ratio_to_srgb, wide_gamut_icc: row.wide_gamut_icc };
    });
    const s = spearman(scores.map(x => x.browser_score), scores.map(x => x.python_score));
    const absolute = distribution(scores.map(row => Math.abs(row.score_delta)));
    assertNetwork(temp, preview, start);
    const pass = s !== null && s >= thresholds.P2.minimum_spearman && absolute.max <= thresholds.P2.maximum_absolute_score_delta;
    return gate('P2', pass, { n: scores.length, spearman: s, max_absolute_score_delta: absolute.max,
      absolute_delta_distribution: absolute, coverage: fixtures.coverage, scores });
  } finally { await temp.context.close(); }
}

async function collectAllRows(page, n) {
  const all = [];
  while (all.length < n) {
    const rows = await viewRows(page);
    assert.ok(rows.length && rows[0].rank === all.length + 1, 'Unexpected gallery page rank offset');
    all.push(...rows);
    if (all.length < n) await page.locator('[data-cull-next]').click();
  }
  assert.equal(all.length, n);
  return all;
}

async function observeNative(browser, preview, fixtures) {
  const start = preview.traffic.length;
  const temp = await browserPage(browser, preview.origin);
  try {
    const { context, page } = temp;
    const native = await nativeClient(context, page);
    await temp.navigate();
    // Compare exact original bytes accepted by the existing bounded base64 interface; no model-based selection.
    const selected = [];
    let encoded = 0;
    const eligible = fixtures.webmcp.length ? fixtures.webmcp.slice(0, -1) : [...fixtures.latency, ...fixtures.parity];
    const explicitSentinel = fixtures.webmcp.at(-1);
    for (const row of eligible) {
      if (row.file_bytes > 256 * 1024 || selected.some(other => other.sha256 === row.sha256)) continue;
      const length = Math.ceil(row.file_bytes / 3) * 4;
      if (encoded + length > 1_048_576) continue;
      selected.push(row); encoded += length;
      if (!explicitSentinel && selected.length >= 6) break;
    }
    assert.ok(selected.length >= 3 && (!explicitSentinel || selected.length === eligible.length),
      'Locked P3 explicit originals must fit the existing WebMCP request limits without exclusions');
    const tool = native.checked();
    const payloads = await Promise.all(selected.map(async (row, i) => ({
      name: `shared-${i}.jpg`, mimeType: 'image/jpeg', buffer: await readFile(row.absolute),
    })));
    const sentinel = explicitSentinel ?? [...fixtures.warmup, ...fixtures.parity].find(row => selected.every(other => other.sha256 !== row.sha256));
    assert.ok(sentinel);
    // First compare the same exact selection; then include an extra page-only photo and check isolation again.
    const callInput = { photos: payloads.map(({ name, buffer }) => ({ id: name, imageBase64: buffer.toString('base64') })), limit: selected.length };
    await pickerFiles(page, '[data-cull-pick]', payloads);
    await done(page, selected.length);
    const baseline = await viewRows(page);
    const call = await native.call(tool, callInput);
    assert.equal(call.status, 'Completed', call.error);
    assert.equal(call.output.modelVersion, preview.artifact.sha256);
    assert.equal(call.output.total, selected.length);
    assert.deepEqual(call.output.issues, []);
    const rowById = new Map(baseline.map(row => [row.id, row]));
    const selectedByName = new Map(payloads.map(({ name }, i) => [name, selected[i]]));
    const scores = call.output.rows.map(row => ({ id: row.id, sha256: selectedByName.get(row.id)?.sha256,
      ui_score: rowById.get(row.id)?.score, tool_score: row.score, delta: row.score - (rowById.get(row.id)?.score ?? NaN) }));
    const allKnown = scores.length === baseline.length && scores.every(row => Number.isFinite(row.delta));
    const max = allKnown ? distribution(scores.map(row => Math.abs(row.delta))).max : null;
    const agreement = call.output.rows.filter((row, i) => row.id === baseline[i]?.id && row.rank === baseline[i]?.rank).length / baseline.length;

    const sentinelName = `page-only-${randomUUID()}.jpg`;
    await pickerFiles(page, '[data-cull-pick]', [...payloads, { name: sentinelName, mimeType: 'image/jpeg', buffer: await readFile(sentinel.absolute) }]);
    await done(page, selected.length + 1);
    const withSentinel = await viewRows(page);
    const sentinelPresent = withSentinel.some(row => row.id === sentinelName);
    const repeated = await native.call(tool, callInput);
    const invalid = [];
    for (const input of [{ photos: [] }, { selectedFiles: true },
      { photos: [{ id: 'url', imageBase64: `file:///${sentinelName}` }] },
      { photos: [{ id: 'url', imageBase64: `${preview.origin}/${sentinelName}` }] },
      { photos: [{ id: 'path', path: sentinel.absolute }] }]) {
      try { invalid.push((await native.call(tool, input)).status !== 'Completed'); }
      catch (error) {
        // A browser-level argument rejection is also acceptable, but a broken test transport is not.
        if (/timed out|closed|target/i.test(error.message)) throw error;
        invalid.push(true);
      }
    }
    const galleryUnchanged = JSON.stringify(await viewRows(page)) === JSON.stringify(withSentinel);
    const sentinelExcluded = repeated.status === 'Completed' && !JSON.stringify(repeated.output).includes(sentinelName) &&
      JSON.stringify(repeated.output) === JSON.stringify(call.output);
    const network = { ...temp.network, rejected_or_unlisted: preview.traffic.slice(start).filter(row => row.status !== 200).length };
    const isolated = sentinelPresent && sentinelExcluded && galleryUnchanged && invalid.every(Boolean) &&
      Object.values(network).every(value => value === 0);
    assertNetwork(temp, preview, start);
    return { n: baseline.length, max_absolute_score_delta: max,
      order_agreement: agreement, page_file_isolation: isolated, native_cdp: true, scores,
      sentinel_present_only_in_picker: sentinelPresent && sentinelExcluded, gallery_unchanged: galleryUnchanged,
      invalid_input_attempts_rejected: invalid, network };
  } finally { await temp.context.close(); }
}

export async function nativeGate(browser, preview, fixtures) {
  assert.equal(preview.mode, 'stage-a-candidate');
  const measured = await observeNative(browser, preview, fixtures);
  return gate('P3', measured.max_absolute_score_delta === 0 && measured.order_agreement === 1 && measured.page_file_isolation, measured);
}

export function diagnosticNative(browser, preview, fixtures) {
  assert.equal(preview.mode, 'diagnostic');
  return observeNative(browser, preview, fixtures);
}

export async function latencyGates(browser, preview, fixtures) {
  assert.equal(preview.mode, 'stage-a-candidate');
  const start = preview.traffic.length;
  const temp = await browserPage(browser, preview.origin);
  try {
    const { page } = temp;
    await temp.navigate();
    // A scratch input provides local Files, not network fixtures. The measured processor is the exact UI worker.
    await page.evaluate(() => {
      for (const key of ['timed-originals', 'warmup-originals']) {
        const input = document.createElement('input'); input.type = 'file'; input.multiple = true;
        input.id = key; input.hidden = true; document.body.append(input);
      }
    });
    await page.locator('#timed-originals').setInputFiles(fixtures.latency.map(row => row.absolute));
    await page.locator('#warmup-originals').setInputFiles(fixtures.warmup.map(row => row.absolute));
    const timed = await page.evaluate(async root => {
      const { openProcessor } = await import(`${root}rank.mjs`);
      const proc = await openProcessor();
      const originals = Array.from(document.querySelector('#timed-originals').files);
      const warmup = Array.from(document.querySelector('#warmup-originals').files);
      const errorText = error => String(error.cause ?? error.code ?? error.message);
      try {
        const t = performance.now();
        await proc.run('load');
        const init = performance.now() - t;
        const runtime = await proc.run('info');
        for (const blob of warmup) await proc.run('score', blob);
        const photos = [], tensors = [];
        // Keep the entire measured E2E pass free of tensor-preparation/transfer instrumentation.
        for (const blob of originals) {
          const began = performance.now();
          try { photos.push({ ...(await proc.run('score', blob)), milliseconds: performance.now() - began }); }
          catch (error) { photos.push({ error: errorText(error), failed_after_ms: performance.now() - began }); }
        }
        // Raw tensor setup and messaging are outside the worker-local timer. Each input is the same photo as L1.
        for (const blob of originals) {
          try { tensors.push(await proc.run('timedInference', await proc.run('prepare', blob))); }
          catch (error) { tensors.push({ error: errorText(error) }); }
        }
        return { init, runtime, photos, tensors, gpu_api_exposed: 'gpu' in navigator, cross_origin_isolated: crossOriginIsolated };
      } finally { proc.close(); }
    }, TOOL_PATH);
    assertRuntime(timed.runtime, preview);
    assertNetwork(temp, preview, start);
    assert.equal(timed.photos.length, 58);
    assert.equal(timed.tensors.length, 58);
    const result = {};
    for (const [id, rows] of [['L1', timed.photos], ['L2', timed.tensors]]) {
      const sources = rows.map((row, i) => {
        const { id, sha256, width, height, file_bytes } = fixtures.latency[i];
        return { id, sha256, width, height, file_bytes, ...row };
      });
      const finite = rows.filter(row => Number.isFinite(row.score) && Number.isFinite(row.milliseconds));
      const ms = finite.length ? distribution(finite.map(row => row.milliseconds)) : null;
      const scoresEqual = id === 'L1' || timed.tensors.every((row, i) => Number.isFinite(row.score) && row.score === timed.photos[i].score);
      const limits = thresholds[id];
      const pass = finite.length === 58 && ms.median <= limits.maximum_median_ms && ms.p95 <= limits.maximum_p95_ms &&
        (id === 'L2' || ms.max <= limits.maximum_ms) && scoresEqual;
      result[id] = gate(id, pass, { n_prespecified: 58, n_measured: finite.length, n_failed: 58 - finite.length,
        milliseconds: ms, percentiles: 'linear interpolation between unrounded sorted timings', raw: sources,
        runtime: timed.runtime, cold_init_ms: timed.init, excluded_disjoint_original_warmups: 3,
        chromium_gpu_api_exposed: timed.gpu_api_exposed, cross_origin_isolated: timed.cross_origin_isolated,
        timer: id === 'L1' ? 'window → actual app worker roundtrip (decode+prepare+score)' : 'same worker, timer inside worker after tensor preparation, wraps graph score call',
        e2e_vs_tensor_scores_equal: id === 'L2' ? scoresEqual : undefined });
    }
    return result;
  } finally { await temp.context.close(); }
}

function parseCsv(text) {
  const data = text.replace(/^\uFEFF/u, '');
  const rows = [];
  let fields = [], token = '', quoted = false;
  for (let i = 0; i < data.length; i++) {
    const c = data[i];
    if (quoted) {
      if (c === '"' && data[i + 1] === '"') { token += c; i++; }
      else if (c === '"') quoted = false;
      else token += c;
    } else if (c === '"' && !token) quoted = true;
    else if (c === ',') { fields.push(token); token = ''; }
    else if (c === '\r' && data[i + 1] === '\n') { rows.push([...fields, token]); fields = []; token = ''; i++; }
    else token += c;
  }
  assert.ok(!quoted && !fields.length && !token, 'CSV snapshot is not correctly terminated');
  return rows;
}

async function cdpMemory(pageSession, browserSession, collect) {
  if (collect) await pageSession.send('HeapProfiler.collectGarbage');
  const heap = await pageSession.send('Runtime.getHeapUsage');
  const processInfo = (await browserSession.send('SystemInfo.getProcessInfo')).processInfo;
  let rendererPss = 0;
  let observed = 0;
  for (const { id, type } of processInfo) {
    if (type !== 'renderer') continue;
    try {
      const sample = await readFile(`/proc/${id}/smaps_rollup`, 'utf8');
      const pss = /^Pss:\s+(\d+) kB$/mu.exec(sample)?.[1];
      if (pss) { rendererPss += Number(pss) * 1024; observed++; }
    } catch (error) { if (error.code !== 'ENOENT' && error.code !== 'ESRCH') throw error; }
  }
  assert.ok(observed > 0, 'No Chromium renderer memory measurement available on Niu-Lab');
  return { js_heap_bytes: heap.usedSize, js_backing_bytes: heap.backingStorageSize ?? 0,
    renderer_pss_bytes: rendererPss, renderer_processes: observed };
}

async function observeFolder(browser, preview, fixtures, { expectedCount, checkpointsAt }) {
  const start = preview.traffic.length;
  const temp = await browserPage(browser, preview.origin);
  const { page, context } = temp;
  const checkpoints = [];
  try {
    await page.addInitScript(() => {
      // Derive two deterministic leak invariants from actual resources, without instrumenting the scoring data.
      const workers = new Set(), urls = new Set();
      const NativeWorker = globalThis.Worker;
      const terminate = NativeWorker.prototype.terminate;
      globalThis.Worker = new Proxy(NativeWorker, {
        construct(target, args, impl) {
          const worker = Reflect.construct(target, args, impl);
          workers.add(worker);
          return worker;
        },
      });
      NativeWorker.prototype.terminate = function (...args) { workers.delete(this); return terminate.apply(this, args); };
      const create = URL.createObjectURL, revoke = URL.revokeObjectURL;
      URL.createObjectURL = function (...args) { const result = create.apply(this, args); urls.add(result); return result; };
      URL.revokeObjectURL = function (url) { urls.delete(url); return revoke.call(this, url); };
      Object.defineProperty(globalThis, '__cullResources', { value: () => ({ workers: workers.size, object_urls: urls.size }), configurable: false });
    });
    await temp.navigate();
    const pageSession = await context.newCDPSession(page);
    await pageSession.send('Runtime.enable');
    await pageSession.send('HeapProfiler.enable');
    const browserSession = await browser.newBrowserCDPSession();
    const memory = (collect = true) => cdpMemory(pageSession, browserSession, collect);
    const albumPaths = new Set(fixtures.folder.files.map(row => `${basename(fixtures.folder.root)}/${row.path}`));
    const run = async (label, collectAll) => {
      const t = performance.now();
      await pickerFiles(page, '[data-cull-folder]', fixtures.folder.root);
      if (label === 'first') {
        for (const checked of checkpointsAt) {
          const captured = await page.waitForFunction(count => {
            const progress = document.querySelector('[data-cull-progress]').value;
            const retry = !document.querySelector('[data-cull-retry]').hidden;
            return progress >= count || retry ? { checked: progress, resources: __cullResources() } : false;
          }, checked, { timeout: 900_000 });
          const activity = await captured.jsonValue();
          await captured.dispose();
          checkpoints.push({ approximate_progress_min: checked, ...activity, ...(await memory(false)) });
        }
      }
      await done(page, expectedCount);
      const batchMs = performance.now() - t;
      const completedMemory = await memory(false);
      const actual = collectAll ? await collectAllRows(page, expectedCount) : await viewRows(page);
      const resourcePeakBound = await page.evaluate(() => __cullResources());
      if (!collectAll) return { actual, batchMs, resourcePeakBound, completedMemory };
      assert.deepEqual(new Set(actual.map(row => row.id)), albumPaths, 'All original nested photo paths must be present');
      assert.ok(actual.every((row, i) => row.rank === i + 1 && Number.isFinite(row.score) && (!i || actual[i - 1].score >= row.score)), 'Gallery is not globally sorted by the raw score');
      await page.locator('.cull-card button').first().click();
      const dialog = page.locator('dialog[open] img[src^="blob:"]');
      await dialog.waitFor({ state: 'visible' });
      await page.waitForFunction(() => document.querySelector('dialog[open] img')?.naturalWidth > 0);
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      const downloading = page.waitForEvent('download');
      await page.locator('[data-cull-csv]').click();
      const download = await downloading;
      assert.equal(download.suggestedFilename(), 'kannmu-culling.csv');
      const exported = parseCsv(await readFile(await download.path(), 'utf8'));
      assert.deepEqual(exported[0], ['rank', 'photo', 'score', 'model_version', 'issue']);
      assert.equal(exported.length, expectedCount + 1);
      for (const [i, row] of actual.entries()) {
        assert.deepEqual(exported[i + 1], [String(row.rank), row.id, row.score.toFixed(2), preview.artifact.sha256, '']);
      }
      return { actual, batchMs, resourcePeakBound, completedMemory, csvRows: exported.length - 1 };
    };
    async function clear() {
      await page.locator('[data-cull-clear]').click();
      assert.equal(await page.locator('.cull-card').count(), 0);
      await page.waitForFunction(() => {
        const state = __cullResources(); return state.workers === 0 && state.object_urls === 0;
      }, undefined, { timeout: 10000 });
    }
    const baseline = await memory();
    const first = await run('first', true);
    await clear();
    const firstClean = await memory();
    const second = await run('repeat', false);
    assert.deepEqual(second.actual, first.actual.slice(0, 30), 'Repeated batch ranking changed');
    await clear();
    const repeatClean = await memory();
    const finalResources = await page.evaluate(() => __cullResources());
    const rendererCleanupGrowth = repeatClean.renderer_pss_bytes - firstClean.renderer_pss_bytes;
    const heapCleanupGrowth = repeatClean.js_heap_bytes + repeatClean.js_backing_bytes - (firstClean.js_heap_bytes + firstClean.js_backing_bytes);
    // Document an operational finite-test bound, not a proof of absence of every native leak.
    const maxMegapixels = Math.max(...fixtures.folder.files.map(({ width, height }) => width * height)) / 1e6;
    const cleanupTolerances = { renderer_pss_bytes: 64 * 1024 * 1024, js_heap_plus_backing_bytes: 8 * 1024 * 1024 };
    // Only one native raster is retained in the scoring worker. Allow bounded allocator overhead (up to 12 bytes/pixel),
    // plus WASM linear memory and Chromium renderer overhead. Image count does not appear in the peak bound.
    const peakAllowance = 12 * 1e6 * maxMegapixels + 384 * 1024 * 1024;
    const memorySamples = [...checkpoints, first.completedMemory, second.completedMemory];
    const peakGrowth = Math.max(...memorySamples.map(row => row.renderer_pss_bytes)) - baseline.renderer_pss_bytes;
    const memoryChecks = {
      no_live_resources_after_clear: finalResources.workers === 0 && finalResources.object_urls === 0,
      renderer_pss_bounded_after_clear: rendererCleanupGrowth <= cleanupTolerances.renderer_pss_bytes,
      page_js_heap_bounded_after_clear: heapCleanupGrowth <= cleanupTolerances.js_heap_plus_backing_bytes,
      renderer_pss_bounded_mid_batch: peakGrowth <= peakAllowance,
      one_worker_no_blob_urls_mid_batch: checkpoints.every(row => row.checked < expectedCount && row.resources.workers === 1 && row.resources.object_urls === 0),
      bounded_visible_gallery_resources: [first, second].every(row => row.resourcePeakBound.workers <= 1 && row.resourcePeakBound.object_urls <= 30),
    };
    const bounded = Object.values(memoryChecks).every(Boolean);
    assertNetwork(temp, preview, start);
    return { n: first.actual.length, repeated_n: expectedCount, nested: true, full_descending_sort: true,
      misc_input_errors: 0, crashes: temp.crashes.length, csv_exported_rows: first.csvRows,
      first_batch_ms: first.batchMs, repeated_batch_ms: second.batchMs, bounded_memory_no_observed_leak: bounded, final_resources: finalResources,
      renderer_pss_growth_after_repeat_bytes: rendererCleanupGrowth, js_heap_growth_after_repeat_bytes: heapCleanupGrowth,
      largest_original_mp: maxMegapixels, renderer_pss_peak_growth_bytes: peakGrowth, allowed_renderer_peak_growth_bytes: peakAllowance,
      cleanup_tolerances: cleanupTolerances, memory_checks: memoryChecks, memory_before: baseline, memory_after_first_clear: firstClean,
      memory_after_second_clear: repeatClean, sustained_progress_samples: checkpoints,
      completed_batch_memory: [first.completedMemory, second.completedMemory],
      method: 'Two complete nested picker runs on the same page; sampled total Chromium renderer process proportional-set size (/proc/smaps_rollup), page CDP post-GC JS heap plus backing storage, and live worker/object-URL counts; pass bounds sustained allocation and retained-after-repeat growth, not proof for infinite sessions or other browsers.' };
  } catch (error) {
    error.measured = { ...error.measured, crashes: temp.crashes.length, page_errors: temp.errors, sustained_progress_samples: checkpoints };
    throw error;
  } finally { await context.close(); }
}

export async function folderGate(browser, preview, fixtures) {
  assert.equal(preview.mode, 'stage-a-candidate');
  const measured = await observeFolder(browser, preview, fixtures, { expectedCount: 1001, checkpointsAt: [110, 330, 550, 770, 990] });
  return gate('L3', measured.bounded_memory_no_observed_leak, measured);
}

export function diagnosticFolder(browser, preview, fixtures) {
  assert.equal(preview.mode, 'diagnostic');
  return observeFolder(browser, preview, fixtures, { expectedCount: fixtures.folder.files.length, checkpointsAt: [1] });
}
