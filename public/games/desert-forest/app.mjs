import { createIncrementalGame } from '../shared/incremental/engine.mjs';
import { MAX_SAVE_LENGTH } from '../shared/incremental/save.mjs';
import { formatNumber } from '../shared/incremental/format.mjs';
import { bindStats, renderAchievements, setProgress } from '../shared/incremental/ui.mjs';
import '/js/site-sound.mjs';
import { downloadFile } from '/js/browser-utils.mjs';
import { rules, lands, awards, names, equipment, production, goal, lifetime, cover, heritage, multiplier, climate, finished, wallet, DEW, plant, collect, buy, quote, travel } from './forest.mjs';
import { landscape } from './landscape.mjs';

const $ = id => document.getElementById(id);
const locale = document.documentElement.lang === 'zh-CN' ? 'zh-CN' : 'en';
const t = (en, zh) => locale === 'en' ? en : zh;
const num = (x, decimals = 2) => formatNumber(x, { locale, decimals });
const integer = new Intl.NumberFormat(locale);
const exact = n => integer.format(Math.floor(n));
const clock = seconds => [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, Math.floor(seconds) % 60].map(n => String(n).padStart(2, '0')).join(':');
const terrain = s => `${s.round + 1}  ${t(...lands[s.round % lands.length])}`;
const rateLabel = x => `+${num(x)}/${t('s', '秒')}`;
const tapLabel = x => `+${num(x)}/${t('tap', '次')}`;
const update = (node, value) => { if (node.textContent !== value) node.textContent = value; };
const canvas = document.querySelector('canvas');
const world = landscape(canvas);
const journal = $('journal');
const cards = [...document.querySelectorAll('.slot')];
const modes = [1, 10, 100];
let batch = 1, inspected = -1, offlineGain = 0, previousAwards, messageTimeout, tipTimeout, lastSeeds;
function landmark(s) {
  const next = [['wing', 500], ['well', goal(s) / 100], ['wind', goal(s) / 10], ['herd', goal(s) * .4], ['grove', goal(s)]]
    .find(([, trees]) => s.trees < trees);
  return next ? `${t(...names[next[0]])} · ${num(next[1])}` : '✓';
}
const status = $('message');
const stats = bindStats(document.querySelector('.inc-stats'), [
  ['Trees', '本轮植树', s => `${exact(s.trees)} / ${exact(goal(s))}`],
  ['Restored', '目标进度', s => cover(s) > 0 && cover(s) < .0001 ? '<0.01%' : `${Math.floor(cover(s) * 10000) / 100}%`],
  ['Next landmark', '下一里程碑', landmark],
  ['Seeds', '可用种子', s => exact(wallet(s))],
  ['Per tap', '每次手种', s => production(s).tap],
  ['Per second', '每秒自动', s => finished(s) ? 0 : production(s).rate],
  ['Tool synergy', '工具协同', s => `×${num(climate(s))}`],
  ['Heirlooms', '传家种', s => `×${num(multiplier(s))} · ${t('Auto', '自动')} +${s.roots * 14}% · ${t('Tap', '手种')} +${(heritage(s) - s.roots) * 19}%`],
  ['This desert', '本轮时长', s => clock(s.age)],
  ['Lifetime trees', '累计植树', lifetime], ['Taps', '累计手种次数', s => s.taps], ['Sun drops', '阳光露珠', s => s.drops],
  ['Total time', '累计时长', s => clock(s.elapsed)], ['Offline time', '离线时长', s => clock(s.offline)], ['Offline trees', '离线植树', s => s.offlineTrees],
].map(([en, zh, read]) => ({label: t(en,zh), read})), { locale });
function notify(text, duration = 3400) {
  clearTimeout(messageTimeout);
  status.hidden = false; status.textContent = text;
  messageTimeout = setTimeout(() => { status.hidden = true; }, duration);
}
function error({ reason }) {
  const messages = {
    storage: t('This browser could not save your progress. Open Save and select Export to keep a copy.', '浏览器无法保存进度。请打开「存档」，点「导出」留一份备份。'),
    conflict: t('Another tab updated the save, so this tab could not save your progress. Export your progress, then close the other tab and reload this page.', '另一标签页已更新存档，此页的进度未能保存。请先导出当前进度，再关闭另一标签页并刷新本页。'),
    'wrong-game': t('This file belongs to a different game.', '文件属于其他游戏。'),
    'future-version': t('This save was made in a newer version of the game. Import it in that version or a later one.', '这份存档来自较新的游戏版本。请在该版本或更新的版本中导入。'),
    'too-large': t('Save file too large.', '存档文件过大。'),
    inactive: t('Return to the game and retry.', '请回到游戏后重试。'),
  };
  return messages[reason] ?? t('The save is invalid. You can import a backup to restore progress or reset the game to start over.', '这份存档无效。你可以导入备份恢复进度，或重置游戏从头开始。');
}
function saveProblem(result) {
  $('warning').hidden = false;
  update($('warning'), error(result)); update($('result'), error(result));
}
function tab(index) {
  document.querySelectorAll('.tabs button').forEach((el, i) => {
    el.setAttribute('aria-pressed', String(i === index));
    $(`page${i}`).hidden = i !== index;
  });
}
function showJournal(s) {
  update($('terrain'), terrain(s));
  setProgress(journal.querySelector('progress'), s.trees, goal(s));
  stats(s);
}
function inspect(s, i) {
  const tip = $('tip');
  if (i < 0) { tip.hidden = true; return; }
  const { quantity, cost, canBuy } = quote(s, i, batch);
  const tool = equipment[i];
  const label = t(tool.en, tool.zh);
  const after = production({ ...s, levels: s.levels.map((n,j) => i === j ? n + quantity : n) });
  const before = production(s);
  const effect = i === 0 ? tapLabel(after.tap - before.tap) : rateLabel(after.rate - before.rate);
  const missing = exact(cost - wallet(s));
  const price = canBuy ? `${exact(cost)} ${t('seeds', '种子')}` : t(`Need ${missing} more seeds`, `还差 ${missing} 粒种子`);
  update(tip, quantity ? `${label} ×${quantity}  ·  ${effect}  ·  ${price}` : `${label} ${t('MAX', '已满级')}`);
  tip.hidden = false;
}
function shop(s) {
  const seeds = wallet(s);
  cards.forEach((card, i) => {
    const { cost, quantity, canBuy } = quote(s, i, batch);
    const item = equipment[i], button = card.firstElementChild;
    const label = `${t(item.en, item.zh)} ${s.levels[i]} · ${quantity ? `+${quantity}, ${exact(cost)} ${t('seeds','种子')}` : t('MAX','已满级')}`;
    button.disabled = !canBuy;
    button.setAttribute('aria-label', label);
    card.tabIndex = canBuy ? -1 : 0;
    card.setAttribute('aria-label', label);
    update(card.lastElementChild, !canBuy && cost ? t(`Need ${exact(cost - seeds)} more seeds`, `还差 ${exact(cost - seeds)} 粒种子`) : '');
    update(card.querySelector('.level'), String(s.levels[i]));
    update(card.querySelector('b'), cost ? num(cost, 1) : t('Max','满'));
  });
  inspect(s, inspected);
}
function render({ state: s, reason, seconds }) {
  const complete = finished(s);
  const { rate, tap } = production(s);
  world.update(s);
  $('start').hidden = Boolean(s.trees);
  $('land').disabled = complete;
  update($('count'), num(Math.floor(s.trees)));
  update($('target'), `/ ${num(goal(s))}`);
  update($('speed'), complete ? '100%' : rateLabel(rate));
  update($('balance'), num(wallet(s)));
  update($('power'), `+${num(tap)}`);
  if (complete) { inspected = -1; $('tip').hidden = true; }
  $('tools').hidden = complete;
  $('next').hidden = !complete || s.round >= 100000;
  $('sun').hidden = complete || s.dew < DEW;
  if (!$('sun').hidden) {
    update($('sun').querySelector('b'), `×${Math.floor(s.dew / DEW)}`);
    $('sun').title = t('Collect a sun drop to get 25 seconds of automatic growth at once.', '收取一滴阳光露珠，立刻获得相当于自动种植 25 秒的树木。');
    $('sun').setAttribute('aria-label', $('sun').title);
  }
  if (!complete && (reason !== 'tick' || lastSeeds !== wallet(s))) shop(s);
  lastSeeds = wallet(s);
  if (journal.open) showJournal(s);
  const offline = seconds > 0 && (reason === 'start' || reason === 'offline');
  if (previousAwards !== s.unlocked) {
    const rows = awards.list(s.unlocked).map(row => ({ ...row, name: t(...names[row.id]) }));
    renderAchievements(journal.querySelector('ul'), rows, { locked: '—', unlocked: t('Earned', '已达成') });
    const gained = rows.filter(r => r.unlockedAt !== null && !Object.hasOwn(previousAwards ?? {}, r.id));
    if (gained.length && previousAwards && reason !== 'import') notify(`✦ ${gained.map(r => r.name).join(' / ')}`);
    previousAwards = s.unlocked;
  }
  if (reason === 'import' || reason === 'reset') status.hidden = true;
  if (offline) notify(`${t('Away','离线')} ${seconds < 1 ? '<1' + t('s','秒') : clock(seconds)}  ·  +${exact(offlineGain)} ${t('trees','棵')}`, seconds < 1 ? 1600 : 5000);
}
const game = createIncrementalGame({ ...rules, onChange: render, onSaveError: saveProblem,
  advance(s, seconds, context) {
    const next = rules.advance(s, seconds, context);
    if (context.offline) offlineGain = next.offlineTrees - s.offlineTrees;
    return next;
  },
});
function feedback(x,y,n) {
  world.burst(x,y);
  const label = document.createElement('span');
  label.className = 'gain'; label.textContent = `+${num(n)}`;
  label.style.left = `${Math.max(8,Math.min(92,x*100))}%`; label.style.top = `${Math.max(15,y*100)}%`;
  $('game').append(label); setTimeout(() => label.remove(), 750);
}
$('land').onclick = event => {
  const box = canvas.getBoundingClientRect();
  const scale = v => Math.max(0, Math.min(1, v));
  const x = event.detail ? scale((event.clientX - box.left) / box.width) : .5;
  const y = event.detail ? scale((event.clientY - box.top) / box.height) : .5;
  let gain = 0;
  game.act(s => {
    const next = plant(s, x, y); gain = Math.floor(next.trees) - Math.floor(s.trees); return next;
  });
  if (gain) {
    feedback(x,y,gain);
    if (game.getState().taps === 1) game.save();
  }
};
$('sun').onclick = () => {
  let gain = 0;
  game.act(s => {
    const next = collect(s);
    gain = Math.floor(next.trees) - Math.floor(s.trees);
    return next;
  });
  if (gain) {
    feedback(.5,.46, gain);
    game.save();
  }
};
function hover(i) { inspected = i; inspect(game.getState(), i); }
cards.forEach((card, i) => {
  card.onpointerenter = e => { if (e.pointerType === 'mouse') hover(i); };
  card.onpointerleave = e => { if (e.pointerType === 'mouse') hover(-1); };
  card.onfocusin = () => hover(i); card.onfocusout = () => hover(-1);
  card.onpointerdown = e => {
    if (e.pointerType === 'mouse') return;
    clearTimeout(tipTimeout); hover(i);
    tipTimeout = setTimeout(() => hover(-1), 2300);
  };
  card.firstElementChild.onclick = event => {
    game.act(s => buy(s, i, batch)); game.save();
    if (!event.detail && card.firstElementChild.disabled) card.focus();
  };
});
$('batch').onclick = () => {
  batch = modes[(modes.indexOf(batch) + 1) % modes.length];
  update($('batch'), batch === 100 ? t('Max', '最大') : `×${batch}`);
  $('batch').setAttribute('aria-label', `${t('Buy quantity', '购买数量')} ${$('batch').textContent}`);
  shop(game.getState());
};
function openJournal(index) {
  tab(index); showJournal(game.getState()); journal.showModal(); journal.scrollTop = 0;
}
$('menu').onclick = () => openJournal(2);
$('meters').onclick = () => openJournal(0);
$('close').onclick = () => journal.close();
document.querySelectorAll('.tabs button').forEach((el,i) => { el.onclick = () => tab(i); });
$('view').onclick = () => $('view').setAttribute('aria-pressed', String($('game').classList.toggle('quiet')));
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || journal.open || $('crossing').open) return;
  if ($('game').classList.contains('quiet')) $('view').click(); else openJournal(0);
});
$('next').onclick = () => {
  const s = game.getState(), extra = s.round < 8, next = travel(s, true);
  update($('destination'), `${terrain(next)} · ${num(goal(next))}`);
  $('leaf').hidden = $('inherit').hidden = !extra;
  update($('root'), extra ? t('Auto +14%', '自动 +14%') : t('Start over here','前往新沙漠'));
  $('crossing').showModal();
};
$('stay').onclick = () => $('crossing').close();
for (const id of ['root','leaf']) $(id).onclick = () => {
  if (!confirm(t('Go to the next desert? This will clear the trees, seeds, sun drops and tools from this round.', '前往下一片沙漠？本轮的树木、种子、阳光露珠和工具都会清空。'))) return;
  if (game.act(s => travel(s, id === 'root'))) {
    game.save(); $('crossing').close(); $('land').focus();
    notify(terrain(game.getState()));
  }
};
$('export').onclick = () => {
  const result = game.exportSave();
  if (result.ok) downloadFile(result.text, 'desert-forest.json', 'application/json');
  update($('result'), result.ok ? t('Save exported.', '存档已导出。') : error(result));
};
function replaced(result, message) {
  if (result.ok) $('warning').hidden = true;
  update($('result'), result.ok ? message : error(result));
}
$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  const file = $('file').files[0]; $('file').value = '';
  if (!file) return;
  if (file.size > MAX_SAVE_LENGTH * 3) return update($('result'), error({ reason: 'too-large' }));
  let text;
  try { text = await file.text(); } catch { return update($('result'), t('Could not read the file.', '文件读取失败。')); }
  if (confirm(t('Import this save? It will replace all your current progress.', '导入这份存档？它会覆盖你当前的全部进度。'))) replaced(game.importSave(text), t('Save imported.', '存档已导入。'));
};
$('reset').onclick = () => {
  if (confirm(t('Reset the game? This will erase all progress, including your heirlooms and awards.', '重置游戏？这会清空全部进度，包括传家种和成就。'))) replaced(game.reset(), t('Progress reset.', '进度已重置。'));
};
game.start();
