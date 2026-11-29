const SDK_PROJECTS = [
  ['anthropic', 'Anthropic', '@anthropic-ai/sdk', 'anthropic'],
  ['cohere', 'Cohere', 'cohere-ai', 'cohere'],
  ['google-gen-ai', 'Google Gen AI', '@google/genai', 'google-genai'],
  ['groq', 'Groq', 'groq-sdk', 'groq'],
  ['mistral', 'Mistral AI', '@mistralai/mistralai', 'mistralai'],
  ['ollama', 'Ollama', 'ollama', 'ollama'],
  ['openai', 'OpenAI', 'openai', 'openai'],
  ['pinecone', 'Pinecone', '@pinecone-database/pinecone', 'pinecone'],
  ['qdrant', 'Qdrant', '@qdrant/js-client-rest', 'qdrant-client'],
  ['replicate', 'Replicate', 'replicate', 'replicate'],
  ['together', 'Together AI', 'together-ai', 'together'],
];

const WHEEL_PROJECTS = [
  ['bitsandbytes', 'Quantization'],
  ['chromadb', 'Vector tooling'],
  ['ctranslate2', 'Inference'],
  ['faiss-cpu', 'Vector tooling'],
  ['hnswlib', 'Vector tooling'],
  ['lancedb', 'Vector tooling'],
  ['llama-cpp-python', 'Inference'],
  ['mlx', 'Inference'],
  ['onnxruntime', 'Inference'],
  ['onnxruntime-directml', 'Inference'],
  ['onnxruntime-gpu', 'Inference'],
  ['qdrant-client', 'Vector tooling'],
  ['safetensors', 'Model weights'],
  ['sentencepiece', 'Tokenization'],
  ['tokenizers', 'Tokenization'],
  ['torch', 'ML framework'],
  ['vllm', 'Inference'],
];

const TARGETS = [
  ['linux_x64', 'Linux x86_64'],
  ['linux_arm64', 'Linux ARM64'],
  ['windows_x64', 'Windows x64'],
  ['windows_arm64', 'Windows ARM64'],
  ['mac_arm64', 'macOS Apple Silicon'],
  ['mac_intel', 'macOS Intel'],
];
const TAGGED = 'Platform wheel';
const ANY_ONLY = 'Any-platform wheel only';
const NO_WHEEL = 'No wheel';
const SIMPLE_HEADERS = { Accept: 'application/vnd.pypi.simple.v1+json' };
const FULL_NPM_HEADERS = { Accept: 'application/json' };
const DAY_IN_MICROS = 86_400_000_000;

const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const canonicalName = (name) => name.toLowerCase().replace(/[-_.]+/g, '-');
const encoded = encodeURIComponent;
const uniqueSorted = (values) => [...new Set(values)].sort(compare);
const npmRegistryUrl = (name) => `https://registry.npmjs.org/${encoded(name)}`;
const pypiSimpleUrl = (name) => `https://pypi.org/simple/${name}/`;
const pypiFilesUrl = (name, version) => `https://pypi.org/project/${name}/${encoded(version)}/#files`;
const pypiVersionJson = (name, version) => `https://pypi.org/pypi/${name}/${encoded(version)}/json`;

function compareReleaseParts(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const order = compare(a[i] ?? 0n, b[i] ?? 0n);
    if (order) return order;
  }
  return 0;
}

function parseNpmStable(version) {
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\+[a-z\d-]+(?:\.[a-z\d-]+)*)?$/i.exec(version);
  return match ? match.slice(1, 4).map(BigInt) : null;
}

// Final and post releases from PEP 440. Pre, dev and private local versions are outside the index comparison.
function parsePyPiStable(version) {
  const match = /^v?(?:(\d+)!)?(\d+(?:\.\d+)*)(?:(?:-(\d+))|(?:[-_.]?(?:post|rev|r)[-_.]?(\d*)))?$/i.exec(version);
  if (!match) return null;
  const post = match[3] ?? match[4];
  return { epoch: BigInt(match[1] ?? 0), parts: match[2].split('.').map(BigInt), post: post == null ? -1n : BigInt(post || 0) };
}

function comparePyPiVersions(a, b) {
  return compare(a.epoch, b.epoch) || compareReleaseParts(a.parts, b.parts) || compare(a.post, b.post);
}

function readUtcTimestamp(iso, context) {
  const match = typeof iso === 'string' && /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,6}))?Z$/.exec(iso);
  if (!match) throw new Error(`Missing or invalid UTC publish time for ${context}`);
  const whole = `${match[1]}.000Z`;
  const milliseconds = Date.parse(whole);
  if (!Number.isFinite(milliseconds) || new Date(milliseconds).toISOString() !== whole) {
    throw new Error(`Invalid UTC publish time for ${context}: ${iso}`);
  }
  // Compare the original timestamps without discarding PyPI's sub-millisecond precision.
  const micros = BigInt(milliseconds) * 1000n + BigInt((match[2] ?? '').padEnd(6, '0'));
  return { iso, micros };
}

export function latestNpmRelease(metadata, name) {
  const { versions, time } = metadata ?? {};
  if (metadata?.name !== name || !versions || !time || time.unpublished) {
    throw new Error(`Missing npm release metadata or unpublished package: ${name}`);
  }
  // Entries in time can outlive unpublished versions. Only consider live manifests.
  const candidates = Object.entries(versions).flatMap(([version, manifest]) => {
    const parts = parseNpmStable(version);
    return parts && manifest && !manifest.deprecated ? [{ version, parts }] : [];
  });
  candidates.sort((a, b) => compareReleaseParts(b.parts, a.parts) || compare(a.version, b.version));
  if (!candidates.length) throw new Error(`No active stable npm release: ${name}`);
  const highest = candidates[0];
  return candidates.filter(({ parts }) => compareReleaseParts(parts, highest.parts) === 0)
    .map(({ version }) => ({ version, published: readUtcTimestamp(time[version], `npm ${name}@${version}`) }))
    .sort((a, b) => compare(b.published.micros, a.published.micros) || compare(a.version, b.version))[0];
}

export function parseWheelFilename(filename) {
  if (typeof filename !== 'string' || !filename.endsWith('.whl')) return null;
  const parts = filename.slice(0, -4).split('-');
  if (parts.length !== 5 && parts.length !== 6) return null;
  const [project, version] = parts;
  if (!/^[a-z\d_.]+$/i.test(project) || !version || (parts.length === 6 && !/^\d[a-z\d_]*$/i.test(parts[2]))) return null;
  const tags = parts.slice(-3);
  if (!tags.every((tag) => /^[a-z\d_]+(?:\.[a-z\d_]+)*$/.test(tag))) return null;
  const [python, abi, platforms] = tags.map((tag) => tag.split('.'));
  return { project: canonicalName(project), version, python, abi, platforms };
}

export function latestPyPiRelease(metadata, name) {
  if (typeof metadata?.name !== 'string' || canonicalName(metadata.name) !== name || !Array.isArray(metadata.files)) {
    throw new Error(`Missing PyPI file metadata: ${name}`);
  }
  const archive = new RegExp(`^${name.split('-').join('[-_.]+')}-(.+)\\.(?:tar(?:\\.(?:gz|bz2|xz|z))?|tgz|tbz2|zip)$`, 'i');
  let latest;
  for (const file of metadata.files) {
    if (typeof file?.filename !== 'string') throw new Error(`Invalid PyPI filename: ${name}`);
    if (file.yanked) continue;
    const wheel = parseWheelFilename(file.filename);
    const version = wheel?.project === name ? wheel.version : archive.exec(file.filename)?.[1];
    if (!version) continue;
    const parsed = parsePyPiStable(version);
    if (!parsed) continue;
    const order = latest ? comparePyPiVersions(parsed, latest.parsed) : 1;
    if (order < 0) continue;
    if (order > 0) latest = { version, parsed, files: [] };
    else if (compare(version, latest.version) < 0) latest.version = version;
    latest.files.push({ ...file, wheel });
  }
  if (!latest) throw new Error(`No unyanked stable PyPI wheel or source distribution: ${name}`);
  return { version: latest.version, files: latest.files };
}

export function firstPyPiUpload({ version, files }, name) {
  let first;
  for (const file of files) {
    const uploaded = readUtcTimestamp(file['upload-time'], `PyPI ${name} ${version}: ${file.filename}`);
    if (!first || uploaded.micros < first.micros) first = uploaded;
  }
  return first;
}

const LINUX_PLATFORM = /^(?:manylinux(?:_\d+_\d+|\d+)|musllinux_\d+_\d+|linux)_(x86_64|aarch64)$/;

function platformTargets(platform) {
  const linux = LINUX_PLATFORM.exec(platform);
  if (linux) return [linux[1] === 'x86_64' ? 'linux_x64' : 'linux_arm64'];
  if (platform === 'win_amd64') return ['windows_x64'];
  if (platform === 'win_arm64') return ['windows_arm64'];
  const mac = /^macosx_\d+_\d+_(.+)$/.exec(platform)?.[1];
  if (mac === 'universal2') return ['mac_arm64', 'mac_intel'];
  if (mac === 'arm64') return ['mac_arm64'];
  if (['x86_64', 'intel', 'fat64', 'fat3', 'universal'].includes(mac)) return ['mac_intel'];
  return [];
}

export function wheelCoverage(files) {
  const wheels = files.flatMap((file) => file.wheel ? [file.wheel] : []);
  const platforms = uniqueSorted(wheels.flatMap((wheel) => wheel.platforms));
  const nativeTargets = new Set(platforms.flatMap(platformTargets));
  const anyPlatform = platforms.includes('any');
  const universalMac = platforms.some((tag) => /^macosx_\d+_\d+_universal2$/.test(tag));
  const linuxTags = platforms.filter((tag) => LINUX_PLATFORM.test(tag));
  const pythonTags = uniqueSorted(wheels.flatMap(({ python, abi }) => python.flatMap((py) => abi.map((tag) => `${py}-${tag}`))));
  const requirements = uniqueSorted(files.map((file) => file['requires-python']).filter((value) => typeof value === 'string' && value));
  const source = files.some((file) => !file.wheel);
  return {
    anyPlatform,
    cells: {
      ...Object.fromEntries(TARGETS.map(([key]) => [key, nativeTargets.has(key) ? TAGGED : anyPlatform ? ANY_ONLY : NO_WHEEL])),
      universal: anyPlatform && universalMac ? 'Any platform + macOS universal2' : anyPlatform ? 'Any platform' : universalMac ? 'macOS universal2' : 'None',
      linux_tags: linuxTags.join(', ') || null,
      python_abi: pythonTags.join(', ') || null,
      requires_python: requirements.join('; ') || null,
      source_dist: source ? (wheels.length ? 'Available' : 'Source only') : 'Not listed',
    },
  };
}

async function getPyPiRelease(getJson, name) {
  return latestPyPiRelease(await getJson(pypiSimpleUrl(name), { headers: SIMPLE_HEADERS }), name);
}

const count = (entries, predicate) => entries.filter(predicate).length;
const displayDays = (value) => Number(value.toPrecision(7));

async function collectSdkGap({ getJson }) {
  const entries = await Promise.all(SDK_PROJECTS.map(async ([id, provider, jsName, pyName]) => {
    const [js, py] = await Promise.all([
      getJson(npmRegistryUrl(jsName), { headers: FULL_NPM_HEADERS }).then((meta) => latestNpmRelease(meta, jsName)),
      getPyPiRelease(getJson, pyName),
    ]);
    const pyTime = firstPyPiUpload(py, pyName);
    const delta = Number(js.published.micros - pyTime.micros);
    const gap = Math.abs(delta) / DAY_IN_MICROS;
    return {
      gap,
      sources: [
        { name: `npm: ${jsName}`, url: npmRegistryUrl(jsName) },
        { name: `PyPI: ${pyName}`, url: pypiVersionJson(pyName, py.version) },
      ],
      row: {
        id,
        url: `https://www.npmjs.com/package/${jsName}/v/${encoded(js.version)}`,
        cells: {
          provider,
          js_package: jsName,
          js_version: js.version,
          js_published: js.published.iso,
          python_package: pyName,
          python_version: py.version,
          python_published: pyTime.iso,
          leading: delta > 0 ? 'JavaScript' : delta < 0 ? 'Python' : 'Same time',
          gap_days: displayDays(gap),
        },
      },
    };
  }));
  entries.sort((a, b) => compare(b.gap, a.gap) || compare(a.row.id, b.row.id));
  const lowMiddle = Math.floor((entries.length - 1) / 2);
  const highMiddle = Math.floor(entries.length / 2);
  return {
    sources: entries.flatMap((entry) => entry.sources),
    metrics: [
      { key: 'projects', value: entries.length },
      { key: 'js_leading', value: count(entries, ({ row }) => row.cells.leading === 'JavaScript') },
      { key: 'python_leading', value: count(entries, ({ row }) => row.cells.leading === 'Python') },
      { key: 'median_gap_days', value: displayDays((entries[lowMiddle].gap + entries[highMiddle].gap) / 2) },
    ],
    chart: entries.map(({ row }) => ({ label: row.cells.provider, value: row.cells.gap_days })),
    rows: entries.map((entry) => entry.row),
  };
}

async function collectWheelCoverage({ getJson }) {
  const entries = await Promise.all(WHEEL_PROJECTS.map(async ([name, category]) => {
    const { version, files } = await getPyPiRelease(getJson, name);
    const { anyPlatform, cells } = wheelCoverage(files);
    return {
      anyPlatform,
      row: { id: name, url: pypiFilesUrl(name, version), cells: { package: name, category, version, ...cells } },
    };
  }));
  const rows = entries.map(({ row }) => row);
  const chart = TARGETS.map(([key, label]) => ({ label, value: count(rows, ({ cells }) => cells[key] === TAGGED) }));
  return {
    sources: [
      { name: 'PyPA: Platform compatibility tags', url: 'https://packaging.python.org/en/latest/specifications/platform-compatibility-tags/' },
      ...rows.map(({ id, url }) => ({ name: `PyPI: ${id}`, url })),
    ],
    metrics: [
      { key: 'packages', value: rows.length },
      { key: 'windows_arm64', value: chart.find(({ label }) => label === 'Windows ARM64').value },
      { key: 'any_wheels', value: count(entries, ({ anyPlatform }) => anyPlatform) },
      { key: 'source_only', value: count(rows, ({ cells }) => cells.source_dist === 'Source only') },
    ],
    chart,
    rows,
  };
}

export const collectors = {
  'ai-sdk-release-gap': collectSdkGap,
  'ai-wheel-coverage': collectWheelCoverage,
};
