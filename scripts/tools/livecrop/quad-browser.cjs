// End-to-end check of the Jekyll output; also writes the paper's browser example.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const {chromium} = require('playwright-core');

const root = path.resolve(process.argv[2]);
const out = path.resolve(process.argv[3]);
const mime = {'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css',
  '.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.pdf':'application/pdf'};
const server = http.createServer(async (req,res) => {
  try {
    let pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if (pathname.endsWith('/')) pathname += 'index.html';
    const file = path.resolve(root, `.${pathname}`);
    if (!file.startsWith(root + path.sep)) throw Error('path');
    const bytes = await fs.readFile(file);
    res.writeHead(200, {'Content-Type':mime[path.extname(file)] || 'application/octet-stream'}).end(bytes);
  } catch { res.writeHead(404).end(); }
});

async function main() {
  await fs.mkdir(out,{recursive:true});
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({channel:'chrome', headless:true, executablePath:process.env.CHROME_PATH || undefined});
    const ctx = await browser.newContext({viewport:{width:1280,height:920}, colorScheme:'light', permissions:['clipboard-read','clipboard-write']});
    const page = await ctx.newPage(), errors = [], uploads = [], loadedWeights = [];
    page.on('pageerror', e => errors.push(e.message));
    ctx.on('request', r => { if (r.method() !== 'GET') uploads.push(r.url()); });
    ctx.on('response', r => { if (r.ok() && /\/quad-model-v1-[a-f0-9]+\.bin$/.test(r.url())) loadedWeights.push(r.url()); });
    await ctx.route('**/*', route => route.request().url().startsWith(origin+'/') ? route.continue() : route.abort());
    const el = name => page.locator(`#lc-${name}`);
    const ready = () => page.waitForFunction(() => !document.querySelector('#lc-edit').hidden && !document.querySelector('#lc-ratio').disabled &&
      !document.querySelector('#lc-result').hasAttribute('aria-busy') && document.querySelector('#lc-result').dataset.backend);
    const manifest = async () => {
      await el('copy-data').click();
      return JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
    };
    async function save(name,file) {
      const event = page.waitForEvent('download');
      await el(name).click();
      const target = path.join(out,file);
      await (await event).saveAs(target);
      return fs.readFile(target);
    }
    async function drag(index,x,y) {
      const handle = page.locator('#lc-corners button').nth(index);
      const a = await handle.boundingBox(), b = await el('source').boundingBox();
      await page.mouse.move(a.x+a.width/2,a.y+a.height/2);
      await page.mouse.down(); await page.mouse.move(b.x+x*b.width,b.y+y*b.height,{steps:5}); await page.mouse.up();
    }
    await page.goto(origin+'/tools/livecrop/');
    const board = await page.evaluate(() => {
      const c = Object.assign(document.createElement('canvas'),{width:160,height:100}), g = c.getContext('2d');
      for (const [color,x,y] of [['#f00',0,0],['#0f0',80,0],['#00f',80,50],['#ff0',0,50]]) {
        g.fillStyle = color; g.fillRect(x,y,80,50);
      }
      return c.toDataURL().split(',')[1];
    });
    await el('input').setInputFiles([{name:'corners.png',mimeType:'image/png',buffer:Buffer.from(board,'base64')},
      {name:'broken.jpg',mimeType:'image/jpeg',buffer:Buffer.from('bad')}]);
    await ready();
    assert.match(await el('errors').innerText(),/broken\.jpg/);
    if (process.env.LC_MANUAL_ONLY !== '1') {
      assert.ok(await el('choices').locator('button').count());
      await el('choices').locator('button').first().click();
      assert.equal((await manifest()).photos[0].frame,1);
    }
    await el('reset').click();
    await drag(0,.2,.17);
    await ready();
    let edited = (await manifest()).photos[0];
    assert.equal(edited.frame,null);
    assert.equal(edited.corners.length,4);
    assert.ok(Math.abs(edited.corners[0].x-32)<1.5 && Math.abs(edited.corners[0].y-17)<1.5);
    assert.equal(edited.corners[1].x,160);
    assert.ok(!('crop' in edited));
    const corner = page.locator('#lc-corners button').first();
    await corner.focus(); await page.keyboard.press('Shift+ArrowDown');
    assert.ok((await manifest()).photos[0].corners[0].y > edited.corners[0].y);
    await el('angle').evaluate(input => { input.value='12.5'; input.dispatchEvent(new Event('input',{bubbles:true})); });
    assert.equal(await el('angle-value').textContent(),'12.5°');
    assert.notEqual((await manifest()).photos[0].corners[1].y,0);
    await el('reset').click(); await el('rotate').click(); await ready();
    edited = (await manifest()).photos[0];
    assert.deepEqual(edited.corners,[{x:0,y:100},{x:0,y:0},{x:160,y:0},{x:160,y:100}]);
    assert.deepEqual(edited.destination,{width:100,height:160});
    await el('format').selectOption('PNG');
    const png = await save('save','rotation.png');
    const check = await page.evaluate(async b64 => {
      const blob = new Blob([Uint8Array.from(atob(b64),n=>n.charCodeAt(0))],{type:'image/png'});
      const im = await createImageBitmap(blob), c = Object.assign(document.createElement('canvas'),{width:im.width,height:im.height});
      const g = c.getContext('2d');g.drawImage(im,0,0);
      const samples = [[10,10],[90,10],[90,150],[10,150]].map(([x,y])=>Array.from(g.getImageData(x,y,1,1).data));
      return {size:[im.width,im.height],samples};
    },png.toString('base64'));
    assert.deepEqual(check,{size:[100,160],samples:[[255,255,0,255],[255,0,0,255],[0,255,0,255],[0,0,255,255]]});
    await el('copy-img').click(); await page.waitForFunction(() => document.querySelector('#lc-status').textContent==='Copied');
    assert.deepEqual(await page.evaluate(async () => {
      const [item] = await navigator.clipboard.read(), im = await createImageBitmap(await item.getType('image/png'));
      return [im.width,im.height];
    }),[100,160]);
    await el('ratio').selectOption('0.8'); await ready();
    const atRatio = (await manifest()).photos[0];
    assert.deepEqual(atRatio.corners,edited.corners);
    assert.ok(Math.abs(atRatio.destination.width/atRatio.destination.height-.8)<.01);
    const ratioPNG = await save('save','rotation-ratio.png');
    assert.ok(ratioPNG.subarray(1,4).equals(Buffer.from('PNG')));

    const photo = await fs.readFile(path.resolve('docs/img/Photography/Architecture/P1230474.jpg'));
    await el('ratio').selectOption('0'); await ready();
    await el('input').setInputFiles([{name:'facade.jpg',mimeType:'image/jpeg',buffer:photo}, {name:'facade.jpg',mimeType:'image/jpeg',buffer:photo}]);
    await ready(); assert.equal(await el('count').textContent(),'3');
    await el('reset').click();
    for (const [i,[x,y]] of [[492,540],[1010,438],[1022,1298],[508,1382]].entries()) await drag(i,x/1920,y/1391);
    await ready();
    const final = await manifest(), facade = final.photos[1];
    assert.equal(facade.frame,null);
    assert.ok(facade.corners[1].y < facade.corners[0].y - 80);
    assert.ok(facade.destination.height > 800 && facade.destination.width > 500);
    const backend = await el('result').getAttribute('data-backend');
    if (process.env.REQUIRE_GPU === '1') assert.equal(backend,'webgpu');
    const batch = await save('zip','corrections.zip');
    assert.equal(batch.readUInt32LE(0),0x04034b50);
    assert.ok(batch.includes(Buffer.from('002-facade-crop.png')) && batch.includes(Buffer.from('003-facade-crop.png')));
    assert.ok(batch.includes(Buffer.from('livecrop.json')));
    assert.deepEqual(JSON.parse(await save('json','livecrop.json')), final);
    for (const key of ['source','result']) {
      const b64 = await el(key).evaluate(c=>c.toDataURL('image/jpeg',.92).split(',')[1]);
      await fs.writeFile(path.join(out,`facade-${key}.jpg`),Buffer.from(b64,'base64'));
    }
    await page.screenshot({path:path.join(out,'desktop.png'),fullPage:true});

    await el('clear').click();
    assert.equal(await el('edit').isVisible(),false);
    await ctx.addInitScript(() => { window.Worker = undefined; Object.defineProperty(navigator,'gpu',{value:undefined}); });
    await ctx.route('**/*.bin', route => route.fulfill({status:503,body:''}));
    await page.setViewportSize({width:375,height:812});
    await page.goto(origin+'/tools/livecrop/zh/');
    await el('example').click(); await ready();
    assert.equal(await page.locator('html').getAttribute('lang'),'zh-CN');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375);
    assert.equal(await page.locator('#lc-corners button').count(),4);
    assert.equal(await el('result').getAttribute('data-backend'),'cpu');
    await el('rotate').click(); await ready();
    await page.screenshot({path:path.join(out,'mobile-zh.png'),fullPage:true});
    assert.deepEqual(uploads,[]); assert.deepEqual(errors,[]);
    const modelReady = process.env.LC_MANUAL_ONLY !== '1';
    if (modelReady) assert.ok(loadedWeights.length, 'The browser must load the frozen four-corner weights');
    const evidence = {browser:browser.version(), backend, modelReady,
      rotation:check, facade, batchFiles:final.photos.length, mobileFallback:'cpu'};
    await fs.writeFile(path.join(out,'site-qa.json'),JSON.stringify(evidence,null,2)+'\n');
    console.log(JSON.stringify(evidence,null,2));
  } finally {
    await browser?.close(); await new Promise(resolve=>server.close(resolve));
  }
}
main().catch(e => { console.error(e); process.exitCode=1; });
