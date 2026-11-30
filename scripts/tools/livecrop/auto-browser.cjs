// End-to-end verification against the real Jekyll preview URL.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright-core');

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:8362').origin;
const out = path.resolve(process.argv[3] ?? '.tooling/livecrop-auto-qa');
function zipEntries(bytes) {
  const files = new Map();
  let pos = 0;
  while (pos+30 <= bytes.length && bytes.readUInt32LE(pos) === 0x04034b50) {
    assert.equal(bytes.readUInt16LE(pos+8),0);
    const length = bytes.readUInt32LE(pos+18), nameLength = bytes.readUInt16LE(pos+26), extra = bytes.readUInt16LE(pos+28);
    const start = pos+30+nameLength+extra, end = start+length;
    assert.ok(end <= bytes.length);
    const name = bytes.toString('utf8',pos+30,pos+30+nameLength);
    assert.ok(!files.has(name));
    files.set(name,bytes.subarray(start,end));
    pos = end;
  }
  assert.equal(bytes.readUInt32LE(pos),0x02014b50);
  assert.equal(bytes.readUInt16LE(bytes.length-12),files.size);
  return files;
}
const pngSize = bytes => {
  assert.equal(bytes.subarray(1,4).toString(),'PNG');
  return [bytes.readUInt32BE(16),bytes.readUInt32BE(20)];
};

async function main() {
  await fs.mkdir(out,{recursive:true});
  const browser = await chromium.launch({channel:'chrome',headless:true,executablePath:process.env.CHROME_PATH || undefined});
  const errors = [], uploads = [], weights = [];
  async function boot({mobile = false, cpu = false, offline = false} = {}) {
    const ctx = await browser.newContext({viewport:mobile ? {width:375,height:812} : {width:1280,height:910},
      colorScheme:'light', permissions:['clipboard-read','clipboard-write']});
    if (cpu) await ctx.addInitScript(() => {
      window.Worker = undefined;
      Object.defineProperty(navigator,'gpu',{value:undefined});
    });
    await ctx.route('**/*', route => {
      const r = route.request();
      if (r.method() !== 'GET') uploads.push(r.url());
      if (!r.url().startsWith(base+'/')) return route.abort();
      if (offline && /\/auto-critic-[a-f\d]+\.bin$/.test(r.url())) return route.fulfill({status:503,body:''});
      return route.continue();
    });
    ctx.on('response',r => { if (r.ok() && /\.bin$/.test(r.url())) weights.push(new URL(r.url()).pathname); });
    const page = await ctx.newPage();
    page.on('pageerror',e => errors.push(e.message));
    const res = await page.goto(`${base}/tools/livecrop/${mobile ? 'zh/' : ''}`);
    assert.equal(res.status(),200);
    assert.match(await page.locator('.lc-heading a').getAttribute('href'),/livecrop-auto\.pdf$/);
    assert.equal(await page.locator('#lc-corners,#lc-angle,#lc-rotate,#lc-reset,#lc-ratio,#lc-app select,input[type=range]').count(),0);
    return {ctx,page};
  }
  const ready = page => page.waitForFunction(() => {
    const list = document.querySelector('#lc-choices');
    return !document.querySelector('#lc-input').disabled && list.children.length > 0 &&
      Array.from(list.querySelectorAll('canvas')).every(c => c.dataset.backend && c.width > 1 && c.height > 1);
  });
  const pictureInfo = page => page.locator('#lc-choices canvas').evaluateAll(nodes => nodes.map(n => {
    const width = n.width, height = n.height, ctx = n.getContext('2d');
    const pixels = ctx.getImageData(0,0,width,height).data;
    let lo = 255, hi = 0;
    for (let i = 0; i < pixels.length; i += 4) { lo = Math.min(lo,pixels[i]); hi = Math.max(hi,pixels[i]); }
    return {backend:n.dataset.backend, size:[width,height], range:hi-lo, image:n.toDataURL('image/jpeg',.91).split(',')[1]};
  }));
  const download = async (page,id,name) => {
    const pending = page.waitForEvent('download');
    await page.locator(id).click();
    const file = path.join(out,name);
    await (await pending).saveAs(file);
    return fs.readFile(file);
  };
  try {
    const {ctx,page} = await boot();
    await page.locator('#lc-example').click();
    await ready(page);
    let info = await pictureInfo(page);
    assert.equal(info.length,3);
    assert.ok(info.every(p => p.range > 20));
    if (process.env.REQUIRE_GPU === '1') assert.ok(info.every(p => p.backend === 'webgpu'));
    assert.ok(new Set(info.map(p=>p.image)).size === 3);
    assert.equal(await page.locator('#lc-choices [aria-pressed=true]').count(),1);
    assert.equal(await page.locator('#lc-choices button').first().getAttribute('aria-pressed'),'true');
    const sampleFile = await fs.readFile(path.join(__dirname,'../../../docs/tools/livecrop/stream.webp'));
    const original = await page.evaluate(async () => {
      const img = new Image();img.src='/tools/livecrop/stream.webp';await img.decode();
      const canvas=Object.assign(document.createElement('canvas'),{width:img.width,height:img.height});
      canvas.getContext('2d').drawImage(img,0,0);
      return canvas.toDataURL('image/jpeg',.91).split(',')[1];
    });
    await fs.writeFile(path.join(out,'stream-original.jpg'),Buffer.from(original,'base64'));
    for (const [i,p] of info.entries()) await fs.writeFile(path.join(out,`stream-result-${i+1}.jpg`),Buffer.from(p.image,'base64'));
    await page.locator('#lc-choices button').nth(1).click();
    assert.equal(await page.locator('#lc-choices button').nth(1).getAttribute('aria-pressed'),'true');
    const saved = await download(page,'#lc-save','selected.png');
    const size = pngSize(saved);
    await page.locator('#lc-copy-img').click();
    await page.waitForFunction(() => document.querySelector('#lc-status').textContent === 'Copied');
    assert.deepEqual(await page.evaluate(async () => {
      const [entry] = await navigator.clipboard.read(), image = await createImageBitmap(await entry.getType('image/png'));
      return [image.width,image.height];
    }),size);
    await page.locator('#lc-input').setInputFiles([
      {name:'溪流.webp',mimeType:'image/webp',buffer:sampleFile},
      {name:'broken.jpg',mimeType:'image/jpeg',buffer:Buffer.from('broken')},
      {name:'溪流.webp',mimeType:'image/webp',buffer:sampleFile},
    ]);
    await ready(page);
    assert.equal(await page.locator('#lc-count').textContent(),'3');
    assert.match(await page.locator('#lc-errors').innerText(),/broken\.jpg/);
    const files = zipEntries(await download(page,'#lc-zip','results.zip'));
    const manifest = JSON.parse(files.get('livecrop.json'));
    assert.equal(manifest.model,'LiveCrop Lite 3.0.0');
    assert.equal(manifest.photos.length,3);
    assert.equal(manifest.photos[0].frame,2);
    assert.deepEqual(files.get(manifest.photos[0].output),saved);
    for (const r of manifest.photos) {
      assert.deepEqual(pngSize(files.get(r.output)),[r.destination.width,r.destination.height]);
      assert.ok(r.corners.every(({x,y})=>x>=0 && y>=0 && x<=r.source.width && y<=r.source.height));
    }
    assert.equal(new Set(manifest.photos.map(r=>r.output)).size,3);
    const weightPaths = [...weights];
    assert.equal(weightPaths.length,1);
    assert.match(weightPaths[0],/\/auto-critic-[a-f\d]+\.bin$/);
    await page.locator('#lc-list button').first().click();
    await ready(page);
    await page.screenshot({path:path.join(out,'desktop.png'),fullPage:true});
    await page.locator('#lc-clear').click();
    assert.equal(await page.locator('#lc-results').isVisible(),false);
    await ctx.close();

    const mobile = await boot({mobile:true,cpu:true});
    await mobile.page.locator('#lc-example').click();
    await ready(mobile.page);
    assert.equal(await mobile.page.locator('html').getAttribute('lang'),'zh-CN');
    assert.equal(await mobile.page.evaluate(()=>document.documentElement.scrollWidth),375);
    assert.ok((await pictureInfo(mobile.page)).every(p=>p.backend==='cpu'));
    const search = await mobile.page.evaluate(async () => {
      const {suggestAuto} = await import('/tools/livecrop/auto-search.mjs');
      const image = new Image();
      image.src = '/tools/livecrop/stream.webp';
      await image.decode();
      const canvas = Object.assign(document.createElement('canvas'),{width:96,height:96});
      const g = canvas.getContext('2d',{willReadFrequently:true});
      g.fillStyle = '#fff'; g.fillRect(0,0,96,96); g.imageSmoothingQuality = 'high';
      g.drawImage(image,0,0,96,96);
      const pixels = g.getImageData(0,0,96,96).data, warmups = 6, runs = 30;
      const times = [];
      let result;
      for (let i = 0; i < warmups+runs; i++) {
        const start = performance.now();
        result = await suggestAuto(pixels,image.naturalWidth,image.naturalHeight);
        if (i >= warmups) times.push(performance.now()-start);
      }
      times.sort((a,b)=>a-b);
      return {image:[image.naturalWidth,image.naturalHeight], candidates:result.candidates, runs, warmups,
        p50_ms:times[Math.ceil(.50*runs)-1], p95_ms:times[Math.ceil(.95*runs)-1], choices:result.choices};
    });
    assert.equal(search.choices.length,3);
    assert.ok(search.choices[0].score >= search.choices[1].score && search.choices[1].score >= search.choices[2].score);
    await mobile.page.screenshot({path:path.join(out,'mobile-zh.png'),fullPage:true});
    await mobile.ctx.close();

    const missing = await boot({mobile:true,cpu:true,offline:true});
    await missing.page.locator('#lc-example').click();
    await missing.page.locator('#lc-errors li').waitFor();
    assert.match(await missing.page.locator('#lc-errors').innerText(),/无法生成推荐结果/);
    assert.equal(await missing.page.locator('#lc-results').isVisible(),false);
    await missing.ctx.close();
    assert.deepEqual(errors,[]);
    assert.deepEqual(uploads,[]);
    const report = {browser:browser.version(), weights:weightPaths[0], backend:info[0].backend, fallback:'cpu',
      suggested:info.length, search, batch:manifest.photos, missingWeight:'no result'};
    await fs.writeFile(path.join(out,'site-qa.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({browser:report.browser,backend:report.backend,fallback:report.fallback,results:report.suggested,batch:report.batch.length,weight:weightPaths[0]},null,2));
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1});
