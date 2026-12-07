# Kannmu Culling 私有实用型候选

本目录是用户解除原固定配方和数字门槛后采用的实用型路线。只在 Niu-Lab 私有目录运行，不是网站的上线版本。旧的实测和两个旧候选不改；训练/验证照片、衍生分数、缓存、浏览器测试素材和权重不入 Git。照片多选、递归文件夹、预览、CSV 与 `kannmu_culling_rank` 继续在同一浏览器内工作；工具调用只看显式提供的字节。详见[评价协议](<PROTOCOL.md>)。

## 实验路径

- 数据：先按 [data](<data/README.md>) 准入 AVT 人评非盲测划分及 CERTH 真实清晰/天然模糊训练图片，保留独立 SHA/源身份审计。拒绝把 CERTH 当成美学人评，也拒绝把历史封存 Commons 参考重新当作训练。
- 教师：按 [teacher](<teacher/README.md>) 用官方冻结 SigLIP 和 AVT train 人评训练岭回归，生成 8,000 条已审计未标注训练域的软目标；开发与外部参考均不进入拟合。
- 学生：[直接人评或加入教师软目标](<model/train.py>)，共用 MobileNetV4-small。技术学习用真实 CERTH 清晰度和独立合成模糊对，不用于假造人评。模型候选和 FP32 / 静态 QDQ 格式按非盲测人评开发结果及数值/运行成本比较后冻结。部署图仅有 `input: uint8[N,192,192,3]` → `score: float32[N]`。
- [原图优化](<web/practical-preprocess.mjs>)：最终选择原生 WebCodecs 条件缩放解码，不带诊断用额外 JPEG WASM；不裁切、不重编码，原图预览不变。非 JPEG/不支持的输入走浏览器原生完整解码，限制错误照实报告。CPU/WASM 单线程是实际量测基线。
- [一次性盲评](<eval/README.md>)：仅在模型、实际网页、codec、浏览器验收证据齐备且经摘要锁定后可启动。盲测打开后永不重跑、不读结果调参。

## Niu-Lab 复现及试用

`R`、`P` 是已经准备好的 owner-only 实验路径。预训练和 ORT 工具轮子沿用此前已核验私有缓存。按各组件说明放置脚本：数据准入脚本放到 `P/data/code/`，其他 Python 训练、预览和评估脚本到 `P/code/<组件>/`；实际预览源与共享 QA 模块放到 `P/preview-repo/scripts/tools/kannmu-culling/minimal/` 下的原相对位置。预览从先前校验过的同一双语外壳构建并独立固定每个静态文件。历史阶段的报告及 EVA02 对照只保存在 Niu-Lab；本目录只维护当前实用候选。所有公共资源只读。

```sh
R="$HOME/Work/KannmuCulling/aesthetic-minimal"
P="$R/practical"
PY="$HOME/miniconda3/envs/livecrop/bin/python"
NODE="$HOME/.nvm/versions/node/v22.22.0/bin/node"
B="$HOME/Work/KannmuCulling/aesthetic-end2end/browser-tools"
W="$P/preview-repo/scripts/tools/kannmu-culling/minimal/practical/integration"
umask 077
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
export PYTHONPATH="$R/tools/ort-wheels:$R/tools/ort-extra"

# 先完成独立准入的 supervised.jsonl、教师与 codec 探针。
"$PY" -B "$P/code/model/train.py" "$P" direct
"$PY" -B "$P/code/model/train.py" "$P" distilled
"$PY" -B "$P/code/model/export_and_select.py" "$P"
"$PY" -B "$P/code/integration/bind_codec.py" "$P"
"$PY" -B "$P/code/integration/fixtures.py" "$P"
"$NODE" "$W/stage.mjs" "$P"
PLAYWRIGHT_ROOT="$B/node_modules/playwright" CHROME_PATH="$B/chromium/chrome-linux64/chrome" \
  "$NODE" "$W/chromium.mjs" "$P"
# 只有首次锁定新候选、且没有盲测标记时，方可预检与开始获准的唯一盲评。
"$PY" -B "$P/code/integration/seal.py" "$P"
# 盲测流程见 eval；不能凭已生成报告再开始一次。
"$PY" -B "$P/code/integration/report.py" "$P"
# 用户本地试用；仅 127.0.0.1，不发布：
"$NODE" "$W/preview.mjs" --run-root "$P" --port 7422
```

预览页 `http://127.0.0.1:7422/tools/kannmu-culling/` 和 `/zh/`。Windows 可直接使用非交互终端开启复用的 SSH 别名和本地端口转发；结束预览时关闭终端连接。不需要开放防火墙或将服务改为公网监听。

```powershell
ssh -tt -o ExitOnForwardFailure=yes -L 127.0.0.1:7422:127.0.0.1:7422 Niu-Lab-Codex 'p="$HOME/Work/KannmuCulling/aesthetic-minimal/practical"; exec "$HOME/.nvm/versions/node/v22.22.0/bin/node" "$p/preview-repo/scripts/tools/kannmu-culling/minimal/practical/integration/preview.mjs" --run-root "$p" --port 7422'
```

前端原生 WebMCP 需要 Chromium 的可用实现；没有它普通页面仍可用。硬件 WebGPU 不作本候选能力声明，也不替代 CPU/WASM 性能测试。
