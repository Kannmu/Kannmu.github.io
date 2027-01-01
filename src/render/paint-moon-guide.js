import back from './game-guide-back.js';

export default function guide({ page, site }) {
  const zh = page.lang === 'zh-CN';
  return back({ page, site }, { id: 'back-to-moon', label: zh ? '返回给月亮刷漆' : 'Back to Paint the Moon', query: '' }) + (zh ? `
<p>点一下月坑，第一笔就落在那里。按住不放可以连刷，拖动能换落点。想把活交出去？先攒 160 滴，买第二张卡上的滚筒。</p>
<h2>花漆不会掉进度</h2>
<p>每刷一滴，月面就多一滴颜色，钱包也多一滴预算。卡片下方是价格，上方是下一级的增量，角标是已有等级。刷子加强手上的每一笔；滚筒、喷枪、喷漆无人机和油漆雨按秒自动工作。每逢 5 级，这件装备的等级产量系数再加 0.5，最高 25 级。</p>
<p>金星每 32 秒出现 7 秒。点中一次，落下五笔漆，再附送设备工作八秒的漆量。不必找最后一块空地，重叠的漆会向外铺，再多的漆会沿自动刷漆的边缘补齐。</p>
<h2>下一轮选什么</h2>
<p>刷满后可以停下来欣赏，也可以点「换色重刷」。在色板上选颜色和图案，确认前能看到下一轮目标。重刷会清空月面、漆滴和设备，保留收藏、成就和累计统计。每重刷一轮，基础产量加 30%，到第十轮达到 3.7 倍。后面的月亮需要更厚的漆。</p>
<p>第一轮结束后可以选波纹，第三轮结束后可以选星屑。到第五轮，六种颜色全部可选。点图表查看十八格收藏册、成就和预计刷满时间。</p>
<h2>离线、存档和按键</h2>
<p>离开页面时自动存档，设备按原速工作，每次最多补算八小时，到 100% 停止。中英文共用当前浏览器本站的本地存档。点硬盘图标导出 JSON，在另一台设备导入。导入会替换当前进度，从导入时刻继续；重置会清空这款游戏的全部进度。</p>
<p>用 Tab 选中月亮，空格或回车落笔，有星时自动瞄准。Tab 也能选择可购买的卡片和菜单，Esc 关闭弹窗。</p>
<p><a href="/zh/2027/01/01/paint-moon/">为什么花掉 160 滴漆，月亮没有褪色？</a> · <a href="/games/incremental/zh/">增量游戏</a></p>` : `
<p>Tap a crater to leave the first stroke. Hold to keep painting and drag to steer. Want a break? Save 160 drops and buy the roller on the second card.</p>
<h2>Spend drops without losing ground</h2>
<p>Each drop paints the moon and adds one drop to your budget. A card shows its level in the corner, the next gain above the price, and the price at the bottom. The brush improves each stroke. Rollers, sprayers, drones and rain work every second. Every fifth level adds 0.5 to that tool’s level multiplier, up to level 25.</p>
<p>A golden star shines for seven seconds every 32 seconds. Tap it for five strokes plus eight seconds of automatic output. Paint spreads out from your brush and any excess joins the advancing wet edge. No need to hunt for the last bare patch.</p>
<h2>Choose a new coat</h2>
<p>At 100%, keep the moon on display or select New coat. Pick a colour and pattern and check the new target before confirming. Repainting clears the surface, budget and equipment. Your collection, achievements and lifetime stats stay. Each repaint adds 30% of base output, reaching ×3.7 on moon ten. Later moons take thicker coats.</p>
<p>Waves open after the first moon and stardust after the third. All six colours are available by moon five. Open the chart for the eighteen designs, achievements and an estimate of time remaining at idle.</p>
<h2>Offline, saves and keys</h2>
<p>Leaving saves your game. Equipment keeps working at its normal rate for up to eight hours per absence, stopping at 100%. Both languages share one local save for this site in this browser. Use the drive icon to export a JSON file and import it on another device. Import replaces progress and resumes from now. Reset clears this game’s entire history.</p>
<p>Tab to the moon and press Space or Enter to paint, aiming at the star when one appears. Tab also reaches affordable upgrades and menus. Escape closes a dialog.</p>
<p><a href="/en/paint-moon/">Why spending 160 drops leaves the moon intact</a> · <a href="/games/incremental/">Incremental games</a></p>`);
}
