import back from './game-guide-back.js';

export default function guide(context) {
  const zh = context.page.lang === 'zh-CN';
  return back(context, { id: 'to-forest', label: zh ? '返回把沙漠种满树' : 'Back to Forest the Desert', query: '' }) + (zh ? `
<p>在想要湖泊的位置种下第一棵树。轻点或点击沙地，或者用 Tab 选中沙地再按空格。攒够 12 粒种子，点底部第二张水管卡，即使停手也会继续长树。</p>
<h2>树和种子</h2>
<p>每长成一棵树就收一粒种子。上方显示植树数、目标和自动速度，旁边是可用种子和每次手种的产量。点这组数字看精确统计和成就。右上角可以收起界面，按 Esc 或再点一次恢复。</p>
<p>卡片左上是等级，下面是种子价格。水桶提高每次手种的数量，还能把一小部分每秒产量加到每次点击上。水管、水库、播种无人机、人工降雨和种子库负责自动种植。每种工具每升 10 级，自身基础产量翻倍；总等级每满 25 级，整体再乘 1.11。末尾按钮可在单买、最多 10 级和尽量多买之间切换。</p>
<p>开始自动种植后，每 90 秒攒一颗阳光露珠，最多三颗。点一颗，立刻按当前速度再长 25 秒。500 棵树迎来蝴蝶，完成目标的 1%、10%、40% 后，湖泊、候鸟、羚羊依次出现。地图会放大早期林地，精确进度以树数为准。</p>
<h2>下一片沙漠</h2>
<p>达到目标就能启程，也可以留下看森林。启程会清空树、种子、露珠和工具，保留累计统计、成就和传家种。前八次启程，目标每次翻倍，永久生长倍率每次乘 1.12，再选自动 +14% 或手种 +19%。同类加成相加。之后仍可换地图，目标和加成不再增加。</p>
<h2>离线与备份</h2>
<p>离开页面时自动存档，每次回来最多补算 8 小时，种满即停。进度只存在当前浏览器，中英文共用。左上角菜单可导出 JSON，换设备后导入。导入会替换当前进度，不补算文件存放时间。遇到标签页冲突，先导出，关掉另一页再刷新。</p>
<p><a href="/zh/2027/01/01/desert-forest/">为什么花掉种子，森林却不会变小？</a> · <a href="/games/incremental/zh/">增量游戏</a></p>` : `
<p>Plant the first tree where you want the lake. Tap or click the sand, or Tab to it and press Space. Save 12 seeds and buy the pipe, the second card along the bottom. Now trees grow without you.</p>
<h2>Trees and seeds</h2>
<p>Each whole tree gives one seed. The top strip shows trees, target and growth per second beside your seed balance and trees per tap. Open it for exact stats and awards. The upper right button hides controls; press it again or use Escape to restore them.</p>
<p>Each card shows its level above the seed price. The bucket improves taps and adds a fraction of automatic growth to each one. Pipes, reservoirs, seed drones, rain makers and seed banks plant automatically. Every tenth level doubles that tool’s base output. Every 25 levels across the set multiply growth by 1.11. The last button switches between one, up to ten and as many levels as you can afford.</p>
<p>After automation starts, a sun drop forms every 90 seconds. Store up to three; tap one for 25 seconds of growth at the current rate. Butterflies arrive at 500 trees. At 1%, 10% and 40% of the target, look for a lake, migrating birds and gazelles. The map magnifies small groves. Use the tree count for exact progress.</p>
<h2>Another desert</h2>
<p>When the map fills up, stay or travel. Travel clears trees, seeds, drops and tools. Keep lifetime stats, awards and heirlooms. Each of the first eight journeys doubles your target, multiplies growth by 1.12 and adds either 14% to automation or 19% to taps. Bonuses of the same kind add together. After that, new maps keep the same target and bonuses.</p>
<h2>Offline growth and backup</h2>
<p>Leaving saves a checkpoint. Earn up to eight hours of growth per absence, capped at the target. Both languages share one save in this browser. Export JSON from the upper left menu before switching devices. Import replaces progress without counting time in the file. If another tab changed the save, export first, close that tab and reload.</p>
<p><a href="/en/desert-forest/">Why spending seeds never shrinks the forest</a> · <a href="/games/incremental/">Incremental games</a></p>`);
}
