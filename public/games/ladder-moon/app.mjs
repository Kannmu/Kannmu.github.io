import { createIncrementalGame } from '../shared/incremental/engine.mjs';
import { MAX_SAVE_LENGTH } from '../shared/incremental/save.mjs';
import { bindStats, renderAchievements, setProgress } from '../shared/incremental/ui.mjs';
import { formatNumber } from '../shared/incremental/format.mjs';
import { downloadFile } from '../../js/browser-utils.mjs';
import { scene } from './scene.mjs';
import { GOAL, CAP, BOOST, BURN, RECHARGE, rules, units, stops, nextStop, badges, achievements, multiplier,
  landings, credits, speed, stride, tap, quote, buy, ignite, returnHome } from './rules.mjs';

const $ = selector => document.querySelector(selector);
const locale = document.documentElement.lang;
const zh = locale === 'zh-CN';
const t = (en, cn) => zh ? cn : en;
let cue;
import('../../js/kuro/commentator.mjs').then(({commentator})=>{
  cue=commentator($('#intro'),{
    enter:t('With 4 credits, buy a chair to climb automatically.','攒够4份建材，买一把椅子就能自动攀升。'),
    finish:seconds=>t(`Moon landing in ${seconds} seconds.`,`成功登月，用时${seconds}秒。`),
    record:seconds=>t(`New best time: ${seconds} seconds.`,`新纪录，用时${seconds}秒。`),
  });
}).catch(()=>{});
const name = item => zh ? item.zh : item.en;
const num = (n, decimals = 2) => formatNumber(n, { locale, decimals });
const precise = new Intl.NumberFormat(locale, { maximumFractionDigits: 2, roundingMode: 'floor' });
const metre = t('m', '米'), km = t('km', '公里');
const length = n => n < 1000 ? `${precise.format(n)} ${metre}` : `${precise.format(n / 1000)} ${km}`;
const rate = n => `${num(n)} ${metre}/${t('s', '秒')}`;
const duration = n => `${Math.floor(n / 3600)}:${[n / 60, n].map(v => String(Math.floor(v % 60)).padStart(2, '0')).join(':')}`;
const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
const paint = scene($('#climb canvas'));
const paintLog = bindStats($('#log dl'), [
  { label: t('Altitude', '高度'), read: s => length(s.height) },
  { label: t('To the Moon', '距月球'), read: s => length(GOAL - s.height) },
  { label: t('Auto climb', '自动攀升'), read: s => rate(s.height === GOAL ? 0 : speed(s)) },
  { label: t('Building credits', '建材'), read: s => precise.format(credits(s)) },
  { label: t('This climb', '本轮用时'), read: s => duration(s.elapsed) },
  { label: t('Best landing', '最快登月'), read: s => s.best === null ? '—' : duration(s.best) },
  { label: t('Landings', '登月次数'), read: landings },
  { label: t('Permanent multiplier', '永久倍率'), read: s => `×${num(multiplier(s.rounds))}` },
  { label: t('Total ascent', '累计攀升'), read: s => length(s.rounds * GOAL + s.height) },
  { label: t('Total taps', '累计垫高次数'), read: s => s.taps },
  { label: t('Comet rides', '彗星次数'), read: s => s.bursts },
  { label: t('Total time', '累计用时'), read: s => duration(s.time) },
  { label: t('Time away', '累计离线'), read: s => duration(s.away) },
], { locale });

let batch = 1, previous, flashTimer, settlement;
const cards = [...document.querySelectorAll('.lm-shop .inc-card')].map(button => ({ button,
  owned: button.querySelector('.lm-count'), price: button.querySelector('.lm-cost b'), gain: button.querySelector('.inc-rate'),
}));
function shop(s) {
  const cash = credits(s);
  text($('#credits'), num(cash));
  cards.forEach(({ button, owned, price, gain }, i) => {
    const { cost, available, locked, quantity, gain: delta } = quote(s, i, batch);
    const n = s.levels[i];
    const maxed = n === CAP;
    if (button.disabled === available) button.disabled = !available;
    if (button.dataset.locked !== String(locked)) button.dataset.locked = locked;
    if (button.dataset.maxed !== String(maxed)) button.dataset.maxed = maxed;
    const fill = !locked && !maxed && !available && s.height < GOAL ? (cash / cost).toFixed(3) : '0';
    if (button.style.getPropertyValue('--cash') !== fill) button.style.setProperty('--cash', fill);
    text(owned, `${n}`);
    text(price, maxed ? t('Max', '满级') : num(cost));
    text(gain, maxed ? '✓' : `+${num(delta)}/${t('s', '秒')}`);
    const need = s.height === GOAL ? t('Landed!', '已登月')
      : locked ? t(`Buy a level of ${name(units[i - 1])} to unlock this crew.`, `先购买一级${name(units[i - 1])}，就能解锁这支施工队。`)
      : cash < cost ? t(`Need ${precise.format(cost - cash)} more credits`, `还需 ${precise.format(cost - cash)} 建材`) : '';
    if (button.dataset.need !== need) button.dataset.need = need;
    const label = `${name(units[i])} ${n}/${CAP}  ` + (maxed ? t('Max', '满级') :
      `+${quantity} → +${rate(delta)}  ${precise.format(cost)} ${t('credits', '建材')}  ${need}`);
    if (button.title !== label) { button.title = label; button.setAttribute('aria-label', label); }
  });
}
function flash(message) {
  clearTimeout(flashTimer);
  text($('#flash'), message);
  flashTimer = setTimeout(() => text($('#flash'), ''), 4500);
}
function render({ state: s, reason, seconds }) {
  const landed = s.height === GOAL, bonus = `×${num(multiplier(s.rounds + 1))}`;
  const target = nextStop(s);
  const start = stops[stops.indexOf(target) - 1]?.height ?? 0;
  paint(s);
  text($('#height'), length(s.height));
  text($('#speed'), landed ? t('Landed!', '登月成功！') : `+${rate(speed(s))}`);
  text($('#multiplier'), s.rounds ? `×${num(multiplier(s.rounds))}` : '');
  text($('#stride'), `+${num(stride(s))} ${metre}`);
  const climb = $('#climb');
  if (climb.disabled !== landed) climb.disabled = landed;
  const climbLabel = landed ? t('Moon landing', '登月成功') : `${t('Climb', '垫高')} +${length(stride(s))}`;
  if (climb.ariaLabel !== climbLabel) climb.ariaLabel = climbLabel;
  const comet = $('#comet');
  if (comet.hidden !== landed) comet.hidden = landed;
  if (comet.disabled !== (s.charge < RECHARGE)) comet.disabled = s.charge < RECHARGE;
  if (comet.dataset.burning !== String(s.burn > 0)) comet.dataset.burning = s.burn > 0;
  const wait = `${Math.ceil(s.burn || RECHARGE - s.charge)}${t('s','秒')}`;
  text(comet.querySelector('span'), s.burn ? `×${BOOST} ${wait}` : wait);
  const cometLabel = t(`Comet: ×${BOOST} for ${BURN}s`, `彗星：${BURN} 秒 ×${BOOST}`) + (comet.disabled ? ` (${wait})` : '');
  if (comet.title !== cometLabel) comet.title = comet.ariaLabel = cometLabel;
  if ($('#return').hidden === landed) $('#return').hidden = !landed;
  text($('#return b'), bonus);
  text($('#bonus'), t(`On your next climb, the multiplier for manual and automatic climbing will go from ×${multiplier(s.rounds)} to ${bonus}.`, `下一轮手动垫高和自动攀升的倍率会从 ×${multiplier(s.rounds)} 提高到 ${bonus}。`));
  text($('#stop'), landed ? t('Moon landing', '登月成功') : name(target));
  text($('#distance'), landed ? duration(s.elapsed) : length(target.height));
  setProgress($('#segment'), s.height - start, target.height - start);
  if (!previous || credits(s) !== credits(previous) || s.levels !== previous.levels || !!s.burn !== !!previous.burn || landed !== (previous.height === GOAL)) shop(s);
  if ($('#log').open) paintLog(s);
  if (s.unlocked !== previous?.unlocked) {
    const rows = achievements.list(s.unlocked).map(({ unlockedAt }, i) => ({ name: name(badges[i]), unlockedAt }));
    renderAchievements($('#prizes ul'), rows, { locked: t('Locked', '未达成'), unlocked: t('Earned', '已达成') });
    text($('#prizes-title'), `${t('Achievements','成就')} ${Object.keys(s.unlocked).length}/${badges.length}`);
    if (previous && !['import','reset'].includes(reason)) {
      const gained = badges.filter(b => Object.hasOwn(s.unlocked, b.id) && !Object.hasOwn(previous.unlocked, b.id));
      if (gained.length) flash(`✦ ${name(gained.at(-1))}`);
    }
  }
  if (previous && previous.height < s.height && nextStop(previous) !== target) flash(`✦ ${name(stops[stops.indexOf(target) - 1])}`);
  if (landed && previous && previous.height !== GOAL) cue?.(previous.best && s.elapsed < previous.best ? 'record' : 'finish', Math.round(s.elapsed));
  if (landed && previous?.height !== GOAL) flash(t('Moon landing!', '登月成功！'));
  if (seconds && settlement && ['start','offline'].includes(reason)) {
    const { dt, gain } = settlement;
    if (dt > 0) {
      const time = dt < 1 ? `${num(dt)}${t('s', '秒')}` : duration(dt);
      const distance = gain > 0 && gain < .01 ? `<0.01 ${metre}` : length(gain);
      flash(`${t('Away','离线')} ${time}  +${distance}`);
    }
    settlement = null;
  }
  previous = s;
}
const errors = {
  conflict: t('Another tab updated the save, so this tab could not save your progress. Export your progress, then close the other tab and reload this page.', '另一标签页已更新存档，此页的进度未能保存。请先导出当前进度，再关闭另一标签页并刷新本页。'),
  storage: t('This browser could not save your progress. Open Save and select Export JSON to keep a copy.', '浏览器无法保存进度。请打开「存档」，点「导出存档」留一份备份。'),
  'wrong-game': t('This save belongs to another game.', '这不是本游戏的存档。'),
  'future-version': t('This save was made in a newer version of the game. Import it in that version or a later one.', '这份存档来自较新的游戏版本。请在该版本或更新的版本中导入。'),
  'too-large': t('Save file too large.', '存档文件过大。'),
  inactive: t('Return to the game and retry.', '请回到游戏后重试。'),
};
const error = reason => errors[reason] ?? t('This save is invalid. No saved progress was overwritten. Try importing a backup of this game.', '这份存档无效，原有进度未被覆盖。可以试着导入本游戏的备份。');
const game = createIncrementalGame({ ...rules, onChange: render,
  advance(s, seconds, context) {
    const next = rules.advance(s, seconds, context);
    if (context.offline) settlement = { dt: next.elapsed - s.elapsed, gain: next.height - s.height };
    return next;
  },
  onSaveError({ reason }) { $('#warning').hidden = false; text($('#warning'), error(reason)); },
});
function action(reducer) {
  if (game.act(reducer)) game.save();
}
$('#climb').addEventListener('click', event => {
  const before = game.getState();
  if (!game.act(tap) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const stage = $('.lm-stage');
  const rect = stage.getBoundingClientRect();
  const pop = document.createElement('span');
  pop.className = 'lm-pop'; pop.ariaHidden = 'true';
  pop.textContent = `+${num(stride(before))}`;
  pop.style.left = `${event.detail ? Math.max(50, Math.min(rect.width - 50, event.clientX - rect.x)) : rect.width / 2}px`;
  pop.style.top = `${event.detail ? Math.max(65, event.clientY - rect.y - 28) : rect.height * .78}px`;
  stage.append(pop); setTimeout(() => pop.remove(), 750);
});
$('#comet').onclick = () => action(ignite);
cards.forEach(({ button }, i) => {
  button.onclick = () => action(s => buy(s, i, batch));
  button.onpointerdown = () => {
    if (button.disabled && button.dataset.need) flash(button.dataset.need);
  };
});
const quantities = [...document.querySelectorAll('.lm-batch button')];
quantities.forEach((button, index) => {
  button.onclick = () => {
    batch = [1, 10, Infinity][index];
    quantities.forEach(b => b.setAttribute('aria-pressed', b === button));
    shop(game.getState());
  };
});
for (const opener of document.querySelectorAll('[data-panel]')) {
  opener.onclick = () => {
    if (opener.dataset.panel === 'log') paintLog(game.getState());
    if (opener.dataset.panel === 'saves') text($('#result'), '');
    document.getElementById(opener.dataset.panel).showModal();
  };
}
$('#again').onclick = () => {
  $('#prestige').close(); action(returnHome); quantities[0].click(); $('#climb').focus();
};
function report(result, message) {
  text($('#result'), result.ok ? message : error(result.reason));
  if (result.ok) { $('#warning').hidden = true; quantities[0].click(); flash(''); }
}
$('#export').onclick = () => {
  const result = game.exportSave();
  if (!result.ok) return text($('#result'), error(result.reason));
  try {
    downloadFile(result.text, 'ladder-moon.json', 'application/json');
    text($('#result'), t('Download started.', '已开始下载。'));
  } catch { text($('#result'), t('Download failed.', '下载失败。')); }
};
$('#import').onclick = () => $('#file').click();
$('#file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (file.size > MAX_SAVE_LENGTH * 3) return text($('#result'), error('too-large'));
  let raw;
  try { raw = await file.text(); } catch { return text($('#result'), t('Cannot read file.', '文件读取失败。')); }
  if ($('#saves').open && confirm(t('Import this save? It will replace all your progress, including your current climb and records.', '导入这份存档？它会覆盖你当前的全部进度，包括本轮攀升和已有记录。'))) {
    report(game.importSave(raw), t('Save restored.', '已恢复存档。'));
  }
};
$('#reset').onclick = () => {
  if (confirm(t('Reset the game? This will erase your current climb, permanent multiplier, records and achievements. You cannot undo this.', '重置游戏？这会清空当前攀升进度、永久倍率、记录和成就。清空后无法撤销。'))) {
    report(game.reset(), t('All progress erased.', '已清空进度。'));
  }
};
game.start();
