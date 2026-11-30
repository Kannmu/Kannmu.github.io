# LiveCrop Lite 1.0.0

[English tool](https://kannmu.top/tools/livecrop/) | [中文工具](https://kannmu.top/tools/livecrop/zh/) | [论文](https://kannmu.top/tools/livecrop/livecrop-lite.pdf) | [实测数据](../../../docs/tools/livecrop/release.json)

## 设计与原训练状态

LiveCrop 的基本问题是“这几个取景范围，哪个看起来更像一张完成的照片？”它把生成候选框和给画面评分分开。摄影师发表的整张照片提供弱监督；一个随机截取的区域也可能构图很好，因此不能把每个子图都当成坏例子。

原项目先尝试 Forward-Forward：每层各自学习区分正负视图。Terminal Density Ratio 分支转而估计完整成片相对于随机窗口的分数。Quad Energy 分支用 DINOv3 的图像块和分层空间汇总来判断透视变换后的画面，并对高分区域做细化。V5 常规搜索的配置为 384 个全局候选，随后还有局部优化和扰动复评；视觉评分器不直接接收候选框坐标。

| Quad Energy 分支 | 存档情况 | 存档 best val_auc |
| --- | --- | ---: |
| V1 | 有完成摘要 | 0.8500 |
| V2 discovery | 有检查点元数据 | 0.9410 |
| V3 same-source context | 完成 | 0.9349 |
| V4 boundary context | 完成 | 0.9261 |
| V5 refined | 日志和历史仅证实 6 个完整 epoch；恢复到了第 7 个的开头 | 0.8790 |

这些是各分支自身弱监督任务的指标；训练配方和候选分布变过，不能用这列数确定哪个版本的人眼构图最好。V5 的真实日志记录的是多项损失，不是旁边另一份 pure-contrastive 启动脚本的单项损失。V5 保存了 24,899,201 参数、99,654,023 字节的 best 权重；仓库中现存的 V5 启动脚本有空路径和缺失的参数。Lite 是独立训练的新分支，不覆盖旧权重，不把未完成的 V5 当作已经收敛的模型。

## 发布版本

在原照片划分上从零训练 128 → 24 → 1 的视觉评分器。96 × 96 的源图只遍历一次，16 个区域各有 8 个统计量。训练时保留 2 个高分随机区域不当作负例。对 GAIC 训练分区的 1,036 张照片，只选择两个显式取景偏好系数；正式 GAIC 测试分区的 200 张照片不参加系数或 epoch 选择。最终保留第 39 个 epoch，重复训练得到相同的 SHA-256。

独立测试中，Lite 的均分为 3.646/5，V5 在相同矩形上为 3.206，面积和中心规则单独使用为 3.700。Lite 相对 V5 的成对差为 +0.440，按图片重采样的 95% 区间为 [+0.303, +0.587]。这不是对任意旋转和透视搜索的比较，也不是对用户未来上传图片的满意率。折半精度以后，200 张测试图的首选框均未改变。可核对 [服务端参考测试](evaluate.py) 和 [浏览器数值测试](engine.test.mjs)。

录入、打分、预览、剪贴板以及 ZIP 导出均在本地完成。首个文件才触发权重下载，文件名含指纹；除照片示例外，推理不依赖任何第三方资源。每批最多 64 张；坐标按已应用 EXIF 方向的原像素计。分数用于选择，不是置信概率。

## 复现

在原 LiveCrop 仓库的根目录，将本目录的训练和评估脚本放到 `Code/browser_lite/`。使用原有 Python 环境（PyTorch、OpenCV、NumPy、SciPy、timm、OmegaConf）。在独立的新目录中运行：

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 CUBLAS_WORKSPACE_CONFIG=:4096:8
python Code/browser_lite/train.py . Experiments/browser_lite_1_0_0
python Code/browser_lite/evaluate.py . Experiments/browser_lite_1_0_0
python Code/browser_lite/train.py . Experiments/browser_lite_1_0_0_replay
```

在站点仓库运行 `node --test scripts/tools/livecrop/engine.test.mjs`。构建 Jekyll 后，运行 `node scripts/tools/livecrop/browser.cjs <built-site> <qa-dir>`；通过 `NODE_PATH` 提供 Playwright Core，通过 `CHROME_PATH` 指定 Chromium。浏览器测试包括 EXIF、损坏输入、重复文件名、备选框、导出与复制、模型缺失和禁用 Worker 的回退。

将已选权重置于对应的指纹文件名，以 `python scripts/tools/livecrop/release.py <run> <replay> <qa-dir>` 校验权重指纹、导出像素，生成发布清单、配图和论文中的测速数值。最后执行 `python scripts/tools/livecrop/package_paper.py`。已有 LaTeX 源包可独立重编，不需要照片数据集或 GPU。
