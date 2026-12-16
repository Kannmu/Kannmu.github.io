# CAUPA Demo

`/tools/caupa-demo/` 与 `/tools/caupa-demo/zh/` 是同一个原生静态工具。`src/data/routes.json` → `standalone-tool` → `public/tools/caupa-demo/app.mjs`。目录、预览图、指南、静态说明、更新时间分别见 `src/data/site/{tools.json,directory_illustrations.json,tool_guides.yml,tool_interfaces.yml,tool_updates.json}`。`src/render/pages/tools/caupa-demo/` 生成 `llms.txt` 与限定此路径的离线 Worker。资源清单是 `src/data/site/caupa_runtime.json`。目录图 `phased-array` 在 `src/lib/catalog-art/functional.mjs`，安装图标用 `node scripts/tools/caupa-demo/install-icons.mjs` 从同图生成。无需后端、固件源码或在线依赖。页面不加载广告，不上传串口、文件或音频；仅 WebMCP 纯计算 `caupa_wave_spacing({speed})`，不提供设备执行接口。

## 代码与契约

- `controls.mjs` 提供中英控件与场景。`field.mjs` 负责毫米世界坐标、每板独立刚体变换、相位与孔径。固件 `UMH Controller/Docs/UMH_v8_Protocol.md`、`Core/Src/{device_profile,emitter,sequencer,spatial_renderer}.c` 是对照来源；`coordinates.mjs` 是其 84 通道物理顺序，许可证见同目录 `LICENSE.txt`。板原点在发射面，局部 Z 指向发射侧；固件以麦克风面为原点，工具只加一次 7 mm。`DESCRIBE` 坐标覆盖默认表。
- `protocol.mjs` 编解码小端 v8 CDC（12 B 头、≤1088 B 数据），`session.mjs` 管理并发命令、停机、配置、预装、流与触发。连接仅读 `DESCRIBE/CAL_READ/STATUS/SYNC_GET`，仿真板不接收命令。**实机运行、非连续主动采集/扫描、单通道激励和自校准都会发射**。STOP 为淡出请求，ESTOP 或 Esc 给所有已连接板发硬停请求。浏览器断连或后台调度不保证收到命令，不能用关闭页面代替停机。镜面校准成功后固件自动写入 EEPROM；手工草稿仅确认提交时写入。无论操作来自页面还是板上面板，发现 `generation` 改变即回读并刷新草稿、驱动及声场。校准成功后可将当次测距填入反射板 H，不自动更改位姿；校准 JSON 为 `{channels:[{phase,gain,enabled} × 84],rgb:[r,g,b]}`。单板构型使用当前选中的板，对置构型仅用 A 和 B，自由构型用所有板，未连接或取消参与发射的板不加入运行。PA9 模式 0 外触发与 1/2 锁相互斥。武装指等待式命令 ACK，不是读取内部 SPI prepared 位。多端口并发 PLAY 不等于同一时刻起播。载波锁相不能同时武装边沿；直达相位补偿只按间距和当前通道估算，不包含收发链路延迟。组合名是本机保存偏置的索引，协议不提供唯一板号。
- `path.mjs` 生成相对中心的轨迹。CSV 为 `x,y,z,jump`（mm、可省表头及 jump），JSON 为三元组或 `{x,y,z,jump}` 数组，SVG 只取 path/d，OBJ 取 v/l/f。公式仅支持 `shared/scalar-expression.mjs` 数值语法；不执行脚本。SPACE 16 B、RAW 168 B、PHASE 84 B；热切换占用新旧两份空间。RAW/PHASE 序列无逐节点 RGB，PHASE 使用固定电平 128。SPACE 总是应用校准。序列使用每板 master，DIRECT/ENV 再叠加 gain。
- `signal.mjs` 处理 Web Audio、包络和四麦数据。连续流保留最近约 64 K 帧，丢包标记中断；门控差分与平均导出的是处理结果。CSV 含帧号、原点、窗起点、宽度、间断标志、I0…3/Q0…3 或 D0…3；BIN 为小端 u32 首帧、原点、帧数、窗宽、基带标志，随后为每帧 8 或 4 个 i16。示例回波来自模拟信号，并非设备测量。接收路按固件通道顺序，RX2 在中心。门控点目标定位用中心及至少两路外侧接收器，假定从发射面中心出射、目标在阵列前方。单阵元脉冲另按平行反射面模型从至少三路半高前沿估算 H，使用固件 95 µs 延迟、实际横向间距和 7 mm 高差，取中位数。显示的峰值时刻不是 H 的到达时间。直达 D 用 PA9 单程采集。STFT、定位与闭环按显示周期采样最新窗口；不保证实时性。近似 SSB 仅送解析信号幅度，不是逐样本复调制。
- `workspace.mjs` 管理视口和抽屉。切换实验默认 3D。左键旋转，右键、中键或 Shift 拖动平移，滚轮按光标缩放。单指旋转，双指平移和缩放。点 XYZ 轴切换正反视图，Home 复位，F 以目标为中心。G 进入焦点移动工具。焦点准星也可以直接拖动，箭头和翻页键移动 XY 和 Z，Shift 微调。相机和图层不发设备指令。连接后始终在工具栏显示停发和急停。板卡、同步和遥测在「设备」，孔径与信号在「监视」，驱动和序列在「参数 → 高级」。
- `view.mjs` 用 `shared/orbit-camera.mjs` 在同一世界坐标投影阵列、轨迹、粒子和操纵柄。`webgpu.mjs` 是唯一的声场计算与显示后端，使用 WebGPU Compute Pipeline 在 GPU 上逐点相干叠加估算声学相位、驱动电平、法向与声速，再用三维存储纹理、全屏片段管线和几何管线显示三维体场、二维切片、阵列与阵元。页面分别诊断安全上下文、API、适配器、设备丢失和管线错误。仿真假设已存相位补偿是阵元固有相差的相反数，使用 `(驱动相位 − 已存补偿) mod 256`。绕过补偿或试改草稿会保留残差；板间相位和坏道屏蔽仍按指令生效。校准表不是声场测量，错误的手工写入会使这一假设失效。`pressure.mjs` 只作为 CPU 物理回归参考，不进入页面资源清单。声压按当前体积或切面峰值归一，行波模式将载波相位慢放至每模拟秒一周。GPU 采样网格、视窗范围和实时计算负载会影响动态场。
- WebGPU 声场使用单频有向点源与理想刚性镜像，显示相对声压、近似势及切面梯度，非标定 SPL、力或悬浮稳定性证明。阵元为当前参数的指令模型，非硬件逐路回读。粒子为阻尼弹簧跟踪模型，不以势能梯度积分。编辑板载节点、RAW/PHASE 位姿或波形后需热切换/重新运行。SPACE 旋转平移与倍率可以运行时发送，时钟等动态轨迹可用 DIRECT 流式刷新。直推速率取决于浏览器与总线，板载刷新率看 missed。传感、焦斑、机械运动、雾化和同步精度都须在受控台架实测。

## 台架验收边界

软件回归不代表 84 路实测通过。交付前另行验证：固件版本与通道顺序、硬停后实际输出与灯光、双板锁相及失锁、外触发和回波延时、声压与工作区暴露、长时间 USB 供数与漏帧、校准代数回读。浏览器页面不会判断现场是否适合发射。演示前应按实测结果确定观众区域和设备条件，不能用相对色图换算声压级。未实现流体雾化数值仿真、自动中点悬浮反馈标定或全局最短轨迹优化；OBJ 采用近端贪心连接，文字路径采用字形逐行笔画。纯氦换算超出 MEDIUM 范围时仅能用于预览。

## 构建与验收

使用 `.node-version` 和 `npm ci`。更新资源后运行 `python -B scripts/site/release/asset-versions.py --write`。按路径暂存后，首次收录运行 `node scripts/tools/directory-dates.mjs --staged-at <整秒 UTC>` 并暂存日期。执行工具指南中的站点/目录验收与以下命令，通过后按 `.agents/guides/git-workflow.md` 在发布工作树合入最新 master、复测并推送。

```sh
node --test scripts/tools/caupa-demo/*.test.mjs
npm run check:covers
npm run build
npm test
python -B scripts/site/release/check-site.py dist --new-since origin/master
python -B scripts/site/release/check-auto-ads.py dist
python -B scripts/site/preview/serve-site.py dist --port 43357
# 另一个终端，需 Python Playwright 和启用 WebGPU 的 Chrome（无头；其他通道用 --channel）
python -B scripts/tools/caupa-demo/browser-smoke.py http://127.0.0.1:43357
```

离线仿真无需硬件。通过 HTTPS / localhost 首次访问，等页脚显示离线就绪后测试断网重载和切换语言。实机要求桌面 Chrome 或 Edge Web Serial；音频解码取决于浏览器，麦克风直通需用户授权。仓库内冒烟测试要求 GPU 真正完成渲染，比较校准前后焦点像素，并单独注入能力/渲染失败。其串口为本地替身，不能替代连接实物确认固件、温度、声学暴露、相位锁、双板时序与写入结果。
