const hub = 'https://huggingface.co';
const transformers = 'https://github.com/huggingface/transformers.js/blob/3.8.1/src';
const repoPattern = /^[\w.-]+\/[\w.-]+$/;
const commitPattern = /^[0-9a-f]{40}$/;
const byText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const pathUrl = (path) => path.split('/').map(encodeURIComponent).join('/');
const modelApi = (repo, sha) => `${hub}/api/models/${pathUrl(repo)}${sha ? `/revision/${sha}` : ''}?blobs=true`;
const modelPage = (model, action, path) => `${hub}/${pathUrl(model.repo)}/${action}/${model.sha}${path ? `/${pathUrl(path)}` : ''}`;
const modelSource = (model) => ({name: `${model.repo} · Hub metadata`, url: modelApi(model.repo, model.sha)});
const metric = (key, value) => ({key, value});
const bar = (label, bytes, unit) => ({label, value: Math.round(bytes / unit * 100) / 100});
const rowId = (...parts) => parts.join('--').toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const validPath = (path) => typeof path === 'string' && path.split('/').every((part) => (
  part.length > 0 && part !== '.' && part !== '..' && !/[\\\u0000-\u001f\u007f]/.test(part)
));

function readAccess(raw, repo) {
  if (raw.private !== false) throw new Error(`${repo}: expected public model metadata`);
  if (raw.gated === false) return 'ungated';
  if (raw.gated === 'auto' || raw.gated === 'manual') return raw.gated;
  throw new Error(`${repo}: unsupported Hub gated value`);
}

async function readModel(repo, getJson) {
  // Model-info returns the commit and the full siblings array together, unlike the paginated tree API.
  const raw = await getJson(modelApi(repo));
  if (raw?.id !== repo || typeof raw.sha !== 'string' || !commitPattern.test(raw.sha) ||
      !Array.isArray(raw.siblings) || !raw.siblings.length) {
    throw new Error(`${repo}: incomplete or mismatched Hub model metadata`);
  }
  const files = new Map();
  for (const file of raw.siblings) {
    if (!validPath(file?.rfilename) || files.has(file.rfilename)) throw new Error(`${repo}: invalid or duplicate file path`);
    files.set(file.rfilename, file);
  }
  return {repo, sha: raw.sha, access: readAccess(raw, repo), raw, files};
}

function fileBytes(model, path) {
  const file = model.files.get(path);
  const valid = (size) => Number.isSafeInteger(size) && size > 0;
  if (!valid(file?.size) || (file.lfs != null && (!valid(file.lfs.size) || file.lfs.size !== file.size))) {
    throw new Error(`${model.repo}: missing or inconsistent byte size for ${path}`);
  }
  return file.size;
}

function sumBytes(sizes) {
  const sum = sizes.reduce((total, size) => total + size, 0);
  if (!Number.isSafeInteger(sum)) throw new Error('Artifact byte sum exceeds safe integer precision');
  return sum;
}

const licenseEdges = [
  ['Qwen/Qwen2.5-0.5B-Instruct-GGUF', 'Qwen/Qwen2.5-0.5B-Instruct'],
  ['Qwen/Qwen2.5-0.5B-Instruct', 'Qwen/Qwen2.5-0.5B'],
  ['bartowski/gemma-2-2b-it-GGUF', 'google/gemma-2-2b-it'],
  ['google/gemma-2-2b-it', 'google/gemma-2-2b'],
  ['bartowski/Llama-3.2-1B-Instruct-GGUF', 'meta-llama/Llama-3.2-1B-Instruct'],
  ['bartowski/Mistral-Large-Instruct-2411-GGUF', 'mistralai/Mistral-Large-Instruct-2411'],
  ['HuggingFaceH4/zephyr-7b-beta', 'mistralai/Mistral-7B-v0.1'],
  ['unsloth/DeepSeek-R1-GGUF', 'deepseek-ai/DeepSeek-R1'],
];
const permissiveIds = new Set(['apache-2.0', 'mit']);
const conditionalIds = new Set(['gemma', 'llama3.2']);
const conditionalNames = new Set(['mrl']);

function readTags(model) {
  if (!Array.isArray(model.raw.tags) || model.raw.tags.some((tag) => typeof tag !== 'string')) {
    throw new Error(`${model.repo}: missing Hub tags`);
  }
  return model.raw.tags;
}

export function licenseDeclaration(model) {
  const card = model.raw.cardData;
  const tagIds = [...new Set(readTags(model).filter((tag) => tag.startsWith('license:')).map((tag) => tag.slice(8)))];
  const cardId = card?.license;
  if (tagIds.length > 1 || (cardId != null && tagIds.length && cardId !== tagIds[0])) {
    throw new Error(`${model.repo}: model card and Hub license tags disagree`);
  }
  const code = cardId ?? tagIds[0];
  const name = card?.license_name ?? null;
  if (typeof code !== 'string' || !/^[a-z0-9][a-z0-9.+-]*$/.test(code) ||
      (name !== null && (typeof name !== 'string' || !name.trim())) || (code === 'other' && name === null)) {
    throw new Error(`${model.repo}: missing required license declaration`);
  }
  return {code, name};
}

export function declaredRelationship(model, base) {
  const card = model.raw.cardData;
  const cardBases = card?.base_model == null ? [] : [].concat(card.base_model);
  const cardType = card?.base_model_relation;
  const matches = readTags(model).filter((tag) => tag.startsWith('base_model:')).map((tag) => (
    /^base_model:(?:([a-z][a-z-]*):)?([\w.-]+\/[\w.-]+)$/.exec(tag)
  ));
  if (cardBases.some((repo) => typeof repo !== 'string' || !repoPattern.test(repo)) || matches.some((tag) => !tag) ||
      (cardType != null && (typeof cardType !== 'string' || !/^[a-z][a-z-]*$/.test(cardType)))) {
    throw new Error(`${model.repo}: unsupported base model metadata`);
  }
  const baseTags = matches.filter((tag) => tag[2] === base);
  if ((!cardBases.includes(base) && !baseTags.length) ||
      (cardBases.length && !cardBases.includes(base)) || (matches.length && !baseTags.length)) {
    throw new Error(`${model.repo}: ${base} is not a consistent declared base model`);
  }
  const types = new Set(baseTags.flatMap((tag) => tag[1] ? [tag[1]] : []));
  if (cardType) types.add(cardType);
  if (types.size > 1) throw new Error(`${model.repo}: conflicting relationship types for ${base}`);
  return [...types][0] ?? 'untyped';
}

function licenseEvidence(model) {
  const licenseFile = [...model.files.keys()].find((path) => /^(?:LICENSE|COPYING)(?:\.(?:md|txt))?$/i.test(path));
  if (licenseFile) return {name: `${model.repo} · ${licenseFile}`, url: modelPage(model, 'blob', licenseFile)};
  const declared = model.raw.cardData?.license_link;
  if (typeof declared === 'string') {
    try {
      const url = new URL(declared);
      if (url.protocol === 'https:' && !url.username && !url.password) {
        return {name: `${model.repo} · Declared license link`, url: url.href};
      }
    } catch { /* Relative and missing links remain visible in the revision metadata. */ }
  }
  return null;
}

function licenseGroup(...declarations) {
  if (declarations.some(({code, name}) => conditionalIds.has(code) || (code === 'other' && conditionalNames.has(name)))) {
    return 'use-conditions';
  }
  return declarations.every(({code}) => permissiveIds.has(code)) ? 'permissive-declarations' : 'other-declarations';
}

async function collectLicense({getJson}) {
  const repoNames = [...new Set(licenseEdges.flat())].sort(byText);
  const models = new Map(await Promise.all(repoNames.map(async (repo) => [repo, await readModel(repo, getJson)])));
  const rows = licenseEdges.map(([derivedId, baseId]) => {
    const derived = models.get(derivedId);
    const base = models.get(baseId);
    const a = licenseDeclaration(derived);
    const b = licenseDeclaration(base);
    return {
      id: rowId(derivedId, baseId), url: modelPage(derived, 'blob', 'README.md'),
      cells: {
        derived_repo: derivedId, base_repo: baseId, derived_license: a.code, base_license: b.code,
        derived_license_name: a.name, base_license_name: b.name,
        derived_access: derived.access, base_access: base.access,
        relationship: declaredRelationship(derived, baseId),
        comparison: a.code === b.code && a.name === b.name ? 'same-declaration' : 'changed-declaration',
        license_group: licenseGroup(a, b), derived_revision: derived.sha, base_revision: base.sha,
      },
    };
  }).sort((a, b) => byText(a.cells.comparison, b.cells.comparison) || byText(a.cells.derived_repo, b.cells.derived_repo));
  const changed = rows.filter(({cells}) => cells.comparison === 'changed-declaration').length;
  const gated = rows.filter(({cells}) => cells.base_access !== 'ungated');
  const sources = [
    {name: 'Hugging Face model card fields', url: `${hub}/docs/hub/model-cards`},
    {name: 'Hugging Face gated access', url: `${hub}/docs/hub/models-gated`},
    ...[...models.values()].map(modelSource),
  ];
  const URLs = new Set(sources.map(({url}) => url));
  for (const model of models.values()) {
    const evidence = licenseEvidence(model);
    if (evidence && !URLs.has(evidence.url)) {
      URLs.add(evidence.url);
      sources.push(evidence);
    }
  }
  return {
    sources, rows,
    metrics: [metric('edges', rows.length), metric('changed_declarations', changed),
      metric('gated_base_edges', gated.length), metric('ungated_copies', gated.filter(({cells}) => cells.derived_access === 'ungated').length)],
    chart: [{label: 'same-declaration', value: rows.length - changed}, {label: 'changed-declaration', value: changed}],
  };
}

const ggufTargets = [
  {repo: 'Qwen/Qwen2.5-0.5B-Instruct-GGUF', label: 'Qwen2.5 0.5B', split: false},
  {repo: 'bartowski/gemma-2-2b-it-GGUF', label: 'Gemma 2 2B', split: false},
  {repo: 'ggml-org/Qwen2.5-VL-3B-Instruct-GGUF', label: 'Qwen2.5-VL 3B', split: false, projector: true},
  {repo: 'Qwen/Qwen2.5-72B-Instruct-GGUF', label: 'Qwen2.5 72B', split: true},
  {repo: 'unsloth/DeepSeek-R1-GGUF', label: 'DeepSeek-R1', split: true},
];
const shardName = /^(.*)-(\d{5})-of-(\d{5})\.gguf$/i;
const quantSuffix = /(?:^|[.-])((?:UD-)?(?:I?Q\d+_[a-z0-9]+(?:_[a-z0-9]+)*|BF16|FP(?:16|32)|F(?:16|32)|TQ\d+_[a-z0-9]+))$/i;

export function ggufPackages(model) {
  const groups = new Map();
  for (const path of model.files.keys()) {
    if (!/\.gguf$/i.test(path)) continue;
    const split = shardName.exec(path);
    if (!split && /-(?:\d+-of-|of-\d+)[^/]*\.gguf$/i.test(path)) throw new Error(`${model.repo}: malformed shard name ${path}`);
    const stem = split ? split[1] : path.slice(0, -5);
    const index = split ? Number(split[2]) : 1;
    const count = split ? Number(split[3]) : 1;
    const group = groups.get(stem) ?? {count, parts: new Map(), split: Boolean(split)};
    if (index < 1 || index > count || count !== group.count || group.split !== Boolean(split) || group.parts.has(index)) {
      throw new Error(`${model.repo}: ambiguous shard set ${stem}`);
    }
    group.parts.set(index, path);
    groups.set(stem, group);
  }
  if (!groups.size) throw new Error(`${model.repo}: no GGUF packages`);
  return [...groups].map(([stem, {count, parts}]) => {
    if (parts.size !== count) throw new Error(`${model.repo}: incomplete GGUF set ${stem} (${parts.size}/${count})`);
    const first = parts.get(1);
    const variant = quantSuffix.exec(stem.split('/').at(-1))?.[1]?.toUpperCase();
    if (!variant) throw new Error(`${model.repo}: unrecognized GGUF variant ${stem}`);
    const sizes = [...parts.values()].map((path) => fileBytes(model, path));
    return {
      stem, first, count, variant, bytes: sumBytes(sizes), largest: Math.max(...sizes),
      kind: /^mmproj[-_.]/i.test(stem.split('/').at(-1)) ? 'vision-projector' : 'model-weights',
    };
  });
}

async function collectGguf({getJson}) {
  const data = await Promise.all(ggufTargets.map(async (target) => {
    const model = await readModel(target.repo, getJson);
    if (model.access !== 'ungated') throw new Error(`${model.repo}: expected ungated download links`);
    const packs = ggufPackages(model);
    const chartPacks = packs.filter((pack) => pack.variant === 'Q4_K_M' && pack.kind === 'model-weights');
    if (chartPacks.length !== 1 || (chartPacks[0].count > 1) !== target.split ||
        (target.projector && !packs.some((pack) => pack.kind === 'vision-projector'))) {
      throw new Error(`${model.repo}: missing required GGUF reference packages`);
    }
    return {model, packs, point: bar(target.label, chartPacks[0].bytes, 2 ** 30)};
  }));
  const rows = data.flatMap(({model, packs}) => packs.map((pack) => {
    const dir = pack.first.slice(0, Math.max(0, pack.first.lastIndexOf('/')));
    return {
      id: rowId(model.repo, pack.stem),
      url: pack.count === 1 ? modelPage(model, 'blob', pack.first) : modelPage(model, 'tree', dir),
      cells: {
        repo: model.repo, variant: pack.variant, kind: pack.kind, first_file: pack.first,
        files: pack.count, largest_shard_bytes: pack.largest, total_bytes: pack.bytes, revision: model.sha,
      },
    };
  })).sort((a, b) => a.cells.total_bytes - b.cells.total_bytes || byText(a.id, b.id));
  const weightRows = rows.filter(({cells}) => cells.kind === 'model-weights');
  return {
    sources: [{name: 'Hugging Face file downloads', url: `${hub}/docs/huggingface_hub/guides/download`}, ...data.map(({model}) => modelSource(model))],
    rows,
    metrics: [metric('weight_packages', weightRows.length), metric('split_packages', weightRows.filter(({cells}) => cells.files > 1).length),
      metric('projector_packages', rows.length - weightRows.length), metric('largest_package_bytes', weightRows.at(-1).cells.total_bytes)],
    chart: data.map(({point}) => point),
  };
}

const onnxTargets = [
  {repo: 'Xenova/all-MiniLM-L6-v2', label: 'MiniLM L6 (Xenova)', task: 'feature-extraction', type: 'bert', dtypes: ['fp32', 'q8', 'q4f16']},
  {repo: 'onnx-community/all-MiniLM-L6-v2-ONNX', label: 'MiniLM L6 (ONNX Community)', task: 'sentence-similarity', type: 'bert', dtypes: ['fp32', 'fp16', 'q4', 'q4f16']},
  {repo: 'onnx-community/Qwen3-0.6B-ONNX', label: 'Qwen3 0.6B', task: 'text-generation', type: 'qwen3', dtypes: ['fp32', 'fp16', 'q4f16'], generation: true},
  {repo: 'onnx-community/Qwen2.5-0.5B-Instruct', label: 'Qwen2.5 0.5B', task: 'text-generation', type: 'qwen2', dtypes: ['fp32', 'q8', 'q4f16'], generation: true},
  {repo: 'Xenova/whisper-tiny.en', label: 'Whisper Tiny EN', task: 'automatic-speech-recognition', type: 'whisper', dtypes: ['fp32', 'q8', 'q4f16'],
    graphs: ['encoder_model', 'decoder_model_merged'], preprocessor: true, generation: true},
  {repo: 'Xenova/clip-vit-base-patch32', label: 'CLIP ViT-B/32', task: 'zero-shot-image-classification', type: 'clip', dtypes: ['fp32', 'q8', 'q4f16'], preprocessor: true},
];
const dtypeSuffix = {fp32: '', fp16: '_fp16', q8: '_quantized', q4: '_q4', q4f16: '_q4f16'};
const runtimeFiles = ['config.json', 'tokenizer.json', 'tokenizer_config.json'];

function externalChunkNumber(setting, graph, name) {
  const base = graph.split('/').at(-1);
  const value = isRecord(setting) ? Object.hasOwn(setting, base) ? setting[base] : setting[name] : setting;
  if (value == null || value === false) return 0;
  if (value === true) return 1;
  if (!Number.isInteger(value) || value < 0 || value > 100) throw new Error(`Unsupported external data count for ${graph}`);
  return value;
}

export function onnxBundle(model, config, target, dtype) {
  if (!Object.hasOwn(dtypeSuffix, dtype)) throw new Error(`Unsupported Transformers.js dtype ${dtype}`);
  const graphs = (target.graphs ?? ['model']).map((name) => ({name, path: `onnx/${name}${dtypeSuffix[dtype]}.onnx`}));
  const onnxBytes = sumBytes(graphs.map(({path}) => fileBytes(model, path)));
  const setting = config['transformers.js_config']?.use_external_data_format;
  const externalPaths = graphs.flatMap(({name, path}) => {
    const count = externalChunkNumber(setting, path, name);
    const expected = new Set(Array.from({length: count}, (_, i) => `${path}_data${i ? `_${i}` : ''}`));
    const actual = [...model.files.keys()].filter((file) => file.startsWith(`${path}_data`) || file === `${path}.data`);
    if (actual.length !== expected.size || actual.some((file) => !expected.has(file))) {
      throw new Error(`${model.repo}: missing or unexpected external data for ${path}`);
    }
    return [...expected];
  });
  const payloadMetadata = [...runtimeFiles];
  if (target.preprocessor) payloadMetadata.push('preprocessor_config.json');
  if (target.generation && model.files.has('generation_config.json')) payloadMetadata.push('generation_config.json');
  const externalBytes = sumBytes(externalPaths.map((path) => fileBytes(model, path)));
  const runtimeBytes = sumBytes(payloadMetadata.map((path) => fileBytes(model, path)));
  return {
    graph_files: graphs.length, external_files: externalPaths.length, graph_bytes: onnxBytes,
    external_bytes: externalBytes, runtime_bytes: runtimeBytes,
    payload_bytes: sumBytes([onnxBytes, externalBytes, runtimeBytes]),
  };
}

async function collectOnnx({getJson}) {
  const data = await Promise.all(onnxTargets.map(async (target) => {
    const model = await readModel(target.repo, getJson);
    if (model.access !== 'ungated' || model.raw.library_name !== 'transformers.js' || model.raw.pipeline_tag !== target.task) {
      throw new Error(`${target.repo}: Transformers.js model or task metadata changed`);
    }
    const configUrl = modelPage(model, 'resolve', 'config.json');
    const config = await getJson(configUrl);
    if (config?.model_type !== target.type) throw new Error(`${target.repo}: ONNX loader profile no longer matches model type`);
    const rows = target.dtypes.map((dtype) => {
      const sizes = onnxBundle(model, config, target, dtype);
      return {
        id: rowId(model.repo, dtype), url: modelPage(model, 'tree', 'onnx'),
        cells: {
          repo: model.repo, task: model.raw.pipeline_tag, dtype, ...sizes,
          packaging: sizes.external_files ? 'external-weights' : 'graph-only', revision: model.sha,
        },
      };
    });
    const smallest = rows.reduce((a, b) => a.cells.payload_bytes <= b.cells.payload_bytes ? a : b);
    return {
      model, configUrl, rows,
      point: bar(`${target.label} · ${smallest.cells.dtype}`, smallest.cells.payload_bytes, 2 ** 20),
    };
  }));
  const rows = data.flatMap(({rows}) => rows).sort((a, b) => a.cells.payload_bytes - b.cells.payload_bytes || byText(a.id, b.id));
  return {
    sources: [
      {name: 'Transformers.js v3.8.1 graph and external-data loader', url: `${transformers}/models.js`},
      {name: 'Transformers.js v3.8.1 dtype suffixes', url: `${transformers}/utils/dtypes.js`},
      ...data.flatMap(({model, configUrl}) => [modelSource(model), {name: `${model.repo} · Runtime config`, url: configUrl}]),
    ],
    rows,
    metrics: [metric('profiles', rows.length), metric('external_profiles', rows.filter(({cells}) => cells.external_files).length),
      metric('multi_graph_profiles', rows.filter(({cells}) => cells.graph_files > 1).length),
      metric('largest_external_bytes', Math.max(...rows.map(({cells}) => cells.external_bytes)))],
    chart: data.map(({point}) => point).sort((a, b) => a.value - b.value || byText(a.label, b.label)),
  };
}

export const collectors = {
  'model-license-trail': collectLicense,
  'gguf-size-planner': collectGguf,
  'browser-onnx-payload': collectOnnx,
};
