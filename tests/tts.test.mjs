import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { articleText } from '../public/js/tts/article.mjs';
import { createEngine } from '../public/js/tts/engine.mjs';
import { createTTS, splitText } from '../public/js/tts/tts.mjs';

const turn = () => new Promise(resolve => setImmediate(resolve));

function browser({ blocked = false } = {}) {
  const requests = [], workers = [], contexts = [], sources = [];
  class Worker {
    constructor(url, options) {
      assert.match(url.pathname, /\/tts\/worker\.mjs$/);
      assert.equal(options.type, 'module');
      workers.push(this);
    }
    postMessage(payload) { requests.push(payload); }
    reply(index, pcm = Float32Array.of(.1, -.1)) {
      this.onmessage({ data: { id: requests[index].id, pcm } });
    }
  }
  class AudioContext {
    state = 'suspended';
    currentTime = 0;
    destination = {};
    constructor() { contexts.push(this); }
    async resume() {
      if (blocked) throw new Error('not allowed');
      this.state = 'running';
    }
    async suspend() { this.state = 'suspended'; }
    async close() { this.state = 'closed'; }
    createBuffer(channels, length, sampleRate) {
      assert.deepEqual([channels, length, sampleRate], [1, 2, 24_000]);
      return { copyToChannel(pcm) { assert.equal(pcm.length, length); } };
    }
    createBufferSource() {
      return {
        connect() {}, disconnect() { this.disconnected = true; },
        start(at) { sources.push({ node: this, at }); },
        stop() { this.stopped = true; },
      };
    }
  }
  const page = Object.assign(new EventTarget(), { WebAssembly, Worker, AudioContext });
  return { page, tts: createTTS(page), requests, workers, contexts, sources };
}

test('offline WASM converts Mandarin to audible PCM and honors rate', async () => {
  const reads = [];
  const engine = await createEngine(async url => {
    reads.push(url.pathname.split('/').at(-1));
    return readFile(url);
  });
  assert.deepEqual(reads.sort(), ['g2p.wasm', 'g2p.zg2u', 'lvdou-89kb.lvd', 'lvdou.wasm']);
  assert.equal(engine.synthesize('。', 1), null);
  const phrase = '你好，欢迎阅读。';
  const normal = engine.synthesize(phrase, 1);
  const fast = engine.synthesize(phrase, 1.5);
  const rms = Math.sqrt(normal.reduce((sum, x) => sum + x * x, 0) / normal.length);
  assert.ok(normal.length > 24_000 && normal.length < 4 * 24_000);
  assert.ok(rms > .02 && rms < .4);
  assert.ok(normal.length / fast.length > 1.25);
});

test('cold worker accepts the first sentence before the engine import and queues requests in order', async t => {
  const replies = [], reads = [];
  globalThis.self = { postMessage: (data, transfer) => replies.push({ data, transfer }) };
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === './engine.mjs?v=cold') assert.equal(typeof self.onmessage, 'function');
      return next(specifier, context);
    },
  });
  t.after(() => { hooks.deregister(); delete globalThis.self; });
  t.mock.method(globalThis, 'fetch', async url => {
    reads.push(url.search);
    return new Response(await readFile(url));
  });
  await import('../public/js/tts/worker.mjs?v=cold');
  assert.deepEqual(reads, []);
  await Promise.all(['你好。', '世界。'].map((text, id) => self.onmessage({ data: { id, text, rate: 1 } })));
  assert.deepEqual(reads, Array(4).fill('?v=cold'));
  assert.deepEqual(replies.map(({ data }) => data.id), [0, 1]);
  for (const { data, transfer } of replies) {
    assert.ok(data.pcm.some(sample => Math.abs(sample) > .02));
    assert.equal(transfer[0], data.pcm.buffer);
  }
});

test('sentence splitting preserves boundaries and bounds Unicode chunks', () => {
  assert.deepEqual([...splitText('第一句！？\n第二句；最后一句')], ['第一句！？', '第二句；', '最后一句']);
  const text = '汉'.repeat(30) + '，' + '𠮷'.repeat(80);
  const parts = [...splitText(text)];
  assert.equal(parts[0].length, 31);
  assert.equal(parts.join(''), text);
  assert.ok(parts.every(part => [...part].length <= 48));
});

test('article extraction keeps prose in DOM order and skips code, links and hidden controls', () => {
  const text = nodeValue => ({ nodeType: 3, nodeValue });
  const element = (name, ...childNodes) => ({ nodeType: 1, childNodes, matches: list => list.split(', ').includes(name) });
  const body = element('div', element('h2', text('标题')),
    element('p', text('第一段'), element('a', text('不读链接文字')), text('接着'), element('br'), text('换行。')),
    element('pre', element('code', text('不读代码'))), element('[hidden]', text('隐藏')),
    element('p', text('后一段。')));
  assert.equal(articleText(body), '标题\n第一段 接着\n换行。\n后一段。');
});

test('playback is lazy, streams with one sentence of lookahead, and resumes in place', async () => {
  const { tts, requests, workers, contexts, sources } = browser();
  assert.equal(workers.length, 0);
  assert.deepEqual(await tts.speak('English only').started, { status: 'no_speech' });
  assert.equal(workers.length, 0);
  const job = tts.speak('你好。第二句。最后一句。', { rate: 1.25 });
  await turn();
  assert.equal(workers.length, 1);
  assert.deepEqual(requests.map(({ text, rate }) => [text, rate]), [['你好。', 1.25]]);
  assert.equal(sources.length, 0);
  workers[0].reply(0);
  assert.deepEqual(await job.started, { status: 'playing' });
  assert.equal(sources.length, 1);
  assert.deepEqual(requests.map(({ text }) => text), ['你好。', '第二句。']);
  assert.equal(await tts.pause(), true);
  assert.equal(contexts[0].state, 'suspended');
  assert.equal(await tts.resume(), true);
  assert.equal(contexts[0].state, 'running');
  workers[0].reply(1);
  await turn();
  assert.equal(requests.length, 2);
  sources[0].node.onended();
  await turn();
  assert.equal(sources.length, 2);
  assert.equal(requests[2].text, '最后一句。');
  workers[0].reply(2);
  sources[1].node.onended();
  await turn();
  sources[2].node.onended();
  assert.deepEqual(await job.finished, { status: 'completed' });
  assert.equal(contexts[0].state, 'closed');
});

test('an autoplay denial does not load the engine; preload failure is retryable', async () => {
  const denied = browser({ blocked: true });
  assert.deepEqual(await denied.tts.speak('测试').started, { status: 'blocked' });
  assert.equal(denied.workers.length, 0);
  assert.equal(denied.contexts[0].state, 'closed');
  const { tts, requests, workers } = browser();
  const failed = tts.ready();
  workers[0].onmessage({ data: { id: requests[0].id, error: 'HTTP 503' } });
  await assert.rejects(failed, /HTTP 503/);
  const ready = tts.ready();
  assert.equal(workers.length, 1);
  workers[0].reply(1, null);
  await ready;
});

test('replacing a loading job ignores stale PCM, abort and pagehide stop active output', async () => {
  const { page, tts, requests, workers, sources, contexts } = browser();
  const first = tts.speak('第一句');
  await turn();
  const abort = new AbortController();
  const second = tts.speak('第二句', { signal: abort.signal });
  assert.deepEqual(await first.started, { status: 'stopped' });
  await turn();
  assert.equal(requests.length, 2);
  workers[0].reply(0);
  assert.equal(sources.length, 0);
  workers[0].reply(1);
  await second.started;
  first.stop();
  assert.equal(sources[0].node.stopped, undefined);
  abort.abort();
  assert.deepEqual(await second.finished, { status: 'stopped' });
  assert.equal(sources[0].node.stopped, true);
  assert.equal(contexts[1].state, 'closed');
  const third = tts.speak('第三句');
  page.dispatchEvent(new Event('pagehide'));
  assert.deepEqual(await third.finished, { status: 'stopped' });
  await turn();
  assert.equal(requests.length, 2);
});
