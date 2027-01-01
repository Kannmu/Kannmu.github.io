import back from './game-guide-back.js';
import { units, CAP, BURN, BOOST, RECHARGE, OFFLINE } from '../../public/games/ladder-moon/rules.mjs';

export default function render(context) {
  const zh = context.page.lang === 'zh-CN';
  const t = (en, cn) => zh ? cn : en;
  return back(context, { id: 'back-to-ladder', label: t('Back to Ladder to the Moon','返回用梯子登月'), query: '' }) + (zh ? `
<p>第一轮开始时，点天空八次，拿到 4 份建材，再点椅子卡片。买下椅子后，松开手，左上角的高度也会继续涨。用键盘时，按 Tab 移到天空或可购买的卡片，再按空格或回车。按 Esc 可以关闭面板。</p>
<h2>建材和升级</h2>
<p>每爬满 1 米就有 1 份建材，花掉建材不会降低高度。把前一种设施买到第 1 级，就能解锁下一种。卡片上叠层图标旁的数字是当前购买数量的总价，右下角是买下后每秒多爬多少米。K 代表千，M 代表百万，B 代表十亿。</p>
<p>每支队伍最多升到 ${CAP} 级。每升到十的倍数级，整队产量就会再翻倍。×1 买一级，×10 买十级，距离满级不足十级时只买到满级。「最多」会把这支队伍升到手头的建材能买到的最高等级。比较升一级的报价时，先选 ×1。</p>
<p>第一轮没有彗星加速时，每次点击升高 0.5 米，再加上所有自动队伍 0.15 秒的产量。所以队伍爬得越快，每次点击也能垫得越高。</p>
<h2>彗星和登月</h2>
<p>右下角的彗星需要 ${RECHARGE} 秒充满。充能期间，每次点天空额外补上 0.6 秒。彗星亮起后，点它就能让每次垫高的距离和自动攀升的速度在 ${BURN} 秒内都变为平时的 ${BOOST} 倍。效果结束后才会重新充能。</p>
<p>天空画面压缩了高处的距离。下方的进度条显示相邻两站之间已经走过的路程比例。还在攀升时，旁边的数字是下一站离地面的高度。用它减去当前高度，就能算出到下一站的剩余距离。登月时计时停止，进度条旁改为显示本轮用时。</p>
<p>登月后可以留在月球，在「攀升记录」里查看本轮用时，也可以在「存档」里导出备份。要开始下一轮，先点「返回地球」，再点确认面板中的「重新攀升」。高度、建材、队伍和彗星充能会归零，成就和记录会保留。每次确认返回，永久倍率增加 1.5，从 ×1 变成 ×2.5、×4，之后依此增加。永久倍率同样作用于每次垫高的距离和自动攀升的速度。</p>
<h2>离线和备份</h2>
<p>同一浏览器、同一站点的中英文页面共用本地存档。建议只开一个标签页游玩。离开后，自动攀升和彗星充能会继续，每次最多结算 ${OFFLINE / 3600} 小时。游戏不会自动购买设施或启动彗星。</p>
<p>要备份或换设备，点硬盘图标打开「存档」，再点「导出存档」下载 JSON 文件。恢复进度时，在同一面板点「导入存档」，选择文件并确认覆盖当前进度和记录。导入后从文件记录的高度继续，不补算文件保存后的离线收益。无效的文件不会覆盖当前存档。</p>
<p>如果提示另一标签页修改了存档，先导出当前进度，再关闭另一页，然后重新加载当前页。如果无法写入本地存储，请在离开前导出存档。确认「清空进度」会清除攀升进度、倍率、记录和成就，且无法撤销。</p>` : `
<p>At the start of your first climb, tap the sky eight times to earn four building credits, then select the <strong>Chair</strong> card. Once you buy it, the altitude in the top left keeps rising on its own. With a keyboard, press Tab to focus the sky or an available card, then press Space or Enter. Press Escape to close a panel.</p>
<h2>Building credits and upgrades</h2>
<p>Each full metre earns one building credit. Spending credits leaves your altitude unchanged. Buy the first level of a crew to unlock the next one. The number beside the stack icon on each card is the total price for the selected quantity. The number in the lower right shows how many extra metres per second the purchase adds. K, M and B mean thousand, million and billion.</p>
<p>Each crew can reach level ${CAP}. Its output doubles each time it reaches a multiple of ten. <strong>×1</strong> buys one level. <strong>×10</strong> buys ten levels, or just enough to reach the cap if fewer than ten remain. <strong>Max</strong> buys as many levels as you can afford on that card, up to the cap. Select <strong>×1</strong> to compare what one level costs on each card.</p>
<p>On the first climb with no comet active, each tap lifts you 0.5 metres plus the distance all your crews cover in 0.15 seconds. As the crews climb faster, each tap takes you farther.</p>
<h2>Comets and landings</h2>
<p>The comet at the bottom right takes ${RECHARGE} seconds to charge. While it charges, each tap on the sky adds 0.6 seconds of charge. When the comet lights up, press it to multiply the distance per tap and the automatic climb rate by ${BOOST} for ${BURN} seconds. Charging starts again when the boost ends.</p>
<p>The sky view compresses long distances higher up. The bar below shows how much of the distance between successive landmarks you have covered. While you’re still climbing, the number beside it shows the next landmark’s altitude above Earth. Subtract your current altitude from that number to see how much farther you have to climb. When you land, the clock stops and the number beside the bar shows your climb time.</p>
<p>You can stay on the Moon, check your climb time in <strong>Climb log</strong> or export a backup from <strong>Save</strong>. To start another climb, select <strong>Return</strong>, then select <strong>Climb again</strong> in the confirmation panel. Altitude, credits, crews and comet charge reset. You keep your achievements and records. Each confirmed return adds 1.5 to your permanent multiplier: ×1, ×2.5, ×4 and so on. That multiplier also applies to both the distance per tap and the automatic climb rate.</p>
<h2>Offline progress and backups</h2>
<p>Both languages share one local save in this browser on this site. Play in one tab at a time. Crews keep climbing and the comet keeps charging while you’re away, with up to ${OFFLINE / 3600} hours counted each time. The game won’t buy upgrades or activate the comet for you.</p>
<p>To back up your progress or move it to another device, open <strong>Save</strong> with the drive icon and select <strong>Export JSON</strong>. To restore your climb, select <strong>Import JSON</strong> in the same panel, choose the file and confirm that you want to replace your current climb and records. The climb resumes at the saved altitude. No offline progress is added for the time since the file was saved. An invalid file won’t overwrite your current save.</p>
<p>If the game reports that another tab changed the save, export your current progress first, then close the other tab and reload this one. If local storage is unavailable, export a backup before you leave. Confirming <strong>Erase progress</strong> clears your climbs, multiplier, records and achievements. This cannot be undone.</p>`)
    + `<h2>${t('First hires','首次雇用')}</h2><table><thead><tr><th>${t('Crew','施工队')}</th><th>${t('Cost','建材')}</th><th>${t('m/s','米/秒')}</th></tr></thead><tbody>${units.map(u => `<tr><td>${t(u.en,u.zh)}</td><td>${u.spent[1].toLocaleString(context.page.lang)}</td><td>${u.rate}</td></tr>`).join('')}</tbody></table>`;
}
