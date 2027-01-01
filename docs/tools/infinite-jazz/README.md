# 无限爵士 / Infinite Jazz

英文入口为 `/tools/infinite-jazz/`，中文入口为 `/tools/infinite-jazz/zh/`。无限爵士沿用[无限电台](../infinite-radio/README.md)的 `standalone-tool` 页面、运行清单、播放器和验收流程。Worker 按工具 ID 加载对应的模型。共享的乐器索引来自 `infinite-radio`，舞台图片和分片录音按需读取。目录登记于 tools.json 的 generative / music，封面用原舞台三角钢琴，运行 python -B scripts/site/catalog/covers.py --out src/assets/catalog infinite-jazz 重制。

## 模型接入

在站点根运行以下命令。日常构建无需训练项目。

~~~powershell
node scripts/tools/infinite-radio/package-model.mjs K:\Work\JAZZ\export\jazz --jazz
python -B scripts/site/release/asset-versions.py --write
node --test scripts/tools/infinite-radio/*.test.mjs
npm run build
npm run preview
# 另一终端
python -B scripts/tools/infinite-radio/browser-smoke.py http://127.0.0.1:4321
~~~

打包器读取 jazz 下的清单、成对权重与内核及上级 stream.mjs。沿用 Worker 的完整性验证和独立预览。训练记录 runs/studio/jazz/data.json 中 train.voices 为 8245、1498、3519、4338199、2104、0、101488。沿用七声部编号，采样前屏蔽索引 5 的大提琴，界面跳过同一索引，萨克斯仍为 6。更换模型需复核声部分布、温度、体积、来源与听评记录。导出第 27806 步的 complete 为 true，approved 为 false，未完成听评与语料使用范围核实。详见训练项目 export/jazz/README.md 和 DATA.md。
