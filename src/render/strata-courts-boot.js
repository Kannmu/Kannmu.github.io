export default function renderStrataCourtsBootHtml({ site } = {}) {
  return `<link rel="modulepreload" href="/games/strata-courts/city-render.min.js?v=${site.asset_versions?.strata_courts_runtime ?? ''}">
<link rel="modulepreload" href="/games/strata-courts/app.min.js?v=${site.asset_versions?.strata_courts_runtime ?? ''}">
<script>
(async function () {
const [origin, graphics, interfaceModule] = [warmOrigin(), prepareGraphics(earlyDevice()), interfaceReady()];

function versioned(file) {
  return new URL(${JSON.stringify('/games/strata-courts/') ?? ''} + file + '?v=${site.asset_versions?.strata_courts_runtime ?? ''}', location.href);
}

async function earlyDevice() {
  try {
    const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) throw new Error('No WebGPU adapter');
    return await adapter.requestDevice({ requiredFeatures: ['shader-f16', 'timestamp-query'].filter(f => adapter.features.has(f)) });
  } catch (cause) {
    throw Object.assign(new Error('WebGPU device unavailable', { cause }), { unavailable: true });
  }
}

async function interfaceReady() {
  if (document.readyState === 'loading') await new Promise(done => document.addEventListener('DOMContentLoaded', done, { once: true }));
  return load('app.min.js');
}

function load(file) {
  return import(versioned(file));
}

async function prepareGraphics(device) {
  // Observe early rejection even on an unsupported browser while the ESM loads.
  const module = load('city-render.min.js');
  try {
    const [view, prepared] = await Promise.all([module, module.then(m => m.prepareCityView(device)), device]);
    return { CityView: view.CityView, prepared };
  } catch (error) {
    device.then(d => d.destroy(), () => {});
    throw error;
  }
}

async function warmOrigin() {
  const query = new URL(location.href).searchParams;
  const seed = query.get('seed')?.trim().slice(0, 48) || '0';
  const job = { id: 0, cx: 0, cz: 0, cy: 0, detail: true, home: true, seed };
  if (query.get('debug') === '1') job.debug = true;
  const workerURL = versioned('district.worker.min.js');
  let worker, result;
  try {
    worker = new Worker(workerURL, { type: 'module', name: 'Strata Courts districts' });
    result = await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => resolve(data);
      worker.onmessageerror = reject;
      worker.onerror = event => { event.preventDefault(); reject(new Error(event.message)); };
      worker.postMessage(job);
    });
  } catch {
    worker?.terminate();
    worker = null;
    const { generateCooperatively } = await import(workerURL);
    result = { chunk: await generateCooperatively(job) };
  }
  if (result.error) { worker?.terminate(); throw new Error(result.error); }
  performance.mark('strata-courts-origin-ready');
  return { seed, worker, workerURL, chunk: result.chunk };
}

// GPU/worker initialization may fail before the parser has reached the error UI.
const settled = Promise.allSettled([origin, graphics, interfaceModule]);
const [core, gpu, ui] = await settled;
if (ui.status === 'fulfilled') ui.value.boot(core, gpu);
else {
  if (core.status === 'fulfilled') core.value.worker?.terminate();
  if (gpu.status === 'fulfilled') gpu.value.prepared.device.destroy();
  const words = JSON.parse(document.getElementById('words').textContent);
  document.getElementById('game').dataset.state = 'error';
  document.getElementById('status').textContent = words.status.failed;
  const retry = document.getElementById('retry');
  retry.hidden = false;
  retry.onclick = () => location.reload();
  console.error('Strata Courts interface:', ui.reason);
}
})();
</script>
`;
}
