# 私有 Kannmu Culling 验收

仅运行于 `NiuLab-Zero`。脚本与静态页面源码可以进入任务分支；照片、训练清单、评估样本、日志及所有权重只放在 `~/Work/KannmuCulling/aesthetic-minimal/`。不运行通用工具发布器，不修改公开页面，也不推送分支。

## 顺序与断点

1. [数据准入](<data/README.md>)：续传并验证官方 COCO ZIP、严格五桶抽样、复核所有图像文件的 SHA-256。只允许无标签的独立查重进程读取盲测成员标识和编码字节；训练程序只接受同时存在、SHA 互绑的私有训练清单及数据审计。
2. [缩放探针](<resize/README.md>)：训练前比较固定的 8 组原生缩放，在私有目录写一次缩放锁。准备真正的非盲测原始文件用于 P2/L1/L2/Q1，不把训练代理图作为全分辨率压力样本。人工模糊只出现在 Q1 的对照侧。
3. [训练](<model/02_train.py>)：同一 EVA02-Tiny、单头、原定的 8 轮，按实际载入记录计数。每轮保持 32+32；最后的满批总共须有 25,024 个槽/类，因此记录最少的 27 个正例、24 个负例补位抽取，池内仍分别为完整的 24,997 和 25,000 个 ID。内部监控的群组按摄影师及同 SHA 连通分量切分；第一轮在模型尚未见过该组时评分监控，随后仍在第一轮完整纳入，不选模、不标定。每 128 批和每轮末留可恢复检查点；最终模型仅为第 8 轮结束后的 EMA。
4. [导出](<model/03_export_quantize.py>)：opset 17 单张量图，合并值完全相同的常量，首卷积与末线性层保持 FP32，其余 48 个 Transformer 权重矩阵动态 QUInt8。预检直接截取真实计算图的标准化分支，比较近似零填充与解析式及 PyTorch。`--probe` 使用带未训练标量头的官方预训练权重，只用于结构及 runtime 诊断，不可进入阶段 A。
5. [私有网页构建](<web/stage.mjs>)复用站点外壳，仅在 Niu-Lab 私有目录生成覆盖包。共享的 UI/原生 WebMCP 推理不读取页面选择给 Agent；预览只监听 loopback，模型按 SHA 固定并直接从实验目录读取。浏览器 18 项中的 5 项均由 [Chromium 用例](<web/chromium.mjs>)验证，性能必须 WASM 单线程。
6. [总验收入口](<verify/05_verify_release.py>)支持 `A`、`B` 和 `report`：`A` 只执行 14 项非盲测验证，`B` 必须在 `A` 14/14 并固定所有实际网页、权重与证据哈希后才允许分配一次性运行标记。标记先于任何盲测标签/推理；即使中断也不重试。报告将未执行项标为 `NOT_RUN`，不当作通过。[无人值守入口](<verify/run_initial_acceptance.py>)等齐私有候选和实测原图，通过 Linux 文件状态通知唤醒，不猜测未完成的依赖。阶段 A 不通过返回非零，不启动盲测。
7. 首轮 M4/P1 失败时分别查看原始最后步与 EMA 的首层变化、同一张量上的量化差异。只有 14 项均留下正式状态且盲测未封存，[复跑准备器](<verify/prepare_retry.py>)才可保存旧证据和候选，然后从相同官方预训练权重重训八轮，对 patch 投影基础 LR 乘以 3 并选逐通道动态 QUInt8。浏览器只加 JPEG 小头部探测与复用，不改解码和缩放；复跑继续用同一 14 项门禁和样本。

## Niu-Lab 命令

将本目录的脚本复制到私有 `code/`（保留子目录）；Jekyll 静态外壳和构建所需的只读站点快照分别在 `preview-base/`、`preview-repo/`。在实验目录外不缓存数据或权重。

```sh
R="$HOME/Work/KannmuCulling/aesthetic-minimal"
PY="$HOME/miniconda3/envs/livecrop/bin/python"
NODE="$HOME/.nvm/versions/node/v22.22.0/bin/node"
umask 077
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
export PYTHONPATH="$R/tools/ort-wheels:$R/tools/ort-extra"

# 仅当数据审计和 resize 锁已完成：
"$PY" -B "$R/code/model/02_train.py" "$R" --workers 10
"$PY" -B "$R/code/model/03_export_quantize.py" "$R"
"$PY" -B "$R/code/verify/05_verify_release.py" "$R" A
# 只有 A 14/14 全部实测通过后才允许这一步；任何错误后都不重跑盲测：
"$PY" -B "$R/code/verify/05_verify_release.py" "$R" B

# 单独刷新私有报告不接触盲测标签或像素：
"$PY" -B "$R/code/verify/05_verify_release.py" "$R" report
# 启动已构建的候选私有预览：
"$NODE" "$R/preview-repo/scripts/tools/kannmu-culling/minimal/web/preview.mjs" --run-root "$R" --port 7419
```

[ONNX 工具依赖](<model/requirements-ort.txt>)固定 Linux / CPython 3.12 轮子的 SHA-256；安装到私有工具目录，不改 CUDA 基础环境。只有报告所有 18 项均实际通过才提交；交付 commit 写回私有报告，分支保持不推送。
