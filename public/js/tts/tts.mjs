const SAMPLE_RATE = 24_000;
const MAX_CHUNK = 48; // Bound each WASM call and keep only one sentence of lookahead.
const HAN = /\p{Script=Han}/u;
const revision = new URL(import.meta.url).search;
const result = status => ({ status });

export function* splitText(text) {
  for (const match of text.replaceAll('\0', ' ').matchAll(/[^\n。！？!?；;]+[。！？!?；;]*/gu)) {
    const chars = [...match[0].trim()];
    for (let start = 0; start < chars.length;) {
      let end = Math.min(start + MAX_CHUNK, chars.length);
      if (end < chars.length) {
        for (let i = end - 1; i >= start + MAX_CHUNK / 2; i--) {
          if (/[，、：,:\s]/u.test(chars[i])) { end = i + 1; break; }
        }
      }
      const part = chars.slice(start, end).join('').trim();
      if (part) yield part;
      start = end;
    }
  }
}

function synthClient(page) {
  let worker, nextId = 0;
  const pending = new Map();
  function startWorker() {
    const instance = new page.Worker(new URL('./worker.mjs' + revision, import.meta.url), { type: 'module' });
    instance.onmessage = ({ data }) => {
      const request = pending.get(data.id);
      if (data.error) request?.reject(new Error(data.error));
      else request?.resolve(data.pcm);
    };
    const failed = () => {
      if (worker !== instance) return;
      worker = undefined;
      instance.terminate();
      for (const request of pending.values()) request.reject(new Error('Speech worker failed'));
    };
    instance.onerror = instance.onmessageerror = failed;
    return instance;
  }
  return (text, rate, signal) => new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason); return; }
    worker ??= startWorker();
    const id = ++nextId;
    const abort = () => settle(reject, signal.reason);
    function settle(done, value) {
      pending.delete(id);
      signal?.removeEventListener('abort', abort);
      done(value);
    }
    pending.set(id, { resolve: value => settle(resolve, value), reject: error => settle(reject, error) });
    signal?.addEventListener('abort', abort, { once: true });
    try { worker.postMessage({ id, text, rate }); }
    catch (error) { settle(reject, error); }
  });
}

async function unlock(context) {
  // Without user activation resume() may never settle. Do not let a denied
  // WebMCP call unexpectedly start speaking on a later, unrelated click.
  let timer;
  try {
    return await Promise.race([
      context.resume().then(() => context.state === 'running', () => false),
      new Promise(resolve => { timer = setTimeout(() => resolve(false), 1500); }),
    ]);
  } finally { clearTimeout(timer); }
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

export function createTTS(page = globalThis) {
  const Audio = page.AudioContext ?? page.webkitAudioContext;
  const available = Boolean(Audio && page.Worker && page.WebAssembly);
  const request = synthClient(page);
  let active;

  function stop() { active?.stop(); }
  page.addEventListener?.('pagehide', stop);

  function speak(text, { rate = 1, signal } = {}) {
    if (typeof text !== 'string') throw new TypeError('Speech text must be a string');
    if (!Number.isFinite(rate) || rate < .5 || rate > 2) throw new RangeError('Speech rate must be between 0.5 and 2');
    const started = deferred(), finished = deferred();
    const lifetime = new AbortController();
    let context, source, playing = false;
    const job = {
      started: started.promise, finished: finished.promise, stop: () => finish('stopped'),
      async pause() {
        if (!playing || lifetime.signal.aborted) return false;
        try { await context.suspend(); return !lifetime.signal.aborted; }
        catch { return false; }
      },
      async resume() {
        return playing && !lifetime.signal.aborted && await unlock(context);
      },
    };

    function finish(status) {
      if (lifetime.signal.aborted) return;
      lifetime.abort();
      signal?.removeEventListener('abort', job.stop);
      if (active === job) active = undefined;
      if (source) {
        // Closing a context need not fire onended. Release the waiting loop ourselves.
        const end = source.onended;
        try { source.stop(); } catch { /* The source may not have started. */ }
        end?.();
      }
      context?.close().catch(() => {});
      started.resolve(result(status));
      finished.resolve(result(status));
    }

    if (signal?.aborted) { finish('stopped'); return job; }
    if (!available) { finish('unsupported'); return job; }
    if (!HAN.test(text)) { finish('no_speech'); return job; }
    stop();
    active = job;
    signal?.addEventListener('abort', job.stop, { once: true });

    async function run() {
      context = new Audio();
      if (!await unlock(context)) { finish('blocked'); return; }
      lifetime.signal.throwIfAborted();
      const parts = splitText(text);
      async function nextPCM() {
        for (let part = parts.next(); !part.done; part = parts.next()) {
          const pcm = await request(part.value, rate, lifetime.signal);
          if (pcm?.length) return pcm;
        }
        return null;
      }
      let pcm = await nextPCM();
      let gap = 0;
      while (pcm && !lifetime.signal.aborted) {
        const buffer = context.createBuffer(1, pcm.length, SAMPLE_RATE);
        buffer.copyToChannel(pcm, 0);
        source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        const ended = new Promise(resolve => {
          source.onended = () => {
            source.onended = null;
            source.disconnect();
            source = undefined;
            resolve();
          };
        });
        source.start(context.currentTime + gap);
        playing = true;
        started.resolve(result('playing'));
        gap = .09;
        // Start the current sentence before requesting the next one off-thread.
        [pcm] = await Promise.all([nextPCM(), ended]);
      }
      finish(playing ? 'completed' : 'no_speech');
    }

    run().catch(() => finish('error'));
    return job;
  }

  // Pausing the dedicated audio clock preserves the position within the current sentence.
  return Object.freeze({ available, speak, stop,
    // One bounded phrase. The caller owns playback and the audio clock.
    async synthesize(text, { rate = 1, signal } = {}) {
      if (!available || !Number.isFinite(rate) || rate < .5 || rate > 2 ||
          typeof text !== 'string' || [...text].length > MAX_CHUNK) throw new RangeError('Invalid speech chunk');
      return request(text, rate, signal);
    },
    async ready() {
      if (!available) throw new Error('Local speech is not supported');
      await request();
    },
    pause: () => active?.pause() ?? Promise.resolve(false),
    resume: () => active?.resume() ?? Promise.resolve(false),
  });
}

if (typeof window !== 'undefined') window.kannmuTTS ??= createTTS(window);
