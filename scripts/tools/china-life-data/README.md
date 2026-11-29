# 出行与文化数据维护

五个工具共用站点的目录和发布流程。数据来源、选题与采集依据见 [RESEARCH.md](RESEARCH.md)。

## 自动刷新

[Refresh tool data](../../../.github/workflows/refresh-tool-data.yml) 继续使用同一个日常批次：每日 05:41 UTC（北京时间 13:41）。11:41、17:41、23:41 UTC 的批次仍只检查订阅价格和 AI 条款。手动运行走完整批次。

| 工具 | 何时采集 | 更新什么 |
| --- | --- | --- |
| 中国节假日请假规划 | 每日及手动 | 核对今年和已公布的后续放假、补班日期；已过年份复用校验过的快照。 |
| 中国旅行天气对比 | 每日入口，按年滚动 | 7 月 1 日 UTC 后纳入上一完整年，保留最近 10 个完整年。现有覆盖已达到目标时跳过采集。 |
| 中国城市摄影光线 | 每日入口，按月滚动 | 离线生成以北京时间月份开始的窗口。同月输出不变时不重写快照。 |
| 人民币旅行预算换算 | 每日及手动 | 检查 ECB 最新观察日；观察日不变时保留原快照。 |
| 大都会博物馆中国器物 | 周一同一批次及手动 | 更新公开领域对象、来源与内容寻址的 JPEG 缩略图。 |

每个采集器分别运行和校验。失败的快照不参与提交；成功的快照与其他工具更新合在一次提交和一次 Pages 构建中。Met 只提交通过校验的快照、它引用的 `thumbs/<object_id>-<sha256>.jpg`，以及已删除的旧快照引用图；不按目录或通配符收集文件。缩略图范围由本次快照、`HEAD` 中的旧快照和文件状态决定。

## 本地刷新和校验

从仓库根目录运行，使用 Node.js 22 与 Python 3.12。刷新依次执行以下命令；只需重跑某一工具时，选其中一行。

```sh
node scripts/tools/china-holiday-planner/refresh.mjs
python -B scripts/tools/china-trip-weather/refresh.py
node scripts/tools/china-photo-light/refresh.mjs
python -B scripts/tools/rmb-trip-fx/refresh.py
python -B scripts/tools/met-chinese-art/refresh.py
```

日历收到历史更正时，可在本地运行 `node scripts/tools/china-holiday-planner/refresh.mjs --recheck-all` 重新核对历年公告。摄影可传 `--as-of YYYY-MM-01` 离线重建指定月份的快照。

[Check toolbox release](../../../.github/workflows/tools-check.yml) 执行下列离线校验。每个采集器的 `--check` 校验自己的数据；共用校验检查五份快照的 ID、来源、日期与主要结构。Met 校验也逐张核对已引用的文件。

```sh
node scripts/tools/china-life-data/validate.mjs
node scripts/tools/china-holiday-planner/refresh.mjs --check
python -B scripts/tools/china-trip-weather/refresh.py --check
node scripts/tools/china-photo-light/refresh.mjs --check
python -B scripts/tools/rmb-trip-fx/refresh.py --check
python -B scripts/tools/met-chinese-art/refresh.py --check
node --test "scripts/tools/china-life-data/*.test.mjs" "scripts/tools/china-holiday-planner/*.test.mjs" "scripts/tools/china-photo-light/*.test.mjs" scripts/tools/rmb-trip-fx/ui.test.mjs scripts/tools/met-chinese-art/gallery.test.mjs
python -B -m unittest discover -s scripts/tools/china-trip-weather
python -B -m unittest discover -s scripts/tools/rmb-trip-fx -p 'test_*.py'
python -B -m unittest discover -s scripts/tools/met-chinese-art -p 'test_*.py'
node scripts/tools/cli.mjs check
```

本地浏览器选测：Jekyll 构建到 `.tooling/china-life-qa/site` 后，使用系统 Chrome 和 Python Playwright 运行 `python -B scripts/tools/china-life-data/smoke.py --site .tooling/china-life-qa/site`。

## 引用与维护

- 从 [站点引用索引](https://kannmu.top/llms.txt) 打开对应工具的 `/tools/<id>/llms.txt`。引用具体数值时，连同 `/tools/<id>/data.json` 中的 `as_of`、适用的 `coverage_start` / `coverage_end`、单位及 `sources` 一起记录。馆藏对象和图像还可用 `object_id`、馆藏编号及对象页面定位。
- 修改城市范围、来源或筛选规则时，先改对应采集器和测试，再生成快照；公开 JSON 由 [Jekyll 数据目录](../../../docs/_data/) 生成。仅涉及文案时，在工具源文件和 [英文目录文案](../../../docs/_data/tool_editorial_en.yml) 修改，不需要重新取数。
- 新增公开字段时，一并更新工具的引用指南和离线检查。修改目录信息用 [工具清单](../../../docs/_data/tools.json)；保持英文为默认、简体中文为另一入口。Met 不手改图片名；文件名同时记录对象 ID 和内容的 SHA-256。
