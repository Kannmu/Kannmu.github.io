import {downloadFile} from '../shared/runtime.js';
import {withPhoto, canvasOf, encodeCanvas} from '../shared/local-photo.mjs';
import {outputSize, validQuad} from './quad.mjs';
import {warpQuad} from './quad-warp.mjs';
import {registerWebMCP, schema} from '../shared/webmcp.mjs';
import {runToolWorker} from '../shared/worker-call.mjs';

const el = id => document.getElementById(`lc-${id}`);
const text = JSON.parse(el('copy').textContent);
const SIDE = 96, LIMIT = 64, VERSION = '3.0.0';
const records = [];
let active = 0, busy = false, stopping = false, worker, workerDisabled = false;
let previewID = 0;

function notice(value) { el('status').textContent = value; }
function fail(name, reason) {
  const li = document.createElement('li');
  li.textContent = `${name}: ${reason}`;
  el('errors').append(li);
  el('errors').hidden = false;
}
function resetErrors() { el('errors').replaceChildren(); el('errors').hidden = true; }
function lock(state, canStop = false) {
  busy = state;
  el('stop').hidden = !state || !canStop;
  el('stop').disabled = false;
  for (const n of el('app').querySelectorAll('button:not(#lc-stop),input')) n.disabled = state;
  if (!state) el('progress').hidden = true;
}
function progress(message, i, n) {
  const bar = el('progress');
  bar.hidden = false;
  bar.max = n;
  bar.value = i;
  notice(`${message} ${i} / ${n}`);
}

function run(pixels, width, height) {
  const onPage = () => import('./auto-search.mjs').then(m => m.suggestAuto(pixels, width, height));
  if (workerDisabled || !globalThis.Worker) return onPage();
  return new Promise((resolve, reject) => {
    const fallback = () => {
      worker?.terminate();
      worker = null;
      workerDisabled = true;
      onPage().then(resolve, reject);
    };
    try {
      worker ??= new Worker(new URL('./worker.mjs', import.meta.url), {type:'module'});
      worker.onmessage = ({data}) => data.error ? reject(Error('model')) : resolve(data.result);
      worker.onerror = fallback;
      worker.onmessageerror = fallback;
      worker.postMessage({pixels, width, height});
    } catch { fallback(); }
  });
}
function cropChoices(result, width, height) {
  return result.choices.filter(({quad, score}) => validQuad(quad) && Number.isFinite(score)).slice(0, 3)
    .map(item => ({...item, destination:outputSize(item.quad, width, height, item.ratio ?? 0)}));
}

const pixelDimension = { type: 'integer', minimum: 1, maximum: 50000 };
const normalized = { type: 'number', minimum: 0, maximum: 1 };
const quadKeys = ['x0','y0','x1','y1','x2','y2','x3','y3'];
const quadFields = Object.fromEntries(quadKeys.map(key => [key, normalized]));
registerWebMCP({
  name: 'kannmu_livecrop_rank_crops',
  description: 'Rank up to three candidate transformations with LiveCrop’s on-device model. Supply a 96 × 96 row-major RGBA thumbnail composited onto white, as base64, and the original oriented pixel dimensions. Returns normalized source corners in output corner order (top-left first), not image bytes.',
  inputSchema: schema({ rgbaBase64: { type: 'string', minLength: 49152, maxLength: 49152, pattern: '^[A-Za-z0-9+/]+$' }, width: pixelDimension, height: pixelDimension }),
  outputSchema: schema({
    candidates: { type: 'integer', minimum: 0 },
    choices: { type: 'array', maxItems: 3, items: schema({ ...quadFields, width: pixelDimension, height: pixelDimension, score: { type: 'number' } }) },
  }),
  async execute({ rgbaBase64, width, height }, { signal }) {
    if (width * height > 50000000) throw new RangeError('Original image exceeds 50 megapixels.');
    const pixels = Uint8ClampedArray.from(atob(rgbaBase64), char => char.charCodeAt(0));
    const request = AbortSignal.any([signal, AbortSignal.timeout(25000)]);
    const { result } = await runToolWorker(new URL('./worker.mjs', import.meta.url), { pixels, width, height }, request, [pixels.buffer]);
    return { candidates: result.candidates, choices: cropChoices(result, width, height).map(({quad, score, destination}) => ({
      ...Object.fromEntries(quadKeys.map((key, index) => [key, quad[index]])), ...destination, score,
    })) };
  },
});
registerWebMCP({
  name: 'kannmu_livecrop_output_size',
  description: 'Validate four normalized source corners and calculate the cropped output width and height in pixels. Supply corners clockwise in output corner order. A ratio of 0 keeps natural proportions.',
  inputSchema: schema({ ...quadFields, width: pixelDimension, height: pixelDimension, ratio: { type: 'number', minimum: 0, maximum: 100 } }, [...quadKeys, 'width', 'height']),
  outputSchema: schema({ width: pixelDimension, height: pixelDimension }),
  execute(input) { return outputSize(quadKeys.map(key => input[key]), input.width, input.height, input.ratio ?? 0); },
});

function releaseThumb(thumb) {
  if (thumb.close) thumb.close();
  else thumb.width = thumb.height = 1;
}
async function readOne(file) {
  const rec = await withPhoto(file, async image => {
    const w = image.naturalWidth, h = image.naturalHeight, scale = Math.min(1, 540/Math.max(w,h));
    const proxy = canvasOf(SIDE, SIDE), thumb = canvasOf(Math.max(1, Math.round(w*scale)), Math.max(1, Math.round(h*scale)));
    const ctx = proxy.getContext('2d', {willReadFrequently:true});
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, SIDE, SIDE);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, SIDE, SIDE);
    const pixels = ctx.getImageData(0, 0, SIDE, SIDE).data;
    proxy.width = proxy.height = 1;
    const preview = thumb.getContext('2d');
    preview.imageSmoothingQuality = 'high';
    preview.drawImage(image, 0, 0, thumb.width, thumb.height);
    const bitmap = await globalThis.createImageBitmap?.(thumb).catch(() => null);
    if (bitmap) releaseThumb(thumb);
    return {file, w, h, pixels, thumb:bitmap ?? thumb};
  });
  try {
    const result = await run(rec.pixels, rec.w, rec.h);
    rec.choices = cropChoices(result, rec.w, rec.h);
    rec.candidates = result.candidates;
    if (!rec.choices.length) throw Error('model');
    rec.choice = 0;
    return rec;
  } catch {
    releaseThumb(rec.thumb);
    throw Error('model');
  } finally { delete rec.pixels; }
}

function contactTile(rec) {
  const canvas = canvasOf(160,100), ctx = canvas.getContext('2d');
  const scale = Math.min(canvas.width/rec.thumb.width, canvas.height/rec.thumb.height);
  const w = rec.thumb.width*scale, h = rec.thumb.height*scale;
  ctx.drawImage(rec.thumb, (canvas.width-w)/2, (canvas.height-h)/2, w, h);
  return canvas;
}
function select(rec, index) {
  if (busy) return;
  rec.choice = index;
  for (const [i, button] of Array.from(el('choices').children).entries()) button.setAttribute('aria-pressed', String(i === index));
}
async function previews(rec, canvases, id) {
  for (const [i, {quad, destination}] of rec.choices.entries()) {
    if (id !== previewID) return;
    const out = canvases[i], scale = Math.min(1, 540/Math.max(destination.width, destination.height));
    try {
      const {canvas, backend} = await warpQuad(rec.thumb, quad, Math.max(1, Math.round(destination.width*scale)),
                                              Math.max(1, Math.round(destination.height*scale)));
      try {
        if (id !== previewID) return;
        out.width = canvas.width;
        out.height = canvas.height;
        out.getContext('2d').drawImage(canvas, 0, 0);
        out.dataset.backend = backend;
      } finally { canvas.width = canvas.height = 1; }
    } catch {
      if (id === previewID) notice(text.previewError);
    } finally { out.parentElement?.removeAttribute('aria-busy'); }
  }
}
function paint() {
  const rec = records[active], id = ++previewID;
  if (!rec) { el('choices').replaceChildren(); return; }
  el('name').textContent = rec.file.name;
  const canvases = [];
  el('choices').replaceChildren(...rec.choices.map(({destination}, i) => {
    const button = document.createElement('button'), stage = document.createElement('span');
    const meta = document.createElement('span'), title = document.createElement('span'), size = document.createElement('span');
    const canvas = canvasOf(1, 1);
    button.type = 'button';
    button.disabled = busy;
    button.setAttribute('aria-pressed', String(i === rec.choice));
    button.onclick = () => select(rec, i);
    stage.className = 'lc-stage';
    stage.setAttribute('aria-busy','true');
    canvas.setAttribute('aria-hidden','true');
    stage.append(canvas);
    meta.className = 'lc-frame-meta';
    title.textContent = i === 0 ? text.recommended : `${text.option} ${i+1}`;
    size.className = 'lc-frame-size';
    size.textContent = `${destination.width} × ${destination.height}`;
    meta.append(title, size);
    button.append(stage, meta);
    canvases.push(canvas);
    return button;
  }));
  void previews(rec, canvases, id);
}
function render() {
  const has = records.length > 0;
  el('results').hidden = el('add').hidden = el('clear').hidden = !has;
  el('empty').hidden = has;
  el('count').textContent = records.length;
  el('copy-img').hidden = !(navigator.clipboard?.write && globalThis.ClipboardItem);
  el('list').replaceChildren(...records.map((rec,i) => {
    const button = document.createElement('button'), name = document.createElement('span'), thumb = contactTile(rec);
    button.type = 'button';
    button.disabled = busy;
    thumb.setAttribute('aria-hidden','true');
    name.textContent = button.title = rec.file.name;
    button.setAttribute('aria-pressed', String(active === i));
    button.append(thumb,name);
    button.onclick = () => {
      if (active === i) return;
      active = i;
      Array.from(el('list').children).forEach((n,j) => n.setAttribute('aria-pressed', String(i === j)));
      paint();
    };
    return button;
  }));
  paint();
}

async function add(files) {
  if (busy || !files.length) return;
  resetErrors();
  stopping = false;
  const old = records.length, list = Array.from(files).slice(0,LIMIT-old);
  if (list.length !== files.length) fail(String(files.length-list.length),text.limit);
  if (!list.length) return;
  lock(true,true);
  let attempted = 0;
  try {
    for (const file of list) {
      if (stopping) break;
      progress(text.working,++attempted,list.length);
      try {
        records.push(await readOne(file));
        if (records.length === old+1) { active = old; render(); }
      } catch (error) { fail(file.name,Object.hasOwn(text,error?.message) ? text[error.message] : text.failed); }
    }
  } finally {
    lock(false);
    render();
    const skipped = attempted+old-records.length;
    notice(records.length ? `${stopping ? text.stopped : text.ready}: ${records.length}${skipped ? ` (${skipped} ${text.errorCount})` : ''}` : '');
  }
}
el('stop').onclick = () => { stopping = true; el('stop').disabled = true; };
el('choose').onclick = el('add').onclick = () => el('input').click();
el('input').onchange = () => { const files = Array.from(el('input').files); el('input').value = ''; void add(files); };
el('example').onclick = async () => {
  if (busy) return;
  lock(true);
  try {
    const res = await fetch(new URL('stream.webp',import.meta.url));
    if (!res.ok) throw Error('sample');
    const file = new File([await res.blob()],'stream.webp',{type:'image/webp'});
    lock(false);
    await add([file]);
  } catch { lock(false); notice(text.failed); }
};
const drop = el('app');
let depth = 0;
drop.addEventListener('dragenter', e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); depth++; drop.dataset.drag = ''; } });
drop.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; delete drop.dataset.drag; } });
drop.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
drop.addEventListener('drop', e => { if (!e.dataTransfer.files.length) return; e.preventDefault(); depth = 0; delete drop.dataset.drag; void add(e.dataTransfer.files); });
el('clear').onclick = () => {
  previewID++;
  for (const {thumb} of records) releaseThumb(thumb);
  records.length = active = 0;
  worker?.terminate(); worker = null;
  resetErrors(); notice(''); render(); el('choose').focus();
};

const mime = rec => rec.file.type === 'image/jpeg' || /\.jpe?g$/i.test(rec.file.name) ? 'image/jpeg' : 'image/png';
function outname(rec,index) {
  const safe = rec.file.name.replace(/\.[^.]*$/,'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,90) || 'photo';
  return `${String(index+1).padStart(3,'0')}-${safe}-crop.${mime(rec) === 'image/png' ? 'png' : 'jpg'}`;
}
function manifest() {
  return {
    schema_version:3, model:`LiveCrop Lite ${VERSION}`,
    coordinates:'Continuous pixel edges after EXIF orientation, ordered by the output corners: top-left, top-right, bottom-right, bottom-left.',
    photos:records.map((r,i) => {
      const {quad,destination} = r.choices[r.choice];
      const corners = [0,2,4,6].map(j => ({x:quad[j]*r.w,y:quad[j+1]*r.h}));
      return {file:r.file.name,output:outname(r,i),source:{width:r.w,height:r.h},frame:r.choice+1,corners,destination};
    }),
  };
}
async function output(rec, type = mime(rec)) {
  const {quad,destination:{width,height}} = rec.choices[rec.choice];
  return withPhoto(rec.file,async image => {
    const {canvas} = await warpQuad(image,quad,width,height);
    try {
      if (type === 'image/jpeg') {
        const ctx = canvas.getContext('2d');
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = '#fff';
        ctx.fillRect(0,0,width,height);
      }
      return await encodeCanvas(canvas,type);
    } finally { canvas.width = canvas.height = 1; }
  });
}
async function action(task,clipboard = false) {
  if (busy || !records.length) return;
  lock(true); notice(text.working);
  try { await task(); notice(clipboard ? text.copied : text.done); }
  catch (error) { notice(clipboard ? text.clipboard : error?.message === 'zip-limit' ? text.zipLimit : text.exportError); }
  finally { lock(false); }
}
el('save').onclick = () => action(async () => downloadFile(await output(records[active]),outname(records[active],active)));
el('copy-img').onclick = () => action(() => navigator.clipboard.write([new ClipboardItem({'image/png':output(records[active],'image/png')})]),true);
el('zip').onclick = () => action(async () => {
  const {zipStored} = await import('../shared/zip-store.mjs');
  async function* entries() {
    for (const [i,r] of records.entries()) {
      progress(text.exporting,i+1,records.length);
      yield {name:outname(r,i),blob:await output(r)};
    }
    yield {name:'livecrop.json',blob:new Blob([JSON.stringify(manifest(),null,2)+'\n'])};
  }
  downloadFile(await zipStored(entries()),'livecrop.zip');
});
render();
