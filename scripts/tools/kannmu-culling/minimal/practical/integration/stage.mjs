// Reuse the SHA-pinned bilingual UI from the first private stage and replace only its private scorer.
import assert from 'node:assert/strict';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { digest, fileDigest, json, putPrivate, privateExisting, privateRoot, safeName, serialize, TOOL_PATH } from '../../web/lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const tool = TOOL_PATH.slice(1);
const root = await privateRoot(process.argv[2] ?? '');
assert.equal(await realpath(root), root);
const oldRoot = dirname(root);
const omit = new Set([tool + 'native-resize.mjs', tool + 'model.mjs', tool + 'model.json', tool + 'photo-ops.mjs',
  tool + 'model-report.json', tool + 'model-license.txt', tool + 'llms.txt']);
const normalized = async p => (await readFile(p, 'utf8')).replaceAll('\r\n', '\n');

const candidatePath = join(root, 'artifacts/model.json');
const candidate = await json(candidatePath);
const codecPath = join(root, 'qa/codec_lock.json');
const codec = await json(codecPath);
const oldStage = await json(join(oldRoot, 'web-stage/stage.json'));
assert.equal(candidate.schema, 'culling-practical-model/1');
assert.equal(candidate.phase, 'candidate');
assert.equal(candidate.file, 'kannmu_culling.onnx');
assert.equal(candidate.checkpoint_file, 'student.pt');
assert.equal(candidate.side, 192);
assert.equal(codec.side, candidate.side);
assert.deepEqual(codec.padding_rgb, candidate.padding_rgb);
assert.equal(codec.mode, 'native-webcodecs');
const [codec_sha256, checkpoint_sha, model_sha, publish_manifest_sha] = await Promise.all([
  fileDigest(codecPath), fileDigest(join(root,'artifacts/student.pt')), fileDigest(join(root,'artifacts/kannmu_culling.onnx')), fileDigest(candidatePath),
]);
assert.equal(candidate.onnx_sha256, model_sha);
assert.equal(candidate.checkpoint_sha256, checkpoint_sha);
const files = new Map();
const stageBase = join(oldRoot, 'web-stage/site');
const overlay_EN = new Map([
  ['Rank a batch of photos with a model trained on Unsplash-style photography. Choose photos or a folder and review the scores without uploading your images.',
   'Rank a batch of photos using a model trained to predict human photo-appeal ratings. Choose photos or a folder; nothing is uploaded.'],
  ['Find which shots are closest to the style of polished Unsplash photos.', 'Find promising shots to review first. A higher score does not mean you should delete the others.'],
  ['Private preview · photos stay in this browser', 'Private research preview · photos stay in this browser'],
]);
const overlay_ZH = new Map([
  ['选一批照片或一个文件夹，按模型学到的 Unsplash 照片风格给整批打分。浏览器内排序，不上传照片。',
   '选择一批照片或整个文件夹。模型按学到的真人照片偏好排序，照片留在浏览器，不上传。'],
  ['从一批照片里找出更接近 Unsplash 成片风格的照片。','先浏览高分照片，再由你决定保留哪张。评分不会修改、移动或删除原图。'],
  ['私有预览 · 照片保留在浏览器','私有研究预览 · 照片保留在浏览器'],
]);
for (const [rel, sha] of Object.entries(oldStage.files)) {
  assert.ok(safeName(rel) && !rel.endsWith('.onnx'));
  if (omit.has(rel) || /ort\.webgpu|\.jsep\./u.test(rel)) continue;
  const bytes = await readFile(join(stageBase,rel));
  if (digest(bytes) !== sha) throw new Error(`Unexpected baseline shell change: ${rel}`);
  if (rel === tool+'index.html' || rel === tool+'zh/index.html') {
    let html = bytes.toString('utf8');
    const replacements = rel.endsWith('zh/index.html') ? overlay_ZH : overlay_EN;
    for (const [old, value] of replacements) {
      if (!html.includes(old)) throw new Error('Already different private base copy');
      html = html.replaceAll(old, value);
    }
    files.set(rel, html);
  } else files.set(rel, bytes);
}
const entryPath = join(here, '../web/practical-preprocess.mjs');
const codecSource = await normalized(entryPath);
if (codec.source_sha256 && await fileDigest(entryPath) !== codec.source_sha256 && digest(codecSource) !== codec.source_sha256) {
  throw new Error('The deployment codec source differs from the measured codec lock');
}
files.set(tool+'practical-preprocess.mjs', codecSource);
files.set(tool+'model.mjs', await normalized(join(here,'browser-model.mjs')));
files.set(tool+'photo-ops.mjs', await normalized(join(here,'browser-photo.mjs')));
const privateModel = { schema:'culling-practical-browser/1', sha256: model_sha,
  asset:`private-${model_sha}.onnx`, bytes:candidate.bytes, side:candidate.side, padding_rgb:candidate.padding_rgb,
  mode:codec.mode, canvas_quality:codec.canvas_quality ?? 'high', codec_sha256, backend:'wasm' };
files.set(tool+'model.json', serialize(privateModel));
files.set(tool+'model-report.json', serialize({ status:'private-research-candidate', model:privateModel, format:candidate.format,
  parameters:candidate.parameters, development_recipe:candidate.model, technical_component:candidate.quality_contribution,
  difference_from_old_proxy:'Human preference target; no direct Unsplash-vs-COCO classification objective', originals_uploaded:false }));
files.set(tool+'llms.txt','Private Kannmu Culling research preview. Use kannmu_culling_rank with explicitly supplied JPEG, PNG or still WebP base64 bytes. No URLs, paths or access to picker selections. Model description: model-report.json. No photo is uploaded.\n');
files.set(tool+'model-license.txt','Private, non-commercial research preview only; not a redistribution grant or released weights. ImageNet MobileNetV4-Small backbone: Apache-2.0, https://huggingface.co/timm/mobilenetv4_conv_small.e2400_r224_in1k. Research labels and image rights documented separately in the private experiment. ONNX Runtime: runtime/ort/LICENSE.txt.\n');
const inventory = {};
for (const [filename, value] of [...files].sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)) {
  await putPrivate(root, 'web-stage/site/'+filename, value);
  inventory[filename] = digest(value);
}
const stage = {schema:'culling-practical-web/1', mode:'stage-a-candidate', codec_sha256,
  codec_file:'qa/codec_lock.json', files:inventory, artifact:{file:'artifacts/kannmu_culling.onnx',
    bytes:candidate.bytes, sha256:model_sha, checkpoint_sha256:checkpoint_sha, ema_sha256:checkpoint_sha,
    audit:relative(root,candidatePath), audit_sha256:publish_manifest_sha} };
const output = {...stage,fingerprint_sha256:digest(JSON.stringify(stage))};
await putPrivate(root,'web-stage/stage.json',serialize(output));
console.log(serialize({artifact:stage.artifact, assets:files.size, fingerprint_sha256:output.fingerprint_sha256}));
