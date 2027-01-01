const SKIP = 'a, pre, code, script, style, template, noscript, svg, math, .katex, figure, button, [hidden], [aria-hidden="true"], [data-tts-skip]';
const BLOCK = 'p, div, section, li, ul, ol, dl, dt, dd, h1, h2, h3, h4, h5, h6, blockquote, tr, hr, br';

export function articleText(body) {
  const parts = [];
  function visit(node) {
    if (node.nodeType === 3) {
      parts.push(node.nodeValue.replace(/\s+/g, ' '));
    } else if (node.nodeType === 1) {
      if (node.matches(SKIP)) { parts.push(' '); return; }
      const block = node.matches(BLOCK);
      if (block) parts.push('\n');
      for (const child of node.childNodes) visit(child);
      if (block) parts.push('\n');
      else if (node.matches('td, th')) parts.push('，');
    }
  }
  visit(body);
  return parts.join('').split('\n').map(line => line.replace(/ +/g, ' ').trim()).filter(Boolean).join('\n');
}

const labels = { idle: '朗读正文', playing: '停止朗读' };
const messages = {
  blocked: '浏览器阻止了声音，请再点一次朗读。',
  error: '暂时无法朗读，请稍后重试。',
  no_speech: '没有可朗读的中文正文。',
};

function mount(controls, tts) {
  const button = controls.querySelector('button');
  const body = document.getElementById(button.getAttribute('aria-controls'));
  if (!body || !tts.available) return;
  const play = controls.querySelector('[data-tts-play]');
  const stop = controls.querySelector('[data-tts-stop]');
  const status = controls.querySelector('[data-tts-status]');
  let reading;

  function show(isReading) {
    const label = labels[isReading ? 'playing' : 'idle'];
    button.setAttribute('aria-label', label);
    button.title = label;
    play.hidden = isReading;
    stop.hidden = !isReading;
  }

  button.addEventListener('click', async () => {
    if (reading) { reading.stop(); return; }
    status.textContent = '';
    const job = reading = tts.speak(articleText(body));
    show(true);
    const { status: outcome } = await job.finished;
    reading = undefined;
    show(false);
    status.textContent = messages[outcome] ?? '';
  });
  controls.hidden = false;
}

if (typeof document !== 'undefined') {
  const controls = document.querySelectorAll('[data-article-speech]');
  if (controls.length) {
    await import('./tts.mjs' + new URL(import.meta.url).search);
    for (const control of controls) mount(control, window.kannmuTTS);
  }
}
