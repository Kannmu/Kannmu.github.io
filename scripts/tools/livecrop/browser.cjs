// Run against a completed Jekyll build. Writes evidence only to the chosen output directory.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'), http=require('node:http');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const root=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]);
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.pdf':'application/pdf'};
async function main(){
  await fs.mkdir(out,{recursive:true});const server=http.createServer(async(req,res)=>{
    try{let route=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(route.endsWith('/'))route+='index.html';const f=path.resolve(root,'.'+route);if(!f.startsWith(root+path.sep))throw Error();const b=await fs.readFile(f);res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});res.end(b);}catch{res.writeHead(404);res.end();}
  });await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin=`http://127.0.0.1:${server.address().port}`;
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true});
    const ctx=await browser.newContext({permissions:['clipboard-read','clipboard-write'],viewport:{width:1280,height:900}});
    const page=await ctx.newPage(),errors=[],uploads=[];page.on('pageerror',e=>errors.push(e.message));ctx.on('request',r=>{if(r.method()!=='GET')uploads.push(r.url());});
    const ready=()=>page.waitForFunction(()=>!document.querySelector('#lc-ratio').disabled&&document.querySelector('#lc-list').children.length>0);
    await page.goto(origin+'/tools/livecrop/');await page.locator('#lc-example').click();await ready();
    assert.equal(await page.locator('#lc-name').innerText(),'stream.webp');
    async function figure(prefix){for(const n of ['source','result']){const data=await page.locator('#lc-'+n).evaluate(el=>el.toDataURL('image/jpeg',.89).split(',')[1]);await fs.writeFile(path.join(out,`${prefix}-${n}.jpg`),Buffer.from(data,'base64'));}}
    await figure('stream');await page.screenshot({path:path.join(out,'desktop.png'),fullPage:true});
    await page.locator('#lc-choices button').nth(1).click();await page.locator('#lc-copy-data').click();
    assert.equal(JSON.parse(await page.evaluate(()=>navigator.clipboard.readText())).photos[0].frame,2);
    const source=await fs.readFile(path.resolve('docs/img/Photography/Architecture/P1230474.jpg'));
    await page.locator('#lc-input').setInputFiles([{name:'建筑.jpg',mimeType:'image/jpeg',buffer:source},{name:'broken.jpg',mimeType:'image/jpeg',buffer:Buffer.from('bad')},{name:'建筑.jpg',mimeType:'image/jpeg',buffer:source}]);
    await page.waitForFunction(()=>document.querySelector('#lc-count').textContent==='3'&&!document.querySelector('#lc-ratio').disabled);
    assert.ok((await page.locator('#lc-errors').innerText()).includes('broken.jpg'));
    await page.locator('#lc-ratio').selectOption('0.8');await ready();await page.locator('#lc-list button').nth(1).click();await figure('architecture');
    await page.locator('#lc-format').selectOption('PNG');await page.locator('#lc-copy-data').click();
    const manifest=JSON.parse(await page.evaluate(()=>navigator.clipboard.readText()));assert.equal(manifest.ratio,'4:5');assert.equal(manifest.photos.length,3);
    await page.locator('#lc-copy-img').click();await page.waitForFunction(()=>!document.querySelector('#lc-copy-img').disabled&&document.querySelector('#lc-status').textContent==='Copied');
    const copied=await page.evaluate(async()=>{const [p]=await navigator.clipboard.read();const b=await createImageBitmap(await p.getType('image/png'));return [b.width,b.height];});
    const crop=manifest.photos[1].crop;assert.deepEqual(copied,[crop.width,crop.height]);
    async function download(id,target){const event=page.waitForEvent('download');await page.locator('#lc-'+id).click();await (await event).saveAs(path.join(out,target));}
    await download('save','single.png');await download('json','crops.json');await download('zip','batch.zip');
    // Benchmark precisely the same descriptor and candidate selection that run in the worker.
    const bench=await page.evaluate(async()=>{
      const {loadModel,suggest}=await import('/tools/livecrop/engine.mjs');const m=await loadModel();
      const im=new Image();im.src='/tools/livecrop/stream.webp';await im.decode();const c=document.createElement('canvas');c.width=c.height=96;const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(im,0,0,96,96);const p=g.getImageData(0,0,96,96).data;
      const times=[];let candidates;for(let i=0;i<110;i++){const a=performance.now();const r=suggest(m,p,im.width,im.height,1);const ms=performance.now()-a;candidates=r.candidates;if(i>=10)times.push(ms);}times.sort((a,b)=>a-b);return {image:[im.width,im.height],ratio:'1:1',warmups:10,runs:100,candidates,p50_ms:times[49],p95_ms:times[94]};
    });
    Object.assign(bench,{cpu:os.cpus()[0].model,browser:'Chromium '+browser.version(),scope:'warm descriptor and candidate ranking only; excludes decode, model loading, rendering and export'});
    await fs.writeFile(path.join(out,'browser.json'),JSON.stringify(bench,null,2)+'\n');
    await page.locator('#lc-clear').click();assert.equal(await page.locator('#lc-edit').isVisible(),false);
    const rotated=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=20;c.height=12;const g=c.getContext('2d');g.fillStyle='red';g.fillRect(0,0,10,12);g.fillStyle='blue';g.fillRect(10,0,10,12);return c.toDataURL('image/jpeg').split(',')[1];});
    const jpg=Buffer.from(rotated,'base64'),exif=Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000','hex');
    await page.locator('#lc-input').setInputFiles({name:'rotated.jpg',mimeType:'image/jpeg',buffer:Buffer.concat([jpg.subarray(0,2),exif,jpg.subarray(2)])});await ready();
    assert.equal(await page.locator('#lc-size').textContent(),'12 × 20');
    await page.locator('#lc-ratio').selectOption('0');await ready();await download('save','rotated.png');
    await page.locator('#lc-clear').click();
    await page.setViewportSize({width:375,height:812});await page.goto(origin+'/tools/livecrop/zh/');await page.locator('#lc-example').click();await ready();
    assert.equal(await page.locator('html').getAttribute('lang'),'zh-CN');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375);
    await page.screenshot({path:path.join(out,'mobile-zh.png'),fullPage:true});
    // The worker fallback still uses actual weights. An unavailable weight file must be reported.
    await ctx.addInitScript(()=>{window.Worker=undefined;});await page.reload();await page.locator('#lc-example').click();await ready();
    await ctx.route('**/model-v1-*.bin',route=>route.fulfill({status:503,body:''}));await page.reload();await page.locator('#lc-example').click();await page.locator('#lc-errors li').waitFor();assert.match(await page.locator('#lc-errors').innerText(),/模型/);assert.equal(await page.locator('#lc-edit').isVisible(),false);
    assert.deepEqual(errors,[]);assert.deepEqual(uploads,[]);console.log(JSON.stringify({browser:bench,clipboardPixels:copied,batch:manifest.photos.length,unexpectedRequests:uploads},null,2));
  }finally{await browser?.close();await new Promise(r=>server.close(r));}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
