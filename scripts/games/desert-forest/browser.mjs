// Run against scripts/site/preview/serve-site.py. Use a fresh, isolated context per case.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { rules, createState, plant, advance, buy, goal, travel } from '../../../public/games/desert-forest/forest.mjs';
import { createSaveStore } from '../../../public/games/shared/incremental/save.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = new URL(process.argv[2]).origin;
assert.equal(new URL(origin).hostname, '127.0.0.1');
const route = '/games/desert-forest/';
const browser = await chromium.launch({executablePath:process.env.CHROME});
const errors = [];
const store = createSaveStore(rules);
const snapshot = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)).state, store.key);
const shots = async (page, label) => {
  if (process.env.SHOTS) await page.screenshot({path:`${process.env.SHOTS}/${label}.png`});
};
function fixture(trees, round = 0) {
  let s = plant(createState(),.43,.5);
  for (let i=0;i<round;i++) s=plant(travel(advance({...s,trees:goal(s)},0), true),.43,.5);
  s = advance({...s,trees},0);
  for (let i=0;i<6;i++) s=buy(s,i,10);
  const encoded = store.encode(s, Date.now());
  assert.ok(encoded.ok);
  return encoded.text;
}
async function pageFor(width, dark = false) {
  const context = await browser.newContext({ viewport:{width, height:740}, hasTouch:width === 360,
    serviceWorkers:'block', colorScheme:dark?'dark':'light', baseURL:origin });
  await context.route('**/*', req => req.request().url().startsWith(origin + '/') ? req.continue() : req.abort());
  context.on('page', p => {
    p.on('pageerror', e => { console.error(e); errors.push(e.message); });
    p.on('response', r => { if (r.status()>=400) errors.push(`${r.status()} ${r.url()}`); });
  });
  context.setDefaultTimeout(7000);
  return context.newPage();
}
function answer(p, yes) { p.once('dialog', d => yes ? d.accept() : d.dismiss()); }
async function load(p, text, accept=true) {
  answer(p,accept);
  await p.setInputFiles('#file', { name:'forest.json', mimeType:'application/json', buffer:Buffer.from(text) });
  await p.waitForTimeout(120);
}
try {
  for (const [width, dark, lang] of [[1280,false,''], [360,true,'zh/']]) {
    const p = await pageFor(width,dark);
    const base=route+lang;
    if (lang) await p.emulateMedia({reducedMotion:'reduce'});
    await p.goto(lang ? '/zh/games/' : '/games/');
    await p.locator(`a.toolbox-open[href="${base}"]`).click();
    await p.waitForURL(origin+base);
    await p.waitForFunction(() => document.querySelector('canvas')?.width > 0 && document.querySelector('canvas').width !== 300, null, {polling:100});
    await p.waitForFunction(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))));
    assert.ok(await p.evaluate(() => document.querySelector('.project-notes-jump').getBoundingClientRect().top >= innerHeight));
    assert.equal(await p.getAttribute('html','lang'),lang?'zh-CN':'en');
    assert.equal(await p.getAttribute('html','data-theme'),dark?'dark':'light');
    await shots(p,`start-${width}`);
    if (lang) await p.touchscreen.tap(140,310);
    else { await p.focus('#land'); await p.keyboard.press('Space'); }
    assert.equal(await p.innerText('#count'),'1');
    assert.equal((await snapshot(p)).trees,1);
    await p.mouse.click(width*.4,340,{clickCount:11});
    await p.locator('.inc-card').nth(1).click();
    assert.equal((await snapshot(p)).levels[1],1);
    await p.reload();
    await p.waitForFunction(() => document.getElementById('speed').textContent.includes('0.5'));
    await p.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
      const now = Date.now; Date.now=()=>now()+120000;
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
      Date.now=now;
    });
    assert.ok((await snapshot(p)).offlineTrees >= 60);
    await p.click('#sun'); assert.equal((await snapshot(p)).drops,1);
    await p.click('#meters'); await shots(p,`stats-${width}`);
    await p.click('[aria-controls=page1]'); assert.ok(await p.locator('li[data-unlocked=true]').count()>=3);
    await p.keyboard.press('Escape'); await p.click('#menu');
    await p.evaluate(()=>localStorage.setItem('test-other','keep'));
    const downloading=p.waitForEvent('download'); await p.click('#export');
    const downloaded = await readFile(await (await downloading).path(),'utf8');
    assert.ok(store.decode(downloaded).ok);
    answer(p,false); await p.click('#reset'); assert.equal((await snapshot(p)).levels[1],1);
    answer(p,true); await p.click('#reset'); assert.equal((await snapshot(p)).trees,0);
    await load(p,downloaded,false); assert.equal((await snapshot(p)).trees,0);
    await load(p,downloaded); assert.equal((await snapshot(p)).levels[1],1);
    await load(p,'{bad json'); assert.equal((await snapshot(p)).levels[1],1);
    assert.equal(await p.evaluate(()=>localStorage.getItem('test-other')),'keep');
    await p.click('[data-site-language]');
    await p.waitForURL(origin+route+(lang?'':'zh/'));
    await p.waitForFunction(() => document.getElementById('speed').textContent.includes('0.5'));
    if (lang) await p.emulateMedia({reducedMotion:'no-preference'});
    await p.click('#menu'); await load(p,fixture(16000000)); await p.click('#close');
    await p.waitForTimeout(350); await shots(p,`lake-${width}`);
    assert.ok(await p.evaluate(()=>[...document.querySelectorAll('#hud,#tools,.inc-card')].every(el=>el.scrollWidth<=el.clientWidth+1)));
    await p.click('#view'); assert.ok(await p.isHidden('#menu'));
    await p.keyboard.press('Escape'); await p.click('#menu');
    await load(p,fixture(100000000)); await p.click('#close');
    await p.click('#next'); await p.click('#stay'); assert.equal((await snapshot(p)).round,0);
    await p.click('#next'); await shots(p,`crossing-${width}`);
    answer(p,false); await p.click('#root'); assert.equal((await snapshot(p)).round,0);
    answer(p,true); await p.click('#root');
    assert.equal((await snapshot(p)).round,1); assert.equal((await snapshot(p)).trees,0);
    await shots(p,`canyon-${width}`);
    for (const map of [2,3]) {
      await p.click('#menu'); await load(p,fixture(200,map)); await p.click('#close');
      assert.equal((await snapshot(p)).round,map); await shots(p,`map-${map}-${width}`);
    }
    await p.click('#menu'); await p.click(`a[href$="guide/"]`);
    const home=await p.getAttribute('#to-forest','href'); assert.equal(new URL(home,origin).href,origin+route+(lang?'':'zh/'));
    await p.context().close();
    console.log(`Passed ${width}px: bilingual controls, planting, offline, save round trip, four maps and guide`);
  }
  const p = await pageFor(980);
  await p.goto(route); await p.click('#land');
  const sibling=await p.context().newPage();
  await sibling.goto(route); await sibling.click('#land');
  await sibling.click('#menu'); answer(sibling,true); await sibling.click('#reset');
  await p.bringToFront(); await p.mouse.click(420,300,{clickCount:10});
  await p.locator('.inc-card').first().click();
  assert.match(await p.innerText('#warning'),/Another tab updated the save/);
  assert.equal((await snapshot(p)).trees,0);
  await p.context().close();
  const blocked=await pageFor(360);
  await blocked.addInitScript(()=>{ Storage.prototype.setItem=()=>{throw new DOMException('Denied','QuotaExceededError');}; });
  await blocked.goto(route); await blocked.click('#land');
  assert.match(await blocked.innerText('#warning'),/This browser could not save your progress/);
  await blocked.click('#menu'); answer(blocked,true); await blocked.click('#reset');
  assert.equal(await blocked.innerText('#count'),'1');
  assert.deepEqual(errors,[]);
  console.log('Passed concurrent tabs and denied writes');
} finally { await browser.close(); }
