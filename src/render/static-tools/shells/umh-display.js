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

  <script data-cfasync="false" type="module" crossorigin="anonymous" src="${String(app_en ?? '') + 'assets/index-mcp-5bcfae46.js'}"></script>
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
        <span class="status-item" id="statusHint" data-zh="路径在后台计算">Path planning runs in the background</span>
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
        <p data-zh="84 路超声换能器朝桌面发出 40 kHz 的超声波。声波反射回来形成驻波，能把一颗 3 mm 的泡沫小球托在桌面上方约 2.3 mm 处。阵列每帧调整各路声波的相位，带着托住小球的区域沿路径移动。4 颗 WS2812 灯照亮小球，小球快速经过时，看起来就像留下一条彩色的线。">An array with 84 channels sends 40 kHz ultrasound toward the table. The reflected sound forms a standing wave that holds a 3 mm foam bead about 2.3 mm above the surface. At each frame the array adjusts the timing, or phase, of each channel to move the trap along the planned path. Four WS2812 LEDs light the bead, which moves fast enough to appear as a colored line.</p>
      </section>
      <section>
        <h3 data-zh="光绘流程">Draw a shape</h3>
        <ol>
          <li data-zh="要用真机时，点「连接设备」。只想规划和预览，可以留在「演示模式」。">Click Connect device to use a controller. Stay in Simulator if you only want to plan and preview a path.</li>
          <li data-zh="连接后，点「起浮 / 接管」打开陷阱，再把泡沫小球放进声场。">Once the controller is connected, click Start trap, then place the foam bead in the sound field.</li>
          <li data-zh="第一次用真机画图前，可以先做「Spin 标定」。小球会沿 8 mm 的圆越转越快。小球离开声场或掉下时，点「它甩出了！」，程序会用当时的运动估算 255 级下的横向陷阱强度。">Before drawing with the device for the first time, use Spin calibration. The bead speeds up around an 8 mm circle. When it leaves the field or drops, click Bead escaped. The app uses its motion at that point to estimate the trap’s sideways strength at level 255.</li>
          <li data-zh="选好图形、尺寸和颜色，点控制面板下方的「规划」。程序会安排沿途速度，滤掉容易引起共振的成分，提前调整陷阱位置，再用仿真检查结果。">Choose a shape, size, and color, then click Plan at the bottom of the control panel. The planner sets the speed, filters out motion that can cause resonance, adjusts the trap position in advance, and checks the result in a simulation.</li>
          <li data-zh="点「播放」开始画图。点「停止」时，小球沿路径减速，最后悬停在原地。点「落球」关闭声场。">Click Play to draw the shape. Stop slows the bead along the path and holds it in place. Release bead turns the field off.</li>
        </ol>
      </section>
      <section>
        <h3 data-zh="解除所有限制">Bypass path planning</h3>
        <p data-zh="在「模式」里打开「解除所有限制」，程序会自动打开陷阱。陷阱中心直接跟随当前 X/Y 坐标，可以跳过「规划」和「播放」。">Under Mode, turn on Bypass path planning. The app starts the trap and moves its center to the current X/Y position. You can skip Plan and Play.</p>
        <ul>
          <li data-zh="拖动「中心 X」或「中心 Y」滑块，坐标会立刻发给设备。">Move the Center X or Center Y slider to send new coordinates to the device immediately.</li>
          <li data-zh="也可以用手柄左摇杆或 WASD，陷阱会按设定的速度和加速度移动。松开后，陷阱会减速停下。">Use the left stick or WASD to move the trap at the selected speed and acceleration. Release the controls to slow down and stop.</li>
          <li data-zh="移动速度可在 0.01 至 50 mm/s 之间调整，加速度可在 0.1 至 500 mm/s² 之间调整。移动时也可以改。">You can change the move speed from 0.01 to 50 mm/s and the acceleration from 0.1 to 500 mm/s² while moving the trap.</li>
          <li data-zh="移动范围和中心坐标滑块一样，两个方向各是 ±35 mm。关闭开关会停止实时输出，回到标准规划。">The range is ±35 mm along each axis, the same as the center sliders. Turn the switch off to stop live output and return to path planning.</li>
        </ul>
        <p data-zh="实时模式通过设备已有的 LIVE 通路只发送目标坐标。回到标准模式后，仍可照常规划、上传和播放路径。">Live mode sends only the target coordinates through the device’s LIVE command. Return to standard mode to plan, upload, and play a path as usual.</p>
      </section>
      <section>
        <h3 data-zh="阵列图案（trap_mode 0 至 5）">Array patterns (trap_mode 0 to 5)</h3>
        <p data-zh="固件支持 0 至 5 共六种图案：单焦点、轴向双焦、横向双焦、环形、涡旋和双环。6 及以上的值不可用。半径控制图案尺寸，最小是 0.5 mm。涡旋的相位跨度控制相位绕轴怎样变化，填 0 表示转一整圈。切换图案后，程序会重算路径，并把新的 CONFIG 发给正在运行的设备。">The firmware supports six patterns, numbered 0 to 5: single focus, axial pair, side-by-side pair, ring, vortex, and double ring. Values of 6 and above are unavailable. The radius sets the size and must be at least 0.5 mm. For a vortex, the phase span controls how the phase changes around the axis. A value of 0 means one full turn. Changing the pattern recalculates the path and sends a new CONFIG to the running device.</p>
      </section>
      <section>
        <h3 data-zh="全息变形">Hologram morph</h3>
        <p data-zh="可以把几个图形作为关键帧上传。每帧有 84 字节相位和 84 字节线性幅度。设备按自己的帧时钟在相邻关键帧之间过渡，USB 传输的短时卡顿不会让声场跟着跳变。设置「形变时间」「全息帧率」「全息幅度」和「循环周期」，再决定是否「停在最后一帧」。全息幅度填 128 时，对应 50% 占空比下的满幅度。点「场图预览」可以在声场视图里看设备正在输出的那一帧。">Upload shapes as keyframes. Each frame has 84 phase bytes and 84 linear amplitude bytes. The device blends from one frame to the next on its own clock, so short USB delays don’t make the field jump. Set Morph time, Hologram frame rate, Hologram amplitude, and Loop period, and choose whether to Hold last frame. An amplitude of 128 gives full amplitude at a 50% duty cycle. Click Preview field to see the current output frame in the sound field view.</p>
      </section>
      <section>
        <h3 data-zh="触觉 ULM">Haptics (ULM)</h3>
        <p data-zh="做触觉演示时，焦点可以一边沿路径移动，一边以 1 至 1000 Hz 的频率横向振荡。「振幅」填 0 时，由波速 v 和频率 f 算出振幅 A（A = v / 2πf）。可以沿 X 或 Y 轴振荡，也可以走环形。「单向锯齿」会每秒从 +A 跳到 −A 一次。建议先用较小的振幅。">For a haptics demo, the focus can oscillate sideways at 1 to 1000 Hz while following the path. Set Amplitude to 0 to calculate the amplitude A from wave speed v and frequency f, using A = v / 2πf. Choose the X axis, the Y axis, or a ring. One-way sawtooth jumps from +A to −A once per second. Start with a low amplitude.</p>
      </section>
      <section>
        <h3 data-zh="浏览器要求">Browser requirements</h3>
        <p data-zh="三维视图需要支持 WebGL 2 的浏览器。要连接设备，请用 Chrome 或 Edge，并通过 HTTPS 或 localhost 打开页面，浏览器才能使用 Web Serial。程序会自动识别 STM32 CDC 串口（VID 0483 / PID 5740）。">Use a browser with WebGL 2 for the 3D view. To connect a device, open the page in Chrome or Edge over HTTPS or on localhost so the browser can use Web Serial. The app detects the STM32 CDC serial port (VID 0483 / PID 5740).</p>
      </section>
      <section>
        <h3 data-zh="关于模型">About the model</h3>
        <p data-zh="浏览器版沿用了 Python 桌面版的计算方法，包括用来估算小球受力的 Gor'kov 势、声场和陷阱模型、速度规划、抗共振滤波、固件路径插值，以及设备通信的编解码。单元测试会和 Python 生成的参考数据对照。规划视图显示的是模型的计算结果。接上设备后，请根据真实小球的状态决定是否继续播放。">The browser version uses the calculations from the Python desktop app. These include the sound field and trap model, the Gor'kov potential used to estimate force on the bead, speed planning, resonance filtering, firmware path interpolation, and protocol encoding and decoding. Unit tests compare the results with reference data from Python. The plan view shows model results. With a device connected, check how the real bead is moving before deciding whether to continue playback.</p>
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
