import back from './game-guide-back.js';

export default function guide(context) {
  const zh = context.page.lang === 'zh-CN';
  return back(context, { id: 'to-forest', label: zh ? '返回把沙漠种满树' : 'Back to Forest the Desert', query: '' }) + (zh ? `
<p>在想要湖心的位置轻点或点击沙地，种下第一棵树。用键盘时，按 Tab 选中沙地，再按空格，树会种在中央。每长成一棵树就收一粒种子。攒够 12 粒后，点底部第二张卡片买「水管」，停手后也会继续长树。</p>
<h2>看进度和买工具</h2>
<p>上方左边一组数字显示树数、目标和每秒自动产量，右边显示可用种子和每次手种的产量。点这组数字可以打开「统计」，查看准确的植树数和下一里程碑，也可以切到「成就」。右上角的「隐藏或显示控件」可以收起计数和工具卡，再点一次或按 Esc 就能恢复。</p>
<p>工具卡左上角是当前等级，下面是买入要花的种子数。「水桶」提高单次手种的数量，也会把每秒自动产量的一小部分加到每次点击上。「水管」「水库」「播种无人机」「人工降雨」和「种子库」负责自动种植。每件工具每升满 10 级，其基础产量就翻倍。所有工具的等级之和每满 25 级，整体产量再乘 1.11。最后的「购买数量」按钮会在「×1」「×10」和「最大」间切换。选「×10」时最多买 10 级，选「最大」会尽量多买。</p>
<p>开始自动种植后，每过 90 秒会攒一颗「阳光露珠」，最多三颗。点一颗，就会立刻按当前的自动速度补上 25 秒的生长。种到 500 棵树时，蝴蝶会出现。完成目标的 1%、10% 和 40% 时，会依次出现湖泊、候鸟和羚羊。地图会放大刚开始的一小片林地，想知道实际进度可以看树数。</p>
<h2>下一片沙漠</h2>
<p>达到目标后，可以继续留在这片森林，也可以点「下一片沙漠」。确认启程后，本轮的树、种子、阳光露珠和工具会清空，累计统计、成就和传家种会保留。</p>
<p>前八次启程，每次都会让目标翻倍，永久生长倍率乘以 1.12，再选「自动 +14%」或「手种 +19%」。同类加成相加。之后仍可换地图，目标和加成保持原样。</p>
<h2>离线生长和备份</h2>
<p>离开页面时，游戏会在当前浏览器自动保存，中英文入口共用同一份进度。每次回来最多补算 8 小时的自动生长，达到树数目标后就会停。</p>
<p>换设备前，打开左上角的「菜单与存档」，在「存档」里点「导出」，保存 JSON 文件。到新设备点「导入」并选这个文件。确认导入会替换当前进度，文件导出后放了多久不会计入离线时间。如果本地存储写入失败，仍可以用「导出」备份这一页的进度。如果提示另一标签页改过存档，请先导出，再关闭另一页并刷新。</p>
<p><a href="/zh/2027/01/01/desert-forest/">种子、灌溉和绿洲</a> · <a href="/zh/games/">全部游戏</a></p>` : `
<p>Tap or click the sand where you want the centre of the lake. With a keyboard, use Tab to focus the sand and press Space to plant in the centre of the map. Each whole tree gives you one seed. Once you have 12 seeds, buy a <strong>Pipe</strong> from the second card along the bottom. Trees will keep growing when you stop planting by hand.</p>
<h2>Progress and tools</h2>
<p>The counters at the top show the tree count, the target and automatic growth per second on the left. On the right you can see your available seeds and trees per tap. Open the counters to see the exact tree count and next landmark in <strong>Stats</strong>, or switch to <strong>Awards</strong>. Use <strong>Hide or show controls</strong> in the upper right to tuck away the counters and tool cards. Press it again or use Escape to bring them back.</p>
<p>Each tool card shows its current level at the upper left and its price in seeds below. The <strong>Bucket</strong> increases trees per tap and adds a fraction of your automatic rate to each tap. The <strong>Pipe</strong>, <strong>Reservoir</strong>, <strong>Seed drone</strong>, <strong>Rain maker</strong> and <strong>Seed bank</strong> plant automatically. Each 10 levels of a tool doubles its base output. Every 25 levels across all your tools multiply overall growth by 1.11. Use the last button, <strong>Buy quantity</strong>, to cycle through <strong>×1</strong>, <strong>×10</strong> for up to ten levels and <strong>Max</strong> for as many as you can afford.</p>
<p>Once automatic planting starts, a <strong>Sun drop</strong> forms every 90 seconds. You can hold up to three. Tap one to add 25 seconds of growth at your current automatic rate. Butterflies appear at 500 trees. The lake, migrating birds and gazelles appear at 1%, 10% and 40% of the target, respectively. The map draws early groves larger so you can see them. Check the tree count for your exact progress.</p>
<h2>Another desert</h2>
<p>Once you reach the target, you can stay or choose <strong>New desert</strong>. When you confirm the move, the trees, seeds, sun drops and tools from this desert are cleared. Your lifetime stats, awards and heirlooms carry over.</p>
<p>Each of the first eight journeys doubles the target and multiplies growth permanently by 1.12. Choose either <strong>Auto +14%</strong> or <strong>Tap +19%</strong> as an extra bonus. Bonuses of the same kind add together. You can still travel after those eight journeys, with the same target and bonuses.</p>
<h2>Offline growth and backup</h2>
<p>The game saves when you leave the page. Both languages share the same progress in this browser. When you return, the game counts up to eight hours of automatic growth for that absence. Growth stops at the tree target.</p>
<p>Before switching devices, open <strong>Menu &amp; saves</strong> in the upper left, then choose <strong>Export</strong> in the <strong>Save</strong> tab to download a JSON file. On the new device, choose <strong>Import</strong> and select the file. Confirming replaces the current progress. Time since the file was exported does not count towards offline growth. If the browser can’t write to storage, you can still use <strong>Export</strong> to back up progress from this page. If another tab changed the save, export first, close that tab and reload.</p>
<p><a href="/en/desert-forest/">Seeds, irrigation and the oasis</a> · <a href="/games/">All games</a></p>`);
}
