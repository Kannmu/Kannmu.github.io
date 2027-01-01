// Speech-only adapter to the bundled Lvdou and Zhima WASM ABIs.
const HOP = 256;
const encode = new TextEncoder();
const decode = new TextDecoder();
const revision = new URL(import.meta.url).search;

async function loadEngine(read, wasm, model, load) {
  const [code, weights] = await Promise.all([wasm, model].map(name => read(new URL(name + revision, import.meta.url))));
  const ex = (await WebAssembly.instantiate(code, {})).instance.exports;
  ex.wasm_reset_all();
  const ptr = ex.wasm_alloc(weights.byteLength);
  new Uint8Array(ex.memory.buffer, ptr, weights.byteLength).set(new Uint8Array(weights));
  if (!ex[load](ptr, weights.byteLength)) throw new Error(`Cannot load ${model}`);
  return ex;
}

function writeText(ex, text) {
  ex.wasm_reset();
  const bytes = encode.encode(text);
  const ptr = ex.wasm_alloc(bytes.length + 1);
  const view = new Uint8Array(ex.memory.buffer, ptr, bytes.length + 1);
  view.set(bytes);
  view[bytes.length] = 0;
  return ptr;
}

// Match Lvdou's plain-voice mix, using active-frame RMS to level each sentence.
function mix(harmonic, noise) {
  const pcm = new Float32Array(harmonic.length);
  const energy = [];
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) pcm[i] = harmonic[i] + noise[i];
  for (let i = 0; i + HOP <= pcm.length; i += HOP) {
    let sum = 0;
    for (let j = i; j < i + HOP; j++) sum += pcm[j] ** 2;
    energy.push(sum / HOP);
    peak = Math.max(peak, sum / HOP);
  }
  const voiced = energy.filter(level => level > peak * .01);
  const rms = Math.sqrt(voiced.reduce((sum, level) => sum + level, 0) / (voiced.length || 1));
  const gain = rms > 1e-5 ? .17 / rms : 0;
  for (let i = 0; i < pcm.length; i++) pcm[i] = Math.tanh(pcm[i] * gain);
  return pcm;
}

export async function createEngine(read = async url => {
  const response = await fetch(url, { mode: 'same-origin', credentials: 'omit' });
  if (!response.ok) throw new Error(`Cannot fetch ${url.pathname} (HTTP ${response.status})`);
  return response.arrayBuffer();
}) {
  const [tts, g2p] = await Promise.all([
    loadEngine(read, 'lvdou.wasm', 'lvdou-89kb.lvd', 'tts_load'),
    loadEngine(read, 'g2p.wasm', 'g2p.zg2u', 'g2p_load'),
  ]);
  return {
    synthesize(text, rate) {
      // Pronunciation only. Zhima otherwise spells out the four letters of Kuro.
      const pinyin = text.split(/(\bKuro\b)/u).map(part => {
        if (part === 'Kuro') return 'ku1 luo5';
        if (!part.trim()) return '';
        const bytes = g2p.g2p_convert(writeText(g2p, part));
        return bytes > 0 ? decode.decode(new Uint8Array(g2p.memory.buffer, g2p.g2p_out_ptr(), bytes)) : '';
      }).filter(Boolean).join(' ');
      if (!/[a-z]+[1-5]/i.test(pinyin)) return null;
      if (!tts.tts_plan(writeText(tts, pinyin), rate) || !tts.tts_pitch()) throw new Error('Cannot plan sentence');
      const frames = tts.tts_render(1);
      if (!frames) throw new Error('Cannot synthesize sentence');
      const view = index => new Float32Array(tts.memory.buffer, tts.tts_ptr(index), frames);
      return mix(view(7), view(8));
    },
  };
}
