# 增量游戏接入规范 / Incremental Games

[双语分类页](../../../../src/components/IncrementalDirectory.astro)从[游戏清单](../../../../src/data/site/games.yml)筛选 `group: incremental`，按登记顺序用 `CatalogCard.astro` / `CatalogIllustration.astro` 展示可玩的游戏。首批为[用梯子登月](../../ladder-moon/README.md)、[把沙漠种满树](../../desert-forest/README.md)、[给月亮刷漆](../../paint-moon/README.md)。

各开发者在自己的任务分支中负责 `public/games/<id>/`、`docs/games/<id>/README.md`、`scripts/games/<id>/` 和该游戏的渲染/文章源文件。按[工作树规范](../../../../.agents/guides/git-workflow.md)串行交接 `routes.json`、`games.yml`、目录封面映射、资产指纹和分类入口等共享文件；提交接入所需条目，不覆盖整份清单。无需另建分类页清单。

## 模块与快照

公开模块前缀：`/games/shared/incremental/`。两种语言只加载同一个游戏入口和同一套规则。禁止把 UI 语言写成存档 key 的一部分；稳定 slug 使用 `kannmu-games:<id>:save`（例如 `kannmu-games:seed-mill:save`）。改标题、更新平衡、触发重生都不换 key；不要用 `localStorage.clear()`。默认存储仅限当前浏览器和 origin，不上传也不跨设备同步。

```js
import { createIncrementalGame } from '/games/shared/incremental/engine.mjs';
import { bindStats } from '/games/shared/incremental/ui.mjs';

const zh = document.documentElement.lang === 'zh-CN';
const paintStats = bindStats(document.querySelector('.inc-stats'), [
  { label: zh ? '资源' : 'Resource', read: state => state.amount },
], { locale: zh ? 'zh-CN' : 'en' });
const game = createIncrementalGame({
  id: 'seed-mill', version: 1,
  createState: () => ({ amount: 0, rate: 1 }),
  validate: state => [state.amount, state.rate].every(n => Number.isFinite(n) && n >= 0),
  advance: (state, seconds) => ({ ...state, amount: state.amount + state.rate * seconds }),
  onChange: ({ state, reason, seconds }) => {
    paintStats(state);
    // reason 为 start/offline 且 seconds > 0 时，展示实际收益及结算时长；不要逐 tick 播报。
  },
  onSaveError: ({ reason }) => {
    // 显示本地化提示。conflict 时提示导出当前进度，关闭另一标签页后重载；不要静默覆盖。
  },
});
game.start();
```

### `engine.mjs`: `createIncrementalGame(options)`

| 输入/方法 | 契约 |
| --- | --- |
| `id`, `version`, `createState()`, `validate(state)` | 稳定 slug、从 1 开始的正整数 schema、干净初始状态、只读的完整状态校验。导入数据不可信；验证字段、类型、有限值、边界、集合大小和不变量。 |
| `advance(state, seconds, { offline }) → state` | 同步 reducer，返回新状态或未变的原引用，不修改输入。统一处理在线和离线，按实际秒数结算；离线一次最多结算 `maxOfflineSeconds`（默认 8 小时，可设 0）。用闭式计算或有明确上界的分段积分，不按离线帧补跑。资源封顶、计时器、重生规则和统计归游戏。 |
| `tickMs`, `frameGapMs`, `autosaveMs` | 默认 100 / 1,000 / 15,000 毫秒。前台 rAF 用单调时钟，短帧合批，超过 `frameGapMs` 的前台间隔按离线上限处理。加载、可见性和 bfcache 恢复用墙钟；时钟回拨不给负收益或重复结算。隐藏/离开时提交一次检查点，恢复后立即保存离线结算。 |
| `migrations` | 形如 `{ 1: fromV1, 2: fromV2 }`，每一步接收旧状态，返回下一版状态；完成链后按当前 `validate` 校验。保留真实旧档 fixture 验证。 |
| `onChange({state, reason, seconds})` | `start`、`tick`、`offline`、`action`、`import`、`reset`。`seconds` 是该次实际交给规则的时间（`start` 可包含离线）。只读回调，不从回调重入引擎；避免整页重绘或保存。 |
| `start()` / `dispose()` | `start()` 同步读档结算，再启动循环；重复调用不重新读档。`dispose()` 前台提交一次检查点、解绑事件并停止，不可重启实例。不要在 `pagehide` 自行销毁，否则 bfcache 回来无法继续；离开应用组件时才销毁。 |
| `getState()` / `act(reducer)` | `start` 后可读状态；把对象当只读。通过 `act` 先按原速率结算，再尝试购买、重生等动作。reducer 自行检查条件，不能购买时返回原状态；引擎未激活时返回 `false`、不执行 reducer。 |
| `save()` / `exportSave()` | 先结算未处理的在线时间。`save()` 写本地，`exportSave()` 返回 `{ ok: true, text }`，不写本地。默认自动存档；购买/重生等关键操作如需立即落盘可显式调用 `save()`。下载/剪贴板可复用 `../game-runtime.mjs`。 |
| `importSave(text)` / `reset()` | 只有玩家明确同意覆盖/重置后才能调用。导入先验证和迁移，不补发源文件的离线收益，从现在继续；重置原子写入初始状态，不删除其他键。写入失败时保留内存中的当前状态。 |
| `onSaveError(result)` / 返回值 | 保存/覆盖持久化失败时回调；导入解码失败通过返回值呈现。失败形状 `{ ok: false, reason }`：`storage`（不可访问/配额）、`conflict`（另一标签改档）、`invalid`、`invalid-state`、`wrong-game`、`future-version`、`migration`、`too-large`、`inactive`。没有可用存档时可以继续玩，未知版本或坏档的原文不会被自动覆盖。可在确认后导入有效文件或重置；冲突则先重新载入。跨标签保护会比较上次读写的原文，但 localStorage 本身没有原子 CAS，不支持并发游玩或合并进度。 |

`save.mjs` 也提供底层 `createSaveStore({ id, version, validate, migrations?, storage? })`，常规游戏无需直接调用。`load()` 观察本地快照（未建档为 `{ ok: true, state: null }`），`encode(state, savedAt)` 和 `decode(text)` 不触及本地存储，`write(state, savedAt, { replace: true })` 只用于已确认的恢复/重置。JSON 信封含 `format`、`game`、`version`、`savedAt`（Unix 毫秒）和 `state`。`MAX_SAVE_LENGTH` 为 256 Ki UTF-16 代码单元；在读取外部文件前限制字节数（可用 `MAX_SAVE_LENGTH * 3`），仍以解码检查为准。快照只存 JSON 数据；`BigInt` 或十进制库的值显式存为规范字符串，并在校验/运算时解析。不要将存档字符串插入 HTML、执行或上传。

### 显示与进度

- `format.mjs` — `formatNumber(value, { locale: 'en'|'zh-CN', decimals: 0…4 })`；默认两位小数。K/M/B/T、科学计数、任意 `bigint` 的显示；非有限 `number` 显示 `—`。这是格式化，不是大数经济实现；不要把显示字符串喂回模型。
- `progress.mjs` — `createAchievements([{ id, test }])` 返回 `{ evaluate, list }`。`evaluate(state, previous, nowMs?)` 返回 `{ unlocked, gained }`，不改原对象、不重复授予；将 `{[id]: Unix 毫秒}` 写入游戏状态，选择是否跨重生保留。`list(unlocked)` 返回 `{ id, unlockedAt }[]`（`null` 未达成）；名称/解锁文字由调用方本地化。统计也由游戏保存，分清历史总量、当前一轮和离线时长。
- `ui.mjs` — `bindStats(dl, [{label, read}], formatOptions?)` 返回 `update(state)`，`read` 可返回 `number`、`bigint` 或已格式化字符串；只更新变化的值。`renderAchievements(ul, [{name, unlockedAt}], {locked, unlocked})` 按解锁变化更新列表。`setProgress(progress, value, max=1)` 对原生 `<progress>` 更新并限界，提供独立 `<label>` 或 `aria-label`。统计与成就标签均用纯文本。
- `ui.css` — `.incremental` 内使用 `.inc-resources` / `.inc-resource`（`.inc-value`、`.inc-rate`），`.inc-grid` / `.inc-card`（建筑、升级），`.inc-heading`、`.inc-icon`、`.inc-button` / `.inc-button--primary`、`.inc-progress`、`.inc-prestige`、`.inc-panel`、`.inc-stats`、`.inc-achievements`。复用站点 icon 和配色；用 `<button>` 执行操作，用 `<a>` 跳转。不能买的按钮禁用，并用文字说明缺什么。重生区域说明清除什么、保留什么、会获得什么，需确认。

## 路由、目录、文章

1. 英文 `/games/<id>/`，简中 `/games/<id>/zh/`。在 `routes.json` 用 `layout: standalone-game`、`incremental_game: true`（加载带指纹的共享 CSS）、同一 `game_id` 与 `translation_key`；分别设 `lang`、`title`、`description`，提供实际 `image`。用同一个 `game_entry` 和渲染模块；静态首屏有标题、第一步及同语言的游戏目录、分类入口和指南链接。游戏内按钮、状态、错误、成就、数值单位、离线和导入导出反馈全部双语；JS 以 `document.documentElement.lang` 取当前语言，不自行复制切换控件。
2. 在 `games.yml` 登记 `group: incremental`、`subgroup: idle`、双语描述与 UTC 更新日期，按[封面规范](../../../../scripts/site/catalog/README.md)为 `games.<id>` 登记真实玩法图例。游戏专属 `README.md` 记录构建、测试和素材来源，不能进站点产物。若使用 `game_versioned_imports`（推荐），按[发布资产脚本](../../../../scripts/site/release/asset-versions.py)维护游戏的运行时组，列出实际用到的共享模块及其传递依赖（例如 `engine.mjs` → `save.mjs` → `game-storage.mjs`、`ui.mjs` → `format.mjs`），再重算指纹；不要给 API 文件名加版本号。
3. 每款提供英文和简中玩法指南，推荐 `/games/<id>/guide/`、`/games/<id>/zh/guide/`，用 `layout: page`、同一指南 `translation_key`、[同语言返回组件](../../../../src/render/game-guide-back.js)。正文覆盖开始方式、产出与升级、离线上限、重生取舍、存档位置/备份和实际控制方式；先给能立即操作的步骤。如果另发归档文章，用 Markdown 放 `src/content/articles/{en,zh}/`，设置同一 `translation_key`、各自 `lang`、`permalink`、`date` 及本语言 `project_page`；按 `articles.<id>` 登记并共用一张文章图例。不要把维护说明当玩家文章。

## 验收清单

- [ ] 在线产出、买入前后速率、资源上限、离线收益/上限、重生保留项和成就幂等均有确定性测试；用自己的旧档测迁移。验证损坏、超限、其他游戏、未来版本及拒写，不丢当前有效档。
- [ ] 两种语言共用同一进度；在真实浏览器测试刷新、后台返回、导出→清档→导回、确认取消、标签页冲突及存储拒绝。重置和导入只影响本游戏。
- [ ] 英中、桌面和 360px、深浅主题、触屏与键盘均能完成操作；焦点清晰、图标有可访问名称、进度条有标签、离线收益不靠逐帧朗读传达。上线卡片有真实可点击目标，条目、可玩页和指南相互链接。
- [ ] `npm run check`、`npm run check:covers`、专项用例、`node scripts/site/reuse/reuse.mjs check`、`python -B scripts/site/release/asset-versions.py`、`python -B scripts/site/release/check-site.py dist --new-since origin/master` 通过；新增文件先按路径暂存。浏览器预览使用游戏通用指南的回环服务。
