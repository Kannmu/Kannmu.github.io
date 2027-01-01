// Capture a HUD-free half-painted disc with the actual sweep and pigment shader.
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = new URL(process.argv[2]);
if (url.hostname !== '127.0.0.1') throw Error('Use serve-site.py on loopback');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  const page = await browser.newPage();
  await page.route('**/*', req => req.request().url().startsWith(url.origin + '/') ? req.continue() : req.abort());
  await page.goto(url.origin + '/games/paint-moon/luna.webp');
  const binary = await page.evaluate(async () => {
    const { sky, paintLayer } = await import('/games/paint-moon/art.mjs');
    const { coatSurface, empty, AREA, SIDE } = await import('/games/paint-moon/surface.mjs');
    const img = document.images[0];
    await img.decode();
    const layer = document.createElement('canvas');
    layer.width = layer.height = SIDE;
    const mask = coatSurface({ bits: empty(), cursor: 0 }, Math.round(AREA * .52));
    paintLayer(layer, img)({ ...mask, color: 0, print: 0 });
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 670;
    const ctx = canvas.getContext('2d');
    const halo = ctx.createRadialGradient(600, 335, 245, 600, 335, 620);
    halo.addColorStop(0, '#42578c');
    halo.addColorStop(.4, '#192443');
    halo.addColorStop(1, '#0c1124');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = .68;
    sky(canvas);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#b3caff80';
    ctx.beginPath();
    ctx.ellipse(600, 335, 520, 195, -.42, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(600, 335, 299, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(img, 301, 36, 598, 598);
    ctx.drawImage(layer, 301, 36, 598, 598);
    return canvas.toDataURL('image/webp', .92).split(',')[1];
  });
  await writeFile('public/games/paint-moon/cover.webp', Buffer.from(binary, 'base64'));
} finally { await browser.close(); }
