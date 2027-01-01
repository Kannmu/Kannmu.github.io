import { createIncrementalGame } from '../shared/incremental/engine.mjs';
import { MAX_SAVE_LENGTH } from '../shared/incremental/save.mjs';
import { formatNumber } from '../shared/incremental/format.mjs';
import { bindStats, renderAchievements, setProgress } from '../shared/incremental/ui.mjs';
import { downloadFile } from '../../js/browser-utils.mjs';
import { SIDE, crewPosition } from './surface.mjs';
import { sky, paintLayer, pigments, miniature } from './art.mjs';
import { advance, available, balance, boost, buy, collected, COLORS, complete, createState, goal, lifetime,
  MAX_LEVEL, milestones, power, price, PRINTS, rate, repaint, star, stroke, validate } from './rules.mjs';

const locale = document.documentElement.lang;
const t = (en, cn) => locale === 'zh-CN' ? cn : en;
const $ = id => document.getElementById(id);
const number = n => formatNumber(n, { locale });
const exact = n => Math.floor(n).toLocaleString(locale);
const per = t('/s', '/秒');
const text = (node, value) => { if (node.textContent !== String(value)) node.textContent = value; };
const duration = seconds => [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, Math.floor(seconds) % 60]
  .map(n => String(n).padStart(2, '0')).join(':');
const names = t(['Brush', 'Roller', 'Sprayer', 'Paint drone', 'Paint rain'], ['刷子', '滚筒', '喷枪', '喷漆无人机', '油漆雨']);
const hues = t(['Persimmon', 'Lagoon', 'Honey', 'Iris', 'Jade', 'Peony'], ['柿红', '碧海', '蜂蜜', '鸢尾', '翡翠', '牡丹']);
const prints = t(['Satin', 'Waves', 'Stardust'], ['缎面', '潮汐', '星屑']);
const titles = {
  dab: t('First stroke', '第一笔'), roll: t('First roller', '第一支滚筒'), comet: t('Catch 3 stars', '摘下 3 颗星'),
  wide: t('Brush level 10', '刷子升至 10 级'), swarm: t('Fly 3 drones', '放飞 3 架无人机'), storm: t('Make it rain', '下起油漆雨'),
  night: t('10K drops offline', '离线刷出 1 万滴'), half: t('Half moon', '半月'), full: t('Full moon', '满月'),
  echo: t('Start another coat', '再刷一轮'), spectrum: t('Collect 6 designs', '收藏 6 款月亮'),
  orbit: t('Finish 10 moons', '刷满 10 轮'), collection: t('Collect all 18 designs', '集齐 18 款月亮'),
};
const errors = {
  conflict: t('Another tab updated the save, so this tab could not save your progress. Export your progress, then close the other tab and reload this page.', '另一标签页已更新存档，此页的进度未能保存。请先导出当前进度，再关闭另一标签页并刷新本页。'),
  storage: t('This browser could not save your progress. In Save & settings, select Export save to keep a copy.', '浏览器无法保存进度。请打开「存档与设置」，点「导出存档」留一份备份。'),
  'wrong-game': t('This save belongs to another game.', '这不是本游戏的存档。'),
  'future-version': t('This save was made in a newer version of the game. Import it in that version or a later one.', '这份存档来自较新的游戏版本。请在该版本或更新的版本中导入。'),
  'too-large': t('Save file too large.', '存档文件过大。'),
  inactive: t('Return to the game and retry.', '请回到游戏后重试。'),
};
const error = reason => errors[reason] ?? t('The save is invalid. You can import a backup to restore progress or reset the game to start over.', '这份存档无效。你可以导入备份恢复进度，或清除进度从头开始。');
let timer;
function notice(message) {
  clearTimeout(timer);
  $('notice').hidden = false;
  text($('notice'), message);
  timer = setTimeout(() => { $('notice').hidden = true; }, 4200);
}

const cards = [...document.querySelectorAll('[data-buy]')].map((button, i) => {
  button.onclick = () => { if (game.act(s => buy(s, i))) game.save(); };
  button.setAttribute('aria-describedby', `why-${i}`);
  return { button, amount: button.querySelector('b'), effect: button.querySelector('.inc-rate'), cost: button.querySelector('.cost span') };
});
function equipment(s, money) {
  cards.forEach(({ button, amount, effect, cost }, i) => {
    const n = s.levels[i], max = n === MAX_LEVEL;
    const due = price(i, n), short = due - money;
    const gain = max ? '' : `+${number(power(s, i, n + 1) - power(s, i))}${i ? per : t('/tap', '/笔')}`;
    const label = `${names[i]} ${n} ${gain}`;
    const reason = complete(s) ? t('Full moon', '已刷满') : max ? t('Max level', '已满级') :
      (short > 0 ? t(`Need ${exact(short)} more drops`, `还差 ${exact(short)} 滴`) : t(`Spend ${exact(due)} drops`, `花费 ${exact(due)} 滴`));
    button.disabled = max || short > 0 || complete(s);
    if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
    const tooltip = `${label} · ${reason}`;
    if (button.parentElement.title !== tooltip) button.parentElement.title = tooltip;
    text($(`why-${i}`), reason);
    text(amount, n);
    text(effect, gain || '✓');
    text(cost, max ? '—' : number(due));
  });
}

const updateStats = bindStats(document.querySelector('.inc-stats'), [
  [t('Moon', '轮次'), s => `${s.round + 1} ×${boost(s)}`],
  [t('Drops applied', '本轮已刷'), s => `${exact(s.earned)} / ${exact(goal(s))}`],
  [t('Balance', '可用漆滴'), s => exact(balance(s))],
  [t('Coat time', '本轮用时'), s => duration(s.elapsed)],
  [t('Time left at idle', '预计自动刷满'), s => complete(s) ? '✓' : rate(s) ? duration(Math.ceil((goal(s) - s.earned) / rate(s))) : '∞'],
  [t('All drops', '累计漆滴'), s => exact(lifetime(s))],
  [t('Strokes', '累计笔数'), s => s.strokes], [t('Stars caught', '摘星数'), s => s.stars],
  [t('Active', '在线时长'), s => duration(Math.max(0, s.seconds - s.offline))],
  [t('Offline', '离线时长'), s => duration(s.offline)], [t('Offline drops', '离线漆滴'), s => exact(s.away)],
].map(([label, read]) => ({ label, read })), { locale });

function swatches(parent, s, choosing) {
  parent.replaceChildren();
  for (let print = 0; print < PRINTS; print++) for (let color = 0; color < COLORS; color++) {
    const swatch = document.createElement(choosing ? 'button' : 'span');
    swatch.className = 'swatch';
    const count = s.gallery[print * COLORS + color] + Number(s.color === color && s.print === print && complete(s));
    const name = `${hues[color]} · ${prints[print]}`;
    swatch.title = `${name} (${count})`;
    swatch.setAttribute('aria-label', swatch.title);
    if (choosing) {
      swatch.disabled = !available(s.round + 1, color, print);
      swatch.onclick = () => {
        for (const other of parent.children) other.setAttribute('aria-pressed', String(other === swatch));
        text($('design'), `${name} ${count ? '✓' : ''}`);
        $('confirm-coat').onclick = () => {
          if (game.act(state => repaint(state, color, print))) {
            game.save();
            $('palette').close();
            $('moon').focus({ preventScroll: true });
          }
        };
      };
    } else {
      swatch.setAttribute('role', 'img');
      swatch.classList.toggle('missing', count === 0);
    }
    if (loaded && (count || (choosing && !swatch.disabled))) {
      const preview = document.createElement('canvas');
      preview.width = preview.height = 120;
      miniature(preview, $('terrain'), color, print);
      swatch.append(preview);
    }
    parent.append(swatch);
  }
  if (choosing) parent.children[(s.color + 1) % COLORS].click();
}
function showLog(s) {
  updateStats(s);
  const rows = milestones.list(s.unlocked).map(({ id, unlockedAt }) => ({ name: titles[id], unlockedAt }));
  text($('badges'), `${Object.keys(s.unlocked).length}/${rows.length}`);
  renderAchievements(document.querySelector('.inc-achievements'), rows, { locked: '○', unlocked: '✓' });
  text($('total'), `${collected(s)}/${COLORS * PRINTS}`);
  swatches($('gallery'), s, false);
}
$('show-log').onclick = () => { showLog(game.getState()); $('log').showModal(); };
$('next').onclick = () => {
  const s = game.getState(), next = { round: s.round + 1 };
  swatches($('choices'), s, true);
  text($('reward'), t(`The paint output multiplier for the next round is ×${boost(next)}. You will need ${exact(goal(next))} drops to finish the coat.`, `下一轮的刷漆倍率是 ×${boost(next)}。刷满月面需要 ${exact(goal(next))} 滴漆。`));
  $('palette').showModal();
};

const moon = $('moon');
const draw = paintLayer($('coat'), $('terrain'));
let prior, lastAway = 0, loaded = false;
function render({ state: s, reason, seconds }) {
  const done = complete(s);
  if (loaded) draw(s);
  if (prior?.color !== s.color) {
    $('game').style.setProperty('--paint', pigments[s.color][1]);
    $('game').style.setProperty('--gleam', pigments[s.color][2]);
  }
  if (s.earned !== prior?.earned || prior?.round !== s.round || prior.levels !== s.levels) {
    const percent = s.earned / goal(s) * 100;
    const digits = percent < 1 ? 4 : 2;
    const fraction = Math.floor(percent * 10 ** digits) / 10 ** digits;
    text($('percent'), `${done ? 100 : percent > 0 && !fraction ? '<0.0001' : fraction}%`);
    setProgress($('meter'), s.earned, goal(s));
    const money = balance(s);
    text($('wallet'), number(money));
    text($('stroke'), `+${number(power(s, 0))}`);
    text($('speed'), `${number(done ? 0 : rate(s))}${per}`);
    equipment(s, money);
    $('hint').hidden = Boolean(s.strokes || s.earned);
    $('next').hidden = !done;
    if (done) stop();
    moon.disabled = done;
    moon.classList.toggle('done', done);
  }
  if (!done && rate(s) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const crew = $('crew');
    crew.hidden = false;
    crew.dataset.tool = s.levels[3] ? '3' : s.levels[2] ? '2' : '1';
    locate(crew, crewPosition(s.cursor, s.elapsed));
    $('weather').hidden = !s.levels[4];
  } else {
    $('crew').hidden = $('weather').hidden = true;
  }
  const target = star(s);
  $('target').hidden = !target;
  if (target) locate($('target'), target);
  const awards = prior?.unlocked !== s.unlocked;
  if ($('log').open) {
    if (awards || complete(prior) !== done) showLog(s);
    else updateStats(s);
  }
  if (['start', 'offline'].includes(reason) && seconds > 0) {
    const amount = number(lastAway);
    const time = seconds < 1 ? `${number(seconds)}${t('s', '秒')}` : duration(seconds);
    notice(t(`Offline ${time} · +${amount} drops`, `离线 ${time} · +${amount} 滴`));
  } else if (reason === 'reset' || reason === 'import') {
    $('problem').hidden = $('notice').hidden = true;
  } else if (prior && awards) {
    const gained = Object.keys(s.unlocked).filter(id => !Object.hasOwn(prior.unlocked, id));
    if (gained.length) notice(`✦ ${gained.map(id => titles[id]).join(' · ')}`);
  }
  prior = s;
}
const game = createIncrementalGame({ id: 'paint-moon', version: 1, createState, validate,
  advance(s, seconds, context) {
    const next = advance(s, seconds, context);
    if (context.offline) lastAway = next.earned - s.earned;
    return next;
  },
  onChange: render,
  onSaveError({ reason }) { $('problem').hidden = false; text($('problem'), error(reason)); },
});

$('show-save').onclick = () => { text($('result'), $('problem').hidden ? '' : $('problem').textContent); $('save').showModal(); };
const result = (response, success) => text($('result'), response.ok ? success : error(response.reason));
$('export').onclick = () => {
  const response = game.exportSave();
  if (response.ok) downloadFile(response.text, 'paint-moon.json', 'application/json');
  result(response, t('Download started.', '已开始下载。'));
};
$('photo').onclick = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE * 2;
  const ctx = canvas.getContext('2d');
  ctx.arc(SIDE, SIDE, SIDE, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage($('terrain'), 0, 0, canvas.width, canvas.height);
  ctx.drawImage($('coat'), 0, 0, canvas.width, canvas.height);
  canvas.toBlob(blob => {
    if (blob) downloadFile(blob, 'paint-moon.png');
    text($('result'), blob ? t('Picture ready.', '图片已生成。') : t('Image export failed.', '图片生成失败。'));
  });
};
$('reset').onclick = () => {
  if (confirm(t('Reset the game? This will erase your current coat, upgrades, collection and achievements.', '清除全部进度？这会清空本轮刷漆进度、装备升级、收藏和成就。'))) result(game.reset(), t('Progress reset.', '进度已清除。'));
};
$('import').onclick = () => $('file').click();
$('file').onchange = async event => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  if (file.size > MAX_SAVE_LENGTH * 3) return text($('result'), error('too-large'));
  let content;
  try { content = await file.text(); }
  catch { return text($('result'), t('File read failed.', '读取文件失败。')); }
  if ($('save').open && confirm(t('Import this save? It will replace all your current progress.', '导入这份存档？它会覆盖你当前的全部进度。'))) {
    result(game.importSave(content), t('Save restored.', '已恢复存档。'));
  }
};

function locate(node, { x, y }) {
  node.style.left = `${100 * x / SIDE}%`;
  node.style.top = `${100 * y / SIDE}%`;
}
function dab(point) {
  let landing, gain, hit;
  game.act(s => {
    landing = point ?? star(s) ?? { x: SIDE / 2, y: SIDE / 2 };
    const next = stroke(s, point);
    hit = next.stars > s.stars;
    gain = next.earned - s.earned;
    return next;
  });
  if (!gain || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const label = document.createElement('span');
  label.className = hit ? 'catch' : '';
  locate(label, landing);
  label.textContent = `${hit ? '✦ ' : ''}+${number(gain)}`;
  $('splash').append(label);
  setTimeout(() => label.remove(), 750);
}
let hold, pointer;
function position(event) {
  const bounds = moon.getBoundingClientRect();
  return { x: Math.floor((event.clientX - bounds.left) / bounds.width * SIDE),
    y: Math.floor((event.clientY - bounds.top) / bounds.height * SIDE) };
}
function stop() { clearInterval(hold); pointer = null; }
moon.onpointerdown = event => {
  if (event.button !== 0 || !event.isPrimary || moon.disabled) return;
  moon.setPointerCapture(event.pointerId);
  stop();
  pointer = position(event);
  dab(pointer);
  if (pointer) hold = setInterval(() => dab(pointer), 240);
};
moon.onpointermove = event => { if (event.isPrimary && pointer) pointer = position(event); };
moon.onlostpointercapture = moon.onpointerup = moon.onpointercancel = stop;
window.addEventListener('blur', stop);
document.addEventListener('visibilitychange', stop);
moon.onclick = event => { if (!event.detail) dab(); };

sky($('sky'));
game.start();
$('terrain').decode().then(() => {
  draw(game.getState());
  loaded = true;
  $('photo').disabled = false;
}).catch(() => {
  $('problem').hidden = false;
  text($('problem'), t('The moon image did not load, so you cannot save a PNG yet. Reload the page to try again.', '月面图片未能加载，暂时无法保存 PNG。请刷新页面重试。'));
});
