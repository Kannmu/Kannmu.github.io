import { projectNotes } from '../../../lib/project-notes.js';
import renderStaticToolsAppHeadHtml from '../app-head.js';
import renderToolGuideAssetsHtml from '../../tool-guide-assets.js';
import renderToolGuideHtml from '../../tool-guide.js';
import renderHeaderHtml from '../../header.js';
import renderToolNoScriptHtml from '../../tool-no-script.js';
import { escapeHtml } from '../../../lib/format.js';
export default function renderStaticToolsShellsUmhDisplayHtml({ app_en, app_zh, page, site } = {}) {
  return `<!DOCTYPE html>
<html lang="${escapeHtml(page.lang)}">
<head>
  <meta charset="UTF-8">
    ${renderStaticToolsAppHeadHtml({
      app_en,
      app_zh,
      page,
      site,
    })}
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#07090c">

  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Ccircle cx='32' cy='32' r='30' fill='%2307090c'/%3E%3Ccircle cx='32' cy='32' r='18' fill='none' stroke='%23ffb648' stroke-width='2'/%3E%3Ccircle cx='32' cy='32' r='6' fill='%23ffb648'/%3E%3Ccircle cx='32' cy='10' r='2.6' fill='%2363d9e8'/%3E%3Ccircle cx='15' cy='42' r='2.2' fill='%23ff6b9a'/%3E%3Ccircle cx='49' cy='42' r='2.2' fill='%2363d9e8'/%3E%3C/svg%3E">

  <script data-cfasync="false" type="module" crossorigin="anonymous" src="${String(app_en ?? '') + 'assets/index-mcp-b59f2fa7.js'}"></script>
  <link rel="stylesheet" crossorigin href="${String(app_en ?? '') + 'assets/index-D-rsDbOH.css'}">
  ${renderToolGuideAssetsHtml({})}
  <style>
    .main:has(.project-notes) { overflow-y: auto; }
    .main > .project-notes { max-inline-size: 70ch; margin-inline: auto; padding: 1rem var(--gutter, 1rem); }
  </style>
</head>
<body>
  <div class="ambient" aria-hidden="true">
    <span class="ambient-orb ambient-amber"></span>
    <span class="ambient-orb ambient-cyan"></span>
    <span class="ambient-grid"></span>
  </div>

  <div id="app" class="app">
    ${renderHeaderHtml({ document_lang: page.lang, page, site }, { main_id: 'app' })}
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 64 64" fill="none">
            <circle cx="32" cy="32" r="29" stroke="currentColor" stroke-opacity=".22"/>
            <circle cx="32" cy="32" r="19" stroke="currentColor" stroke-opacity=".5" stroke-dasharray="2 5"/>
            <circle cx="32" cy="32" r="7" fill="currentColor"/>
            <circle cx="32" cy="4" r="2.4" fill="#63d9e8"/>
            <circle cx="8" cy="48" r="2" fill="#ff6b9a"/>
            <circle cx="56" cy="48" r="2" fill="#ffb648"/>
            <path d="M32 13v6M13 32h6M45 32h6M32 45v6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          </svg>
        </span>
        <span class="brand-copy">
          <strong>UMH <em>Display</em></strong>
          <small data-zh="声悬浮光绘控制台">Acoustic Light Painting</small>
        </span>
      </div>

      <div class="topbar-actions">
        <div class="link-chip" id="linkChip" data-state="demo" title="Device status" data-zh-title="设备连接状态">
          <span class="link-dot" aria-hidden="true"></span>
          <span id="linkLabel" data-zh="演示模式">Simulator</span>
        </div>
        <button type="button" class="btn btn-ghost btn-connect" id="connectBtn" title="Connect a UMH controller over Web Serial" data-zh-title="通过 Web Serial 连接 UMH 控制器">
          <i data-lucide="usb" aria-hidden="true"></i>
          <span id="connectLabel" data-zh="连接设备">Connect device</span>
        </button>
        <button type="button" class="icon-btn" id="helpBtn" aria-label="Open help" data-zh-aria-label="打开帮助与说明" title="Help" data-zh-title="帮助与说明">
          <i data-lucide="circle-help" aria-hidden="true"></i>
        </button>
      </div>
    </header>

    <main class="main">
      ${renderToolNoScriptHtml(
        {
          page,
          site,
        },
        {
          heading: 'UMH Display',
          hide: '.workspace, .topbar-actions',
        },
      )}
      <!-- ============================================================ DISPLAY -->
      <section class="workspace is-active" id="workspace-display" aria-label="Light painting" data-zh-aria-label="光绘显示器">
        <aside class="rail" id="displayRail" aria-label="Light painting controls" data-zh-aria-label="光绘控制面板">
          <div class="rail-head">
            <div>
              <span class="eyebrow">DISPLAY / DOWNWARD ARRAY</span>
              <h1 data-zh="光绘画布">Light painting canvas</h1>
            </div>
            <button type="button" class="icon-btn rail-close" data-close-rail aria-label="Close controls" data-zh-aria-label="收起控制面板">
              <i data-lucide="panel-left-close" aria-hidden="true"></i>
            </button>
          </div>
          <div class="rail-scroll" id="displayControls">
            ${renderToolGuideHtml(
              {
                page,
                site,
              },
              {
                tool_id: 'umh-display',
              },
            )}
          </div>
          <div class="rail-foot">
            <span class="mono" id="displayRailHint" data-zh="84 × 40 kHz · 850 µm 小球">84 × 40 kHz · 850 µm bead</span>
          </div>
        </aside>

        <section class="stage-column">
          <div class="stage-card" id="displayStage">
            <canvas id="displayCanvas" aria-label="3D view of a foam bead drawing light above the table" data-zh-aria-label="泡沫小球在阵列下方桌面上的光绘三维视图"></canvas>
            <div class="stage-hud">
              <div class="hud hud-tl">
                <span class="eyebrow" id="displayHudEyebrow">LIGHT PAINTING · STANDING WAVE</span>
                <div class="hud-title-row">
                  <h2 id="displayPlanTitle" data-zh="圆">Circle</h2>
                  <span class="badge" id="displayRefreshBadge">—</span>
                </div>
                <p class="hud-sub" id="displayPlanSub" data-zh="等待规划">Waiting for a path</p>
              </div>

              <div class="hud hud-tr">
                <div class="segmented view-switch" role="group" aria-label="View" data-zh-aria-label="视图">
                  <button type="button" class="is-active" data-display-view="scene" data-short="3D" data-zh="三维">3D</button>
                  <button type="button" data-display-view="plan" data-short="2D" data-zh="规划">Plan</button>
                  <button type="button" data-display-view="field" data-short="Field" data-zh-data-short="场" data-zh="声场">Sound field</button>
                </div>
                <button type="button" class="icon-btn" id="displayResetView" title="Reset view" data-zh-title="重置视角" aria-label="Reset view" data-zh-aria-label="重置视角">
                  <i data-lucide="focus" aria-hidden="true"></i>
                </button>
                <button type="button" class="icon-btn inspector-open" data-open-inspector="display" aria-label="Open diagnostics" data-zh-aria-label="打开诊断" title="Diagnostics" data-zh-title="诊断"><i data-lucide="activity" aria-hidden="true"></i></button>
                <button type="button" class="icon-btn rail-open" data-open-rail="display" aria-label="Open controls" data-zh-aria-label="打开控制面板">
                  <i data-lucide="panel-left-open" aria-hidden="true"></i>
                </button>
              </div>

              <div class="hud hud-bl">
                <div class="legend" aria-label="Legend" data-zh-aria-label="图例">
                  <span><i class="legend-line legend-bead"></i><span data-zh="小球轨迹">Bead path</span></span>
                  <span><i class="legend-line legend-trap"></i><span data-zh="指令陷阱">Trap command</span></span>
                  <span><i class="legend-dot legend-point"></i><span data-zh="设备点">Device points</span></span>
                  <span><i class="legend-line legend-sim"></i><span data-zh="仿真">Simulation</span></span>
                </div>
              </div>

              <div class="hud hud-br">
                <div class="playback">
                  <button type="button" class="icon-btn play-btn" id="displayPlay" aria-label="Play or pause" data-zh-aria-label="播放/暂停">
                    <i data-lucide="play" aria-hidden="true"></i>
                  </button>
                  <div class="loop-track" aria-hidden="true"><i id="displayLoopFill"></i></div>
                  <select class="mini-select" id="displaySpeed" aria-label="Preview speed" data-zh-aria-label="预览速度">
                    <option value="10000">10000×</option>
                    <option value="1000">1000×</option>
                    <option value="100">100×</option>
                    <option value="10">10×</option>
                    <option value="1">1×</option>
                    <option value="0.5">0.5×</option>
                    <option value="0.25">0.25×</option>
                  </select>
                  <span class="mono hud-clock" id="displayClock">0.0 ms</span>
                </div>
              </div>
            </div>
            <div class="stage-frame" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
            <div class="stage-loading" id="displayLoading" hidden>
              <span class="spinner" aria-hidden="true"></span>
              <span id="displayLoadingText" data-zh="正在规划…">Planning…</span>
            </div>
            <div class="stage-error" id="displayStageError" hidden></div>
          </div>

          <div class="deck">
            <div class="metric-strip" id="displayMetrics" aria-live="polite"></div>
            <div class="chart-pair">
              <figure class="chart-card">
                <figcaption>
                  <span data-zh="速度 / 加速度">Speed and acceleration</span>
                  <span class="chart-legend"><i class="swatch-speed"></i>v <i class="swatch-accel"></i>|a|</span>
                </figcaption>
                <canvas id="speedChart" aria-label="Speed and acceleration over one loop" data-zh-aria-label="循环内速度与加速度曲线"></canvas>
              </figure>
              <figure class="chart-card">
                <figcaption>
                  <span data-zh="平面轨迹">Path from above</span>
                  <span class="chart-note" id="planChartNote">—</span>
                </figcaption>
                <canvas id="planChart" aria-label="Top view of the light painting and device path" data-zh-aria-label="光绘图形与设备路径俯视图"></canvas>
              </figure>
            </div>
          </div>
        </section>

        <aside class="inspector" id="displayInspector" aria-label="Diagnostics" data-zh-aria-label="诊断信息">
          <div class="inspector-head">
            <div>
              <span class="eyebrow">TELEMETRY</span>
              <h2 data-zh="诊断">Diagnostics</h2>
            </div>
            <button type="button" class="icon-btn" data-close-inspector aria-label="Close diagnostics" data-zh-aria-label="收起诊断">
              <i data-lucide="x" aria-hidden="true"></i>
            </button>
          </div>
          <div class="inspector-scroll">
            <div id="displayWarnings" class="warning-list"></div>
            <div id="displayReadout" class="readout"></div>
            <div class="log-head"><span data-zh="事件">Events</span><button type="button" class="text-btn" id="displayClearLog" data-zh="清空">Clear</button></div>
            <div id="displayLog" class="event-log"></div>
          </div>
        </aside>
      </section>
      ${projectNotes({ page, site })}
    </main>

    <footer class="statusbar">
      <div class="status-left">
        <span class="status-item" id="statusMode"><i data-lucide="cpu" aria-hidden="true"></i><span data-zh="演示模式">Simulator</span></span>
        <span class="status-item" id="statusHint" data-zh="规划在 Web Worker 中运行，界面保持流畅">Path planning runs in the background</span>
      </div>
      <div class="status-right">
        <span class="status-item mono" id="statusFps">— fps</span>
        <span class="status-item mono" id="statusBuild">UMH Display 2.2</span>
      </div>
    </footer>
  </div>

  <div class="toast-stack" id="toastStack" role="status" aria-live="polite"></div>

  <dialog class="help-dialog" id="helpDialog" aria-labelledby="helpTitle">
    <div class="help-head">
      <div>
        <span class="eyebrow">FIELD NOTES</span>
        <h2 id="helpTitle" data-zh="UMH Display 使用说明">UMH Display help</h2>
      </div>
      <button type="button" class="icon-btn" data-close-help aria-label="Close" data-zh-aria-label="关闭">
        <i data-lucide="x" aria-hidden="true"></i>
      </button>
    </div>
    <div class="help-body">
      <section>
        <h3 data-zh="这是什么">How light painting works</h3>
        <p data-zh="84 路 40 kHz 超声相控阵朝下发射，在桌面形成驻波，把一颗 3 mm 泡沫小球托在桌面上方约 2.3 mm 处。阵列每帧重算相位，让陷阱沿规划好的路径高速移动；泡沫球被 4 颗 WS2812 照亮，靠视觉暂留画出彩色图形。">An 84-channel array sends 40 kHz ultrasound toward the table. The sound holds a 3 mm foam bead about 2.3 mm above the surface. As the trap moves, four WS2812 LEDs light the bead. It moves fast enough for your eyes to see a line.</p>
      </section>
      <section>
        <h3 data-zh="光绘流程">Draw a shape</h3>
        <ol>
          <li data-zh="连接设备；没有硬件时留在演示模式，同样可以规划和预览。">Connect a device or stay in the simulator to plan and preview.</li>
          <li data-zh="「起浮 / 接管」打开陷阱，把小泡沫球放进声场。">Start the trap, then place the foam bead in the sound field.</li>
          <li data-zh="选图形、尺寸和颜色，点「规划」。默认会做速度规划、抗共振滤波、前馈与仿真验证；打开「解除所有限制」则直接生成原始轨迹。">Pick a shape, size, and color, then choose Plan. The planner sets the speed, filters resonance, adds feedforward, and checks the result in simulation.</li>
          <li data-zh="点「播放」开始画图；「停止」沿路径减速后原地悬停，「落球」关场。">Play draws the shape. Stop slows down and holds the bead in place. Release bead turns the field off.</li>
          <li data-zh="第一次画图前建议先做 spin test：让小球在 8 mm 圆上加速旋转，甩出时点一下，程序反解 255 级下的横向陷阱强度。">Use spin calibration to measure the trap’s sideways strength at level 255. The bead speeds up on an 8 mm circle.</li>
        </ol>
      </section>
      <section>
        <h3 data-zh="解除所有限制">Bypass path planning</h3>
        <p data-zh="顶部「模式」开关开启后会自动起浮并直接进入实时输出，不生成路径、不需要规划和播放。陷阱中心就是当前 X/Y 坐标。">Turn on Bypass path planning to start the trap and move it live. The current X/Y is the trap center. No path needs to be planned or played.</p>
        <ul>
          <li data-zh="中心 X/Y：滑块变动会立刻下发到设备。">Center X/Y: Changes go straight to the device.</li>
          <li data-zh="左摇杆或 WASD：以设定的速度和加速度移动，松开后减速停止。">Left stick or WASD: Move at the selected speed and acceleration. Release to slow down and stop.</li>
          <li data-zh="速度：0.01–50 mm/s。加速度：0.1–500 mm/s²。可实时调整。">Speed: 0.01–50 mm/s. Acceleration: 0.1–500 mm/s². Both can change live.</li>
          <li data-zh="移动范围 ±35 mm，和中心 X/Y 滑块一致；关闭开关会停止实时输出并恢复标准规划。">Movement spans ±35 mm, like the X/Y sliders. Turn off the mode to stop live output and return to path planning.</li>
        </ul>
        <p data-zh="实时输出只使用设备已有的 LIVE 目标通路，不上传路径；标准模式的规划、路径上传和播放完全不受影响。">Live output sends only the target position, not a path. Standard planning, uploading, and playback stay the same.</p>
      </section>
      <section>
        <h3 data-zh="阵列图案（trap_mode 0–5）">Array patterns (trap_mode 0–5)</h3>
        <p data-zh="固件不再接受 mode 6 及以上，只合成六种图案：单焦点、轴向双焦、横向双焦、环形、涡旋、双环。半径决定图案尺寸（下限 0.5 mm），涡旋的相位跨度决定绕轴一圈缠绕多少（0 = 整圈）。切换图案会重新规划并把新的 CONFIG 直接下发到正在运行的程序。">Firmware supports six patterns: single focus, axial pair, side-by-side pair, ring, vortex, and double ring. Radius sets the size (minimum 0.5 mm); phase span sets the vortex twist (0 means one turn). Changing patterns replans and sends the new settings to the running device.</p>
      </section>
      <section>
        <h3 data-zh="全息变形">Hologram morph</h3>
        <p data-zh="把若干图形上传成 84 路相位关键帧（每帧 84 字节相位 + 84 字节线性幅度），设备端在相邻帧之间按自己的帧时钟插值，因此 USB 卡顿不会让声场跳变。可调形变时间、输出帧率、全局幅度（128 = 50% 占空比满幅度）、循环周期，以及「停在最后一帧」。点「场图预览」会在声场视图里显示设备当前正在给出的那一帧。">Upload shapes as keyframes with 84 phase bytes and 84 amplitude bytes each. The device blends between frames on its own clock. Set the morph time, frame rate, amplitude, and loop period. At 128, the amplitude is full at 50% duty cycle. Preview field shows the current output frame.</p>
      </section>
      <section>
        <h3 data-zh="触觉 ULM">Haptics (ULM)</h3>
        <p data-zh="焦点沿路径宏观移动的同时，以 1–1000 Hz 横向振荡，用于触觉演示。振幅填 0 时由波速与频率推导（A = v / 2πf）；轴向可选 X / Y / 环形，锯齿模式每秒产生一次从 +A 到 −A 的跳变。建议从低幅度开始试手感。">The focus can oscillate sideways at 1–1000 Hz while following the path. At zero amplitude, the device uses A = v / 2πf. Choose X, Y, or a ring. The sawtooth jumps from +A to −A once per second. Start at low amplitude.</p>
      </section>
      <section>
        <h3 data-zh="浏览器要求">Browser requirements</h3>
        <p data-zh="三维视图需要 WebGL 2。连接设备需要 Chrome 或 Edge 的 Web Serial，页面需通过 HTTPS 或 localhost 打开。串口自动识别 STM32 CDC（VID 0483 / PID 5740）。">The 3D view uses WebGL 2. A real device needs Chrome or Edge with Web Serial on HTTPS or localhost. The app detects the STM32 CDC serial port (VID 0483 / PID 5740).</p>
      </section>
      <section>
        <h3 data-zh="关于模型">About the model</h3>
        <p data-zh="本页是原 Python 桌面程序的浏览器重构：声场 / Gor'kov 势、陷阱模型、速度规划、抗共振滤波器、固件路径插值与协议编解码均按原实现逐行移植，并用 Python 生成的黄金数据做单元测试。规划结果只作提示，真实小球的安全由操作者判断。">The browser app uses the Python app’s sound field, trap model, speed planner, resonance filter, path interpolation, and protocol. The tests compare results with Python reference data.</p>
      </section>
    </div>
    <div class="help-foot">
      <span class="mono">UMH Display 2.2 · Web Serial + WebGL</span>
    </div>
  </dialog>

  <div class="boot" id="boot">
    <div class="boot-rings" aria-hidden="true"><i></i><i></i><i></i><b></b></div>
    <div class="boot-title">UMH DISPLAY</div>
    <div class="boot-sub" id="bootText" data-zh="正在启动声场引擎…">Starting the sound-field engine…</div>
    <div class="boot-bar"><i id="bootBar"></i></div>
  </div>

</body>
</html>
`;
}
