import back from './game-guide-back.js';
import { units, CAP, BURN, BOOST, RECHARGE, OFFLINE } from '../../public/games/ladder-moon/rules.mjs';

export default function render(context) {
  const zh = context.page.lang === 'zh-CN';
  const t = (en, cn) => zh ? cn : en;
  return back(context, { id: 'back-to-ladder', label: t('Back to Ladder to the Moon','返回用梯子登月'), query: '' }) + (zh ? `
<p>点天空 8 次，再点椅子。现在松开手，左上角的高度也会继续涨。用键盘时按 Tab 选中天空或卡片，再按空格或回车。按 Esc 关闭面板。</p>
<h2>攒建材，换速度</h2>
<p>每爬满 1 米就有 1 份建材。花掉建材不会降低高度。按顺序买到上一种设施，下一种就能开工。卡片上的叠层数是价格，右下角是买完每秒多爬多少米。K 代表千，M 代表百万，B 代表十亿。</p>
<p>每种最多 ${CAP} 级。每逢 10 级，该队全部成员的效率翻倍。×10 一次买十级（不超过满级），「最多」用手头的建材尽量多买。自动攀升越快，每次手动垫高也越高。</p>
<h2>彗星与登月</h2>
<p>右下角的彗星用 ${RECHARGE} 秒充满，每次垫高额外充 0.6 秒。点亮后按它，手动和自动速度在 ${BURN} 秒内都变为 ${BOOST} 倍。效果结束再充能。天空压缩了远距离；下方的进度条只计算相邻两站之间的路程。</p>
<p>登月时计时停止。可以留在月球，也可以确认返回地球：高度、建材、队伍和充能清零，保留统计与成就，永久倍率每轮增加 1.5，从 ×1 变成 ×2.5、×4……</p>
<h2>离线与备份</h2>
<p>同一浏览器、同一站点的中英文页面共用本地存档，只开一个标签页游玩。离开后自动攀升与充能继续，每次最多结算 ${OFFLINE / 3600} 小时，不自动购买或触发彗星。用硬盘按钮导出 JSON，换设备时选择文件并确认覆盖。导入从存档时刻的高度继续，不补发文件保存期间的收益。</p>` : `
<p>Tap the sky eight times and buy the chair. Take your hand away and watch the altitude keep rising. With a keyboard, Tab to the sky or a card and press Space or Enter. Escape closes a panel.</p>
<h2>Turn metres into speed</h2>
<p>Each full metre earns one building credit. Spending credits never lowers the tower. Buy one of each crew in order to open the next. The stack on each card shows the price. The rate shows how much faster you will climb after the purchase. K, M and B mean thousand, million and billion.</p>
<p>Every tenth level doubles the output of that whole crew, up to level ${CAP}. ×10 buys ten levels or the remaining levels to the cap. Max spends as much as possible on one crew. Faster crews make each tap stronger too.</p>
<h2>Comets and landings</h2>
<p>The comet at bottom right charges in ${RECHARGE} seconds. Each tap adds another 0.6 seconds of charge. When it lights up, press it for ${BURN} seconds at ×${BOOST} speed, including taps. It recharges after the ride. The sky compresses long distances. The bar below measures just the leg between two landmarks.</p>
<p>The clock stops at touchdown. Stay on the Moon or confirm a return to Earth. Height, credits, crews and comet charge reset. Keep achievements and records, and add 1.5 to your permanent multiplier each trip: ×1, ×2.5, ×4 and up.</p>
<h2>Time away and backups</h2>
<p>Both languages share one local save in this browser on this site. Use one tab at a time. Crews and charging continue for up to ${OFFLINE / 3600} hours per absence, without buying crews or starting comet rides. Open the drive icon and export JSON to move to another device. Select the file and confirm replacement there. Import resumes at the saved height without adding time since export.</p>`)
    + `<h2>${t('First hires','首次雇用')}</h2><table><thead><tr><th>${t('Crew','施工队')}</th><th>${t('Cost','建材')}</th><th>${t('m/s','米/秒')}</th></tr></thead><tbody>${units.map(u => `<tr><td>${t(u.en,u.zh)}</td><td>${u.spent[1].toLocaleString(context.page.lang)}</td><td>${u.rate}</td></tr>`).join('')}</tbody></table>`;
}
