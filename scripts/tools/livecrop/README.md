# LiveCrop Lite

[English tool](https://kannmu.top/tools/livecrop/) | [中文工具](https://kannmu.top/tools/livecrop/zh/) | [Automatic search preprint](https://kannmu.top/tools/livecrop/livecrop-auto.pdf) | [Release 3.0.0](../../../docs/tools/livecrop/auto-release.json)

## Automatic composition (3.0.0)

Select photos to get up to three ranked results. The search varies the crop, rotation, and perspective together. The [trained scorer](../../../docs/tools/livecrop/auto-critic.mjs) compares the resulting small images. The browser renders the recommendations from the selected geometry and exports the chosen views from the original photos.

The [model report](../../../docs/tools/livecrop/auto-model.json) records the metrics separately for synthetic weak preference pairs and human-rated GAIC rectangles. The experiment with annotated rectangles and the earlier experiment that recovered four corners describe different tasks.

The training code requires PyTorch with CUDA, OpenCV, NumPy, and the original LiveCrop checkout with its Unsplash splits and conference edition of GAIC. Use a new run directory and evaluate the selected model by using a separate command:

```sh
python scripts/tools/livecrop/auto_train.py fit <dataset-root> <new-run>
python scripts/tools/livecrop/auto_train.py test <dataset-root> <new-run>
```

Build the Jekyll site. Set `NODE_PATH` to an installation of Playwright Core. `REQUIRE_GPU=1` enables the check for hardware WebGPU in Chrome. The site test also runs a CPU-only case and a missing-weight case. The paper build uses TeX Live.

```sh
node --test scripts/tools/livecrop/*.test.mjs
node scripts/tools/livecrop/auto-browser.cjs <preview-url> <qa-dir>
python scripts/tools/livecrop/auto_paper_assets.py <qa-dir>
python scripts/tools/livecrop/package_paper.py auto
```

## Archived four-corner release (2.0.0)

LiveCrop Lite proposes an ordered quadrilateral and lets users move each corner independently. A projective transform handles cropping, rotation, and rectification. The output dimension controls determine the shape of the resulting image. The browser reads the pixels from the original photograph when it exports. The preview uses the same mapping on a smaller copy. The [geometry and rendering notes](quad-warp.md) explain the WebGPU path, the CPU fallback, and the validation fixtures.

The model predicts four ordered corners and a score for whether a region can be detected. The test of the [released weights and model card](../../../docs/tools/livecrop/quad-model-meta.json) uses rendered views of held-out Unsplash photographs. The camera and renderer tests use controlled fixtures. The benchmark for version 1.0.0 uses a different task and reports ratings for rectangles that were annotated in GAIC.

### Train and evaluate

Use a new run directory and point the script at the original LiveCrop checkout, which contains the Unsplash proxies and the image-level splits. The training and test scripts use PyTorch with CUDA, OpenCV, and NumPy.

```sh
python scripts/tools/livecrop/quad_train.py fit <dataset-root> <new-run> --epochs 60
python scripts/tools/livecrop/quad_train.py test <dataset-root> <new-run>
```

The evaluation checks the stored model fingerprint and the split manifests. The release uses the fixed `LCQ1` artifact from the selected epoch. A different set of weights also needs a new filename, digest, and threshold in [quad-model.mjs](../../../docs/tools/livecrop/quad-model.mjs).

### Verify and package

Build the Jekyll site and set `NODE_PATH` to a local installation of Playwright Core. Set `REQUIRE_GPU=1` to verify that hardware WebGPU is used. `CHROME_PATH` can select an installed Chrome binary.

```sh
node --test scripts/tools/livecrop/*.test.mjs
node scripts/tools/livecrop/quad-warp.browser.cjs > warp.json
node scripts/tools/livecrop/quad-browser.cjs <built-site> <qa-dir>
python scripts/tools/livecrop/quad_model_assets.py <locked-run>
python scripts/tools/livecrop/quad_release.py warp.json <qa-dir>
python scripts/tools/livecrop/package_paper.py quad
```

The source archive includes the measurements, figures, and bibliography. It can be compiled with TeX Live independently of the datasets. The app can be published as part of the ordinary Jekyll site on an HTTPS origin.

## 矩形基线（1.0.0）

[英文技术论文](https://kannmu.top/tools/livecrop/livecrop-lite.pdf) | [复现数据](../../../docs/tools/livecrop/release.json) | [LaTeX 源包](../../../docs/downloads/livecrop-lite-1.0.0-tex.zip)

### 设计与原训练状态

LiveCrop 的基本问题是“这几个取景范围，哪个看起来更像一张完成的照片？”它把生成候选框和给画面评分分开。摄影师发表的整张照片提供弱监督；一个随机截取的区域也可能构图很好。

原项目先尝试 Forward-Forward：每层各自学习区分正负视图。Terminal Density Ratio 分支转而估计完整成片相对于随机窗口的分数。Quad Energy 分支用 DINOv3 的图像块和分层空间汇总来判断透视变换后的画面，并对高分区域做细化。V5 常规搜索的配置为 384 个全局候选，随后还有局部优化和扰动复评；视觉评分器不直接接收候选框坐标。

| Quad Energy 分支 | 存档情况 | 存档 best val_auc |
| --- | --- | ---: |
| V1 | 有完成摘要 | 0.8500 |
| V2 discovery | 有检查点元数据 | 0.9410 |
| V3 same-source context | 完成 | 0.9349 |
| V4 boundary context | 完成 | 0.9261 |
| V5 refined | 日志和历史证实 6 个完整 epoch；恢复到第 7 个的开头 | 0.8790 |

这些是各分支自身弱监督任务的指标。训练配方和候选分布各不相同。V5 的日志记录多项损失，best 权重的文件大小为 99,654,023 字节，参数量为 24,899,201。

### 矩形版结果

在原照片划分上训练 128 → 24 → 1 的视觉评分器。96 × 96 的源图只计算一份共享特征。根据 GAIC 训练分区的 1,036 张照片选择两个显式取景偏好系数。最终保留第 39 个 epoch，重复训练得到相同的 SHA-256。

在 GAIC 的 200 张测试照片上，Lite 的均分为 3.646/5，V5 在相同矩形上为 3.206，面积和中心规则为 3.700。Lite 相对 V5 的成对差为 +0.440，按图片重采样的 95% 区间为 [+0.303, +0.587]。折半精度以后，200 张图的首选矩形均未改变。可核对 [参考评估](evaluate.py) 和 [浏览器数值测试](engine.test.mjs)。

### 矩形版复现

在原 LiveCrop 仓库中，将训练和评估脚本放到 `Code/browser_lite/`。使用原有 Python 环境（PyTorch、OpenCV、NumPy、SciPy、timm、OmegaConf）。每次使用独立输出目录。

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 CUBLAS_WORKSPACE_CONFIG=:4096:8
python Code/browser_lite/train.py . Experiments/browser_lite_1_0_0
python Code/browser_lite/evaluate.py . Experiments/browser_lite_1_0_0
python Code/browser_lite/train.py . Experiments/browser_lite_1_0_0_replay
```

如需复查旧浏览器流程，用 [历史浏览器测试](browser.cjs) 指向 1.0.0 的站点构建。[`release.py`](release.py) 对照归档的两次训练与浏览器证据生成发布数据和论文配图；用 `python scripts/tools/livecrop/package_paper.py rect` 重编论文和 LaTeX 源包。
