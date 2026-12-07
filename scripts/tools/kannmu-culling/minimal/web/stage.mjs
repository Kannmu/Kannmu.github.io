import { readFile, realpath, stat } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { digest, fileDigest, json, privateExisting, privateRoot, putPrivate, replaceExactly, serialize, SHA256, stageLocation, STAGE_SCHEMA, TOOL_PATH, within } from './lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const tool = TOOL_PATH.slice(1);
const ortPath = tool + 'runtime/ort/';
const runtimeCPU = {
  'ort.wasm.min.mjs': 'c21d9c326d453a4a61398270c804d5979e118540597cb0c07f7b3d64e6098234',
  'ort-wasm-simd-threaded.mjs': '30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3',
  'ort-wasm-simd-threaded.wasm': '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d',
};
const runtimeGPU = {
  'ort.webgpu.min.mjs': '329cd956772397a1aedd668e911195d39afefb182f6fc14aafa4f08ac8d8f379',
  'ort-wasm-simd-threaded.jsep.mjs': '7838b4b2e77d6f1a739cd0de800e7f18a089328b365e6af4d416a88a94fd7fd3',
  'ort-wasm-simd-threaded.jsep.wasm': '5ab8361783822d02a57d1e97cf2514bceb451a628f2b29ae0d7b6e618201ff8f',
};

const staticAssets = [
  'favicon.ico', 'img/favicon_K.ico', 'css/locale-control.css', 'css/site-palette.css', 'css/readability.css',
  'js/site-chrome.js', 'tools/shared/tool-header.css', 'tools/shared/tool.css', 'tools/shared/tool-guide.css',
  'tools/shared/icons.svg', 'tools/shared/runtime.js', 'tools/shared/local-photo.mjs', 'tools/shared/webmcp.mjs',
  'tools/shared/marquee-selection.mjs', 'tools/shared/marquee-selection.css',
  'tools/shared/csv-export.mjs', 'tools/shared/file-intake.mjs',
  tool + 'style.css', ortPath + 'LICENSE.txt', ortPath + 'ThirdPartyNotices.txt',
];

function overlayShell(html, locale, diagnostic) {
  if (!html.includes(`lang="${locale}"`) || !html.includes('data-cull-directory') ||
      !html.includes('id="cull-copy"') || !html.includes(`src="${TOOL_PATH}app.mjs`)) {
    throw new Error('Expected the bilingual Culling route rendered with the shared Jekyll site shell');
  }
  // The site-wide discovery service and ads do not run in this scoped preview.
  html = html.replace(/<script\b[^>]*>[^<]*waitForToolsUntil[^<]*<\/script>/gu, '');
  if (html.includes('/js/site-webmcp.js') || html.includes('pagead2.googlesyndication.com')) {
    throw new Error('Render the private shell with the provided no-ads build');
  }
  html = html.replace(/<script\b[^>]*data-locale-endpoint[^>]*>/gu, tag => tag.replace(/>$/u, ' data-locale-fixed>'));
  html = locale === 'en'
    ? replaceExactly(html, 'Up to 32 MiB and 50 megapixels per photo.', 'Up to 128 MiB and 160 megapixels per photo.')
    : replaceExactly(html, '单张不超过 32 MiB、5000 万像素。', '单张不超过 128 MiB、1.6 亿像素。');
  const note = locale === 'en'
    ? diagnostic ? 'Private diagnostic preview · not a release model' : 'Private preview · photos stay in this browser'
    : diagnostic ? '私有诊断预览 · 非交付模型' : '私有预览 · 照片保留在浏览器';
  return replaceExactly(html, /<main\b[^>]*>/gu, match => `${match}\n<p class="kt-status">${note}</p>`);
}

async function modelRelease(root, auditFlag, diagnostic) {
  const auditPath = await privateExisting(root, auditFlag ?? (diagnostic
    ? 'preflight/export_probe/export_audit.json' : 'artifacts/export_audit.json'));
  const audit = await json(auditPath);
  if (Boolean(audit.probe_only) !== diagnostic || audit.opset !== 17 || audit.signature_matches !== true) {
    throw new Error('Export audit does not match the selected diagnostic or final release mode');
  }
  const row = audit.int8;
  if (!row || !SHA256.test(row.sha256) || !Number.isSafeInteger(row.bytes) || row.bytes < 1 ||
      row.bytes > 32_000_000 || typeof row.file !== 'string' || basename(row.file) !== 'kannmu_culling_int8.onnx') {
    throw new Error('Invalid INT8 identity in export audit');
  }
  const modelPath = await privateExisting(root, resolve(dirname(auditPath), row.file));
  const info = await stat(modelPath);
  if (!info.isFile() || info.size !== row.bytes || await fileDigest(modelPath) !== row.sha256) {
    throw new Error('INT8 export audit does not describe the current graph');
  }
  let ema_sha256 = null;
  if (!diagnostic) {
    if (modelPath !== join(root, 'artifacts/kannmu_culling_int8.onnx')) throw new Error('Stage A requires final artifacts in the fixed run directory');
    ema_sha256 = audit.ema_sha256 ?? audit.ema?.sha256 ?? audit.source?.ema_sha256 ?? audit.input_sha256;
    if (!SHA256.test(ema_sha256)) throw new Error('Missing final EMA fingerprint in export audit');
    const ema = await privateExisting(root, 'artifacts/model_final_ema.pt');
    if (await fileDigest(ema) !== ema_sha256) throw new Error('Export does not match final EMA');
  }
  return {
    file: relative(root, modelPath), bytes: row.bytes, sha256: row.sha256, ema_sha256,
    audit: relative(root, auditPath), audit_sha256: await fileDigest(auditPath),
  };
}

export function tunePhotoHeader(decoder) {
  decoder = replaceExactly(decoder, 'MAX_PIXELS=50_000_000', 'MAX_PIXELS=160_000_000');
  decoder = replaceExactly(decoder,
    "export async function checkPhoto(blob){\n  if(blob.size>32*1024*1024)throw Error('size');",
    'async function readPhotoHeader(blob, byteLimit){');
  decoder = replaceExactly(decoder, 'blob.slice(0,1024*1024).arrayBuffer()', 'blob.slice(0,byteLimit).arrayBuffer()');
  decoder = replaceExactly(decoder, 'bounded(v.getUint16(p+5),v.getUint16(p+3));return;',
    "bounded(v.getUint16(p+5),v.getUint16(p+3));return 'jpeg';");
  return replaceExactly(decoder, 'export async function withPhoto(blob, callback){',
    `export async function checkPhoto(blob) {
  if (blob.size > 128*1024*1024) throw Error('size');
  const prefixBytes = 16*1024;
  try { return (await readPhotoHeader(blob, prefixBytes)) ?? 'non-jpeg'; }
  catch (error) {
    if (error?.message !== 'type' || blob.size <= prefixBytes) throw error;
    return (await readPhotoHeader(blob, 1024*1024)) ?? 'non-jpeg';
  }
}
export async function withPhoto(blob, callback){`);
}

export async function buildStage({ repo, base, runRoot, gpuRuntime, diagnostic = false, audit }) {
  const root = await privateRoot(runRoot);
  const docs = await realpath(join(await realpath(repo), 'docs'));
  if (within(docs, root)) throw new Error('Do not stage private files in the website source tree');
  const baseDir = await realpath(base);
  const [artifact, resizeLock] = await Promise.all([
    modelRelease(root, audit, diagnostic), privateExisting(root, 'preflight/resize_parity_lock.json'),
  ]);
  const resizeBytes = await readFile(resizeLock);
  const resize = JSON.parse(resizeBytes);
  if (resize.schema !== 'culling-native-resize-lock/1' || resize.status !== 'LOCKED' || resize.side !== 252 ||
      JSON.stringify(resize.padding_rgb) !== '[123,117,104]' || !['medium', 'high'].includes(resize.canvas_quality) ||
      !['BILINEAR', 'BICUBIC', 'LANCZOS', 'BOX'].includes(resize.python_resampling)) {
    throw new Error('Invalid pretraining native resize lock');
  }
  const files = new Map();
  const textFrom = async path => (await readFile(path, 'utf8')).replaceAll('\r\n', '\n');
  for (const asset of staticAssets) {
    if (asset === 'tools/shared/local-photo.mjs') {
      // Probe most file headers with ≤16 KiB, retaining the original 1 MiB fallback; no DCT decode hints.
      files.set(asset, tunePhotoHeader(await textFrom(join(docs, asset))));
    } else files.set(asset, await readFile(join(docs, asset)));
  }
  const localeJs = await textFrom(join(baseDir, 'js/site-locale.js'));
  if (localeJs.startsWith('---') || !localeJs.includes('data-locale-fixed')) throw new Error('Private shell locale script must be built by Jekyll');
  files.set('js/site-locale.js', localeJs);
  for (const [locale, file] of [['en', 'index.html'], ['zh-CN', 'zh/index.html']]) {
    files.set(tool + file, overlayShell(await textFrom(join(baseDir, tool, file)), locale, diagnostic));
  }
  for (const [entry, sha] of Object.entries(runtimeCPU)) {
    // A Git Windows checkout can carry CRLF; restore the upstream LF before enforcing its digest.
    const bytes = entry.endsWith('.mjs') ? await textFrom(join(docs, ortPath, entry)) : await readFile(join(docs, ortPath, entry));
    if (digest(bytes) !== sha) throw new Error(`CPU ORT asset fingerprint changed: ${entry}`);
    files.set(ortPath + entry, bytes);
  }
  if (gpuRuntime) for (const [entry, sha] of Object.entries(runtimeGPU)) {
    const bytes = await readFile(join(gpuRuntime, entry));
    if (digest(bytes) !== sha) throw new Error(`WebGPU ORT asset fingerprint changed: ${entry}`);
    files.set(ortPath + entry, bytes);
  }

  // Reuse the production UI, worker, ranking and native registration after narrow, fail-closed patches.
  for (const entry of ['worker.mjs', 'app.mjs', 'rank.mjs', 'webmcp.mjs']) {
    let source = await textFrom(join(docs, tool, entry));
    if (entry === 'app.mjs') source = replaceExactly(source, 'item.dataset.score = photo.score.toFixed(2);', 'item.dataset.score = String(photo.score);');
    if (entry === 'webmcp.mjs') source = replaceExactly(source, 'score: Number(score.toFixed(2)),', 'score,');
    if (entry === 'rank.mjs') {
      source = replaceExactly(source, 'b.logit - a.logit', 'b.score - a.score');
      source = replaceExactly(source, '!Number.isFinite(result.logit) || !Number.isFinite(result.score)', '!Number.isFinite(result.score)');
      source = replaceExactly(source, 'pending = undefined;\n    if (data.error) request?.reject(fail(data.error));',
        "pending = undefined;\n    if (data.error) request?.reject(Object.assign(fail(data.error), { cause: data.cause }));");
    }
    if (entry === 'worker.mjs') source = replaceExactly(source, "photoIssues.includes(error?.code) ? error.code : 'processor' });",
      "photoIssues.includes(error?.code) ? error.code : 'processor', cause: error?.code ? undefined : String(error?.message ?? error) });");
    files.set(tool + entry, source);
  }
  for (const entry of ['photo-ops.mjs', 'model.mjs']) files.set(tool + entry, await readFile(join(here, entry)));
  files.set(tool + 'native-resize.mjs', await readFile(join(here, '../resize/native-resize.mjs')));
  const modelManifest = {
    schema: 'culling-eva02-private/1', status: diagnostic ? 'diagnostic' : 'candidate',
    side: resize.side, canvas_quality: resize.canvas_quality, python_resampling: resize.python_resampling,
    resize_sha256: digest(resizeBytes), backend: 'wasm', bytes: artifact.bytes, sha256: artifact.sha256,
    asset: `private-${artifact.sha256}.onnx`,
  };
  files.set(tool + 'model.json', serialize(modelManifest));
  files.set(tool + 'model-report.json', serialize({ status: modelManifest.status, model: modelManifest,
    workbench: 'Niu-Lab private, no upload', score: 'one graph-owned float32 score in [0,100]' }));
  files.set(tool + 'llms.txt', 'Private Kannmu Culling preview. Scores originals locally and ranks in descending order. ' +
    'Use kannmu_culling_rank with explicitly supplied JPEG, PNG or still WebP base64 bytes. ' +
    'No URLs, local paths or access to photos selected in the page. Model identity: model-report.json.\n');
  files.set(tool + 'model-license.txt', 'EVA-02 tiny pretrained weights: timm/eva02_tiny_patch14_224.mim_in22k (MIT).\n' +
    'https://huggingface.co/timm/eva02_tiny_patch14_224.mim_in22k\nONNX Runtime Web: see runtime/ort/LICENSE.txt.\n');
  const location = stageLocation(diagnostic);
  const checksums = {};
  for (const [key, bytes] of [...files].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
    checksums[key] = digest(bytes);
    await putPrivate(root, join(location, 'site', key), bytes);
  }
  const description = { schema: STAGE_SCHEMA, mode: diagnostic ? 'diagnostic' : 'stage-a-candidate',
    webgpu_assets_available: Boolean(gpuRuntime), artifact, resize_file: relative(root, resizeLock),
    resize_sha256: modelManifest.resize_sha256, files: checksums };
  const result = { ...description, fingerprint_sha256: digest(JSON.stringify(description)) };
  await putPrivate(root, join(location, 'stage.json'), serialize(result));
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { values: options } = parseArgs({ options: {
    repo: { type: 'string' }, base: { type: 'string' }, 'run-root': { type: 'string' }, 'gpu-runtime': { type: 'string' },
    audit: { type: 'string' }, diagnostic: { type: 'boolean' },
  } });
  if (!options.repo || !options.base || !options['run-root']) throw new Error('Usage: stage.mjs --repo PATH --base PATH --run-root PATH [--gpu-runtime PATH] [--diagnostic] [--audit PATH]');
  const stage = await buildStage({ repo: options.repo, base: options.base, runRoot: options['run-root'], gpuRuntime: options['gpu-runtime'],
    audit: options.audit, diagnostic: options.diagnostic });
  console.log(serialize({ fingerprint_sha256: stage.fingerprint_sha256, mode: stage.mode, artifact: stage.artifact }));
}
