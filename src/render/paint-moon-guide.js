import back from './game-guide-back.js';

export default function guide({ page, site }) {
  const zh = page.lang === 'zh-CN';
  return back({ page, site }, { id: 'back-to-moon', label: zh ? '返回给月亮刷漆' : 'Back to Paint the Moon', query: '' }) + (zh ? `
<p>轻点月亮刷一笔。按住可以连刷，按住时拖动可以换落点。第一次玩时，先别买升级，也别点金星。轻点十次，每次都松开，就能攒够 160 滴。点第二张卡「滚筒」，它会自动每秒刷 3 滴。</p>
<h2>漆滴和装备</h2>
<p>每刷一滴，月面就多一滴漆，余额也多一滴。买装备只扣余额，不会减少已经刷过的面积。卡片下方是价格，角标是当前等级，价格上方是升到下一级后增加的漆量。「刷子」按每笔算，「滚筒」「喷枪」「喷漆无人机」和「油漆雨」按每秒算。每升到 5 的倍数级，这件装备计算产量时用的等级倍率就增加 0.5。每件装备最高 25 级。</p>
<p>金星每 32 秒出现一次。它从每个周期的第 16 秒起出现，一到第 23 秒就消失。这 7 秒里只能摘一次，可以刷出相当于五笔手刷加八秒设备产出的漆。刷子从笔尖附近的空格开始填，多出的漆会沿从左上方开始推进的漆线继续刷。设备也沿这条线刷漆，跳过已经刷过的格子。</p>
<h2>选择下一轮的颜色和图案</h2>
<p>刷到 100% 后，可以保留完成的月面，也可以点「换色重刷」。在色板上选一个颜色和图案的组合，再查看下一轮刷满需要多少漆。点「确认重刷」才会清空月面、余额和装备，收藏、成就和累计统计都会保留。</p>
<p>第二轮每格要 2 滴，刷子和设备的基础产出比第一轮高 30%。每格所需的漆滴数到第十轮达到上限。每轮增加的基础产出都按第一轮的 30% 算，到第十轮达到第一轮的 3.7 倍，此后不再增加。</p>
<p>从第二轮起可以选「潮汐」图案。第三轮刷满后会解锁「星屑」，第四轮起可用。从第五轮起，六种颜色都可以选。点图表按钮「月面日志」，可以查看收藏册里 18 种颜色和图案的组合，看看哪些已经刷满，也能查看成就和仅靠设备刷满的预计剩余时间。还没刷满且没有自动刷漆的设备时，预计剩余时间显示为 ∞。</p>
<h2>离线、存档和按键</h2>
<p>离开页面时游戏会自动存档。离线期间，设备按原速刷漆，每次最多结算 8 小时，刷到 100% 就会停下。游戏不会自动摘星。同一浏览器里，本网站的中英文版本共用一份本地存档。</p>
<p>点硬盘按钮「存档与设置」，用「导出存档」下载 JSON 文件。换设备时，在同一面板用「导入存档」打开文件。确认导入后，文件中的进度会替换当前进度，并从导入时刻继续。「保存月亮图片」会下载月面的 PNG 图片，图片不能用来恢复进度。确认「清除进度」会清空这款游戏的全部进度。</p>
<p>导入失败不会替换当前进度。如果浏览器无法保存进度，请在离开前导出存档。如果另一个标签页改动了存档，先导出当前进度，再关闭另一个标签页，最后刷新当前页面。如果月面没能加载，可以刷新页面。遇到存档报错时，请先导出再刷新。</p>
<p>按 Tab 选中月亮，再按空格或回车刷漆。金星出现时，这样按键会自动瞄准金星。也可以用 Tab 选中买得起的装备卡片和菜单按钮。按 Esc 可以关闭弹窗。</p>
<p><a href="/zh/2027/01/01/paint-moon/">给月亮刷漆：滚筒和换色</a> · <a href="/zh/games/">全部游戏</a></p>` : `
<p>Tap the moon to paint one stroke. Hold to keep painting and drag while holding to move the brush. When you first start, skip upgrades and ignore the gold star. Tap ten times, lifting after each tap, to earn 160 drops. Buy <strong>Roller</strong> on the second card. It will automatically apply 3 drops per second.</p>
<h2>Paint and equipment</h2>
<p>Each drop you apply paints the moon and adds a drop to your balance. Buying equipment reduces your balance and leaves the painted areas as they are. Each card shows the price at the bottom, the current level in the corner, and the extra output from the next level just above the price. The <strong>Brush</strong> card shows the increase in drops per stroke. The <strong>Roller</strong>, <strong>Sprayer</strong>, <strong>Paint drone</strong> and <strong>Paint rain</strong> cards show the increase in drops per second. Every fifth level adds 0.5 to the multiplier the game uses to calculate that tool’s output. Tools can reach level 25.</p>
<p>The gold star appears 16 seconds into each cycle of 32 seconds and disappears when the cycle reaches 23 seconds. You have 7 seconds to catch it once for five strokes’ worth of paint plus 8 seconds of equipment output. The brush starts with bare patches close to the tip. Any extra paint goes to the advancing wet edge that starts at the top left. The equipment follows the same edge and skips patches that are already painted.</p>
<h2>Choosing the colour and pattern for the next coat</h2>
<p>At 100%, you can keep the finished moon or select <strong>New coat</strong>. Choose a colour and pattern in the palette, then check how many drops the next coat will take. Select <strong>Confirm new coat</strong> to clear the surface, balance and equipment. Your collection, achievements and lifetime stats carry over.</p>
<p>The second coat takes 2 drops per patch and raises the base output of the brush and equipment by 30% over the first coat. The number of drops needed per patch rises until it reaches its cap on the tenth coat. Each new coat adds 30% of the original base output until the tenth coat, when it reaches 3.7 times the original.</p>
<p><strong>Waves</strong> is available from the second coat. <strong>Stardust</strong> unlocks after you finish the third coat, so you can use it from the fourth coat on. All six colours are available from the fifth coat. Use the chart button labelled <strong>Logbook</strong> to see all 18 possible combinations, which ones you’ve finished, your achievements and how long the equipment would take to finish the current coat on its own. The estimate shows ∞ if the coat is unfinished and you have no automatic equipment.</p>
<h2>Offline progress, saves and keys</h2>
<p>The game saves when you leave. Equipment works at its normal rate for up to 8 hours each time you’re away and stops at 100%. The game doesn’t catch stars while you’re away. Both languages share one local save for this site in the current browser.</p>
<p>Open <strong>Save &amp; settings</strong> with the drive icon and use <strong>Export save</strong> to download a JSON file. On another device, use <strong>Import save</strong> in the same panel to open that file. Once you confirm, the imported save replaces your current progress and continues from the time of import. <strong>Save moon as PNG</strong> downloads a picture of the moon’s surface. The picture cannot restore progress. Confirming <strong>Reset game</strong> clears all progress for this game.</p>
<p>If an import fails, your current progress stays unchanged. If the browser can’t save your progress, export a backup before leaving. If another tab changes the save, export your current progress, then close the other tab and refresh this one. If the moon doesn’t load, try refreshing the page. If you see a save error, export first.</p>
<p>Press Tab to focus on the moon, then press Space or Enter to paint. When a star is visible, those keys aim at it automatically. Tab also reaches affordable equipment cards and menu buttons. Press Escape to close a dialog.</p>
<p><a href="/en/paint-moon/">Paint the Moon: the first roller and the next coat</a> · <a href="/games/">All games</a></p>`);
}
