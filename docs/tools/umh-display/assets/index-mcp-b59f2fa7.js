(function(){const t=document.createElement("link").relList;if(t&&t.supports&&t.supports("modulepreload"))return;for(const s of document.querySelectorAll('link[rel="modulepreload"]'))n(s);new MutationObserver(s=>{for(const r of s)if(r.type==="childList")for(const o of r.addedNodes)o.tagName==="LINK"&&o.rel==="modulepreload"&&n(o)}).observe(document,{childList:!0,subtree:!0});function e(s){const r={};return s.integrity&&(r.integrity=s.integrity),s.referrerPolicy&&(r.referrerPolicy=s.referrerPolicy),s.crossOrigin==="use-credentials"?r.credentials="include":s.crossOrigin==="anonymous"?r.credentials="omit":r.credentials="same-origin",r}function n(s){if(s.ep)return;s.ep=!0;const r=e(s);fetch(s.href,r)}})();const vd={单焦点:"Single focus",轴向双焦:"Axial pair",横向双焦:"Side-by-side pair",环形:"Ring",涡旋:"Vortex",双环:"Double ring","演示设备 · UMH-84":"Simulator · UMH-84",串口不可读:"Can't read from the serial port",串口不可写:"Can't write to the serial port",设备已断开:"Device disconnected",串口未连接:"Serial port disconnected",连接已关闭:"Connection closed","此浏览器不支持 Web Serial，请使用 Chrome 或 Edge（HTTPS 页面）":"Use Chrome or Edge on HTTPS to connect a device.","此浏览器不支持 Web Serial，请使用 Chrome 或 Edge":"Use Chrome or Edge to connect a device.","设备已断开，已切换到演示模式":"Device disconnected. Switched to the simulator.","已断开设备，回到演示模式":"Device disconnected. Back in the simulator.",规划线程出错:"The planning worker failed","当前设备固件没有全息关键帧引擎（capability bit11）":"Device firmware does not have a hologram keyframe engine (bit 11)",全息模式至少需要一张关键帧:"Add at least one keyframe for hologram mode",圆:"Circle",方:"Square",三角:"Triangle",六边:"Hexagon",星:"Star",心:"Heart",玫瑰:"Rose",李萨如:"Lissajous",无穷:"Infinity",文字:"Text",图形:"Shape"," 颜色":" color",无规划数据:"No path yet",五角星:"Five-point star",心形:"Heart",玫瑰线:"Rose curve",规划:"Plan",播放:"Play",停止:"Stop","工作区就绪 · 规则来自原 Python 实现":"Workspace ready · Planner ported from Python","演示硬件已加载（未连接真实设备）":"Simulator ready (no hardware connected)","已连接 ":"Connected to ",悬停强度:"Hold power",绘制强度:"Drawing power","0 = 沿用悬停强度；255 是满功率。":"0 uses hold power. 255 is full power.",图案半径:"Pattern radius","环形 / 涡旋 / 双环的中心半径，双焦的间距；固件下限 0.5 mm。":"Radius for rings and vortices; spacing for two foci. Firmware minimum: 0.5 mm.",涡旋相位跨度:"Vortex phase span","0 = 一整圈；只在涡旋（mode 4）下有效。":"0 means one turn. Applies only to vortex mode (4).","起浮 / 接管":"Start trap",落球:"Release bead","Spin 标定":"Spin calibration",急停:"Emergency stop","立即关场（E-STOP）":"Turn off the field now (E-STOP)",声场与强度:"Sound field and power","先打开陷阱，再把泡沫小球放进声场。Spin 标定把横向强度写进配置。":"Open the trap before placing the foam bead. Spin calibration saves the measured sideways trap strength.","输入英文、数字或符号":"Enter Latin letters, numbers, or symbols",文字内容:"Text to draw",绘制:"Draw",图形尺寸:"Shape size",文字高度:"Text height","中心 X":"Center X","中心 Y":"Center Y",图形与摆放:"Shape and position","小图形画得更快；图形离阵列轴心越远，陷阱越弱。":"Smaller shapes draw faster. The trap is strongest near the center.",色轮:"Color wheel",渐变:"Gradient",单色:"Solid color",颜色流动:"Color flow",亮度:"Brightness",慢处调暗:"Dim slower sections","让拐角与笔画端点不过曝，整条线曝光一致。":"Keeps corners and ends from looking brighter than the rest.",实时上色:"Update colors live",颜色与光:"Color and light",解除所有限制:"Bypass path planning","开启后自动起浮，中心 X/Y、手柄左摇杆与 WASD 直接实时下发，不走规划和播放。":"Starts the trap and sends X/Y directly. Use the left stick or WASD without planning a path.",移动速度:"Move speed","手柄左摇杆 / WASD 的目标速度；可播放中实时改。":"Target speed for the left stick and WASD. You can change it live.",加速度:"Acceleration","速度向目标值逼近的加速度；越小越柔和。":"How quickly the trap reaches the target speed. Lower is gentler.","开启即自动打开声场：修改中心 X/Y 会立即下发；Xbox 左摇杆或 WASD 以设定的速度/加速度连续移动。不生成路径、不需要规划或播放。":"Starts the field and sends X/Y changes immediately. The left stick or WASD moves at the selected speed and acceleration. There is no path to plan or play.",模式:"Mode",刷新率:"Refresh rate","0 = 自动：在模型力用 60% 内取最快循环。":"0 chooses the fastest loop within 60% of modeled force.",横向陷阱强度:"Sideways trap strength","255 级时测得的横向加速度；Spin 标定会自动写入。":"Measured sideways acceleration at level 255. Spin calibration fills it in.","jerk 平滑窗口":"Jerk smoothing window",拐角圆角:"Corner rounding",线性:"Linear","规划器做时间最优速度、抗共振滤波与前馈；仿真只给提示，不限制播放。":"The planner sets speed, filters resonance, and adds feedforward. Simulation results don't limit playback.",运动与预览:"Motion and preview",整圈:"Full turn"," · 固件 trap_mode 0（无图案偏移）":" · Firmware trap_mode 0 (no offset)"," · 固件 trap_mode ":" · Firmware trap_mode "," · 半径 ":" · Radius "," mm · 跨度 ":" mm · Span ","声场参数下发失败：":"Couldn't send field settings: ",添加全息关键帧:"Add hologram keyframe",添加关键帧:"Add keyframe","两次上传之间最多 ":"Max per upload: "," 帧":" frames",清空:"Clear",形变时间:"Morph time","相邻关键帧之间在设备端插值的时长。":"Time the device takes to blend between two frames.",全息帧率:"Hologram frame rate",全息幅度:"Hologram amplitude","线性幅度：128 就是 50% 占空比的满幅度。":"Linear amplitude: 128 is full amplitude at 50% duty cycle.",循环周期:"Loop period","0 = 由帧数 × 形变时间推导。":"0 uses frame count × morph time.",停在最后一帧:"Hold last frame","关闭则回卷到第 0 帧继续循环。":"Off: loop back to frame 0.","幅度 γ 校正":"Amplitude γ correction","把线性幅度经 sin(π·l/256) 反查成占空比，低声压更细腻。":"Converts linear amplitude to duty cycle via sin(π·l/256) for finer control at low pressure.",上传并开始:"Upload and start",场图预览:"Preview field",停止形变:"Stop morph",全息变形:"Hologram morph","把多个图形上传成 84 路相位关键帧，由设备端按自己的帧时钟插值 —— USB 抖动不会让声场跳变。":"Upload shapes as 84-channel phase keyframes. The device blends frames on its own clock, so USB timing does not affect the output.","40 kHz 在 100 mm 处的焦斑约 20 mm：比这更小的图形会糊成一团。想看清晰的形变，先把「图形尺寸」调到 30 mm 以上。":"The 40 kHz focus is about 20 mm wide at 100 mm. Set the shape size to at least 30 mm for a clear morph.","还没有关键帧：先添加至少一帧。":"Add a keyframe to get started.","移除第 ":"Remove frame ","全息引擎待命（capability bit11 已就绪）。":"Hologram engine ready (bit 11).","当前固件没有全息引擎：请烧录 v7.5+ 固件。":"Hologram mode requires firmware v7.5 or newer."," · 第 ":" · Frame "," 帧 · α ":" · α "," fps · 服务 ":" fps · Service "," µs · 丢帧 ":" µs · Dropped ","全息配置下发失败：":"Couldn't send hologram settings: ",当前设备固件没有全息关键帧引擎:"This device does not support hologram keyframes",先添加至少一个关键帧:"Add at least one keyframe first","全息形变接管输出：":"Hologram output started: "," 帧 × ":" frames × ",全息形变已开始:"Hologram morph started",全息形变已停止:"Hologram morph stopped",先添加关键帧再预览:"Add a keyframe before previewing","ULM 触觉调制":"ULM haptic modulation","焦点在路径上宏观移动的同时以触觉频率横向振荡（固件 flag bit7）。":"The focus moves along the path and oscillates sideways at the same time (firmware bit 7).",调制频率:"Modulation frequency","皮肤最敏感的 100–300 Hz 区间。":"Skin is most sensitive at 100–300 Hz.",振幅:"Amplitude","0 = 由波速与频率推导（A = v / 2πf）。":"0 uses wave speed and frequency: A = v / 2πf.",波速:"Wave speed","0 = 固件默认 5000 mm/s；只在振幅为 0 时参与推导。":"0 uses the firmware default (5,000 mm/s). This matters only when amplitude is 0.","X 轴":"X axis","Y 轴":"Y axis",单向锯齿:"One-way sawtooth","锯齿每秒产生一次从 +A 到 −A 的跳变，用于单向扫掠触感。":"Once a second, the sawtooth jumps from +A to −A to create a one-way sweep.","触觉 ULM":"Haptics (ULM)",速度:"Speed",电平:"Level",输出:"Output",峰值速度:"Peak speed",峰值加速度:"Peak acceleration",力用:"Force used",前馈前导:"Feedforward lead",设备点:"Device points","实时目标 ":"Live target ","已解除限制：实时 XY 输出":"Path planning off. Live X/Y on.",已恢复速度规划与动力学校验:"Speed planning and dynamics check restored","规划模式：时间最优速度、抗共振滤波与仿真校验":"Planning mode: speed, resonance filtering, and simulation check","实时输出已启动：X ":"Live output started: X ","实时输出：左摇杆 / WASD 移动，中心 X/Y 直接下发":"Live output: left stick or WASD; X/Y sent directly",实时输出:"Live output",实时坐标:"Live position","实时输出 · X ":"Live output · X ","实时模式：无规划、无播放；中心坐标直接下发设备":"Live mode sends the center position without planning or playback","配置已导入，正在重载…":"Settings imported. Reloading…","导出 JSON":"Export JSON","导入 JSON":"Import JSON",恢复默认:"Reset to defaults","恢复默认配置并重载？当前参数与会话设置会丢失。":"Reset settings and reload? Current settings will be lost.",配置:"Settings","配置保存在浏览器 localStorage，可导出备份；也可以直接导入原 Python 程序的 ~/.umh_display.json。":"Settings stay in this browser. Export a backup or import ~/.umh_display.json from the Python app.","绘制中：停止后可重新规划":"Drawing. Stop to plan again.","声功率 ":"Power ","正在生成原始轨迹…":"Building raw path…","正在规划：速度 / 滤波 / 前馈…":"Planning speed, filtering, and feedforward…","原始轨迹 ":"Raw path ",": 一圈 ":": one loop "," 点":" points","规划 ":"Plan ","规划失败：":"Couldn't plan: ",原始轨迹:"Raw path","一圈 ":"One loop "," 点 · 平均 ":" points · Average ","原始轨迹：无前馈、无速度/加速度约束、无共振滤波、无仿真校验":"Raw path: no feedforward, speed or acceleration limits, resonance filtering, or simulation checks","原始轨迹 · 一圈 ":"Raw path · One loop "," · 速度倍率 ":" · Speed multiplier ","周期 ":"Period "," ms · 力用 ":" ms · Force used ","% · 形状误差 ":"% · Shape error "," mm · 前导 ":" mm · Lead ","文字 · ":"Text · ","正在计算桌面上方声场…":"Calculating the sound field above the table…","声场计算失败：":"Couldn't calculate the sound field: ","声场关闭，小球落下":"Field off. Bead released.","E-STOP 已发送：立即关场":"E-STOP sent: field off","E-STOP：声场立即关闭":"E-STOP: Field off","颜色已实时更新（路径几何不变）":"Colors updated. Path unchanged.",颜色已实时更新:"Colors updated","实时模式不需要播放：用中心 X/Y、左摇杆或 WASD 直接移动":"Live mode does not need playback. Use X/Y, the left stick, or WASD.","陷阱已打开：确保小球在声场里，再播放":"Trap on. Place the bead in the field before playing.","开始原始轨迹 ":"Starting raw path ","：一圈 ":": one loop ","开始绘制 ":"Drawing ","原始轨迹已停止，停在当前位置悬停":"Raw path stopped. Holding the bead in place.","沿路径减速，停在当前位置悬停":"Slowing along the path, then holding position",暂停绘制:"Pause drawing",暂停:"Pause","标定中…":"Calibrating…","先起浮小球，再做 Spin 标定":"Start the trap before spin calibration","Spin 标定：小球会在 8 mm 圆上越转越快约 15 秒。跳出场或掉下时点「它甩出了！」，程序会反解 255 级的横向陷阱强度。是否开始？":"Spin calibration: the bead speeds up on an 8 mm circle for about 15 seconds. Click ‘Bead escaped’ when it leaves the field so the app can estimate sideways trap strength at level 255. Start?","它甩出了！":"Bead escaped","Spin 标定开始：8 mm 圆，指数扫频":"Spin calibration started: 8 mm circle, exponential sweep","Spin 标定：":"Spin calibration: ","未观察到甩出（或一开始就掉下）：未保存，可调高横向强度后重试":"No escape was recorded, or the bead dropped at the start. No value saved.","Spin 标定无有效折点":"Spin calibration found no valid escape point","横向强度 ":"Sideways strength "," m/s² @255 已保存":" m/s² at level 255 saved"," m/s² 已保存，重新规划":" m/s² saved. Replanning."," · 扳机按下":" · Trigger pressed",实时:"Live",当前速度:"Current speed",目标速度:"Target speed",控制器:"Controller","左摇杆 / WASD · 直接下发":"Left stick / WASD · direct output",一圈用时:"Loop time",基础周期:"Base period",速度倍率:"Speed multiplier",平均速度:"Average speed",路径总长:"Path length",点亮长度:"Lit path length",路径采样:"Path samples","线性插值 · 循环":"Linear interpolation · loop",周期:"Period","TOPP 周期":"TOPP period",点亮平均速度:"Average speed on lit segments","峰值 jerk":"Peak jerk",模型力用:"Modeled force used",最大前导:"Max lead",离轴力保留:"Off-axis force retained",参考误差:"Reference error",仿真验证:"Simulation check","% 力":"% force","跟踪误差 max":"Max tracking error","跟踪误差 RMS":"RMS tracking error",形状误差:"Shape error","形状误差 (worst)":"Worst shape error",稳态偏移:"Steady offset",逃逸半径:"Escape radius",设备重构误差:"Device reconstruction error",每帧步长:"Step per frame",每帧相位步长:"Phase step per frame",陷阱模型:"Trap model",小球质量:"Bead mass",峰值力:"Peak force","力峰偏移 d_pk":"Peak force offset d_pk","离轴尺度 r0":"Off-axis scale r0",固有频率:"Natural frequency",悬停高度:"Hover height",设备与链路:"Device and connection",状态:"Status",陷阱位置:"Trap position",输出帧率:"Output frame rate",路径点:"Path points",循环:"Loop",服务耗时:"Service time",空间合成:"Spatial synthesis","FPGA 帧事务":"FPGA frame transactions","丢帧 / 错误":"Dropped frames / errors",链路:"Connection","演示（无硬件）":"Simulator (no hardware)","未连接/未起浮":"Disconnected / trap off",固件能力:"Firmware features",光绘扩展:"Light-painting extension",不支持:"Not supported","长路径 1024":"Long path (1,024 points)","255 点":"255 points",全息引擎:"Hologram engine",超声枪扳机:"Ultrasound device trigger","按下（正在发射）":"Pressed (emitting)",松开:"Released","语音 / USB 音频":"Voice / USB audio",录音中:"Recording","USB 音频":"USB audio",空闲:"Idle",当前帧:"Current frame",段内进度:"Progress within segment",提交帧率:"Submission rate",换算耗时:"Conversion time",提交事务:"Submitted transactions","已提交 / 跳过":"Submitted / skipped","硬件已断开或未连接：使用演示设备（":"No hardware connected. Using the simulator (",演示模式:"Simulator","工作区隐藏：光绘声场已关闭":"Workspace hidden. Field off.",读取配置与界面状态:"Loading settings",装配光绘工作区:"Setting up the light-painting workspace","预热声场模型（Gor′kov 势）":"Starting the sound-field model (Gor′kov potential)",规划初始图形:"Planning the first shape",就绪:"Ready","实时输出：左摇杆 / WASD 连续移动 · 中心 X/Y 直接下发":"Live output: left stick or WASD · X/Y sent directly","规划在 Web Worker 中运行 · 拖动三维视图可旋转":"Planning runs in the background · Drag to turn the 3D view","启动失败：":"Couldn't start: ","正在连接…":"Connecting…",已连接:"Connected",连接设备:"Connect device",断开设备:"Disconnect device","真实设备 · ":"Connected device · ","设备已连接 · Web Serial 2 Mbaud":"Device connected · Web Serial 2 Mbaud","演示模式：可规划、预览与学习，不起浮真实硬件":"Simulator: plan and preview without hardware","连接失败：":"Couldn't connect: ","声场正在运行。断开设备后阵列会保持最后一帧，可能需要先在设备上急停。确定断开？":"The field is running. After disconnecting, the array will hold the last frame. Disconnect now?"},Ji=typeof window<"u"&&/^zh(?:-|$)/i.test(document.documentElement.lang),M=i=>Ji?i:vd[i]??i;function Md(){if(Ji){for(const t of document.querySelectorAll("[data-zh]"))t.textContent=t.dataset.zh??"";for(const t of["aria-label","title","data-short","content"])for(const e of document.querySelectorAll(`[data-zh-${t}]`))e.setAttribute(t,e.getAttribute(`data-zh-${t}`)??"")}}const ql=9.81;function gl(i,t,e){return i<t?t:i>e?e:i}function xd(i){const t=Math.floor(i),e=i-t;return e>.5?t+1:e<.5||t%2===0?t:t+1}function _a(i,t,e){const n=new Float64Array(e);if(e===1)return n[0]=i,n;const s=(t-i)/(e-1);for(let r=0;r<e;r++)n[r]=i+s*r;return n}function yd(i,t,e){const n=t.length;if(n===0)return NaN;if(n===1||i<=t[0])return e[0];if(i>=t[n-1])return e[n-1];let s=0,r=n-1;for(;r-s>1;){const a=s+r>>1;t[a]<=i?s=a:r=a}const o=t[r]-t[s];return o<=0?e[s]:e[s]+(e[r]-e[s])*(i-t[s])/o}function jl(i,t){const e=i.length,n=new Float64Array(e);if(e<2)return n;n[0]=(i[1]-i[0])/(t[1]-t[0]),n[e-1]=(i[e-1]-i[e-2])/(t[e-1]-t[e-2]);for(let s=1;s<e-1;s++)n[s]=(i[s+1]-i[s-1])/(t[s+1]-t[s-1]);return n}function Sd(i,t){const e=Math.sqrt(i*i+t*t);return e>1e-12?[i/e,t/e]:[0,0]}function bd(i,t,e,n){if(i===0&&t===0||e===0&&n===0)return 0;const s=i*e+t*n;return Math.acos(gl(s,-1,1))}function on(i){return!Number.isFinite(i)||i<0?"—":i<1e3?`${i<10?i.toFixed(2):i.toFixed(0)} ms`:i<6e4?`${(i/1e3).toFixed(i<1e4?2:1)} s`:i<36e5?`${(i/6e4).toFixed(2)} min`:`${(i/36e5).toFixed(2)} h`}const Kh=3,_l="umh-display.config.v3",Zh="umh-display.ui.v1",wd=7,qr={focus:0,twinz:1,twiny:2,ring:3,vortex:4,duallring:5},va={focus:"单焦点",twinz:"轴向双焦",twiny:"横向双焦",ring:"环形",vortex:"涡旋",duallring:"双环"};function Ed(){return[255,40,0]}function Td(){return[0,90,255]}function jr(){return{port:"",configVersion:Kh,bead:{diameterMm:3,densityKgM3:25},trap:{field:"focus",level:88,tableDistanceMm:95,focusOffsetMm:0,patternRadiusMm:2,phaseSpan:0,mount:"down",lateralAccels:{focus:200,vortex:40,twinz:120,twiny:60,ring:40,duallring:45},dropLevels:{},extraDampingRatio:.02},planner:{outputRateHz:2e3,accelFraction:.6,maxSpeedMmS:5e3,drawLevel:255,jerkTimeMs:8,cornerRadiusMm:1.2,cornerMode:"round",sampleStepMm:.05,maxPoints:1024,interpolation:"catmull",rampMs:600,seekSpeedMmS:40,seekAccelMmS2:400,robustForceError:.2,maxTrackingErrorMm:1.2,minPeriodMs:5},display:{sizeMm:16,centerXMm:0,centerYMm:0,text:"HI",textHeightMm:8,refreshHz:0,colorScheme:"wheel",colorA:Ed(),colorB:Td(),hueSpinRevS:.25,brightness:1,gamma:2.2,evenLines:.8,hoverBrightness:.15},unlimited:{enabled:!1,loopMs:2e3,rate:1,speedMmS:2,accelMmS2:5},ulm:{enabled:!1,frequencyHz:120,amplitudeUm:0,waveSpeedMmS:0,axis:"ring",sawtooth:!1},holo:{shapes:["circle","square"],transitionMs:1200,outputRateHz:200,level:128,loopMs:0,holdLast:!1,gamma:!0}}}function Ad(i,t){const e=i*5e-4;return t*4/3*Math.PI*e**3}function xi(i){return qr[i.trap.field]??0}function Kr(i){return i.trap.lateralAccels[i.trap.field]??200}function Kl(i,t){i.trap.lateralAccels={...i.trap.lateralAccels,[i.trap.field]:t}}function Mo(i){return wd+i.trap.tableDistanceMm+i.trap.focusOffsetMm}function Rd(i){const t=i.trap.dropLevels[i.trap.field];return typeof t=="number"&&Number.isFinite(t)?t:null}function Mn(i){return typeof i=="object"&&i!==null&&!Array.isArray(i)}function Yt(i,t,e=-1/0,n=1/0){const s=typeof i=="number"?i:Number(i);return Number.isFinite(s)?Math.min(n,Math.max(e,s)):t}function Be(i,t,e,n){return Math.round(Yt(i,t,e,n))}function Vn(i,t){return typeof i=="string"?i:t}function vs(i,t){return typeof i=="boolean"?i:t}function Zl(i,t){return Array.isArray(i)&&i.length>=3?[Be(i[0],t[0],0,255),Be(i[1],t[1],0,255),Be(i[2],t[2],0,255)]:[...t]}function Jl(i){const t={};if(Mn(i))for(const[e,n]of Object.entries(i)){const s=Number(n);Number.isFinite(s)&&(t[e]=s)}return t}function Jh(i){const t=jr();if(!Mn(i))return t;t.port=Vn(i.port,t.port);const e=Mn(i.bead)?i.bead:{};t.bead.diameterMm=Yt(e.diameter_mm??e.diameterMm,t.bead.diameterMm,.5,20),t.bead.densityKgM3=Yt(e.density_kg_m3??e.densityKgM3,t.bead.densityKgM3,1,500);const n=Mn(i.trap)?i.trap:{},s=Vn(n.field,t.trap.field);t.trap.field=Object.prototype.hasOwnProperty.call(qr,s)?s:"focus",t.trap.level=Be(n.level,t.trap.level,1,255),t.trap.tableDistanceMm=Yt(n.table_distance_mm??n.tableDistanceMm,t.trap.tableDistanceMm,10,400),t.trap.focusOffsetMm=Yt(n.focus_offset_mm??n.focusOffsetMm,t.trap.focusOffsetMm,-95,95),t.trap.patternRadiusMm=Yt(n.pattern_radius_mm??n.patternRadiusMm,t.trap.patternRadiusMm,.5,20),t.trap.phaseSpan=Be(n.phase_span??n.phaseSpan,t.trap.phaseSpan,0,255),t.trap.mount=Vn(n.mount,t.trap.mount)==="side"?"side":"down",t.trap.lateralAccels={...t.trap.lateralAccels,...Jl(n.lateral_accels??n.lateralAccels)},t.trap.dropLevels={...t.trap.dropLevels,...Jl(n.drop_levels??n.dropLevels)},t.trap.extraDampingRatio=Yt(n.extra_damping_ratio??n.extraDampingRatio,t.trap.extraDampingRatio,0,.5);const r=Mn(i.planner)?i.planner:{};t.planner.outputRateHz=Be(r.output_rate_hz??r.outputRateHz,t.planner.outputRateHz,50,4e3),t.planner.accelFraction=Yt(r.accel_fraction??r.accelFraction,t.planner.accelFraction,.01,2),t.planner.maxSpeedMmS=Yt(r.max_speed_mm_s??r.maxSpeedMmS,t.planner.maxSpeedMmS,1,2e4),t.planner.drawLevel=Be(r.draw_level??r.drawLevel,t.planner.drawLevel,0,255),t.planner.jerkTimeMs=Yt(r.jerk_time_ms??r.jerkTimeMs,t.planner.jerkTimeMs,0,100),t.planner.cornerRadiusMm=Yt(r.corner_radius_mm??r.cornerRadiusMm,t.planner.cornerRadiusMm,0,20);const o=Vn(r.corner_mode??r.cornerMode,t.planner.cornerMode);t.planner.cornerMode=o==="stop"?"stop":"round",t.planner.sampleStepMm=Yt(r.sample_step_mm??r.sampleStepMm,t.planner.sampleStepMm,.01,1),t.planner.maxPoints=Be(r.max_points??r.maxPoints,t.planner.maxPoints,32,1024);const a=Vn(r.interpolation,t.planner.interpolation);t.planner.interpolation=a==="linear"?"linear":"catmull",t.planner.rampMs=Be(r.ramp_ms??r.rampMs,t.planner.rampMs,0,1e4),t.planner.seekSpeedMmS=Yt(r.seek_speed_mm_s??r.seekSpeedMmS,t.planner.seekSpeedMmS,1,500),t.planner.seekAccelMmS2=Yt(r.seek_accel_mm_s2??r.seekAccelMmS2,t.planner.seekAccelMmS2,10,1e4),t.planner.robustForceError=Yt(r.robust_force_error??r.robustForceError,t.planner.robustForceError,0,.9),t.planner.maxTrackingErrorMm=Yt(r.max_tracking_error_mm??r.maxTrackingErrorMm,t.planner.maxTrackingErrorMm,.1,20),t.planner.minPeriodMs=Yt(r.min_period_ms??r.minPeriodMs,t.planner.minPeriodMs,1,1e3);const c=Mn(i.display)?i.display:{};t.display.sizeMm=Yt(c.size_mm??c.sizeMm,t.display.sizeMm,2,80),t.display.centerXMm=Yt(c.center_x_mm??c.centerXMm,t.display.centerXMm,-40,40),t.display.centerYMm=Yt(c.center_y_mm??c.centerYMm,t.display.centerYMm,-40,40),t.display.text=Vn(c.text,t.display.text).slice(0,24),t.display.textHeightMm=Yt(c.text_height_mm??c.textHeightMm,t.display.textHeightMm,2,40),t.display.refreshHz=Yt(c.refresh_hz??c.refreshHz,t.display.refreshHz,0,200);const l=Vn(c.color_scheme??c.colorScheme,t.display.colorScheme);t.display.colorScheme=["wheel","gradient","solid"].includes(l)?l:"wheel",t.display.colorA=Zl(c.color_a??c.colorA,t.display.colorA),t.display.colorB=Zl(c.color_b??c.colorB,t.display.colorB),t.display.hueSpinRevS=Yt(c.hue_spin_rev_s??c.hueSpinRevS,t.display.hueSpinRevS,0,1.55),t.display.brightness=Yt(c.brightness,t.display.brightness,0,1),t.display.gamma=Yt(c.gamma,t.display.gamma,.5,4),t.display.evenLines=Yt(c.even_lines??c.evenLines,t.display.evenLines,0,1),t.display.hoverBrightness=Yt(c.hover_brightness??c.hoverBrightness,t.display.hoverBrightness,0,1);const u=Mn(i.unlimited)?i.unlimited:{};t.unlimited.enabled=vs(u.enabled,t.unlimited.enabled),t.unlimited.loopMs=Be(u.loop_ms??u.loopMs,t.unlimited.loopMs,1,6e4),t.unlimited.rate=Yt(u.rate,t.unlimited.rate,.001,1),t.unlimited.speedMmS=Yt(u.speed_mm_s??u.speedMmS,t.unlimited.speedMmS,.01,50),t.unlimited.accelMmS2=Yt(u.accel_mm_s2??u.accelMmS2,t.unlimited.accelMmS2,.01,500);const h=Mn(i.ulm)?i.ulm:{};t.ulm.enabled=vs(h.enabled,t.ulm.enabled),t.ulm.frequencyHz=Be(h.frequency_hz??h.frequencyHz,t.ulm.frequencyHz,1,1e3),t.ulm.amplitudeUm=Yt(h.amplitude_um??h.amplitudeUm,t.ulm.amplitudeUm,0,5e4),t.ulm.waveSpeedMmS=Yt(h.wave_speed_mm_s??h.waveSpeedMmS,t.ulm.waveSpeedMmS,0,1e4);const d=Vn(h.axis,t.ulm.axis);t.ulm.axis=["x","y","ring"].includes(d)?d:"ring",t.ulm.sawtooth=vs(h.sawtooth,t.ulm.sawtooth);const p=Mn(i.holo)?i.holo:{},_=Array.isArray(p.shapes)?p.shapes.filter(m=>typeof m=="string"):null;t.holo.shapes=_&&_.length>0?_.slice(0,10):t.holo.shapes,t.holo.transitionMs=Be(p.transition_ms??p.transitionMs,t.holo.transitionMs,50,1e4),t.holo.outputRateHz=Be(p.output_rate_hz??p.outputRateHz,t.holo.outputRateHz,10,1e3),t.holo.level=Be(p.level,t.holo.level,0,128),t.holo.loopMs=Be(p.loop_ms??p.loopMs,t.holo.loopMs,0,6e4),t.holo.holdLast=vs(p.hold_last??p.holdLast,t.holo.holdLast),t.holo.gamma=vs(p.gamma,t.holo.gamma);const g=Be(i.config_version??i.configVersion,1,1,999);if(g<2){const m={outputRateHz:[1500,2e3],maxPoints:[255,1024],minPeriodMs:[60,20]};for(const[f,[T,E]]of Object.entries(m))t.planner[f]===T&&(t.planner[f]=E)}if(g<3){const m=jr(),f=["accelFraction","maxSpeedMmS","jerkTimeMs","robustForceError","outputRateHz","cornerMode","minPeriodMs"];for(const E of f)t.planner[E]=m.planner[E];const T=Number((Mn(i.display)?i.display.period_ms:0)??0);t.display.refreshHz=T>0?1e3/T:0,t.bead.diameterMm===3.5&&(t.bead.diameterMm=3)}return t.configVersion=Kh,t}function Cd(){try{const i=localStorage.getItem(_l);return i?Jh(JSON.parse(i)):jr()}catch{return jr()}}function xo(i){try{localStorage.setItem(_l,JSON.stringify(i))}catch{}}function Pd(){try{localStorage.removeItem(_l)}catch{}}async function Ld(i){const t=await i.text();return Jh(JSON.parse(t))}function Ud(i){const t=new Blob([JSON.stringify(i,null,2)],{type:"application/json"}),e=document.createElement("a");e.href=URL.createObjectURL(t),e.download="umh-display-config.json",e.click(),setTimeout(()=>URL.revokeObjectURL(e.href),1e3)}const Zr=7,vl=4e4,ha=343,yn=[[-26,-35],[-43.3,-15],[8.6,-45],[-0,-30],[-26,-25],[-0,-10],[-26,-5],[-0,-40],[-17.4,-30],[-17.4,-20],[-17.3,-10],[-43.3,-5],[-8.7,-35],[-34.7,-30],[-34.7,-20],[-8.7,-25],[-8.7,-15],[-26,-15],[-34.7,-10],[-34.7,0],[-8.7,-5],[0,10],[-17.3,0],[0,30],[-8.7,25],[-8.7,5],[-34.7,10],[-26,25],[-8.7,45],[-17.3,40],[-26,5],[-43.3,15],[-26,35],[-8.7,35],[-8.7,15],[-34.7,20],[-17.3,30],[-17.3,20],[-26,15],[-17.3,10],[-43.3,5],[-34.6,30],[0,20],[43.3,15],[0,40],[17.4,40],[26,35],[8.7,45],[8.7,25],[17.3,30],[8.7,5],[34.7,-0],[34.7,10],[8.7,35],[17.3,20],[8.7,15],[17.3,10],[17.4,-0],[34.7,30],[26,25],[34.7,20],[26,15],[26,5],[8.6,-35],[26,-25],[-0,-20],[26,-15],[17.3,-20],[43.3,-15],[26,-5],[-8.7,-45],[26,-35],[43.3,5],[-17.4,-40],[17.3,-30],[17.3,-40],[34.7,-30],[34.7,-20],[17.4,-10],[43.3,-5],[8.6,-25],[8.6,-15],[34.7,-10],[8.7,-5]];function Ml(i){const t=yn.length,e=new Float64Array(t*3);if(i&&i.length>=t)for(let n=0;n<t;n++)e[n*3]=i[n][0]*1e-6,e[n*3+1]=i[n][1]*1e-6,e[n*3+2]=i[n][2]*1e-6;else for(let n=0;n<t;n++)e[n*3]=yn[n][0]*.001,e[n*3+1]=yn[n][1]*.001,e[n*3+2]=Zr*.001;return{xyz:e,count:t}}const Qh=85,tu=170,Dd=7,On=16,yo=2048,Id=1,Nd=2,Fd=3,Od=4,Bd=35,Ql=98,zd=99,kd=100,Hd=101,Gd=102,tc=103,Vd=104,Wd=160,Xd=161,$d=162,Yd=163,ec=165,zr=112,qd=113,jd=1,Kd=16,Zd={0:"OK",1:"BAD_HEADER",2:"BAD_LENGTH",3:"BAD_SEQUENCE",4:"NO_MEMORY",5:"UNSUPPORTED",6:"INVALID_STATE",7:"BUSY",8:"IO",9:"CRC"},eu=256,nu=512,iu=2048,su=4096,ru=8192,Jd=1,au=2,Qd=4,Ma=1024,nc=2048,ic=4096,So=0,ou=1,sc=2,xa=4,rc=8,tf=16,ef=128,lu=4,nf=5,sf=1,rf=2,af=3,of=128,lf=1,cf=2,cu=1,hf=2,hu={0:"OFF",1:"READY",2:"RUNNING",3:"STOPPING",4:"FAULT"},cs=255,bo=1024,uf=16,ns=1e3,df=50,ff=4e3,pf=6e4;function mf(i,t=new Uint8Array(0),e,n=0,s=jd){const r=t instanceof Uint8Array?t:Uint8Array.from(t);if(r.length>yo)throw new Error(`payload ${r.length} > ${yo}`);const o=new Uint8Array(On+r.length),a=new DataView(o.buffer);return o[0]=Qh,o[1]=tu,o[2]=Dd,o[3]=i&255,o[4]=s&255,o[5]=On,a.setUint16(6,r.length,!0),a.setUint32(8,e>>>0,!0),a.setUint32(12,n>>>0,!0),o.set(r,On),o}class gf{buffer=new Uint8Array(0);feed(t){if(t.length===0)return;const e=new Uint8Array(this.buffer.length+t.length);e.set(this.buffer,0),e.set(t,this.buffer.length),this.buffer=e}next(){for(;this.buffer.length>=On;){if(this.buffer[0]!==Qh||this.buffer[1]!==tu||this.buffer[5]!==On){this.buffer=this.buffer.subarray(1);continue}const t=new DataView(this.buffer.buffer,this.buffer.byteOffset,this.buffer.byteLength),e=t.getUint16(6,!0);if(e>yo){this.buffer=this.buffer.subarray(1);continue}if(this.buffer.length<On+e)return null;const n={messageType:this.buffer[3],flags:this.buffer[4],transactionId:t.getUint32(8,!0),streamSequence:t.getUint32(12,!0),payload:this.buffer.slice(On,On+e)};return this.buffer=this.buffer.subarray(On+e),n}return null}reset(){this.buffer=new Uint8Array(0)}}function he(i,t,e){return Math.max(t,Math.min(e,xd(i)))}class Jr{constructor(t,e,n,s=255,r=0){this.xUm=t,this.yUm=e,this.zUm=n,this.level=s,this.palette=r}xUm;yUm;zUm;level;palette;pack(){const t=new Uint8Array(8),e=new DataView(t.buffer);return e.setInt16(0,he(this.xUm/10,-32767,32767),!0),e.setInt16(2,he(this.yUm/10,-32767,32767),!0),e.setInt16(4,he(this.zUm/10,-32767,32767),!0),t[6]=he(this.level,0,255),t[7]=he(this.palette,0,255),t}}function _f(i,t=!1){if(i.length>cs)throw new Error(`${i.length} points > ${cs}`);const e=new Uint8Array(8+i.length*8),n=new DataView(e.buffer);return e[0]=1,e[1]=t?cu:0,n.setUint16(2,i.length,!0),i.forEach((s,r)=>e.set(s.pack(),8+r*8)),e}function vf(i,t=!1){const e=i.length;if(e>bo)throw new Error(`${e} points > ${bo}`);const n=hf|(t?cu:0),s=[];for(let r=0;r<Math.max(e,1);r+=cs){const o=i.slice(r,r+cs),a=new Uint8Array(8+o.length*8),c=new DataView(a.buffer);a[0]=1,a[1]=n,c.setUint16(2,o.length,!0),c.setUint16(4,r,!0),c.setUint16(6,e,!0),o.forEach((l,u)=>a.set(l.pack(),8+u*8)),s.push(a)}return s}function Mf(i){return i.pack()}function xf(i,t){const e=new Uint8Array(4),n=new DataView(e.buffer);return n.setUint16(0,he(i*ns,0,ns),!0),n.setUint16(2,he(t,0,65535),!0),e}class kr{mode;flags;outputRateHz;loopMs;maxSpeedMmS;maxAccelMmS2;zOffsetUm;level;trapMode;trapRadiusUm;trapPhaseSpan;palette;paletteSpinX10;pathSpinMradS;ulmFrequencyHz;ulmAmplitudeUm;ulmWaveSpeedMmS;ulmAxis;displayFlags;rateInitial;rateTarget;rateRampMs;constructor(t={}){this.mode=t.mode??ou,this.flags=t.flags??0,this.outputRateHz=t.outputRateHz??1e3,this.loopMs=t.loopMs??1e3,this.maxSpeedMmS=t.maxSpeedMmS??60,this.maxAccelMmS2=t.maxAccelMmS2??600,this.zOffsetUm=t.zOffsetUm??0,this.level=t.level??111,this.trapMode=t.trapMode??lu,this.trapRadiusUm=t.trapRadiusUm??0,this.trapPhaseSpan=t.trapPhaseSpan??0,this.palette=t.palette??[[255,255,255]],this.paletteSpinX10=t.paletteSpinX10??0,this.pathSpinMradS=t.pathSpinMradS??0,this.ulmFrequencyHz=t.ulmFrequencyHz??0,this.ulmAmplitudeUm=t.ulmAmplitudeUm??0,this.ulmWaveSpeedMmS=t.ulmWaveSpeedMmS??0,this.ulmAxis=t.ulmAxis??0,this.displayFlags=t.displayFlags??lf|cf,this.rateInitial=t.rateInitial??1,this.rateTarget=t.rateTarget??1,this.rateRampMs=t.rateRampMs??0}pack(){if(this.outputRateHz<df||this.outputRateHz>ff)throw new Error(`output rate ${this.outputRateHz} Hz out of range`);if(this.loopMs<1||this.loopMs>pf)throw new Error(`loop_ms ${this.loopMs} out of range`);if(this.trapMode<0||this.trapMode>nf)throw new Error(`trap mode ${this.trapMode} is not one of the firmware patterns`);if(this.palette.length<1||this.palette.length>uf)throw new Error("palette needs 1..16 colours");if(this.ulmFrequencyHz<0||this.ulmFrequencyHz>1e3)throw new Error(`ulm frequency ${this.ulmFrequencyHz} Hz out of range`);if(this.ulmWaveSpeedMmS<0||this.ulmWaveSpeedMmS>1e4)throw new Error("ulm wave speed out of range");if((this.ulmAxis&124)!==0)throw new Error("ulm axis bit2..6 must be zero");const t=new Uint8Array(84),e=new DataView(t.buffer);return t[0]=this.mode,t[1]=this.flags&255,e.setUint16(2,this.outputRateHz,!0),e.setUint16(4,this.loopMs,!0),e.setUint16(6,he(this.maxSpeedMmS,0,1e4),!0),e.setUint16(8,he(this.maxAccelMmS2,0,65535),!0),e.setInt16(10,he(this.zOffsetUm/10,-32767,32767),!0),t[12]=he(this.level,0,255),t[13]=this.trapMode,e.setUint16(14,he(this.trapRadiusUm/10,0,5e4),!0),t[16]=this.trapPhaseSpan&255,t[17]=this.palette.length,this.palette.forEach(([n,s,r],o)=>{t[18+3*o]=he(n,0,255),t[19+3*o]=he(s,0,255),t[20+3*o]=he(r,0,255)}),t[66]=he(this.paletteSpinX10,0,250),e.setInt16(67,he(this.pathSpinMradS,-32767,32767),!0),e.setUint16(69,he(this.ulmFrequencyHz,0,1e3),!0),e.setUint16(71,he(this.ulmAmplitudeUm/10,0,32767),!0),e.setUint16(73,he(this.ulmWaveSpeedMmS,0,1e4),!0),t[75]=this.ulmAxis&255,t[76]=this.displayFlags&255,e.setUint16(78,he(this.rateInitial*ns,0,ns),!0),e.setUint16(80,he(this.rateTarget*ns,0,ns),!0),e.setUint16(82,he(this.rateRampMs,0,65535),!0),t}}function yf(i){if(i.length!==52)throw new Error(`motion status length ${i.length}`);const t=new DataView(i.buffer,i.byteOffset,i.byteLength),e=i[0];return{state:e,flags:i[1],outputRateHz:t.getUint16(2,!0),pathPoints:t.getUint16(4,!0),loopMs:t.getUint16(6,!0),xUm:t.getInt32(8,!0),yUm:t.getInt32(12,!0),zUm:t.getInt32(16,!0),level:i[20],trapMode:i[21],phase:t.getUint16(22,!0)/65536,serviceMaxUs:t.getUint16(24,!0),serviceAvgUs:t.getUint16(26,!0),renderMaxUs:t.getUint16(28,!0),renderAvgUs:t.getUint16(30,!0),submitMaxUs:t.getUint16(32,!0),submitAvgUs:t.getUint16(34,!0),frames:t.getUint32(36,!0),missedDeadlines:t.getUint32(40,!0),frameErrors:t.getUint32(44,!0),fps:t.getUint32(48,!0)/100,stateName:hu[e]??String(e),running:e===2||e===3}}function ac(i,t,e){const n=i.subarray(t,e),s=n.indexOf(0),r=s>=0?n.subarray(0,s):n;return new TextDecoder("ascii").decode(r)}function Sf(i){if(i.length!==1118)throw new Error(`profile length ${i.length}`);const t=new DataView(i.buffer,i.byteOffset,i.byteLength),e=t.getUint16(64,!0),n=t.getUint32(80,!0),s=t.getUint32(84,!0),r=t.getUint32(106,!0),o=[];for(let a=0;a<e;a++){const c=110+12*a;o.push([t.getInt32(c,!0),t.getInt32(c+4,!0),t.getInt32(c+8,!0)])}return{model:ac(i,0,16),firmware:ac(i,16,32),channelCount:e,carrierHz:n,soundSpeedUmS:s,capabilityFlags:r,coordinatesUm:o,hasDisplay:(r&su)!==0,hasMotion:(r&nu)!==0,hasHologram:(r&iu)!==0,hasFocusAm:(r&eu)!==0,maxPathPoints:r&ru?bo:cs}}function bf(i){if(i.length!==8)throw new Error(`status length ${i.length}`);return new DataView(i.buffer,i.byteOffset,i.byteLength).getUint32(0,!0)}const tn=84,Vs=10,Qr=11,uu=10,du=1e3,oc=6e4,ya=128,lc=2*tn,wf=1,Ef=2,fu=4;function Tf(i){if(i.phase.length!==tn||i.level.length!==tn)throw new Error(`hologram keyframe needs ${tn} channels`)}function Af(i,t){if(t.length===0||t.length>Qr)throw new Error(`hologram upload carries 1..${Qr} keyframes`);if(i<0||i+t.length>Vs)throw new Error(`keyframes ${i}..${i+t.length} exceed ${Vs}`);const e=new Uint8Array(12+t.length*lc),n=new DataView(e.buffer);return e[0]=1,e[1]=0,n.setUint16(2,i,!0),n.setUint16(4,t.length,!0),t.forEach((s,r)=>{Tf(s);const o=12+r*lc;e.set(s.phase,o),e.set(s.level,o+tn)}),e}class pu{version=1;flags;outputRateHz;loopMs;transitionMs;level;keyframes;constructor(t={}){this.flags=t.flags??fu,this.outputRateHz=t.outputRateHz??200,this.loopMs=t.loopMs??0,this.transitionMs=t.transitionMs??3e3,this.level=t.level??ya,this.keyframes=t.keyframes??1}pack(){if(this.outputRateHz<uu||this.outputRateHz>du)throw new Error(`hologram rate ${this.outputRateHz} Hz out of range`);if(this.transitionMs<0||this.transitionMs>oc)throw new Error(`hologram transition ${this.transitionMs} ms out of range`);if(this.level<0||this.level>ya)throw new Error("hologram level must be 0..128");const t=Math.max(1,Math.min(Vs,Math.round(this.keyframes))),e=new Uint8Array(12),n=new DataView(e.buffer);return e[0]=this.version,e[1]=this.flags&15,n.setUint16(2,Math.round(this.outputRateHz),!0),n.setUint16(4,he(this.loopMs,0,65535),!0),n.setUint16(6,he(this.transitionMs,0,oc),!0),e[8]=he(this.level,0,ya),e[9]=t,e}}function Rf(i){if(i.length!==42)throw new Error(`hologram status length ${i.length}`);const t=new DataView(i.buffer,i.byteOffset,i.byteLength),e=i[0];return{state:e,flags:i[1],outputRateHz:t.getUint16(2,!0),keyframeCount:t.getUint16(4,!0),currentKeyframe:t.getUint16(6,!0),alpha:t.getUint16(8,!0)/1e3,serviceMaxUs:t.getUint16(10,!0),serviceAvgUs:t.getUint16(12,!0),renderMaxUs:t.getUint16(14,!0),renderAvgUs:t.getUint16(16,!0),submitMaxUs:t.getUint16(18,!0),submitAvgUs:t.getUint16(20,!0),frames:t.getUint32(22,!0),skipped:t.getUint32(26,!0),missedDeadlines:t.getUint32(30,!0),frameErrors:t.getUint32(34,!0),fps:t.getUint32(38,!0)/100,stateName:hu[e]??String(e),running:e===2||e===3}}function Cf(){const i=eu|nu|iu|su|ru;return{model:"UMH-84 demo",firmware:"7.5.1-demo",channelCount:yn.length,carrierHz:4e4,soundSpeedUmS:343e6,capabilityFlags:i,coordinatesUm:yn.map(([t,e])=>[Math.round(t*1e3),Math.round(e*1e3),Zr*1e3]),hasDisplay:!0,hasMotion:!0,hasHologram:!0,hasFocusAm:!0,maxPathPoints:1024}}function Pf(i){const t=Math.max(0,Math.min(1,i));return t*t*(3-2*t)}class cc{profile=Cf();label="演示设备 · UMH-84";hasHologram=!0;points=[];config=new kr({trapMode:lu});targetX=0;targetY=0;level=88;running=!1;hover=!1;pathMode=!1;startedAt=0;phase=0;loopMs=1e3;rateTarget=1;rateInitial=1;rampMs=0;holo=[];holoConfig=new pu({keyframes:1,transitionMs:3e3});holoRunning=!1;holoStopping=!1;holoStartedAt=0;holoFrames=0;holoSkipped=0;holoState="off";async systemFlags(){let t=Jd|Qd;return(this.hover||this.running||this.holoRunning||this.holoStopping)&&(t|=au),t}async motionStatus(){const t=performance.now();let e=this.targetX,n=this.targetY;if(this.pathMode&&this.running&&this.points.length>0){const r=(t-this.startedAt)/1e3,o=this.rampMs/1e3;let a;o>0&&r<o?a=this.rateInitial+(this.rateTarget-this.rateInitial)*Pf(r/o):a=this.rateTarget;const c=Math.max(.005,this.loopMs/1e3);this.phase=(this.phase+a*.001/c)%1;const l=this.points.length,u=this.phase*l,h=Math.floor(u)%l,d=(h+1)%l,p=u-Math.floor(u);e=(this.points[h].xUm*(1-p)+this.points[d].xUm*p)/1e3,n=(this.points[h].yUm*(1-p)+this.points[d].yUm*p)/1e3}return{state:this.running?2:this.hover?1:0,flags:this.pathMode?14:6,outputRateHz:this.config.outputRateHz,pathPoints:this.points.length,loopMs:this.loopMs,xUm:Math.round(e*1e3),yUm:Math.round(n*1e3),zUm:102e3,level:this.level,trapMode:this.config.trapMode,phase:this.phase,serviceMaxUs:42,serviceAvgUs:21,renderMaxUs:61,renderAvgUs:33,submitMaxUs:9,submitAvgUs:4,frames:Math.floor(t/5),missedDeadlines:0,frameErrors:0,fps:this.config.outputRateHz,stateName:this.running?"RUNNING":this.hover?"READY":"OFF",running:this.running}}async upload(t,e=!1){if(t.length>this.profile.maxPathPoints)throw new Error("演示设备路径点数超限");this.points=t.map(n=>new Jr(n.xUm,n.yUm,n.zUm,n.level,n.palette)),this.points.length>0&&(this.targetX=this.points[0].xUm/1e3,this.targetY=this.points[0].yUm/1e3)}async configure(t){this.config=t,this.level=t.level,this.loopMs=t.loopMs,this.rateInitial=t.rateInitial,this.rateTarget=t.rateTarget,this.rampMs=t.rateRampMs,this.pathMode=t.mode===So,this.running=this.pathMode,this.hover=!0,this.startedAt=performance.now(),this.pathMode&&(this.phase=0)}async target(t){this.targetX=t.xUm/1e3,this.targetY=t.yUm/1e3,this.level=t.level}async rate(t,e){this.rateTarget=t,this.rampMs=e,this.startedAt=performance.now()}async start(){this.running=!0,this.hover=!0,this.startedAt=performance.now(),this.phase=0}async stop(){this.running=!1,this.hover=!1,this.phase=0}async clear(){this.running=!1,this.hover=!1,this.phase=0,this.holoRunning=!1,this.holoStopping=!1,this.holoState!=="off"&&(this.holoState="ready")}async close(){this.running=!1,this.hover=!1,this.holoRunning=!1}async holoUpload(t,e=0){t.forEach((n,s)=>{const r=e+s;if(r>=10)throw new Error("演示设备全息帧槽只有 10 个");this.holo[r]={phase:Uint8Array.from(n.phase),level:Uint8Array.from(n.level)}}),this.holoState==="off"&&(this.holoState="ready")}async holoConfigure(t){this.holoConfig=t,this.holoState==="off"&&(this.holoState="ready")}async holoStart(){if(this.holo.length===0)throw new Error("演示设备还没有全息关键帧");this.holoRunning=!0,this.holoStopping=!1,this.holoState="running",this.holoStartedAt=performance.now(),this.holoFrames=0,this.holoSkipped=0,this.running=!1,this.hover=!1}async holoStop(){this.holoRunning&&(this.holoRunning=!1,this.holoStopping=!0,this.holoState="stopping",setTimeout(()=>{this.holoStopping=!1,this.holoState="ready"},40))}async holoStatus(){const t=Math.max(1,Math.min(10,this.holoConfig.keyframes||this.holo.length||1)),e=Math.max(1,this.holoConfig.transitionMs),n=this.holoConfig.loopMs|0,s=t,r=n>0?n*1e3:s*e*1e3;let o=0,a=0,c=this.holoFrames;if(this.holoState==="running"){const u=(performance.now()-this.holoStartedAt)*1e3,h=n>0?r:s*e*1e3,d=u%Math.max(1,h),p=Math.max(1,e*1e3);o=Math.min(t-1,Math.floor(d/p)),a=Math.min(1,(d-o*p)/p),c=Math.floor(u/(1e6/Math.max(1,this.holoConfig.outputRateHz)));const _=t>1?0:Math.floor(c/2);this.holoSkipped=_}const l=this.holoState==="off"?0:this.holoState==="ready"?1:this.holoState==="running"?2:3;return{state:l,flags:this.holoConfig.flags|(this.holoState==="running"?wf:0)|(t===1?8:0),outputRateHz:this.holoConfig.outputRateHz,keyframeCount:t,currentKeyframe:o,alpha:a,serviceMaxUs:48,serviceAvgUs:24,renderMaxUs:6,renderAvgUs:3,submitMaxUs:11,submitAvgUs:5,frames:c,skipped:this.holoSkipped,missedDeadlines:0,frameErrors:0,fps:this.holoState==="running"?this.holoConfig.outputRateHz:0,stateName:l===0?"OFF":l===1?"READY":l===2?"RUNNING":"STOPPING",running:this.holoState==="running"||this.holoStopping}}}class Lf extends Error{constructor(t,e){super(`device rejected 0x${t.toString(16)}: ${Zd[e]??String(e)}`),this.messageType=t,this.status=e,this.name="DeviceError"}messageType;status}class xl{constructor(t,e){this.port=t,this.info=t.getInfo(),this.portName=e}port;portName;info;parser=new gf;pending=null;queue=Promise.resolve();reader=null;writer=null;transaction=0;closed=!1;timeoutS=1.5;onDisconnect=null;static async open(t){await t.open({baudRate:2e6,bufferSize:65536});const e=t.getInfo(),n=`Web Serial ${e.usbVendorId?.toString(16).padStart(4,"0")??"????"}:${e.usbProductId?.toString(16).padStart(4,"0")??"????"}`,s=new xl(t,n);return s.start(),t.addEventListener("disconnect",s.handleDisconnect),s}start(){if(!this.port.readable)throw new Error("串口不可读");if(this.reader=this.port.readable.getReader(),this.writer=this.port.writable?.getWriter()??null,!this.writer)throw new Error("串口不可写");this.pump()}async pump(){try{for(;!this.closed&&this.reader;){const{value:t,done:e}=await this.reader.read();if(e)break;if(!(!t||t.length===0))for(this.parser.feed(t);;){const n=this.parser.next();if(!n)break;this.dispatch(n)}}}catch(t){this.closed||this.failAll(t instanceof Error?t:new Error(String(t)))}finally{this.closed||this.handleDisconnect()}}dispatch(t){const e=this.pending;if(!(!e||t.transactionId!==e.tid)){if(this.pending=null,window.clearTimeout(e.timer),t.messageType===qd||(t.flags&Kd)!==0){e.reject(new Lf(e.messageType,t.payload[0]??-1));return}if(t.messageType!==e.expect){e.reject(new Error(`0x${e.messageType.toString(16)}: expected 0x${e.expect.toString(16)}, got 0x${t.messageType.toString(16)}`));return}e.resolve(t.payload)}}failAll(t){this.pending&&(window.clearTimeout(this.pending.timer),this.pending.reject(t),this.pending=null)}handleDisconnect=()=>{this.closed||(this.closed=!0,this.failAll(new Error("设备已断开")),this.onDisconnect?.())};request(t,e=new Uint8Array(0),n=zr,s){const r=async()=>{if(this.closed||!this.writer)throw new Error("串口未连接");this.transaction=this.transaction+1>>>0;const a=this.transaction,c=(s??this.timeoutS)*1e3,l=new Promise((h,d)=>{const p=window.setTimeout(()=>{this.pending?.tid===a&&(this.pending=null),d(new Error(`no reply to 0x${t.toString(16)} on ${this.portName}`))},c);this.pending={tid:a,expect:n,messageType:t,resolve:h,reject:d,timer:p}}),u=mf(t,e,a);return await this.writer.write(u),l},o=this.queue.then(r,r);return this.queue=o.then(()=>{},()=>{}),o}async close(){if(!this.closed){this.closed=!0,this.failAll(new Error("连接已关闭"));try{this.port.removeEventListener("disconnect",this.handleDisconnect),await this.reader?.cancel(),this.reader?.releaseLock(),this.writer?.releaseLock(),await this.port.close()}catch{}}}}class yl{constructor(t,e){this.link=t,this.profile=e,this.label=t.portName}link;profile;label;static async open(t){const e=await xl.open(t);try{const n=Sf(await e.request(Id,new Uint8Array(0),Nd));return new yl(e,n)}catch(n){throw await e.close(),n}}get portName(){return this.link.portName}set onDisconnect(t){this.link.onDisconnect=t}async close(){await this.link.close()}async systemFlags(){return bf(await this.link.request(Fd,new Uint8Array(0),Od))}async motionStatus(){return yf(await this.link.request(tc,new Uint8Array(0),tc))}async upload(t,e=!1){if(t.length>this.profile.maxPathPoints)throw new Error(`${t.length} path points, firmware ${this.profile.firmware} holds ${this.profile.maxPathPoints}`);if(t.length<=cs){await this.link.request(Ql,_f(t,e));return}for(const n of vf(t,e))await this.link.request(Ql,n)}async configure(t){await this.link.request(zd,t.pack())}async target(t){await this.link.request(Hd,Mf(t))}async rate(t,e){await this.link.request(Vd,xf(t,e))}async start(){await this.link.request(kd)}async stop(){await this.link.request(Gd,new Uint8Array(0),zr,2)}async clear(){await this.link.request(Bd,new Uint8Array(0),zr,2)}get hasHologram(){return this.profile.hasHologram}requireHologram(){if(!this.profile.hasHologram)throw new Error(`固件 ${this.profile.firmware} 没有全息关键帧引擎（capability bit11），请先烧录新固件`)}async holoUpload(t,e=0){this.requireHologram();for(let n=0;n<t.length;n+=Qr){const s=t.slice(n,n+Qr);await this.link.request(Wd,Af(e+n,s))}}async holoConfigure(t){this.requireHologram(),await this.link.request(Xd,t.pack())}async holoStart(){this.requireHologram(),await this.link.request($d)}async holoStop(){this.requireHologram(),await this.link.request(Yd,new Uint8Array(0),zr,2)}async holoStatus(){return this.requireHologram(),Rf(await this.link.request(ec,new Uint8Array(0),ec))}}const hc=1155,uc=22336;function dc(){return typeof navigator<"u"&&!!navigator.serial}async function Uf(){const i=navigator.serial;if(!i)throw new Error("此浏览器不支持 Web Serial，请使用 Chrome 或 Edge（HTTPS 页面）");const e=(await i.getPorts()).find(n=>{const s=n.getInfo();return s.usbVendorId===hc&&s.usbProductId===uc});return e||i.requestPort({filters:[{usbVendorId:hc,usbProductId:uc}]})}class Df{demo=new cc;device=this.demo;mode="demo";busy=!1;error="";version=0;listeners=new Set;get current(){return this.device}get isDemo(){return this.mode==="demo"}get state(){return{mode:this.mode,busy:this.busy,device:this.device,label:this.device.label,version:this.version,error:this.error}}get serialAvailable(){return dc()}subscribe(t){return this.listeners.add(t),()=>this.listeners.delete(t)}emit(){const t=this.state;for(const e of this.listeners)e(t)}async connect(){if(!(this.mode==="serial"||this.busy)){if(!dc())throw new Error(M("此浏览器不支持 Web Serial，请使用 Chrome 或 Edge"));this.busy=!0,this.error="",this.emit();try{const t=await Uf(),e=await yl.open(t);e.onDisconnect=()=>{this.device===e&&this.fallback(M("设备已断开，已切换到演示模式"))},await this.demo.close(),this.device=e,this.mode="serial",this.version++,this.busy=!1,this.emit()}catch(t){throw this.busy=!1,this.error=t instanceof Error?t.message:String(t),this.emit(),t}}}async disconnect(t=M("已断开设备，回到演示模式")){if(this.mode!=="serial")return;await this.device.close(),this.fallback(t)}fallback(t){this.demo=new cc,this.device=this.demo,this.mode="demo",this.error=t,this.version++,this.busy=!1,this.emit()}clearError(){this.error="",this.emit()}async dispose(){await this.device.close()}}function If(i){return{...i,points:i.points.map(t=>new Jr(t.xUm,t.yUm,t.zUm,t.level,t.palette))}}class Nf{worker;pending=new Map;nextId=1;ready=null;constructor(){this.worker=new Worker(new URL(""+new URL("planWorker-pXpNNMRu.js",import.meta.url).href,import.meta.url),{type:"module"}),this.worker.addEventListener("message",this.onMessage),this.worker.addEventListener("error",t=>{for(const e of this.pending.values())e.reject(new Error(t.message||M("规划线程出错")));this.pending.clear()})}onMessage=t=>{const e=t.data,n=Number(e.id??-1),s=this.pending.get(n);if(s){if(this.pending.delete(n),e.type==="ready"){s.resolve(e.ms);return}if(e.type==="error"){s.reject(new Error(String(e.message??"worker error")));return}e.type==="plan-result"?s.resolve(If(e.plan)):s.resolve(e.map??e.ms)}};request(t){const e=this.nextId++;return new Promise((n,s)=>{this.pending.set(e,{resolve:n,reject:s}),this.worker.postMessage({...t,id:e})})}warm(){return this.ready||(this.ready=this.request({type:"warmup"}).then(()=>{})),this.ready}async plan(t,e,n,s){return this.request({type:"plan",cfg:t,name:e,maxPoints:n,periodS:s})}async displayField(t){return this.request({type:"display-field",...t})}dispose(){this.worker.terminate();for(const t of this.pending.values())t.reject(new Error("planning worker disposed"));this.pending.clear()}}function K(i,t={},...e){const n=document.createElement(i);for(const[s,r]of Object.entries(t))if(r!=null)if(s==="class")n.className=String(r);else if(s==="text")n.textContent=String(r);else if(s==="html")n.innerHTML=String(r);else if(s==="style"&&typeof r=="object")Object.assign(n.style,r);else if(s==="dataset"&&typeof r=="object")for(const[o,a]of Object.entries(r))n.dataset[o]=String(a);else if(s==="on"&&typeof r=="object")for(const[o,a]of Object.entries(r))n.addEventListener(o,a);else if(s==="attrs"&&typeof r=="object")for(const[o,a]of Object.entries(r))a===!1||a===null||a===void 0||n.setAttribute(o,a===!0?"":String(a));else s in n?n[s]=r:n.setAttribute(s,String(r));return Ff(n,e),n}function Ff(i,t){for(const e of t)e==null||e===!1||i.appendChild(e instanceof Node?e:document.createTextNode(String(e)))}function Qi(i){for(;i.firstChild;)i.removeChild(i.firstChild)}function hs(i,t=15){const e=document.createElement("i");return e.setAttribute("data-lucide",i),e.style.width=`${t}px`,e.style.height=`${t}px`,e.setAttribute("aria-hidden","true"),e}function $e(i,t=1){return Number.isFinite(i)?i.toFixed(t):"—"}function fc(i){return`#${i.map(t=>Math.max(0,Math.min(255,Math.round(t))).toString(16).padStart(2,"0")).join("")}`}function Of(i){const t=i.replace("#",""),e=t.length===3?t.split("").map(s=>s+s).join(""):t,n=Number.parseInt(e,16);return[n>>16&255,n>>8&255,n&255]}function Bf(i,t){let e;const n=((...s)=>{e!==void 0&&window.clearTimeout(e),e=window.setTimeout(()=>i(...s),t)});return n.cancel=()=>{e!==void 0&&window.clearTimeout(e)},n}const Ms=1.2,ti=2*Math.PI*vl/ha,pc=2*Math.PI*vl,zf=ha/vl,kf=.0045,Hf=6;function Gf(i){const t=Math.abs(i);if(t<1e-12)return .5*i;if(t<10){const e=i*.5;let n=e,s=e;const r=-e*e;for(let o=1;o<48&&(n*=r/(o*(o+1)),s+=n,!(Math.abs(n)<Math.abs(s)*1e-17));o++);return s}return Math.sqrt(2/(Math.PI*t))*Math.cos(t-3*Math.PI/4)}function Vf(i,t,e,n=.002,s=0){const r=e.count,o=new Float64Array(r),a=new Float64Array(r);if(i===Hf){for(let m=0;m<r;m++){const f=e.xyz[m*3]-t[0],T=e.xyz[m*3+1]-t[1],E=e.xyz[m*3+2]-t[2],x=Math.atan2(T,f)-ti*Math.hypot(f,T,E);o[m]=Math.cos(x),a[m]=Math.sin(x)}return{re:o,im:a}}const c=Math.max(n,5e-4),l=s===0?256:s,u=[];for(let m=0;m<8;m++){const f=2*Math.PI*m/8;u.push([c*Math.cos(f),c*Math.sin(f),0])}let h,d;switch(i){case 1:h=[[0,0,c],[0,0,-c]],d=[0,Math.PI];break;case 2:h=[[0,c,0],[0,-c,0]],d=[0,Math.PI];break;case 3:h=u,d=u.map((m,f)=>Math.PI*(f&1));break;case 4:h=u,d=u.map((m,f)=>2*Math.PI*Math.floor(f*l/8)/256);break;case 5:h=[...u.filter((m,f)=>f%2===0).map(([m,f])=>[m,f,.5*c]),...u.filter((m,f)=>f%2===0).map(([m,f])=>[m,f,-.5*c])],d=[0,0,0,0,Math.PI,Math.PI,Math.PI,Math.PI];break;default:h=[[0,0,0]],d=[0]}const p=new Float64Array(r),_=new Float64Array(r),g=1/Math.sqrt(h.length);for(let m=0;m<h.length;m++){const[f,T,E]=h[m],x=d[m];for(let C=0;C<r;C++){const R=e.xyz[C*3]-(t[0]+f),L=e.xyz[C*3+1]-(t[1]+T),I=e.xyz[C*3+2]-(t[2]+E),y=Math.hypot(R,L,I),w=x-ti*y;p[C]+=Math.cos(w)*g,_[C]+=Math.sin(w)*g}}for(let m=0;m<r;m++){const f=Math.hypot(p[m],_[m]);f>1&&(p[m]/=f,_[m]/=f),o[m]=p[m],a[m]=_[m]}return{re:o,im:a}}function wo(i){const t=ti*kf*Math.sqrt(gl(1-i*i,0,1));let e=1;return t>1e-9&&(e=2*Gf(t)/t),i>0?e:0}const mu=2;class ua{src;tableZ;trapMode;focus;drive;image;k1;k2;beadRadius;bead;tableDistanceMm;focusOffsetMm;patternRadiusMm;phaseSpan;constructor(t,e,n,s=[0,0],r=0,o,a={}){this.bead={...t},this.tableDistanceMm=e,this.focusOffsetMm=r,this.patternRadiusMm=a.radiusMm??mu,this.phaseSpan=a.phaseSpan??0,this.src=o??Ml();let c=0;for(let d=0;d<this.src.count;d++)c+=this.src.xyz[d*3+2];this.tableZ=c/this.src.count+e*.001,this.trapMode=n,this.focus=[s[0]*.001,s[1]*.001,this.tableZ+r*.001],this.drive=Vf(n,this.focus,this.src,this.patternRadiusMm*.001,this.phaseSpan),this.image=new Float64Array(this.src.xyz.length);for(let d=0;d<this.src.count;d++)this.image[d*3]=this.src.xyz[d*3],this.image[d*3+1]=this.src.xyz[d*3+1],this.image[d*3+2]=2*this.tableZ-this.src.xyz[d*3+2];const l=t.diameterMm*5e-4,u=4/3*Math.PI*l**3,h=2*(t.densityKgM3-Ms)/(2*t.densityKgM3+Ms);this.k1=u/(4*Ms*ha**2),this.k2=3*u*h/(8*Ms*pc**2),this.beadRadius=l}zOfHeight(t){return this.tableZ-t}pressure(t){const e=t.length/3,n=new Float64Array(e),s=new Float64Array(e),r=new Float64Array(e*3),o=new Float64Array(e*3);return this.accumulate(t,n,s,r,o),{re:n,im:s,gre:r,gim:o}}potential(t){const e=t.length/3,n=new Float64Array(e),s=new Float64Array(e),r=new Float64Array(e*3),o=new Float64Array(e*3);this.accumulate(t,n,s,r,o);const a=new Float64Array(e);for(let c=0;c<e;c++){const l=n[c]*n[c]+s[c]*s[c];let u=0;for(let h=0;h<3;h++){const d=r[c*3+h],p=o[c*3+h];u+=d*d+p*p}a[c]=this.k1*l-this.k2*u}return a}intensity(t){const{re:e,im:n,gre:s,gim:r}=this.pressure(t),o=e.length,a=new Float64Array(o*3),c=1/(2*pc*Ms);for(let l=0;l<o;l++)for(let u=0;u<3;u++)a[l*3+u]=(e[l]*r[l*3+u]-n[l]*s[l*3+u])*c;return a}accumulate(t,e,n,s,r){const o=t.length/3,a=this.src.count,c=this.src.xyz,l=this.image,u=this.drive.re,h=this.drive.im,d=ti;for(let p=0;p<2;p++){const _=p===0?1:-1,g=p===0?c:l;for(let m=0;m<o;m++){const f=t[m*3],T=t[m*3+1],E=t[m*3+2];let x=e[m],C=n[m],R=s[m*3],L=r[m*3],I=s[m*3+1],y=r[m*3+1],w=s[m*3+2],S=r[m*3+2];for(let D=0;D<a;D++){const F=f-g[D*3],z=T-g[D*3+1],X=E-g[D*3+2],W=Math.sqrt(F*F+z*z+X*X);if(W<1e-12)continue;const J=wo(_*X/W);if(J===0)continue;const H=d*W,it=Math.cos(H),ht=Math.sin(H),vt=J/W,Ft=u[D],se=h[D],jt=(Ft*it-se*ht)*vt,Y=(Ft*ht+se*it)*vt;x+=jt,C+=Y;const lt=-1/(W*W),st=d/W,Et=jt*lt-Y*st,Tt=jt*st+Y*lt;R+=Et*F,L+=Tt*F,I+=Et*z,y+=Tt*z,w+=Et*X,S+=Tt*X}e[m]=x,n[m]=C,s[m*3]=R,r[m*3]=L,s[m*3+1]=I,r[m*3+1]=y,s[m*3+2]=w,r[m*3+2]=S}}}axialWells(t=30,e=0,n=0){const s=Math.trunc(t*60),r=_a(this.beadRadius,t*.001,s),o=new Float64Array(s),a=new Float64Array(s*3);for(let h=0;h<s;h++)o[h]=this.tableZ-r[h],a[h*3]=e,a[h*3+1]=n,a[h*3+2]=o[h];const c=this.potential(a),l=jl(c,o),u=[];for(let h=1;h<s-1;h++)if(c[h]<c[h-1]&&c[h]<=c[h+1]){let d=h;for(;d>0&&c[d-1]>=c[d];)d--;let p=-1/0;for(let _=d;_<=h;_++)l[_]>p&&(p=l[_]);u.push({heightMm:r[h]*1e3,z:o[h],forceUp:p})}return u}lateralLaw(t,e=9,n=1.2,s=0,r=1){const o=_a(0,e*.001,Math.trunc(e*5)+1),a=new Float64Array(Math.trunc(n*10)*2+1);for(let l=0;l<a.length;l++)a[l]=t+(-n+2*n*l/(a.length-1))*.001;const c=new Float64Array(o.length);for(let l=0;l<o.length;l++){const u=r*o[l]+this.focus[0],h=s+this.focus[1];let d=1/0;for(let p=0;p<a.length;p++){const _=this.potentialPoint(u,h,a[p]);_<d&&(d=_)}c[l]=d}return{xs:o,force:jl(c,o)}}potentialPoint(t,e,n){let s=0,r=0,o=0,a=0,c=0,l=0,u=0,h=0;const d=this.src.count;for(let g=0;g<2;g++){const m=g===0?1:-1,f=g===0?this.src.xyz:this.image;for(let T=0;T<d;T++){const E=t-f[T*3],x=e-f[T*3+1],C=n-f[T*3+2],R=Math.sqrt(E*E+x*x+C*C);if(R<1e-12)continue;const L=wo(m*C/R);if(L===0)continue;const I=ti*R,y=Math.cos(I),w=Math.sin(I),S=L/R,D=this.drive.re[T],F=this.drive.im[T],z=(D*y-F*w)*S,X=(D*w+F*y)*S;s+=z,r+=X;const W=-1/(R*R),J=ti/R,H=z*W-X*J,it=z*J+X*W;o+=H*E,a+=it*E,c+=H*x,l+=it*x,u+=H*C,h+=it*C}}const p=s*s+r*r,_=o*o+a*a+c*c+l*l+u*u+h*h;return this.k1*p-this.k2*_}xyGain(t,e=8){const n=new ua(this.bead,this.tableDistanceMm,this.trapMode,[e,0],this.focusOffsetMm,this.src,{radiusMm:this.patternRadiusMm,phaseSpan:this.phaseSpan}),s=_a((e-1.5)*.001,(e+1.5)*.001,301),r=new Float64Array(s.length*3);for(let g=0;g<s.length;g++)r[g*3]=s[g],r[g*3+2]=t;const o=n.potential(r);let a=0;for(let g=1;g<o.length;g++)o[g]<o[a]&&(a=g);const c=Math.min(Math.max(a,1),s.length-2),l=o[c-1],u=o[c],h=o[c+1],d=s[1]-s[0],p=l-2*u+h;return(s[c]+(p!==0?.5*d*((l-h)/p):0))/(e*.001)}}const gu=20;function Wf(i,t,e,n,s,r=gu,o={}){const a=new ua(i,t,e,[r,0],n,void 0,o),c=a.axialWells(12,a.focus[0],a.focus[1]);if(c.length===0||s<=0)return 0;const l=c[0].z;let u=1/0;for(const d of[1,-1]){const{force:p}=a.lateralLaw(l,9,1.2,0,d);let _=-1/0;for(let g=0;g<p.length;g++)p[g]>_&&(_=p[g]);u=Math.min(u,_)}const h=u/s;return h>0&&h<.999?r/Math.sqrt(-Math.log(h)):0}function Xf(i,t,e,n,s={}){const r=new ua(i,t,e,[0,0],n,void 0,s),o=r.axialWells(30);if(o.length===0)throw new Error("no stable height on the axis for this field");const a=o[0],{xs:c,force:l}=r.lateralLaw(a.z);let u=c.length-1;for(let R=2;R<l.length;R++)if(l[R]<0){u=R;break}const h=Math.min(u+1,l.length);let d=0;for(let R=1;R<h;R++)l[R]>l[d]&&(d=R);const p=l[d],_=5e-4,g=new Float64Array([_,0,a.z]),m=r.intensity(g)[1],f=Math.PI*r.beadRadius**2*m/ha/_,T=yd(_,c,l)/_,E=t*.5,x=r.axialWells(E+zf*1e3);let C=0;if(x.length>0){let R=x[0];for(const L of x)Math.abs(L.heightMm-E)<Math.abs(R.heightMm-E)&&(R=L);C=R.forceUp}return{trapMode:e,rungHeightsMm:o.map(R=>Math.round(R.heightMm*100)/100),heightMm:a.heightMm,axialForce:a.forceUp,lateralPeak:p,lateralToAxial:p/a.forceUp,peakOffsetMm:c[d]*1e3,basinMm:c[u]*1e3,xyGain:r.xyGain(a.z),pumping:T>0?Math.abs(f)/T:1/0,midForce:C,offaxisR0Mm:Wf(i,t,e,n,p,gu,s)}}const mc=new Map;function $f(i,t,e,n=0,s={}){const r=[Math.round(i.diameterMm*1e3)/1e3,Math.round(i.densityKgM3*1e3)/1e3,Math.round(t*100)/100,e,Math.round(n*100)/100,Math.round((s.radiusMm??mu)*100)/100,Math.round((s.phaseSpan??0)*100)/100].join("|"),o=mc.get(r);if(o)return o;const a=Xf(i,t,e,n,s);return mc.set(r,a),a}const Yf=1.2,ta=181e-7;function qf(i){return gl(i,0,255)*128/255}function zs(i){return Math.sin(Math.PI*qf(i)/256)**2}function jf(i,t){const e=i.trap,n=t??e.level,s=Ad(i.bead.diameterMm,i.bead.densityKgM3),r=xi(i);let o=3.5,a=7,c=0,l=0,u=0;try{const m=$f(i.bead,e.tableDistanceMm,r,e.focusOffsetMm,{radiusMm:e.patternRadiusMm,phaseSpan:e.phaseSpan});o=m.peakOffsetMm,a=m.basinMm,c=m.heightMm,l=m.pumping,u=m.offaxisR0Mm}catch{}const h=zs(n),d=Rd(i),p=d?h/Math.max(1e-9,zs(d)):0;let _=0,g=Kr(i);return e.mount==="side"&&(_=ql,g=d?ql/Math.max(1e-9,zs(d)):Kr(i)),{mass:s,radius:i.bead.diameterMm*5e-4,fMax:s*Math.max(g,1e-6)*h,dPk:o*.001,gravityInPlane:_,extraZeta:e.extraDampingRatio,holdRatio:p,basin:a*.001,heightMm:c,pumping:l,offaxisR0:u*.001}}function Kf(i){return i.fMax*.5*Math.PI/i.dPk}function Zf(i,t){const e=Math.abs(t),n=Yf*e*2*i.radius/ta;return 6*Math.PI*ta*i.radius*e*(1+.15*n**.687)}function Jf(i){return 6*Math.PI*ta*i.radius+2*i.extraZeta*Math.sqrt(Kf(i)*i.mass)}function Qf(i,t,e){return i.offaxisR0<=0?1:Math.exp(-(t*t+e*e)/(i.offaxisR0*i.offaxisR0))}function _u(i,t,e,n){const s=Qf(i,n,0),r=Math.max(Jf(i)-6*Math.PI*ta*i.radius,0),o=4001;let a=0;for(let c=0;c<o;c++){const l=n+2*i.dPk*c/(o-1),u=e*l,h=i.mass*e*e*l,d=Zf(i,u)+r*u,p=Math.hypot(h,d),_=p/(t*s);if(!(_<1)||p<=0)continue;const g=i.dPk*Math.asin(Math.min(_,1))*2/Math.PI,m=Math.hypot(l-g*h/p,g*d/p);m>a&&(a=m)}return a}function tp(i,t,e,n){const s=2*Math.PI*t;let r=1e-7,o=1;for(let a=0;a<80;a++){const c=Math.sqrt(r*o);_u(i,c,s,e)>=e?o=c:r=c}return o/(i.mass*Math.max(zs(n),1e-9))}function ep(i,t){let e=.1,n=500;for(let s=0;s<60;s++){const r=Math.sqrt(e*n);_u(i,i.fMax,2*Math.PI*r,t)>=t?e=r:n=r}return e}function vu(i,t){const e=i.length,n=new Float64Array(e);let s=0;for(let a=0;a<e;a++){const c=(a+1)%e;n[a]=Math.hypot(i[c]-i[a],t[c]-t[a]),s+=n[a]}const r=new Float64Array(e);let o=0;for(let a=0;a<e;a++)r[a]=s>0?o/s:0,o+=n[a];return r}function js(i,t,e,n,s=[]){const r=t.length,o=new Uint8Array(r);for(const a of s)o[a]=1;return{name:i,x:t,y:e,corners:o,hue:vu(t,e),visible:new Uint8Array(r).fill(1)}}function Mu(i,t,e){const n=t.length;return{name:i,x:t,y:e,corners:new Uint8Array(n).fill(1),hue:vu(t,e),visible:new Uint8Array(n).fill(1)}}function np(i,t,e=[0,0]){const n=i.x.length,s=new Float64Array(n),r=new Float64Array(n),o=new Float64Array(n).fill(NaN);for(let a=0;a<n;a++)s[a]=i.x[a]*(.5*t)+e[0],r[a]=i.y[a]*(.5*t)+e[1];return{name:i.name,xMm:s,yMm:r,corners:i.corners.slice(),hue:i.hue.slice(),visible:i.visible.slice(),radiusMm:o}}function xu(i,t=1,e=0){const n=new Float64Array(i),s=new Float64Array(i);for(let r=0;r<i;r++){const o=e+2*Math.PI*r/i;n[r]=t*Math.cos(o),s[r]=t*Math.sin(o)}return{x:n,y:s}}function ip(i=360){const{x:t,y:e}=xu(i);return js("circle",t,e)}function Sa(i,t,e){const{x:n,y:s}=xu(i,1,e*Math.PI/180);return Mu(t,n,s)}function sp(i=5,t=.42){const e=2*i,n=new Float64Array(e),s=new Float64Array(e);for(let r=0;r<e;r++){const o=Math.PI/2+Math.PI*r/i,a=r%2===0?1:t;n[r]=a*Math.cos(o),s[r]=a*Math.sin(o)}return Mu("star",n,s)}function rp(i=400){const t=new Float64Array(i),e=new Float64Array(i);let n=0;for(let c=0;c<i;c++){const l=2*Math.PI*c/i,u=16*Math.sin(l)**3,h=13*Math.cos(l)-5*Math.cos(2*l)-2*Math.cos(3*l)-Math.cos(4*l)-2.5;t[c]=u,e[c]=h,n=Math.max(n,Math.hypot(u,h))}for(let c=0;c<i;c++)t[c]/=n,e[c]/=n;let s=0,r=0,o=1/0,a=1/0;for(let c=0;c<i;c++){const l=2*Math.PI*c/i,u=Math.abs(l),h=Math.abs(l-Math.PI);u<o&&(o=u,s=c),h<a&&(a=h,r=c)}return js("heart",t,e,void 0,[s,r])}function ap(i=3,t=720){const e=new Float64Array(t),n=new Float64Array(t);for(let s=0;s<t;s++){const r=2*Math.PI*s/t,o=Math.cos(i*r);e[s]=o*Math.cos(r),n[s]=o*Math.sin(r)}return js("rose",e,n)}function op(i=3,t=2,e=720){const n=new Float64Array(e),s=new Float64Array(e);let r=0;for(let o=0;o<e;o++){const a=2*Math.PI*o/e,c=Math.sin(i*a+Math.PI/2),l=Math.sin(t*a);n[o]=c,s[o]=l,r=Math.max(r,Math.hypot(c,l))}for(let o=0;o<e;o++)n[o]/=r,s[o]/=r;return js("lissajous",n,s)}function lp(i=480){const t=new Float64Array(i),e=new Float64Array(i);for(let n=0;n<i;n++){const s=2*Math.PI*n/i;t[n]=Math.cos(s),e[n]=.5*Math.sin(2*s)}return js("infinity",t,e)}const ea={circle:ip,square:()=>Sa(4,"square",45),triangle:()=>Sa(3,"triangle",90),hexagon:()=>Sa(6,"hexagon",0),star:sp,heart:rp,rose:ap,lissajous:op,infinity:lp};function cp(i){const t=ea[i];if(!t)throw new Error(`unknown shape ${JSON.stringify(i)}; choose from ${Object.keys(ea).join(", ")} or text`);return t()}const gc=new Set(["KeyW","KeyA","KeyS","KeyD"]),ba=.12;function hp(i){return i instanceof HTMLElement&&(i.matches("input, textarea, select")||i.isContentEditable)}class up{constructor(t,e,n=40){this.config=t,this.onMove=e,this.boundsMm=n}config;onMove;x=0;y=0;vx=0;vy=0;raf=0;last=0;lastEmit=0;keys=new Set;running=!1;boundsMm;get position(){return{xMm:this.x,yMm:this.y}}get active(){return this.running}start(t,e){this.stop(),this.x=t,this.y=e,this.vx=0,this.vy=0,this.running=!0,this.last=performance.now(),this.lastEmit=0,window.addEventListener("keydown",this.keyDown),window.addEventListener("keyup",this.keyUp),window.addEventListener("blur",this.clearKeys),this.onMove(this.sample()),this.raf=requestAnimationFrame(this.loop)}stop(){this.running=!1,cancelAnimationFrame(this.raf),this.raf=0,window.removeEventListener("keydown",this.keyDown),window.removeEventListener("keyup",this.keyUp),window.removeEventListener("blur",this.clearKeys),this.keys.clear(),this.vx=0,this.vy=0}setPosition(t,e){this.x=Math.max(-this.boundsMm,Math.min(this.boundsMm,t)),this.y=Math.max(-this.boundsMm,Math.min(this.boundsMm,e)),this.vx=0,this.vy=0,this.running&&this.onMove(this.sample())}sample(){return{xMm:this.x,yMm:this.y,vxMmS:this.vx,vyMmS:this.vy}}keyDown=t=>{!this.running||t.ctrlKey||t.metaKey||t.altKey||hp(t.target)||document.querySelector("dialog[open]")||gc.has(t.code)&&(t.preventDefault(),this.keys.add(t.code))};keyUp=t=>{gc.has(t.code)&&this.keys.delete(t.code)};clearKeys=()=>{this.keys.clear()};gamepad(){if(!navigator.getGamepads)return{x:0,y:0};const t=navigator.getGamepads();for(const e of t){if(!e?.connected)continue;const n=e.axes[0]??0,s=e.axes[1]??0,r=Math.hypot(n,s);if(r<ba)return{x:0,y:0};const o=(r-ba)/((1-ba)*r);return{x:n*o,y:-s*o}}return{x:0,y:0}}loop=t=>{if(!this.running)return;const e=Math.min(.05,Math.max(.001,(t-this.last)/1e3));this.last=t;const n=(this.keys.has("KeyD")?1:0)-(this.keys.has("KeyA")?1:0),s=(this.keys.has("KeyW")?1:0)-(this.keys.has("KeyS")?1:0),r=this.gamepad();let o=n+r.x,a=s+r.y;const c=Math.hypot(o,a);c>1&&(o/=c,a/=c);const{speedMmS:l,accelMmS2:u}=this.config(),h=o*l,d=a*l,p=Math.max(.001,u)*e,_=h-this.vx,g=d-this.vy;this.vx+=Math.max(-p,Math.min(p,_)),this.vy+=Math.max(-p,Math.min(p,g)),Math.abs(this.vx)<1e-5&&(this.vx=0),Math.abs(this.vy)<1e-5&&(this.vy=0);const m=this.x,f=this.y;this.x=Math.max(-this.boundsMm,Math.min(this.boundsMm,this.x+this.vx*e)),this.y=Math.max(-this.boundsMm,Math.min(this.boundsMm,this.y+this.vy*e)),this.x===m&&this.vx!==0&&(this.vx=0),this.y===f&&this.vy!==0&&(this.vy=0),(Math.abs(this.vx)>1e-5||Math.abs(this.vy)>1e-5||this.x!==m||this.y!==f)&&t-this.lastEmit>20&&(this.lastEmit=t,this.onMove(this.sample())),this.raf=requestAnimationFrame(this.loop)}}const _c=6,dp=1.6,Is=1.2,vc=1.6,Mc=30,fp=.4,pp=.15,mp=15;function de(i,t,e,n,s,r){const o=Math.max(2,Math.ceil(Math.abs(r-s)/mp)),a=[];for(let c=0;c<=o;c++){const l=(s+(r-s)*c/o)*Math.PI/180;a.push([i+e*Math.cos(l),t+n*Math.sin(l)])}return a}function xs(i,t,e=.4){return de(i,t,e,e,0,360)}function He(...i){const t=[];for(const e of i)t.push(...e);return t}const xc={A:[4,[[[0,0],[2,6],[4,0]],[[.8,2.4],[3.2,2.4]]]],B:[4,[He([[0,3],[2.5,3]],de(2.5,1.5,1.5,1.5,90,-90),[[0,0],[0,6],[2.3,6]],de(2.3,4.5,1.5,1.5,90,-90))]],C:[4,[de(2,3,2,3,50,310)]],D:[4,[He([[0,0],[0,6],[1.5,6]],de(1.5,3,2.5,3,90,-90),[[0,0]])]],E:[3.5,[[[3.5,6],[0,6],[0,0],[3.5,0]],[[0,3],[2.8,3]]]],F:[3.5,[[[3.5,6],[0,6],[0,0]],[[0,3],[2.8,3]]]],G:[4,[He(de(2,3,2,3,50,360),[[2.2,3]])]],H:[4,[[[0,0],[0,6]],[[4,0],[4,6]],[[0,3],[4,3]]]],I:[0,[[[0,0],[0,6]]]],J:[3,[He([[3,6]],de(1.5,1.5,1.5,1.5,0,-180))]],K:[3.5,[[[0,0],[0,6]],[[3.5,6],[0,2.4]],[[1.3,3.74],[3.5,0]]]],L:[3.5,[[[0,6],[0,0],[3.5,0]]]],M:[5,[[[0,0],[0,6],[2.5,2],[5,6],[5,0]]]],N:[4,[[[0,0],[0,6],[4,0],[4,6]]]],O:[4,[de(2,3,2,3,0,360)]],P:[4,[He([[0,0],[0,6],[2.3,6]],de(2.3,4.5,1.5,1.5,90,-90),[[0,3]])]],Q:[4.3,[de(2,3,2,3,0,360),[[2.6,1.3],[4.3,-.4]]]],R:[4,[He([[0,0],[0,6],[2.3,6]],de(2.3,4.5,1.5,1.5,90,-90),[[0,3]]),[[1.8,3],[4,0]]]],S:[4,[He(de(2,4.5,2,1.5,20,270),de(2,1.5,2,1.5,90,-160))]],T:[4,[[[0,6],[4,6]],[[2,6],[2,0]]]],U:[4,[He([[0,6]],de(2,2,2,2,180,360),[[4,6]])]],V:[4,[[[0,6],[2,0],[4,6]]]],W:[5.5,[[[0,6],[1.3,0],[2.75,4.2],[4.2,0],[5.5,6]]]],X:[4,[[[0,6],[4,0]],[[4,6],[0,0]]]],Y:[4,[[[0,6],[2,3],[4,6]],[[2,3],[2,0]]]],Z:[4,[[[0,6],[4,6],[0,0],[4,0]]]],0:[3.5,[de(1.75,3,1.75,3,0,360)]],1:[2,[[[0,4.6],[1.5,6],[1.5,0]]]],2:[4,[He(de(2,4.2,2,1.8,160,-30),[[0,0],[4,0]])]],3:[4,[He(de(2,4.5,1.8,1.5,150,-90),de(2,1.5,2,1.5,90,-150))]],4:[4,[[[3,0],[3,6],[0,1.8],[4,1.8]]]],5:[4,[He([[3.8,6],[.6,6]],de(1.9,1.9,1.9,1.9,145,-145))]],6:[4,[He(de(2,1.8,2,4.2,70,180),de(2,1.8,2,1.8,180,540))]],7:[4,[[[0,6],[4,6],[1.2,0]]]],8:[4,[He(de(2,4.5,1.7,1.5,-90,270),de(2,1.5,2,1.5,90,-270))]],9:[4,[He(de(2,4.2,2,1.8,0,-360),[[3.5,0]])]],".":[.8,[xs(.4,.4)]],",":[.8,[[[.6,.6],[.2,-.8]]]],"!":[.8,[[[.4,6],[.4,2]],xs(.4,.4)]],"?":[3.5,[He(de(1.75,4.4,1.75,1.6,160,-60),[[1.75,1.8]]),xs(1.75,.4)]],"-":[2.5,[[[0,3],[2.5,3]]]],"+":[3.5,[[[0,3],[3.5,3]],[[1.75,1.25],[1.75,4.75]]]],":":[.8,[xs(.4,.4),xs(.4,3.6)]],"'":[.5,[[[.25,6],[.25,4.5]]]],"/":[3,[[[0,0],[3,6]]]],"=":[3,[[[0,2],[3,2]],[[0,4],[3,4]]]]," ":[2.5,[]]},yc=1,wa=24;function gp(i){if(i.length===0)return[];const t=[i[0]];for(let e=1;e<i.length;e++){const n=t[t.length-1];Math.hypot(i[e][0]-n[0],i[e][1]-n[1])>1e-6&&t.push(i[e])}return t}function Bn(i,t){return Sd(i,t)}function ks(i,t){return bd(i[0],i[1],t[0],t[1])}function _p(i){return i.length<=3?!1:Math.hypot(i[0][0]-i[i.length-1][0],i[0][1]-i[i.length-1][1])<1e-6}function vp(i){const t=[];if(_p(i)){const e=i.slice(0,-1);for(let n=0;n<e.length;n++){const s=[...e.slice(n),...e.slice(0,n),e[n]];t.push(s),t.push(s.slice().reverse())}}else t.push(i),i.length>1&&t.push(i.slice().reverse());return t}function Mp(i){const t=vp(i);if(t.length>2*wa){const e=Math.floor(t.length/2),n=[];for(let r=0;r<wa;r++)n.push(Math.trunc(r*(e-1)/(wa-1)));const s=[];for(const r of n)t[2*r]&&s.push(t[2*r]),t[2*r+1]&&s.push(t[2*r+1]);return s}return t}function Pn(i,t){const e=Bn(i[i.length-1][0]-i[i.length-2][0],i[i.length-1][1]-i[i.length-2][1]),n=Bn(t[1][0]-t[0][0],t[1][1]-t[0][1]),s=t[0][0]-i[i.length-1][0],r=t[0][1]-i[i.length-1][1],o=Math.hypot(s,r);if(o<1e-6)return yc*ks(e,n);const a=Bn(s,r);return o+2*Is+yc*(ks(e,a)+ks(a,n))}function xp(i,t){const e=i.map(Mp),n=i.length,s=new Set;for(let a=0;a<n;a++)s.add(a);const r=[];let o=[[t[0]-1,t[1]],[t[0],t[1]]];for(;s.size;){let a=1/0,c=-1,l=null;for(const u of s)for(const h of e[u]){const d=Pn(o,h);d<a&&(a=d,c=u,l=h)}if(!l)break;r.push({stroke:c,path:l}),s.delete(c),o=l}if(n<2)return r.map(a=>a.path);for(let a=0;a<50;a++){let c=!1;for(let l=0;l<n-1;l++)for(let u=l+1;u<n;u++){if(l===0&&u===n-1)continue;const h=r[(l-1+n)%n].path,d=r[(u+1)%n].path,p=Pn(h,r[l].path)+Pn(r[u].path,d);if(Pn(h,r[u].path.slice().reverse())+Pn(r[l].path.slice().reverse(),d)<p-1e-9){const g=r.slice(l,u+1).reverse();r.splice(l,u-l+1,...g.map(m=>({stroke:m.stroke,path:m.path.slice().reverse()}))),c=!0}}for(let l=0;l<n;l++){const u=r[l],h=r[(l-1+n)%n].path,d=r[(l+1)%n].path;let p=Pn(h,u.path)+Pn(u.path,d);for(const _ of e[u.stroke]){const g=Pn(h,_)+Pn(_,d);g<p-1e-9&&(r[l]={stroke:u.stroke,path:_},p=g,c=!0)}}if(!c)break}return r.map(a=>a.path)}function yp(i,t,e=[0,0]){const s=[...i.toUpperCase()].map(S=>S in xc?S:"?");let r=0,o=[];for(const S of s){const[D,F]=xc[S];o.push(F.map(z=>gp(z).map(([X,W])=>[X+r,W]))),r+=D+dp}if(o=o.filter(S=>S.length>0),o.length===0)throw new Error("text has nothing to draw");let a=1/0,c=1/0,l=-1/0,u=-1/0;for(const S of o)for(const D of S)for(const[F,z]of D)F<a&&(a=F),z<c&&(c=z),F>l&&(l=F),z>u&&(u=z);const h=xp(o.flat(),[a-2,.5*_c]),d=[],p=h.length,_=new Array(p).fill(!1);for(let S=0;S<p;S++){const D=h[S],F=h[(S+1)%p],z=Bn(D[D.length-1][0]-D[D.length-2][0],D[D.length-1][1]-D[D.length-2][1]),X=Bn(F[1][0]-F[0][0],F[1][1]-F[0][1]);Math.hypot(F[0][0]-D[D.length-1][0],F[0][1]-D[D.length-1][1])<1e-6&&(_[(S+1)%p]=ks(z,X)*180/Math.PI>Mc)}for(let S=0;S<p;S++){const D=h[S],F=h[(S+1)%p];for(let H=0;H<D.length-1;H++){let it=0;if(H>0){const ht=Bn(D[H][0]-D[H-1][0],D[H][1]-D[H-1][1]),vt=Bn(D[H+1][0]-D[H][0],D[H+1][1]-D[H][1]);it=ks(ht,vt)*180/Math.PI}d.push({x:D[H][0],y:D[H][1],lit:!0,corner:it>Mc||H===0&&_[S],radius:NaN})}const z=D[D.length-1],X=F[0],W=Bn(D[D.length-1][0]-D[D.length-2][0],D[D.length-1][1]-D[D.length-2][1]),J=Bn(F[1][0]-F[0][0],F[1][1]-F[0][1]);Math.hypot(X[0]-z[0],X[1]-z[1])<1e-6||(d.push({x:z[0],y:z[1],lit:!1,corner:!1,radius:NaN}),d.push({x:z[0]+Is*W[0],y:z[1]+Is*W[1],lit:!1,corner:!0,radius:vc}),d.push({x:X[0]-Is*J[0],y:X[1]-Is*J[1],lit:!1,corner:!0,radius:vc}))}const g=d.length,m=new Float64Array(g),f=new Float64Array(g);for(let S=0;S<g;S++)m[S]=d[S].x,f[S]=d[S].y;const T=t/_c,E=.5*(a+l),x=.5*(c+u),C=new Float64Array(g),R=new Float64Array(g),L=new Float64Array(g),I=new Uint8Array(g),y=new Uint8Array(g),w=new Float64Array(g);for(let S=0;S<g;S++)C[S]=(m[S]-E)*T+e[0],R[S]=(f[S]-x)*T+e[1],L[S]=Number.isNaN(d[S].radius)?NaN:d[S].radius*T,I[S]=d[S].corner?1:0,y[S]=d[S].lit?1:0,w[S]=Math.min(.55,Math.max(0,.55*(m[S]-a)/Math.max(1e-9,l-a)));for(let S=0;S<g;S++){const D=m[S]-m[(S-1+g)%g],F=f[S]-f[(S-1+g)%g],z=m[(S+1)%g]-m[S],X=f[(S+1)%g]-f[S],W=Math.max(Math.hypot(D,F)*Math.hypot(z,X),1e-12),J=(D*z+F*X)/W,H=.5*Math.acos(Math.min(1,Math.max(-1,J))),it=fp/Math.max(1/Math.cos(Math.min(H,1.55))-1,1e-6);I[S]&&!Number.isFinite(L[S])&&(L[S]=Math.min(it,pp*t))}return{name:`text:${i}`,xMm:C,yMm:R,corners:I,hue:w,visible:y,radiusMm:L}}function Sp(i){return i==="text"||i.startsWith("text:")}function bp(i,t){const e=i.display,n=[e.centerXMm,e.centerYMm];return Sp(t)?yp(t.startsWith("text:")?t.slice(5):e.text,e.textHeightMm,n):np(cp(t),e.sizeMm,n)}function wp(i){const t=Math.trunc(i.planner.drawLevel);return t>0?Math.max(i.trap.level,t):i.trap.level}var Re=(i=>(i.Idle="idle",i.Hover="hover",i.Running="running",i.Hologram="hologram",i))(Re||{});class Ce extends Error{constructor(t){super(t),this.name="SessionError"}}const li=i=>new Promise(t=>window.setTimeout(t,i)),Ep=8,Tp=.4,Ap=2.2,ys=1,Rp=15,Sc=.05,Cp=.3;class Pp{constructor(t,e){if(this.dev=t,this.cfg=e,!t.profile.hasDisplay)throw new Ce(`firmware ${t.profile.firmware} lacks the MOTION_DISPLAY extension (v7.3+); flash the UMH Controller build first`);this.level=e.trap.level,this.hoverLevel=this.level,this.hoverXUm=e.display.centerXMm*1e3,this.hoverYUm=e.display.centerYMm*1e3}dev;cfg;state="idle";plan=null;level;hoverLevel;hoverXUm;hoverYUm;abort={value:!1};runSince=0;playbackRate=1;liveConfig(t){const e=this.cfg.planner;return new kr({mode:ou,flags:xa|this.ulmFlags(),outputRateHz:e.outputRateHz,maxSpeedMmS:Math.trunc(e.seekSpeedMmS),maxAccelMmS2:Math.trunc(e.seekAccelMmS2),level:this.level,...this.patternFields(),...this.ulmFields(),palette:t??[[255,255,255]]})}patternFields(){const t=this.cfg.trap;return{trapMode:xi(this.cfg),trapRadiusUm:Math.round(t.patternRadiusMm*1e3),trapPhaseSpan:Math.round(t.phaseSpan)}}ulmFlags(){return this.cfg.ulm.enabled?ef:0}ulmFields(){const t=this.cfg.ulm;if(!t.enabled)return{ulmFrequencyHz:0,ulmAmplitudeUm:0,ulmWaveSpeedMmS:0,ulmAxis:0};const e=t.axis==="x"?sf:t.axis==="y"?rf:af;return{ulmFrequencyHz:Math.round(t.frequencyHz),ulmAmplitudeUm:Math.max(0,Math.round(t.amplitudeUm)),ulmWaveSpeedMmS:Math.max(0,Math.round(t.waveSpeedMmS)),ulmAxis:e|(t.sawtooth?of:0)}}hoverPoint(t,e){const n=Math.round(255*this.cfg.display.hoverBrightness**this.cfg.display.gamma);return new Jr(t,e,Mo(this.cfg)*1e3,n,0)}async levitate(){this.abort.value=!1;let t=await this.dev.motionStatus();if((await this.dev.systemFlags()&au)!==0&&!t.running)throw new Ce("设备正在执行其他输出（块流 / 全息 / 枪模式），请先在设备上停止");if(t.running){if(t.trapMode!==xi(this.cfg))throw new Ce(`motion trap_mode ${t.trapMode} is running (we want ${xi(this.cfg)}); stop it first`);return await this.dev.rate(0,this.cfg.planner.rampMs),await li(this.cfg.planner.rampMs+50),t=await this.dev.motionStatus(),t.outputRateHz===50&&(this.level=t.level),await this.dev.configure(this.liveConfig()),await this.dev.target(this.hoverPoint(t.xUm,t.yUm)),this.hoverXUm=t.xUm,this.hoverYUm=t.yUm,this.state="hover",`已接管悬浮小球，陷阱强度 ${this.level}`}return await this.dev.configure(this.liveConfig()),await this.dev.target(this.hoverPoint(this.hoverXUm,this.hoverYUm)),await this.dev.start(),this.state="hover",`陷阱已打开（强度 ${this.level}）：请把小球放进声场`}async setLevel(t){this.level=Math.max(1,Math.min(255,Math.round(t))),this.state!=="running"&&(this.hoverLevel=this.level),this.state==="hover"&&await this.dev.configure(this.liveConfig())}async liveTarget(t,e,n=this.level){if(this.state==="idle")throw new Ce("levitate the bead first");this.state==="running"&&await this.stopDrawing(),this.hoverXUm=t*1e3,this.hoverYUm=e*1e3,await this.dev.target(new Jr(this.hoverXUm,this.hoverYUm,Mo(this.cfg)*1e3,n,0))}async moveHover(t,e){if(this.state!=="hover")throw new Ce("hover moves need a hovering bead");this.hoverXUm=t*1e3,this.hoverYUm=e*1e3,await this.dev.target(this.hoverPoint(this.hoverXUm,this.hoverYUm))}async waitAt(t,e,n,s=30){const r=performance.now()+n*1e3;let o=0;for(;performance.now()<r;){if(this.abort.value)throw new Ce("aborted");const a=await this.dev.motionStatus();if(Math.hypot(a.xUm-t,a.yUm-e)<s){if(o++,o>=3){await li(150);return}}else o=0;await li(25)}throw new Ce("seek timed out")}pathConfig(t,e,n,s){let r=sc|rc|xa;(t.raw||this.cfg.planner.interpolation==="linear")&&(r|=tf),r|=this.ulmFlags();const o=t.deviceLoopS??t.periodS,a=t.playbackRate??1;return new kr({mode:So,flags:r,outputRateHz:t.rateHz,loopMs:Math.max(1,Math.min(6e4,Math.round(o*1e3))),maxSpeedMmS:t.raw?1e4:void 0,maxAccelMmS2:t.raw?65535:void 0,level:this.level,...this.patternFields(),...this.ulmFields(),palette:t.palette,paletteSpinX10:t.paletteSpinX10,rateInitial:t.raw?a:e,rateTarget:t.raw?a:n,rateRampMs:t.raw?0:s})}async applyOutputConfig(){this.state==="hover"?await this.dev.configure(this.liveConfig()):this.state==="running"&&this.plan&&await this.dev.configure(this.pathConfig(this.plan,1,1,0))}async holoStart(t,e){if(!this.dev.hasHologram)throw new Ce("当前设备固件没有全息关键帧引擎（capability bit11）");if(t.length===0)throw new Ce("全息模式至少需要一张关键帧");this.abort.value=!0,await this.dev.holoUpload(t),e.keyframes=t.length,await this.dev.holoConfigure(e),await this.dev.holoStart(),this.state="hologram"}async holoUpdate(t){this.state==="hologram"&&await this.dev.holoConfigure(t)}async holoStop(){this.state==="hologram"&&(await this.dev.holoStop(),this.state="idle")}holoConfig(t){const e=this.cfg.holo;return new pu({flags:(e.holdLast?Ef:0)|(e.gamma?fu:0),outputRateHz:e.outputRateHz,loopMs:e.loopMs,transitionMs:e.transitionMs,level:e.level,keyframes:t})}async setPlaybackRate(t){if(!this.plan?.raw)throw new Ce("playback rate is only adjustable in raw mode");if(this.state!=="running")throw new Ce("nothing is running");const e=Math.max(.001,Math.min(1,t));return await this.dev.rate(e,0),this.playbackRate=e,this.plan.playbackRate=e,this.plan.periodS=(this.plan.deviceLoopS??this.plan.periodS)/e,this.plan.periodS}async play(t){if(this.state==="running"&&await this.stopDrawing(),this.state!=="hover")throw new Ce("levitate the bead first");this.abort.value=!1,await this.dev.upload(t.points);const e=t.points[0],n=Math.hypot(e.xUm-this.hoverXUm,e.yUm-this.hoverYUm);await this.dev.target(this.hoverPoint(e.xUm,e.yUm)),await this.waitAt(e.xUm,e.yUm,3+n*.001/this.cfg.planner.seekSpeedMmS),this.hoverXUm=e.xUm,this.hoverYUm=e.yUm,this.hoverLevel=this.level,this.level=t.level,this.playbackRate=t.playbackRate??1,await this.dev.configure(this.pathConfig(t,0,1,t.rampMs)),this.plan=t,this.runSince=performance.now()/1e3,this.state="running"}async stopDrawing(){if(this.state!=="running")return;const t=this.plan?.raw?0:this.cfg.planner.rampMs;await this.dev.rate(0,t),await li(t+80);const e=await this.dev.motionStatus();await this.dev.target(this.hoverPoint(e.xUm,e.yUm)),this.level=this.hoverLevel,await this.dev.configure(this.liveConfig()),this.hoverXUm=e.xUm,this.hoverYUm=e.yUm,this.state="hover"}async recolor(t){if(this.state!=="running"||!this.plan)throw new Ce("nothing is running");if(!(t.points.length===this.plan.points.length&&Math.abs(t.periodS-this.plan.periodS)<1e-6&&t.points.every((s,r)=>Math.abs(s.xUm-this.plan.points[r].xUm)<10&&Math.abs(s.yUm-this.plan.points[r].yUm)<10)))throw new Ce("geometry changed: stop and play the new plan instead");const n=(this.plan?.raw?0:this.cfg.planner.rampMs)-(performance.now()/1e3-this.runSince)*1e3;n>0&&await li(n),await this.dev.upload(t.points,!0),await this.dev.configure(this.pathConfig(t,1,1,0)),this.plan=t}async drop(){await this.dev.stop(),this.state="idle"}async emergencyStop(){this.abort.value=!0,await this.dev.clear(),this.state="idle"}async dropTest(t,e=16,n=2,s=.8,r){if(this.state!=="hover")throw new Ce("hover the bead first");const o=this.level;let a=o;for(;a>e&&!t.value&&!this.abort.value;){a-=n,await this.setLevel(a),r?.(a);const c=performance.now()+s*1e3;for(;performance.now()<c&&!t.value;)await li(20)}return t.value?(await this.drop(),this.level=o,Math.min(o,a+2*n)):(await this.setLevel(o),null)}async spinTest(t,e={}){if(this.state!=="hover")throw new Ce("hover the bead first");const n=e.radiusMm??Ep,s=e.sweepS??Rp,r=this.cfg,o=r.planner,a=wp(r),c=jf(r,a),l=n*.001,u=ep(c,l),h=Math.max(5,Math.round(1e3/(Ap*u))),d=1e3/h,p=Math.min(Tp*u/d,.5),_=Math.min(256,this.dev.profile.maxPathPoints),g=r.display.centerXMm*1e3,m=r.display.centerYMm*1e3,f=[];for(let y=0;y<_;y++){const w=2*Math.PI*y/_;f.push(this.hoverPoint(g+n*1e3*Math.cos(w),m+n*1e3*Math.sin(w)))}this.abort.value=!1,await this.dev.upload(f);const T=f[0],E=Math.hypot(T.xUm-this.hoverXUm,T.yUm-this.hoverYUm);await this.dev.target(this.hoverPoint(T.xUm,T.yUm)),await this.waitAt(T.xUm,T.yUm,3+E*.001/o.seekSpeedMmS),this.hoverXUm=T.xUm,this.hoverYUm=T.yUm,this.hoverLevel=this.level,this.level=a,await this.dev.configure(new kr({mode:So,flags:sc|rc|xa,outputRateHz:o.outputRateHz,loopMs:h,level:a,trapMode:xi(r),palette:[[255,255,255]],rateInitial:0,rateTarget:p,rateRampMs:Math.trunc(ys*1e3)})),this.plan=null,this.runSince=performance.now()/1e3,this.state="running";const x=s/Math.log(1/p),C=[[0,0]],R=performance.now();for(;!t.value&&!this.abort.value;){const y=(performance.now()-R)/1e3;let w;if(y<ys){const S=y/ys;w=p*S*S*(3-2*S)}else w=Math.min(p*Math.exp((y-ys)/x),1),await this.dev.rate(w,Math.trunc(Sc*1e3));if(C.push([y,w]),e.report?.(w*d),w>=1&&y>ys+s+1)break;await li(Sc*1e3)}if(this.abort.value)throw new Ce("aborted");if(!t.value)return await this.stopDrawing(),null;const L=Math.max(0,(performance.now()-R)/1e3-Cp);let I=0;for(let y=C.length-1;y>=0;y--)if(C[y][0]<=L){I=C[y][1];break}return await this.drop(),this.level=this.hoverLevel,I*d<.2*u?null:tp(c,I*d,l,a)}}const na=128,Ns=256;function Eo(i){if(i.phase.length!==tn||i.level.length!==tn)throw new Error(`hologram frame must carry ${tn} channels`)}function Lp(i){return(Math.round(i*Ns/(2*Math.PI))%Ns+Ns)%Ns}function Up(i,t={}){if(i.length===0)throw new Error("hologram synthesis needs at least one target");const e=Ml(t.coordinatesUm??null),n=e.count,s=t.levelScale??1,r=new Float64Array(n),o=new Float64Array(n),a=i.map(g=>g.xMm*.001),c=i.map(g=>g.yMm*.001),l=i.map(g=>g.zMm*.001),u=i.map(g=>g.weight===void 0?1:g.weight),h=e.xyz;for(let g=0;g<i.length;g++){const m=u[g];if(m!==0)for(let f=0;f<n;f++){const T=h[f*3]-a[g],E=h[f*3+1]-c[g],x=h[f*3+2]-l[g],C=Math.sqrt(T*T+E*E+x*x);if(C<1e-9)continue;const R=-ti*C;r[f]+=m*Math.cos(R),o[f]+=m*Math.sin(R)}}const d=new Uint8Array(tn),p=new Uint8Array(tn);let _=0;for(let g=0;g<u.length;g++)_+=Math.abs(u[g]);if(!(_>0))throw new Error("hologram synthesis needs a non-zero total weight");for(let g=0;g<n;g++){d[g]=Lp(Math.atan2(o[g],r[g]));const f=Math.hypot(r[g],o[g])/_*na*s;p[g]=Math.max(0,Math.min(na,Math.round(f)))}return{frame:{phase:d,level:p},quality:Op(i,{phase:d,level:p},e)}}function Dp(i,t,e){const n=i.length;if(n===0)return[];const s=new Float64Array(n);let r=0;for(let a=0;a<n;a++){const c=(a+1)%n;s[a]=Math.hypot(i[c]-i[a],t[c]-t[a]),r+=s[a]}if(!(r>0))return[[i[0],t[0]]];const o=[];for(let a=0;a<e;a++){const c=a/e*r;let l=0,u=0;for(;u<n-1&&l+s[u]<c;)l+=s[u],u++;const h=(u+1)%n,d=s[u]>0?Math.min(1,(c-l)/s[u]):0;o.push([i[u]+(i[h]-i[u])*d,t[u]+(t[h]-t[u])*d])}return o}function Ip(i,t,e={}){const n=bp(i,t),s=Math.max(8,Math.round(e.samples??64)),r=Dp(n.xMm,n.yMm,s),o=e.zMm??Mo(i),a=r.map(([c,l])=>({xMm:c,yMm:l,zMm:o}));return Up(a,e)}function Np(i,t,e){Eo(i),Eo(t);const n=Math.max(0,Math.min(1,e)),s=new Uint8Array(tn),r=new Uint8Array(tn);for(let o=0;o<tn;o++){let a=t.phase[o]-i.phase[o]|0;a>127?a-=256:a<-128&&(a+=256),s[o]=i.phase[o]+Math.round(a*n)&255,r[o]=Math.round(i.level[o]+(t.level[o]-i.level[o])*n)}return{phase:s,level:r}}function Fp(i){const t=[],e=Math.max(1,Math.floor(i.length/4e3));for(let s=0;s<i.length;s+=e)t.push(i[s]);t.sort((s,r)=>s-r);const n=s=>t[Math.min(t.length-1,Math.max(0,Math.floor(s*(t.length-1))))];return{lo:n(.02),hi:n(.98)}}function To(i,t,e,n,s,r){Eo(i);const o=e.length,a=t.count,c=t.xyz,l=new Float64Array(o);for(let u=0;u<o;u++){let h=0,d=0;for(let p=0;p<2;p++){const _=p===0?1:-1;for(let g=0;g<a;g++){const m=c[g*3],f=c[g*3+1],T=p===0?c[g*3+2]:2*r-c[g*3+2],E=e[u]-m,x=n[u]-f,C=s-T,R=Math.sqrt(E*E+x*x+C*C);if(R<1e-9)continue;const L=wo(_*C/R);if(L===0)continue;const I=i.phase[g]*2*Math.PI/Ns+ti*R,y=L*i.level[g]/na/R;h+=y*Math.cos(I),d+=y*Math.sin(I)}}l[u]=Math.hypot(h,d)}return l}function Op(i,t,e){const n=Math.max(24,Math.min(64,i.length*2)),r=80*.5,o=n*n,a=new Float64Array(o),c=new Float64Array(o);for(let x=0;x<n;x++)for(let C=0;C<n;C++){const R=x*n+C;a[R]=-r+2*r*C/(n-1),c[R]=-r+2*r*x/(n-1)}const l=(i[0]?.zMm??102)*.001,u=To(t,e,a,c,l,l);let h=0;for(let x=0;x<o;x++)h+=u[x];const d=h/o;let p=0;for(let x=0;x<o;x++)u[x]>p&&(p=u[x]);const _=Float64Array.from(i,x=>x.xMm*.001),g=Float64Array.from(i,x=>x.yMm*.001),m=To(t,e,_,g,l,l);let f=0,T=0;for(let x=0;x<m.length;x++)m[x]>f&&(f=m[x]),T+=m[x]*m[x];T/=Math.max(1,m.length);const E=na/Math.max(1e-9,l);return{peakToMean:d>0?p/d:0,energy:E>0?T/(E*E):0,sidelobeDb:f>0?20*Math.log10(d/f):-1/0}}function Bp(i,t){const e=Math.max(16,Math.round(t.grid)),n=t.extentMm*.5,s=Ml(null),r=t.tableDistanceMm??95,o=Zr+r-t.heightMm,a=new Float64Array(e*e),c=new Float64Array(e*e);for(let p=0;p<e;p++)for(let _=0;_<e;_++){const g=p*e+_;a[g]=(-n+2*n*_/(e-1))*.001,c[g]=(-n+2*n*p/(e-1))*.001}const l=To(i,s,a,c,o*.001,(Zr+r)*.001),u=new Float32Array(e*e);for(let p=0;p<u.length;p++)u[p]=l[p]*l[p];const h=Fp(u),d=Math.max(h.hi-h.lo,1e-12);for(let p=0;p<u.length;p++)u[p]=Math.max(0,Math.min(1,(u[p]-h.lo)/d));return{width:e,height:e,values:u,xMin:-n,xMax:n,yMin:-n,yMax:n}}const Sl="179",rs={ROTATE:0,DOLLY:1,PAN:2},is={ROTATE:0,PAN:1,DOLLY_PAN:2,DOLLY_ROTATE:3},zp=0,bc=1,kp=2,yu=1,Hp=2,Fn=3,si=0,qe=1,dn=2,ei=0,as=1,xn=2,wc=3,Ec=4,Gp=5,gi=100,Vp=101,Wp=102,Xp=103,$p=104,Yp=200,qp=201,jp=202,Kp=203,Ao=204,Ro=205,Zp=206,Jp=207,Qp=208,tm=209,em=210,nm=211,im=212,sm=213,rm=214,Co=0,Po=1,Lo=2,us=3,Uo=4,Do=5,Io=6,No=7,Su=0,am=1,om=2,ni=0,lm=1,cm=2,hm=3,bu=4,um=5,dm=6,fm=7,wu=300,ds=301,fs=302,Fo=303,Oo=304,da=306,Bo=1e3,yi=1001,zo=1002,en=1003,pm=1004,er=1005,ln=1006,Ea=1007,Si=1008,Tn=1009,Eu=1010,Tu=1011,Ws=1012,bl=1013,wi=1014,bn=1015,Ks=1016,wl=1017,El=1018,Xs=1020,Au=35902,Ru=1021,Cu=1022,pn=1023,$s=1026,Ys=1027,Tl=1028,Al=1029,Pu=1030,Rl=1031,Cl=1033,Hr=33776,Gr=33777,Vr=33778,Wr=33779,ko=35840,Ho=35841,Go=35842,Vo=35843,Wo=36196,Xo=37492,$o=37496,Yo=37808,qo=37809,jo=37810,Ko=37811,Zo=37812,Jo=37813,Qo=37814,tl=37815,el=37816,nl=37817,il=37818,sl=37819,rl=37820,al=37821,Xr=36492,ol=36494,ll=36495,Lu=36283,cl=36284,hl=36285,ul=36286,mm=3200,gm=3201,Uu=0,_m=1,Jn="",ze="srgb",ps="srgb-linear",ia="linear",ee="srgb",Ci=7680,Tc=519,vm=512,Mm=513,xm=514,Du=515,ym=516,Sm=517,bm=518,wm=519,dl=35044,Ac="300 es",wn=2e3,sa=2001;class Ai{addEventListener(t,e){this._listeners===void 0&&(this._listeners={});const n=this._listeners;n[t]===void 0&&(n[t]=[]),n[t].indexOf(e)===-1&&n[t].push(e)}hasEventListener(t,e){const n=this._listeners;return n===void 0?!1:n[t]!==void 0&&n[t].indexOf(e)!==-1}removeEventListener(t,e){const n=this._listeners;if(n===void 0)return;const s=n[t];if(s!==void 0){const r=s.indexOf(e);r!==-1&&s.splice(r,1)}}dispatchEvent(t){const e=this._listeners;if(e===void 0)return;const n=e[t.type];if(n!==void 0){t.target=this;const s=n.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,t);t.target=null}}}const Fe=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"];let Rc=1234567;const Hs=Math.PI/180,qs=180/Math.PI;function zn(){const i=Math.random()*4294967295|0,t=Math.random()*4294967295|0,e=Math.random()*4294967295|0,n=Math.random()*4294967295|0;return(Fe[i&255]+Fe[i>>8&255]+Fe[i>>16&255]+Fe[i>>24&255]+"-"+Fe[t&255]+Fe[t>>8&255]+"-"+Fe[t>>16&15|64]+Fe[t>>24&255]+"-"+Fe[e&63|128]+Fe[e>>8&255]+"-"+Fe[e>>16&255]+Fe[e>>24&255]+Fe[n&255]+Fe[n>>8&255]+Fe[n>>16&255]+Fe[n>>24&255]).toLowerCase()}function Dt(i,t,e){return Math.max(t,Math.min(e,i))}function Pl(i,t){return(i%t+t)%t}function Em(i,t,e,n,s){return n+(i-t)*(s-n)/(e-t)}function Tm(i,t,e){return i!==t?(e-i)/(t-i):0}function Gs(i,t,e){return(1-e)*i+e*t}function Am(i,t,e,n){return Gs(i,t,1-Math.exp(-e*n))}function Rm(i,t=1){return t-Math.abs(Pl(i,t*2)-t)}function Cm(i,t,e){return i<=t?0:i>=e?1:(i=(i-t)/(e-t),i*i*(3-2*i))}function Pm(i,t,e){return i<=t?0:i>=e?1:(i=(i-t)/(e-t),i*i*i*(i*(i*6-15)+10))}function Lm(i,t){return i+Math.floor(Math.random()*(t-i+1))}function Um(i,t){return i+Math.random()*(t-i)}function Dm(i){return i*(.5-Math.random())}function Im(i){i!==void 0&&(Rc=i);let t=Rc+=1831565813;return t=Math.imul(t^t>>>15,t|1),t^=t+Math.imul(t^t>>>7,t|61),((t^t>>>14)>>>0)/4294967296}function Nm(i){return i*Hs}function Fm(i){return i*qs}function Om(i){return(i&i-1)===0&&i!==0}function Bm(i){return Math.pow(2,Math.ceil(Math.log(i)/Math.LN2))}function zm(i){return Math.pow(2,Math.floor(Math.log(i)/Math.LN2))}function km(i,t,e,n,s){const r=Math.cos,o=Math.sin,a=r(e/2),c=o(e/2),l=r((t+n)/2),u=o((t+n)/2),h=r((t-n)/2),d=o((t-n)/2),p=r((n-t)/2),_=o((n-t)/2);switch(s){case"XYX":i.set(a*u,c*h,c*d,a*l);break;case"YZY":i.set(c*d,a*u,c*h,a*l);break;case"ZXZ":i.set(c*h,c*d,a*u,a*l);break;case"XZX":i.set(a*u,c*_,c*p,a*l);break;case"YXY":i.set(c*p,a*u,c*_,a*l);break;case"ZYZ":i.set(c*_,c*p,a*u,a*l);break;default:console.warn("THREE.MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+s)}}function fn(i,t){switch(t.constructor){case Float32Array:return i;case Uint32Array:return i/4294967295;case Uint16Array:return i/65535;case Uint8Array:return i/255;case Int32Array:return Math.max(i/2147483647,-1);case Int16Array:return Math.max(i/32767,-1);case Int8Array:return Math.max(i/127,-1);default:throw new Error("Invalid component type.")}}function Qt(i,t){switch(t.constructor){case Float32Array:return i;case Uint32Array:return Math.round(i*4294967295);case Uint16Array:return Math.round(i*65535);case Uint8Array:return Math.round(i*255);case Int32Array:return Math.round(i*2147483647);case Int16Array:return Math.round(i*32767);case Int8Array:return Math.round(i*127);default:throw new Error("Invalid component type.")}}const Iu={DEG2RAD:Hs,RAD2DEG:qs,generateUUID:zn,clamp:Dt,euclideanModulo:Pl,mapLinear:Em,inverseLerp:Tm,lerp:Gs,damp:Am,pingpong:Rm,smoothstep:Cm,smootherstep:Pm,randInt:Lm,randFloat:Um,randFloatSpread:Dm,seededRandom:Im,degToRad:Nm,radToDeg:Fm,isPowerOfTwo:Om,ceilPowerOfTwo:Bm,floorPowerOfTwo:zm,setQuaternionFromProperEuler:km,normalize:Qt,denormalize:fn};class wt{constructor(t=0,e=0){wt.prototype.isVector2=!0,this.x=t,this.y=e}get width(){return this.x}set width(t){this.x=t}get height(){return this.y}set height(t){this.y=t}set(t,e){return this.x=t,this.y=e,this}setScalar(t){return this.x=t,this.y=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;default:throw new Error("index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;default:throw new Error("index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y)}copy(t){return this.x=t.x,this.y=t.y,this}add(t){return this.x+=t.x,this.y+=t.y,this}addScalar(t){return this.x+=t,this.y+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this}subScalar(t){return this.x-=t,this.y-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this}multiply(t){return this.x*=t.x,this.y*=t.y,this}multiplyScalar(t){return this.x*=t,this.y*=t,this}divide(t){return this.x/=t.x,this.y/=t.y,this}divideScalar(t){return this.multiplyScalar(1/t)}applyMatrix3(t){const e=this.x,n=this.y,s=t.elements;return this.x=s[0]*e+s[3]*n+s[6],this.y=s[1]*e+s[4]*n+s[7],this}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this}clamp(t,e){return this.x=Dt(this.x,t.x,e.x),this.y=Dt(this.y,t.y,e.y),this}clampScalar(t,e){return this.x=Dt(this.x,t,e),this.y=Dt(this.y,t,e),this}clampLength(t,e){const n=this.length();return this.divideScalar(n||1).multiplyScalar(Dt(n,t,e))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(t){return this.x*t.x+this.y*t.y}cross(t){return this.x*t.y-this.y*t.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(t){const e=Math.sqrt(this.lengthSq()*t.lengthSq());if(e===0)return Math.PI/2;const n=this.dot(t)/e;return Math.acos(Dt(n,-1,1))}distanceTo(t){return Math.sqrt(this.distanceToSquared(t))}distanceToSquared(t){const e=this.x-t.x,n=this.y-t.y;return e*e+n*n}manhattanDistanceTo(t){return Math.abs(this.x-t.x)+Math.abs(this.y-t.y)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this}lerpVectors(t,e,n){return this.x=t.x+(e.x-t.x)*n,this.y=t.y+(e.y-t.y)*n,this}equals(t){return t.x===this.x&&t.y===this.y}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this}rotateAround(t,e){const n=Math.cos(e),s=Math.sin(e),r=this.x-t.x,o=this.y-t.y;return this.x=r*n-o*s+t.x,this.y=r*s+o*n+t.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}}class Ei{constructor(t=0,e=0,n=0,s=1){this.isQuaternion=!0,this._x=t,this._y=e,this._z=n,this._w=s}static slerpFlat(t,e,n,s,r,o,a){let c=n[s+0],l=n[s+1],u=n[s+2],h=n[s+3];const d=r[o+0],p=r[o+1],_=r[o+2],g=r[o+3];if(a===0){t[e+0]=c,t[e+1]=l,t[e+2]=u,t[e+3]=h;return}if(a===1){t[e+0]=d,t[e+1]=p,t[e+2]=_,t[e+3]=g;return}if(h!==g||c!==d||l!==p||u!==_){let m=1-a;const f=c*d+l*p+u*_+h*g,T=f>=0?1:-1,E=1-f*f;if(E>Number.EPSILON){const C=Math.sqrt(E),R=Math.atan2(C,f*T);m=Math.sin(m*R)/C,a=Math.sin(a*R)/C}const x=a*T;if(c=c*m+d*x,l=l*m+p*x,u=u*m+_*x,h=h*m+g*x,m===1-a){const C=1/Math.sqrt(c*c+l*l+u*u+h*h);c*=C,l*=C,u*=C,h*=C}}t[e]=c,t[e+1]=l,t[e+2]=u,t[e+3]=h}static multiplyQuaternionsFlat(t,e,n,s,r,o){const a=n[s],c=n[s+1],l=n[s+2],u=n[s+3],h=r[o],d=r[o+1],p=r[o+2],_=r[o+3];return t[e]=a*_+u*h+c*p-l*d,t[e+1]=c*_+u*d+l*h-a*p,t[e+2]=l*_+u*p+a*d-c*h,t[e+3]=u*_-a*h-c*d-l*p,t}get x(){return this._x}set x(t){this._x=t,this._onChangeCallback()}get y(){return this._y}set y(t){this._y=t,this._onChangeCallback()}get z(){return this._z}set z(t){this._z=t,this._onChangeCallback()}get w(){return this._w}set w(t){this._w=t,this._onChangeCallback()}set(t,e,n,s){return this._x=t,this._y=e,this._z=n,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(t){return this._x=t.x,this._y=t.y,this._z=t.z,this._w=t.w,this._onChangeCallback(),this}setFromEuler(t,e=!0){const n=t._x,s=t._y,r=t._z,o=t._order,a=Math.cos,c=Math.sin,l=a(n/2),u=a(s/2),h=a(r/2),d=c(n/2),p=c(s/2),_=c(r/2);switch(o){case"XYZ":this._x=d*u*h+l*p*_,this._y=l*p*h-d*u*_,this._z=l*u*_+d*p*h,this._w=l*u*h-d*p*_;break;case"YXZ":this._x=d*u*h+l*p*_,this._y=l*p*h-d*u*_,this._z=l*u*_-d*p*h,this._w=l*u*h+d*p*_;break;case"ZXY":this._x=d*u*h-l*p*_,this._y=l*p*h+d*u*_,this._z=l*u*_+d*p*h,this._w=l*u*h-d*p*_;break;case"ZYX":this._x=d*u*h-l*p*_,this._y=l*p*h+d*u*_,this._z=l*u*_-d*p*h,this._w=l*u*h+d*p*_;break;case"YZX":this._x=d*u*h+l*p*_,this._y=l*p*h+d*u*_,this._z=l*u*_-d*p*h,this._w=l*u*h-d*p*_;break;case"XZY":this._x=d*u*h-l*p*_,this._y=l*p*h-d*u*_,this._z=l*u*_+d*p*h,this._w=l*u*h+d*p*_;break;default:console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: "+o)}return e===!0&&this._onChangeCallback(),this}setFromAxisAngle(t,e){const n=e/2,s=Math.sin(n);return this._x=t.x*s,this._y=t.y*s,this._z=t.z*s,this._w=Math.cos(n),this._onChangeCallback(),this}setFromRotationMatrix(t){const e=t.elements,n=e[0],s=e[4],r=e[8],o=e[1],a=e[5],c=e[9],l=e[2],u=e[6],h=e[10],d=n+a+h;if(d>0){const p=.5/Math.sqrt(d+1);this._w=.25/p,this._x=(u-c)*p,this._y=(r-l)*p,this._z=(o-s)*p}else if(n>a&&n>h){const p=2*Math.sqrt(1+n-a-h);this._w=(u-c)/p,this._x=.25*p,this._y=(s+o)/p,this._z=(r+l)/p}else if(a>h){const p=2*Math.sqrt(1+a-n-h);this._w=(r-l)/p,this._x=(s+o)/p,this._y=.25*p,this._z=(c+u)/p}else{const p=2*Math.sqrt(1+h-n-a);this._w=(o-s)/p,this._x=(r+l)/p,this._y=(c+u)/p,this._z=.25*p}return this._onChangeCallback(),this}setFromUnitVectors(t,e){let n=t.dot(e)+1;return n<1e-8?(n=0,Math.abs(t.x)>Math.abs(t.z)?(this._x=-t.y,this._y=t.x,this._z=0,this._w=n):(this._x=0,this._y=-t.z,this._z=t.y,this._w=n)):(this._x=t.y*e.z-t.z*e.y,this._y=t.z*e.x-t.x*e.z,this._z=t.x*e.y-t.y*e.x,this._w=n),this.normalize()}angleTo(t){return 2*Math.acos(Math.abs(Dt(this.dot(t),-1,1)))}rotateTowards(t,e){const n=this.angleTo(t);if(n===0)return this;const s=Math.min(1,e/n);return this.slerp(t,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(t){return this._x*t._x+this._y*t._y+this._z*t._z+this._w*t._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let t=this.length();return t===0?(this._x=0,this._y=0,this._z=0,this._w=1):(t=1/t,this._x=this._x*t,this._y=this._y*t,this._z=this._z*t,this._w=this._w*t),this._onChangeCallback(),this}multiply(t){return this.multiplyQuaternions(this,t)}premultiply(t){return this.multiplyQuaternions(t,this)}multiplyQuaternions(t,e){const n=t._x,s=t._y,r=t._z,o=t._w,a=e._x,c=e._y,l=e._z,u=e._w;return this._x=n*u+o*a+s*l-r*c,this._y=s*u+o*c+r*a-n*l,this._z=r*u+o*l+n*c-s*a,this._w=o*u-n*a-s*c-r*l,this._onChangeCallback(),this}slerp(t,e){if(e===0)return this;if(e===1)return this.copy(t);const n=this._x,s=this._y,r=this._z,o=this._w;let a=o*t._w+n*t._x+s*t._y+r*t._z;if(a<0?(this._w=-t._w,this._x=-t._x,this._y=-t._y,this._z=-t._z,a=-a):this.copy(t),a>=1)return this._w=o,this._x=n,this._y=s,this._z=r,this;const c=1-a*a;if(c<=Number.EPSILON){const p=1-e;return this._w=p*o+e*this._w,this._x=p*n+e*this._x,this._y=p*s+e*this._y,this._z=p*r+e*this._z,this.normalize(),this}const l=Math.sqrt(c),u=Math.atan2(l,a),h=Math.sin((1-e)*u)/l,d=Math.sin(e*u)/l;return this._w=o*h+this._w*d,this._x=n*h+this._x*d,this._y=s*h+this._y*d,this._z=r*h+this._z*d,this._onChangeCallback(),this}slerpQuaternions(t,e,n){return this.copy(t).slerp(e,n)}random(){const t=2*Math.PI*Math.random(),e=2*Math.PI*Math.random(),n=Math.random(),s=Math.sqrt(1-n),r=Math.sqrt(n);return this.set(s*Math.sin(t),s*Math.cos(t),r*Math.sin(e),r*Math.cos(e))}equals(t){return t._x===this._x&&t._y===this._y&&t._z===this._z&&t._w===this._w}fromArray(t,e=0){return this._x=t[e],this._y=t[e+1],this._z=t[e+2],this._w=t[e+3],this._onChangeCallback(),this}toArray(t=[],e=0){return t[e]=this._x,t[e+1]=this._y,t[e+2]=this._z,t[e+3]=this._w,t}fromBufferAttribute(t,e){return this._x=t.getX(e),this._y=t.getY(e),this._z=t.getZ(e),this._w=t.getW(e),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(t){return this._onChangeCallback=t,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}}class P{constructor(t=0,e=0,n=0){P.prototype.isVector3=!0,this.x=t,this.y=e,this.z=n}set(t,e,n){return n===void 0&&(n=this.z),this.x=t,this.y=e,this.z=n,this}setScalar(t){return this.x=t,this.y=t,this.z=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setZ(t){return this.z=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;case 2:this.z=e;break;default:throw new Error("index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(t){return this.x=t.x,this.y=t.y,this.z=t.z,this}add(t){return this.x+=t.x,this.y+=t.y,this.z+=t.z,this}addScalar(t){return this.x+=t,this.y+=t,this.z+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this.z=t.z+e.z,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this.z+=t.z*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this.z-=t.z,this}subScalar(t){return this.x-=t,this.y-=t,this.z-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this.z=t.z-e.z,this}multiply(t){return this.x*=t.x,this.y*=t.y,this.z*=t.z,this}multiplyScalar(t){return this.x*=t,this.y*=t,this.z*=t,this}multiplyVectors(t,e){return this.x=t.x*e.x,this.y=t.y*e.y,this.z=t.z*e.z,this}applyEuler(t){return this.applyQuaternion(Cc.setFromEuler(t))}applyAxisAngle(t,e){return this.applyQuaternion(Cc.setFromAxisAngle(t,e))}applyMatrix3(t){const e=this.x,n=this.y,s=this.z,r=t.elements;return this.x=r[0]*e+r[3]*n+r[6]*s,this.y=r[1]*e+r[4]*n+r[7]*s,this.z=r[2]*e+r[5]*n+r[8]*s,this}applyNormalMatrix(t){return this.applyMatrix3(t).normalize()}applyMatrix4(t){const e=this.x,n=this.y,s=this.z,r=t.elements,o=1/(r[3]*e+r[7]*n+r[11]*s+r[15]);return this.x=(r[0]*e+r[4]*n+r[8]*s+r[12])*o,this.y=(r[1]*e+r[5]*n+r[9]*s+r[13])*o,this.z=(r[2]*e+r[6]*n+r[10]*s+r[14])*o,this}applyQuaternion(t){const e=this.x,n=this.y,s=this.z,r=t.x,o=t.y,a=t.z,c=t.w,l=2*(o*s-a*n),u=2*(a*e-r*s),h=2*(r*n-o*e);return this.x=e+c*l+o*h-a*u,this.y=n+c*u+a*l-r*h,this.z=s+c*h+r*u-o*l,this}project(t){return this.applyMatrix4(t.matrixWorldInverse).applyMatrix4(t.projectionMatrix)}unproject(t){return this.applyMatrix4(t.projectionMatrixInverse).applyMatrix4(t.matrixWorld)}transformDirection(t){const e=this.x,n=this.y,s=this.z,r=t.elements;return this.x=r[0]*e+r[4]*n+r[8]*s,this.y=r[1]*e+r[5]*n+r[9]*s,this.z=r[2]*e+r[6]*n+r[10]*s,this.normalize()}divide(t){return this.x/=t.x,this.y/=t.y,this.z/=t.z,this}divideScalar(t){return this.multiplyScalar(1/t)}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this.z=Math.min(this.z,t.z),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this.z=Math.max(this.z,t.z),this}clamp(t,e){return this.x=Dt(this.x,t.x,e.x),this.y=Dt(this.y,t.y,e.y),this.z=Dt(this.z,t.z,e.z),this}clampScalar(t,e){return this.x=Dt(this.x,t,e),this.y=Dt(this.y,t,e),this.z=Dt(this.z,t,e),this}clampLength(t,e){const n=this.length();return this.divideScalar(n||1).multiplyScalar(Dt(n,t,e))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(t){return this.x*t.x+this.y*t.y+this.z*t.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this.z+=(t.z-this.z)*e,this}lerpVectors(t,e,n){return this.x=t.x+(e.x-t.x)*n,this.y=t.y+(e.y-t.y)*n,this.z=t.z+(e.z-t.z)*n,this}cross(t){return this.crossVectors(this,t)}crossVectors(t,e){const n=t.x,s=t.y,r=t.z,o=e.x,a=e.y,c=e.z;return this.x=s*c-r*a,this.y=r*o-n*c,this.z=n*a-s*o,this}projectOnVector(t){const e=t.lengthSq();if(e===0)return this.set(0,0,0);const n=t.dot(this)/e;return this.copy(t).multiplyScalar(n)}projectOnPlane(t){return Ta.copy(this).projectOnVector(t),this.sub(Ta)}reflect(t){return this.sub(Ta.copy(t).multiplyScalar(2*this.dot(t)))}angleTo(t){const e=Math.sqrt(this.lengthSq()*t.lengthSq());if(e===0)return Math.PI/2;const n=this.dot(t)/e;return Math.acos(Dt(n,-1,1))}distanceTo(t){return Math.sqrt(this.distanceToSquared(t))}distanceToSquared(t){const e=this.x-t.x,n=this.y-t.y,s=this.z-t.z;return e*e+n*n+s*s}manhattanDistanceTo(t){return Math.abs(this.x-t.x)+Math.abs(this.y-t.y)+Math.abs(this.z-t.z)}setFromSpherical(t){return this.setFromSphericalCoords(t.radius,t.phi,t.theta)}setFromSphericalCoords(t,e,n){const s=Math.sin(e)*t;return this.x=s*Math.sin(n),this.y=Math.cos(e)*t,this.z=s*Math.cos(n),this}setFromCylindrical(t){return this.setFromCylindricalCoords(t.radius,t.theta,t.y)}setFromCylindricalCoords(t,e,n){return this.x=t*Math.sin(e),this.y=n,this.z=t*Math.cos(e),this}setFromMatrixPosition(t){const e=t.elements;return this.x=e[12],this.y=e[13],this.z=e[14],this}setFromMatrixScale(t){const e=this.setFromMatrixColumn(t,0).length(),n=this.setFromMatrixColumn(t,1).length(),s=this.setFromMatrixColumn(t,2).length();return this.x=e,this.y=n,this.z=s,this}setFromMatrixColumn(t,e){return this.fromArray(t.elements,e*4)}setFromMatrix3Column(t,e){return this.fromArray(t.elements,e*3)}setFromEuler(t){return this.x=t._x,this.y=t._y,this.z=t._z,this}setFromColor(t){return this.x=t.r,this.y=t.g,this.z=t.b,this}equals(t){return t.x===this.x&&t.y===this.y&&t.z===this.z}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this.z=t[e+2],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t[e+2]=this.z,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this.z=t.getZ(e),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){const t=Math.random()*Math.PI*2,e=Math.random()*2-1,n=Math.sqrt(1-e*e);return this.x=n*Math.cos(t),this.y=e,this.z=n*Math.sin(t),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}}const Ta=new P,Cc=new Ei;class Bt{constructor(t,e,n,s,r,o,a,c,l){Bt.prototype.isMatrix3=!0,this.elements=[1,0,0,0,1,0,0,0,1],t!==void 0&&this.set(t,e,n,s,r,o,a,c,l)}set(t,e,n,s,r,o,a,c,l){const u=this.elements;return u[0]=t,u[1]=s,u[2]=a,u[3]=e,u[4]=r,u[5]=c,u[6]=n,u[7]=o,u[8]=l,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(t){const e=this.elements,n=t.elements;return e[0]=n[0],e[1]=n[1],e[2]=n[2],e[3]=n[3],e[4]=n[4],e[5]=n[5],e[6]=n[6],e[7]=n[7],e[8]=n[8],this}extractBasis(t,e,n){return t.setFromMatrix3Column(this,0),e.setFromMatrix3Column(this,1),n.setFromMatrix3Column(this,2),this}setFromMatrix4(t){const e=t.elements;return this.set(e[0],e[4],e[8],e[1],e[5],e[9],e[2],e[6],e[10]),this}multiply(t){return this.multiplyMatrices(this,t)}premultiply(t){return this.multiplyMatrices(t,this)}multiplyMatrices(t,e){const n=t.elements,s=e.elements,r=this.elements,o=n[0],a=n[3],c=n[6],l=n[1],u=n[4],h=n[7],d=n[2],p=n[5],_=n[8],g=s[0],m=s[3],f=s[6],T=s[1],E=s[4],x=s[7],C=s[2],R=s[5],L=s[8];return r[0]=o*g+a*T+c*C,r[3]=o*m+a*E+c*R,r[6]=o*f+a*x+c*L,r[1]=l*g+u*T+h*C,r[4]=l*m+u*E+h*R,r[7]=l*f+u*x+h*L,r[2]=d*g+p*T+_*C,r[5]=d*m+p*E+_*R,r[8]=d*f+p*x+_*L,this}multiplyScalar(t){const e=this.elements;return e[0]*=t,e[3]*=t,e[6]*=t,e[1]*=t,e[4]*=t,e[7]*=t,e[2]*=t,e[5]*=t,e[8]*=t,this}determinant(){const t=this.elements,e=t[0],n=t[1],s=t[2],r=t[3],o=t[4],a=t[5],c=t[6],l=t[7],u=t[8];return e*o*u-e*a*l-n*r*u+n*a*c+s*r*l-s*o*c}invert(){const t=this.elements,e=t[0],n=t[1],s=t[2],r=t[3],o=t[4],a=t[5],c=t[6],l=t[7],u=t[8],h=u*o-a*l,d=a*c-u*r,p=l*r-o*c,_=e*h+n*d+s*p;if(_===0)return this.set(0,0,0,0,0,0,0,0,0);const g=1/_;return t[0]=h*g,t[1]=(s*l-u*n)*g,t[2]=(a*n-s*o)*g,t[3]=d*g,t[4]=(u*e-s*c)*g,t[5]=(s*r-a*e)*g,t[6]=p*g,t[7]=(n*c-l*e)*g,t[8]=(o*e-n*r)*g,this}transpose(){let t;const e=this.elements;return t=e[1],e[1]=e[3],e[3]=t,t=e[2],e[2]=e[6],e[6]=t,t=e[5],e[5]=e[7],e[7]=t,this}getNormalMatrix(t){return this.setFromMatrix4(t).invert().transpose()}transposeIntoArray(t){const e=this.elements;return t[0]=e[0],t[1]=e[3],t[2]=e[6],t[3]=e[1],t[4]=e[4],t[5]=e[7],t[6]=e[2],t[7]=e[5],t[8]=e[8],this}setUvTransform(t,e,n,s,r,o,a){const c=Math.cos(r),l=Math.sin(r);return this.set(n*c,n*l,-n*(c*o+l*a)+o+t,-s*l,s*c,-s*(-l*o+c*a)+a+e,0,0,1),this}scale(t,e){return this.premultiply(Aa.makeScale(t,e)),this}rotate(t){return this.premultiply(Aa.makeRotation(-t)),this}translate(t,e){return this.premultiply(Aa.makeTranslation(t,e)),this}makeTranslation(t,e){return t.isVector2?this.set(1,0,t.x,0,1,t.y,0,0,1):this.set(1,0,t,0,1,e,0,0,1),this}makeRotation(t){const e=Math.cos(t),n=Math.sin(t);return this.set(e,-n,0,n,e,0,0,0,1),this}makeScale(t,e){return this.set(t,0,0,0,e,0,0,0,1),this}equals(t){const e=this.elements,n=t.elements;for(let s=0;s<9;s++)if(e[s]!==n[s])return!1;return!0}fromArray(t,e=0){for(let n=0;n<9;n++)this.elements[n]=t[n+e];return this}toArray(t=[],e=0){const n=this.elements;return t[e]=n[0],t[e+1]=n[1],t[e+2]=n[2],t[e+3]=n[3],t[e+4]=n[4],t[e+5]=n[5],t[e+6]=n[6],t[e+7]=n[7],t[e+8]=n[8],t}clone(){return new this.constructor().fromArray(this.elements)}}const Aa=new Bt;function Nu(i){for(let t=i.length-1;t>=0;--t)if(i[t]>=65535)return!0;return!1}function ra(i){return document.createElementNS("http://www.w3.org/1999/xhtml",i)}function Hm(){const i=ra("canvas");return i.style.display="block",i}const Pc={};function os(i){i in Pc||(Pc[i]=!0,console.warn(i))}function Gm(i,t,e){return new Promise(function(n,s){function r(){switch(i.clientWaitSync(t,i.SYNC_FLUSH_COMMANDS_BIT,0)){case i.WAIT_FAILED:s();break;case i.TIMEOUT_EXPIRED:setTimeout(r,e);break;default:n()}}setTimeout(r,e)})}const Lc=new Bt().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),Uc=new Bt().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function Vm(){const i={enabled:!0,workingColorSpace:ps,spaces:{},convert:function(s,r,o){return this.enabled===!1||r===o||!r||!o||(this.spaces[r].transfer===ee&&(s.r=kn(s.r),s.g=kn(s.g),s.b=kn(s.b)),this.spaces[r].primaries!==this.spaces[o].primaries&&(s.applyMatrix3(this.spaces[r].toXYZ),s.applyMatrix3(this.spaces[o].fromXYZ)),this.spaces[o].transfer===ee&&(s.r=ls(s.r),s.g=ls(s.g),s.b=ls(s.b))),s},workingToColorSpace:function(s,r){return this.convert(s,this.workingColorSpace,r)},colorSpaceToWorking:function(s,r){return this.convert(s,r,this.workingColorSpace)},getPrimaries:function(s){return this.spaces[s].primaries},getTransfer:function(s){return s===Jn?ia:this.spaces[s].transfer},getLuminanceCoefficients:function(s,r=this.workingColorSpace){return s.fromArray(this.spaces[r].luminanceCoefficients)},define:function(s){Object.assign(this.spaces,s)},_getMatrix:function(s,r,o){return s.copy(this.spaces[r].toXYZ).multiply(this.spaces[o].fromXYZ)},_getDrawingBufferColorSpace:function(s){return this.spaces[s].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(s=this.workingColorSpace){return this.spaces[s].workingColorSpaceConfig.unpackColorSpace},fromWorkingColorSpace:function(s,r){return os("THREE.ColorManagement: .fromWorkingColorSpace() has been renamed to .workingToColorSpace()."),i.workingToColorSpace(s,r)},toWorkingColorSpace:function(s,r){return os("THREE.ColorManagement: .toWorkingColorSpace() has been renamed to .colorSpaceToWorking()."),i.colorSpaceToWorking(s,r)}},t=[.64,.33,.3,.6,.15,.06],e=[.2126,.7152,.0722],n=[.3127,.329];return i.define({[ps]:{primaries:t,whitePoint:n,transfer:ia,toXYZ:Lc,fromXYZ:Uc,luminanceCoefficients:e,workingColorSpaceConfig:{unpackColorSpace:ze},outputColorSpaceConfig:{drawingBufferColorSpace:ze}},[ze]:{primaries:t,whitePoint:n,transfer:ee,toXYZ:Lc,fromXYZ:Uc,luminanceCoefficients:e,outputColorSpaceConfig:{drawingBufferColorSpace:ze}}}),i}const qt=Vm();function kn(i){return i<.04045?i*.0773993808:Math.pow(i*.9478672986+.0521327014,2.4)}function ls(i){return i<.0031308?i*12.92:1.055*Math.pow(i,.41666)-.055}let Pi;class Wm{static getDataURL(t,e="image/png"){if(/^data:/i.test(t.src)||typeof HTMLCanvasElement>"u")return t.src;let n;if(t instanceof HTMLCanvasElement)n=t;else{Pi===void 0&&(Pi=ra("canvas")),Pi.width=t.width,Pi.height=t.height;const s=Pi.getContext("2d");t instanceof ImageData?s.putImageData(t,0,0):s.drawImage(t,0,0,t.width,t.height),n=Pi}return n.toDataURL(e)}static sRGBToLinear(t){if(typeof HTMLImageElement<"u"&&t instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&t instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&t instanceof ImageBitmap){const e=ra("canvas");e.width=t.width,e.height=t.height;const n=e.getContext("2d");n.drawImage(t,0,0,t.width,t.height);const s=n.getImageData(0,0,t.width,t.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=kn(r[o]/255)*255;return n.putImageData(s,0,0),e}else if(t.data){const e=t.data.slice(0);for(let n=0;n<e.length;n++)e instanceof Uint8Array||e instanceof Uint8ClampedArray?e[n]=Math.floor(kn(e[n]/255)*255):e[n]=kn(e[n]);return{data:e,width:t.width,height:t.height}}else return console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),t}}let Xm=0;class Ll{constructor(t=null){this.isSource=!0,Object.defineProperty(this,"id",{value:Xm++}),this.uuid=zn(),this.data=t,this.dataReady=!0,this.version=0}getSize(t){const e=this.data;return e instanceof HTMLVideoElement?t.set(e.videoWidth,e.videoHeight,0):e instanceof VideoFrame?t.set(e.displayHeight,e.displayWidth,0):e!==null?t.set(e.width,e.height,e.depth||0):t.set(0,0,0),t}set needsUpdate(t){t===!0&&this.version++}toJSON(t){const e=t===void 0||typeof t=="string";if(!e&&t.images[this.uuid]!==void 0)return t.images[this.uuid];const n={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,a=s.length;o<a;o++)s[o].isDataTexture?r.push(Ra(s[o].image)):r.push(Ra(s[o]))}else r=Ra(s);n.url=r}return e||(t.images[this.uuid]=n),n}}function Ra(i){return typeof HTMLImageElement<"u"&&i instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&i instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&i instanceof ImageBitmap?Wm.getDataURL(i):i.data?{data:Array.from(i.data),width:i.width,height:i.height,type:i.data.constructor.name}:(console.warn("THREE.Texture: Unable to serialize Texture."),{})}let $m=0;const Ca=new P;class Ne extends Ai{constructor(t=Ne.DEFAULT_IMAGE,e=Ne.DEFAULT_MAPPING,n=yi,s=yi,r=ln,o=Si,a=pn,c=Tn,l=Ne.DEFAULT_ANISOTROPY,u=Jn){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:$m++}),this.uuid=zn(),this.name="",this.source=new Ll(t),this.mipmaps=[],this.mapping=e,this.channel=0,this.wrapS=n,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=l,this.format=a,this.internalFormat=null,this.type=c,this.offset=new wt(0,0),this.repeat=new wt(1,1),this.center=new wt(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new Bt,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=u,this.userData={},this.updateRanges=[],this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.isArrayTexture=!!(t&&t.depth&&t.depth>1),this.pmremVersion=0}get width(){return this.source.getSize(Ca).x}get height(){return this.source.getSize(Ca).y}get depth(){return this.source.getSize(Ca).z}get image(){return this.source.data}set image(t=null){this.source.data=t}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}addUpdateRange(t,e){this.updateRanges.push({start:t,count:e})}clearUpdateRanges(){this.updateRanges.length=0}clone(){return new this.constructor().copy(this)}copy(t){return this.name=t.name,this.source=t.source,this.mipmaps=t.mipmaps.slice(0),this.mapping=t.mapping,this.channel=t.channel,this.wrapS=t.wrapS,this.wrapT=t.wrapT,this.magFilter=t.magFilter,this.minFilter=t.minFilter,this.anisotropy=t.anisotropy,this.format=t.format,this.internalFormat=t.internalFormat,this.type=t.type,this.offset.copy(t.offset),this.repeat.copy(t.repeat),this.center.copy(t.center),this.rotation=t.rotation,this.matrixAutoUpdate=t.matrixAutoUpdate,this.matrix.copy(t.matrix),this.generateMipmaps=t.generateMipmaps,this.premultiplyAlpha=t.premultiplyAlpha,this.flipY=t.flipY,this.unpackAlignment=t.unpackAlignment,this.colorSpace=t.colorSpace,this.renderTarget=t.renderTarget,this.isRenderTargetTexture=t.isRenderTargetTexture,this.isArrayTexture=t.isArrayTexture,this.userData=JSON.parse(JSON.stringify(t.userData)),this.needsUpdate=!0,this}setValues(t){for(const e in t){const n=t[e];if(n===void 0){console.warn(`THREE.Texture.setValues(): parameter '${e}' has value of undefined.`);continue}const s=this[e];if(s===void 0){console.warn(`THREE.Texture.setValues(): property '${e}' does not exist.`);continue}s&&n&&s.isVector2&&n.isVector2||s&&n&&s.isVector3&&n.isVector3||s&&n&&s.isMatrix3&&n.isMatrix3?s.copy(n):this[e]=n}}toJSON(t){const e=t===void 0||typeof t=="string";if(!e&&t.textures[this.uuid]!==void 0)return t.textures[this.uuid];const n={metadata:{version:4.7,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(t).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(n.userData=this.userData),e||(t.textures[this.uuid]=n),n}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(t){if(this.mapping!==wu)return t;if(t.applyMatrix3(this.matrix),t.x<0||t.x>1)switch(this.wrapS){case Bo:t.x=t.x-Math.floor(t.x);break;case yi:t.x=t.x<0?0:1;break;case zo:Math.abs(Math.floor(t.x)%2)===1?t.x=Math.ceil(t.x)-t.x:t.x=t.x-Math.floor(t.x);break}if(t.y<0||t.y>1)switch(this.wrapT){case Bo:t.y=t.y-Math.floor(t.y);break;case yi:t.y=t.y<0?0:1;break;case zo:Math.abs(Math.floor(t.y)%2)===1?t.y=Math.ceil(t.y)-t.y:t.y=t.y-Math.floor(t.y);break}return this.flipY&&(t.y=1-t.y),t}set needsUpdate(t){t===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(t){t===!0&&this.pmremVersion++}}Ne.DEFAULT_IMAGE=null;Ne.DEFAULT_MAPPING=wu;Ne.DEFAULT_ANISOTROPY=1;class Xt{constructor(t=0,e=0,n=0,s=1){Xt.prototype.isVector4=!0,this.x=t,this.y=e,this.z=n,this.w=s}get width(){return this.z}set width(t){this.z=t}get height(){return this.w}set height(t){this.w=t}set(t,e,n,s){return this.x=t,this.y=e,this.z=n,this.w=s,this}setScalar(t){return this.x=t,this.y=t,this.z=t,this.w=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setZ(t){return this.z=t,this}setW(t){return this.w=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;case 2:this.z=e;break;case 3:this.w=e;break;default:throw new Error("index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(t){return this.x=t.x,this.y=t.y,this.z=t.z,this.w=t.w!==void 0?t.w:1,this}add(t){return this.x+=t.x,this.y+=t.y,this.z+=t.z,this.w+=t.w,this}addScalar(t){return this.x+=t,this.y+=t,this.z+=t,this.w+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this.z=t.z+e.z,this.w=t.w+e.w,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this.z+=t.z*e,this.w+=t.w*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this.z-=t.z,this.w-=t.w,this}subScalar(t){return this.x-=t,this.y-=t,this.z-=t,this.w-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this.z=t.z-e.z,this.w=t.w-e.w,this}multiply(t){return this.x*=t.x,this.y*=t.y,this.z*=t.z,this.w*=t.w,this}multiplyScalar(t){return this.x*=t,this.y*=t,this.z*=t,this.w*=t,this}applyMatrix4(t){const e=this.x,n=this.y,s=this.z,r=this.w,o=t.elements;return this.x=o[0]*e+o[4]*n+o[8]*s+o[12]*r,this.y=o[1]*e+o[5]*n+o[9]*s+o[13]*r,this.z=o[2]*e+o[6]*n+o[10]*s+o[14]*r,this.w=o[3]*e+o[7]*n+o[11]*s+o[15]*r,this}divide(t){return this.x/=t.x,this.y/=t.y,this.z/=t.z,this.w/=t.w,this}divideScalar(t){return this.multiplyScalar(1/t)}setAxisAngleFromQuaternion(t){this.w=2*Math.acos(t.w);const e=Math.sqrt(1-t.w*t.w);return e<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=t.x/e,this.y=t.y/e,this.z=t.z/e),this}setAxisAngleFromRotationMatrix(t){let e,n,s,r;const c=t.elements,l=c[0],u=c[4],h=c[8],d=c[1],p=c[5],_=c[9],g=c[2],m=c[6],f=c[10];if(Math.abs(u-d)<.01&&Math.abs(h-g)<.01&&Math.abs(_-m)<.01){if(Math.abs(u+d)<.1&&Math.abs(h+g)<.1&&Math.abs(_+m)<.1&&Math.abs(l+p+f-3)<.1)return this.set(1,0,0,0),this;e=Math.PI;const E=(l+1)/2,x=(p+1)/2,C=(f+1)/2,R=(u+d)/4,L=(h+g)/4,I=(_+m)/4;return E>x&&E>C?E<.01?(n=0,s=.707106781,r=.707106781):(n=Math.sqrt(E),s=R/n,r=L/n):x>C?x<.01?(n=.707106781,s=0,r=.707106781):(s=Math.sqrt(x),n=R/s,r=I/s):C<.01?(n=.707106781,s=.707106781,r=0):(r=Math.sqrt(C),n=L/r,s=I/r),this.set(n,s,r,e),this}let T=Math.sqrt((m-_)*(m-_)+(h-g)*(h-g)+(d-u)*(d-u));return Math.abs(T)<.001&&(T=1),this.x=(m-_)/T,this.y=(h-g)/T,this.z=(d-u)/T,this.w=Math.acos((l+p+f-1)/2),this}setFromMatrixPosition(t){const e=t.elements;return this.x=e[12],this.y=e[13],this.z=e[14],this.w=e[15],this}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this.z=Math.min(this.z,t.z),this.w=Math.min(this.w,t.w),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this.z=Math.max(this.z,t.z),this.w=Math.max(this.w,t.w),this}clamp(t,e){return this.x=Dt(this.x,t.x,e.x),this.y=Dt(this.y,t.y,e.y),this.z=Dt(this.z,t.z,e.z),this.w=Dt(this.w,t.w,e.w),this}clampScalar(t,e){return this.x=Dt(this.x,t,e),this.y=Dt(this.y,t,e),this.z=Dt(this.z,t,e),this.w=Dt(this.w,t,e),this}clampLength(t,e){const n=this.length();return this.divideScalar(n||1).multiplyScalar(Dt(n,t,e))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(t){return this.x*t.x+this.y*t.y+this.z*t.z+this.w*t.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this.z+=(t.z-this.z)*e,this.w+=(t.w-this.w)*e,this}lerpVectors(t,e,n){return this.x=t.x+(e.x-t.x)*n,this.y=t.y+(e.y-t.y)*n,this.z=t.z+(e.z-t.z)*n,this.w=t.w+(e.w-t.w)*n,this}equals(t){return t.x===this.x&&t.y===this.y&&t.z===this.z&&t.w===this.w}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this.z=t[e+2],this.w=t[e+3],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t[e+2]=this.z,t[e+3]=this.w,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this.z=t.getZ(e),this.w=t.getW(e),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}}class Ym extends Ai{constructor(t=1,e=1,n={}){super(),n=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:ln,depthBuffer:!0,stencilBuffer:!1,resolveDepthBuffer:!0,resolveStencilBuffer:!0,depthTexture:null,samples:0,count:1,depth:1,multiview:!1},n),this.isRenderTarget=!0,this.width=t,this.height=e,this.depth=n.depth,this.scissor=new Xt(0,0,t,e),this.scissorTest=!1,this.viewport=new Xt(0,0,t,e);const s={width:t,height:e,depth:n.depth},r=new Ne(s);this.textures=[];const o=n.count;for(let a=0;a<o;a++)this.textures[a]=r.clone(),this.textures[a].isRenderTargetTexture=!0,this.textures[a].renderTarget=this;this._setTextureOptions(n),this.depthBuffer=n.depthBuffer,this.stencilBuffer=n.stencilBuffer,this.resolveDepthBuffer=n.resolveDepthBuffer,this.resolveStencilBuffer=n.resolveStencilBuffer,this._depthTexture=null,this.depthTexture=n.depthTexture,this.samples=n.samples,this.multiview=n.multiview}_setTextureOptions(t={}){const e={minFilter:ln,generateMipmaps:!1,flipY:!1,internalFormat:null};t.mapping!==void 0&&(e.mapping=t.mapping),t.wrapS!==void 0&&(e.wrapS=t.wrapS),t.wrapT!==void 0&&(e.wrapT=t.wrapT),t.wrapR!==void 0&&(e.wrapR=t.wrapR),t.magFilter!==void 0&&(e.magFilter=t.magFilter),t.minFilter!==void 0&&(e.minFilter=t.minFilter),t.format!==void 0&&(e.format=t.format),t.type!==void 0&&(e.type=t.type),t.anisotropy!==void 0&&(e.anisotropy=t.anisotropy),t.colorSpace!==void 0&&(e.colorSpace=t.colorSpace),t.flipY!==void 0&&(e.flipY=t.flipY),t.generateMipmaps!==void 0&&(e.generateMipmaps=t.generateMipmaps),t.internalFormat!==void 0&&(e.internalFormat=t.internalFormat);for(let n=0;n<this.textures.length;n++)this.textures[n].setValues(e)}get texture(){return this.textures[0]}set texture(t){this.textures[0]=t}set depthTexture(t){this._depthTexture!==null&&(this._depthTexture.renderTarget=null),t!==null&&(t.renderTarget=this),this._depthTexture=t}get depthTexture(){return this._depthTexture}setSize(t,e,n=1){if(this.width!==t||this.height!==e||this.depth!==n){this.width=t,this.height=e,this.depth=n;for(let s=0,r=this.textures.length;s<r;s++)this.textures[s].image.width=t,this.textures[s].image.height=e,this.textures[s].image.depth=n,this.textures[s].isArrayTexture=this.textures[s].image.depth>1;this.dispose()}this.viewport.set(0,0,t,e),this.scissor.set(0,0,t,e)}clone(){return new this.constructor().copy(this)}copy(t){this.width=t.width,this.height=t.height,this.depth=t.depth,this.scissor.copy(t.scissor),this.scissorTest=t.scissorTest,this.viewport.copy(t.viewport),this.textures.length=0;for(let e=0,n=t.textures.length;e<n;e++){this.textures[e]=t.textures[e].clone(),this.textures[e].isRenderTargetTexture=!0,this.textures[e].renderTarget=this;const s=Object.assign({},t.textures[e].image);this.textures[e].source=new Ll(s)}return this.depthBuffer=t.depthBuffer,this.stencilBuffer=t.stencilBuffer,this.resolveDepthBuffer=t.resolveDepthBuffer,this.resolveStencilBuffer=t.resolveStencilBuffer,t.depthTexture!==null&&(this.depthTexture=t.depthTexture.clone()),this.samples=t.samples,this}dispose(){this.dispatchEvent({type:"dispose"})}}class Ti extends Ym{constructor(t=1,e=1,n={}){super(t,e,n),this.isWebGLRenderTarget=!0}}class Fu extends Ne{constructor(t=null,e=1,n=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:t,width:e,height:n,depth:s},this.magFilter=en,this.minFilter=en,this.wrapR=yi,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}addLayerUpdate(t){this.layerUpdates.add(t)}clearLayerUpdates(){this.layerUpdates.clear()}}class qm extends Ne{constructor(t=null,e=1,n=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:t,width:e,height:n,depth:s},this.magFilter=en,this.minFilter=en,this.wrapR=yi,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}}class Rn{constructor(t=new P(1/0,1/0,1/0),e=new P(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=t,this.max=e}set(t,e){return this.min.copy(t),this.max.copy(e),this}setFromArray(t){this.makeEmpty();for(let e=0,n=t.length;e<n;e+=3)this.expandByPoint(cn.fromArray(t,e));return this}setFromBufferAttribute(t){this.makeEmpty();for(let e=0,n=t.count;e<n;e++)this.expandByPoint(cn.fromBufferAttribute(t,e));return this}setFromPoints(t){this.makeEmpty();for(let e=0,n=t.length;e<n;e++)this.expandByPoint(t[e]);return this}setFromCenterAndSize(t,e){const n=cn.copy(e).multiplyScalar(.5);return this.min.copy(t).sub(n),this.max.copy(t).add(n),this}setFromObject(t,e=!1){return this.makeEmpty(),this.expandByObject(t,e)}clone(){return new this.constructor().copy(this)}copy(t){return this.min.copy(t.min),this.max.copy(t.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(t){return this.isEmpty()?t.set(0,0,0):t.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(t){return this.isEmpty()?t.set(0,0,0):t.subVectors(this.max,this.min)}expandByPoint(t){return this.min.min(t),this.max.max(t),this}expandByVector(t){return this.min.sub(t),this.max.add(t),this}expandByScalar(t){return this.min.addScalar(-t),this.max.addScalar(t),this}expandByObject(t,e=!1){t.updateWorldMatrix(!1,!1);const n=t.geometry;if(n!==void 0){const r=n.getAttribute("position");if(e===!0&&r!==void 0&&t.isInstancedMesh!==!0)for(let o=0,a=r.count;o<a;o++)t.isMesh===!0?t.getVertexPosition(o,cn):cn.fromBufferAttribute(r,o),cn.applyMatrix4(t.matrixWorld),this.expandByPoint(cn);else t.boundingBox!==void 0?(t.boundingBox===null&&t.computeBoundingBox(),nr.copy(t.boundingBox)):(n.boundingBox===null&&n.computeBoundingBox(),nr.copy(n.boundingBox)),nr.applyMatrix4(t.matrixWorld),this.union(nr)}const s=t.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],e);return this}containsPoint(t){return t.x>=this.min.x&&t.x<=this.max.x&&t.y>=this.min.y&&t.y<=this.max.y&&t.z>=this.min.z&&t.z<=this.max.z}containsBox(t){return this.min.x<=t.min.x&&t.max.x<=this.max.x&&this.min.y<=t.min.y&&t.max.y<=this.max.y&&this.min.z<=t.min.z&&t.max.z<=this.max.z}getParameter(t,e){return e.set((t.x-this.min.x)/(this.max.x-this.min.x),(t.y-this.min.y)/(this.max.y-this.min.y),(t.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(t){return t.max.x>=this.min.x&&t.min.x<=this.max.x&&t.max.y>=this.min.y&&t.min.y<=this.max.y&&t.max.z>=this.min.z&&t.min.z<=this.max.z}intersectsSphere(t){return this.clampPoint(t.center,cn),cn.distanceToSquared(t.center)<=t.radius*t.radius}intersectsPlane(t){let e,n;return t.normal.x>0?(e=t.normal.x*this.min.x,n=t.normal.x*this.max.x):(e=t.normal.x*this.max.x,n=t.normal.x*this.min.x),t.normal.y>0?(e+=t.normal.y*this.min.y,n+=t.normal.y*this.max.y):(e+=t.normal.y*this.max.y,n+=t.normal.y*this.min.y),t.normal.z>0?(e+=t.normal.z*this.min.z,n+=t.normal.z*this.max.z):(e+=t.normal.z*this.max.z,n+=t.normal.z*this.min.z),e<=-t.constant&&n>=-t.constant}intersectsTriangle(t){if(this.isEmpty())return!1;this.getCenter(Ss),ir.subVectors(this.max,Ss),Li.subVectors(t.a,Ss),Ui.subVectors(t.b,Ss),Di.subVectors(t.c,Ss),Wn.subVectors(Ui,Li),Xn.subVectors(Di,Ui),ci.subVectors(Li,Di);let e=[0,-Wn.z,Wn.y,0,-Xn.z,Xn.y,0,-ci.z,ci.y,Wn.z,0,-Wn.x,Xn.z,0,-Xn.x,ci.z,0,-ci.x,-Wn.y,Wn.x,0,-Xn.y,Xn.x,0,-ci.y,ci.x,0];return!Pa(e,Li,Ui,Di,ir)||(e=[1,0,0,0,1,0,0,0,1],!Pa(e,Li,Ui,Di,ir))?!1:(sr.crossVectors(Wn,Xn),e=[sr.x,sr.y,sr.z],Pa(e,Li,Ui,Di,ir))}clampPoint(t,e){return e.copy(t).clamp(this.min,this.max)}distanceToPoint(t){return this.clampPoint(t,cn).distanceTo(t)}getBoundingSphere(t){return this.isEmpty()?t.makeEmpty():(this.getCenter(t.center),t.radius=this.getSize(cn).length()*.5),t}intersect(t){return this.min.max(t.min),this.max.min(t.max),this.isEmpty()&&this.makeEmpty(),this}union(t){return this.min.min(t.min),this.max.max(t.max),this}applyMatrix4(t){return this.isEmpty()?this:(Ln[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(t),Ln[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(t),Ln[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(t),Ln[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(t),Ln[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(t),Ln[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(t),Ln[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(t),Ln[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(t),this.setFromPoints(Ln),this)}translate(t){return this.min.add(t),this.max.add(t),this}equals(t){return t.min.equals(this.min)&&t.max.equals(this.max)}toJSON(){return{min:this.min.toArray(),max:this.max.toArray()}}fromJSON(t){return this.min.fromArray(t.min),this.max.fromArray(t.max),this}}const Ln=[new P,new P,new P,new P,new P,new P,new P,new P],cn=new P,nr=new Rn,Li=new P,Ui=new P,Di=new P,Wn=new P,Xn=new P,ci=new P,Ss=new P,ir=new P,sr=new P,hi=new P;function Pa(i,t,e,n,s){for(let r=0,o=i.length-3;r<=o;r+=3){hi.fromArray(i,r);const a=s.x*Math.abs(hi.x)+s.y*Math.abs(hi.y)+s.z*Math.abs(hi.z),c=t.dot(hi),l=e.dot(hi),u=n.dot(hi);if(Math.max(-Math.max(c,l,u),Math.min(c,l,u))>a)return!1}return!0}const jm=new Rn,bs=new P,La=new P;class Gn{constructor(t=new P,e=-1){this.isSphere=!0,this.center=t,this.radius=e}set(t,e){return this.center.copy(t),this.radius=e,this}setFromPoints(t,e){const n=this.center;e!==void 0?n.copy(e):jm.setFromPoints(t).getCenter(n);let s=0;for(let r=0,o=t.length;r<o;r++)s=Math.max(s,n.distanceToSquared(t[r]));return this.radius=Math.sqrt(s),this}copy(t){return this.center.copy(t.center),this.radius=t.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(t){return t.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(t){return t.distanceTo(this.center)-this.radius}intersectsSphere(t){const e=this.radius+t.radius;return t.center.distanceToSquared(this.center)<=e*e}intersectsBox(t){return t.intersectsSphere(this)}intersectsPlane(t){return Math.abs(t.distanceToPoint(this.center))<=this.radius}clampPoint(t,e){const n=this.center.distanceToSquared(t);return e.copy(t),n>this.radius*this.radius&&(e.sub(this.center).normalize(),e.multiplyScalar(this.radius).add(this.center)),e}getBoundingBox(t){return this.isEmpty()?(t.makeEmpty(),t):(t.set(this.center,this.center),t.expandByScalar(this.radius),t)}applyMatrix4(t){return this.center.applyMatrix4(t),this.radius=this.radius*t.getMaxScaleOnAxis(),this}translate(t){return this.center.add(t),this}expandByPoint(t){if(this.isEmpty())return this.center.copy(t),this.radius=0,this;bs.subVectors(t,this.center);const e=bs.lengthSq();if(e>this.radius*this.radius){const n=Math.sqrt(e),s=(n-this.radius)*.5;this.center.addScaledVector(bs,s/n),this.radius+=s}return this}union(t){return t.isEmpty()?this:this.isEmpty()?(this.copy(t),this):(this.center.equals(t.center)===!0?this.radius=Math.max(this.radius,t.radius):(La.subVectors(t.center,this.center).setLength(t.radius),this.expandByPoint(bs.copy(t.center).add(La)),this.expandByPoint(bs.copy(t.center).sub(La))),this)}equals(t){return t.center.equals(this.center)&&t.radius===this.radius}clone(){return new this.constructor().copy(this)}toJSON(){return{radius:this.radius,center:this.center.toArray()}}fromJSON(t){return this.radius=t.radius,this.center.fromArray(t.center),this}}const Un=new P,Ua=new P,rr=new P,$n=new P,Da=new P,ar=new P,Ia=new P;class fa{constructor(t=new P,e=new P(0,0,-1)){this.origin=t,this.direction=e}set(t,e){return this.origin.copy(t),this.direction.copy(e),this}copy(t){return this.origin.copy(t.origin),this.direction.copy(t.direction),this}at(t,e){return e.copy(this.origin).addScaledVector(this.direction,t)}lookAt(t){return this.direction.copy(t).sub(this.origin).normalize(),this}recast(t){return this.origin.copy(this.at(t,Un)),this}closestPointToPoint(t,e){e.subVectors(t,this.origin);const n=e.dot(this.direction);return n<0?e.copy(this.origin):e.copy(this.origin).addScaledVector(this.direction,n)}distanceToPoint(t){return Math.sqrt(this.distanceSqToPoint(t))}distanceSqToPoint(t){const e=Un.subVectors(t,this.origin).dot(this.direction);return e<0?this.origin.distanceToSquared(t):(Un.copy(this.origin).addScaledVector(this.direction,e),Un.distanceToSquared(t))}distanceSqToSegment(t,e,n,s){Ua.copy(t).add(e).multiplyScalar(.5),rr.copy(e).sub(t).normalize(),$n.copy(this.origin).sub(Ua);const r=t.distanceTo(e)*.5,o=-this.direction.dot(rr),a=$n.dot(this.direction),c=-$n.dot(rr),l=$n.lengthSq(),u=Math.abs(1-o*o);let h,d,p,_;if(u>0)if(h=o*c-a,d=o*a-c,_=r*u,h>=0)if(d>=-_)if(d<=_){const g=1/u;h*=g,d*=g,p=h*(h+o*d+2*a)+d*(o*h+d+2*c)+l}else d=r,h=Math.max(0,-(o*d+a)),p=-h*h+d*(d+2*c)+l;else d=-r,h=Math.max(0,-(o*d+a)),p=-h*h+d*(d+2*c)+l;else d<=-_?(h=Math.max(0,-(-o*r+a)),d=h>0?-r:Math.min(Math.max(-r,-c),r),p=-h*h+d*(d+2*c)+l):d<=_?(h=0,d=Math.min(Math.max(-r,-c),r),p=d*(d+2*c)+l):(h=Math.max(0,-(o*r+a)),d=h>0?r:Math.min(Math.max(-r,-c),r),p=-h*h+d*(d+2*c)+l);else d=o>0?-r:r,h=Math.max(0,-(o*d+a)),p=-h*h+d*(d+2*c)+l;return n&&n.copy(this.origin).addScaledVector(this.direction,h),s&&s.copy(Ua).addScaledVector(rr,d),p}intersectSphere(t,e){Un.subVectors(t.center,this.origin);const n=Un.dot(this.direction),s=Un.dot(Un)-n*n,r=t.radius*t.radius;if(s>r)return null;const o=Math.sqrt(r-s),a=n-o,c=n+o;return c<0?null:a<0?this.at(c,e):this.at(a,e)}intersectsSphere(t){return t.radius<0?!1:this.distanceSqToPoint(t.center)<=t.radius*t.radius}distanceToPlane(t){const e=t.normal.dot(this.direction);if(e===0)return t.distanceToPoint(this.origin)===0?0:null;const n=-(this.origin.dot(t.normal)+t.constant)/e;return n>=0?n:null}intersectPlane(t,e){const n=this.distanceToPlane(t);return n===null?null:this.at(n,e)}intersectsPlane(t){const e=t.distanceToPoint(this.origin);return e===0||t.normal.dot(this.direction)*e<0}intersectBox(t,e){let n,s,r,o,a,c;const l=1/this.direction.x,u=1/this.direction.y,h=1/this.direction.z,d=this.origin;return l>=0?(n=(t.min.x-d.x)*l,s=(t.max.x-d.x)*l):(n=(t.max.x-d.x)*l,s=(t.min.x-d.x)*l),u>=0?(r=(t.min.y-d.y)*u,o=(t.max.y-d.y)*u):(r=(t.max.y-d.y)*u,o=(t.min.y-d.y)*u),n>o||r>s||((r>n||isNaN(n))&&(n=r),(o<s||isNaN(s))&&(s=o),h>=0?(a=(t.min.z-d.z)*h,c=(t.max.z-d.z)*h):(a=(t.max.z-d.z)*h,c=(t.min.z-d.z)*h),n>c||a>s)||((a>n||n!==n)&&(n=a),(c<s||s!==s)&&(s=c),s<0)?null:this.at(n>=0?n:s,e)}intersectsBox(t){return this.intersectBox(t,Un)!==null}intersectTriangle(t,e,n,s,r){Da.subVectors(e,t),ar.subVectors(n,t),Ia.crossVectors(Da,ar);let o=this.direction.dot(Ia),a;if(o>0){if(s)return null;a=1}else if(o<0)a=-1,o=-o;else return null;$n.subVectors(this.origin,t);const c=a*this.direction.dot(ar.crossVectors($n,ar));if(c<0)return null;const l=a*this.direction.dot(Da.cross($n));if(l<0||c+l>o)return null;const u=-a*$n.dot(Ia);return u<0?null:this.at(u/o,r)}applyMatrix4(t){return this.origin.applyMatrix4(t),this.direction.transformDirection(t),this}equals(t){return t.origin.equals(this.origin)&&t.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}}class Jt{constructor(t,e,n,s,r,o,a,c,l,u,h,d,p,_,g,m){Jt.prototype.isMatrix4=!0,this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],t!==void 0&&this.set(t,e,n,s,r,o,a,c,l,u,h,d,p,_,g,m)}set(t,e,n,s,r,o,a,c,l,u,h,d,p,_,g,m){const f=this.elements;return f[0]=t,f[4]=e,f[8]=n,f[12]=s,f[1]=r,f[5]=o,f[9]=a,f[13]=c,f[2]=l,f[6]=u,f[10]=h,f[14]=d,f[3]=p,f[7]=_,f[11]=g,f[15]=m,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new Jt().fromArray(this.elements)}copy(t){const e=this.elements,n=t.elements;return e[0]=n[0],e[1]=n[1],e[2]=n[2],e[3]=n[3],e[4]=n[4],e[5]=n[5],e[6]=n[6],e[7]=n[7],e[8]=n[8],e[9]=n[9],e[10]=n[10],e[11]=n[11],e[12]=n[12],e[13]=n[13],e[14]=n[14],e[15]=n[15],this}copyPosition(t){const e=this.elements,n=t.elements;return e[12]=n[12],e[13]=n[13],e[14]=n[14],this}setFromMatrix3(t){const e=t.elements;return this.set(e[0],e[3],e[6],0,e[1],e[4],e[7],0,e[2],e[5],e[8],0,0,0,0,1),this}extractBasis(t,e,n){return t.setFromMatrixColumn(this,0),e.setFromMatrixColumn(this,1),n.setFromMatrixColumn(this,2),this}makeBasis(t,e,n){return this.set(t.x,e.x,n.x,0,t.y,e.y,n.y,0,t.z,e.z,n.z,0,0,0,0,1),this}extractRotation(t){const e=this.elements,n=t.elements,s=1/Ii.setFromMatrixColumn(t,0).length(),r=1/Ii.setFromMatrixColumn(t,1).length(),o=1/Ii.setFromMatrixColumn(t,2).length();return e[0]=n[0]*s,e[1]=n[1]*s,e[2]=n[2]*s,e[3]=0,e[4]=n[4]*r,e[5]=n[5]*r,e[6]=n[6]*r,e[7]=0,e[8]=n[8]*o,e[9]=n[9]*o,e[10]=n[10]*o,e[11]=0,e[12]=0,e[13]=0,e[14]=0,e[15]=1,this}makeRotationFromEuler(t){const e=this.elements,n=t.x,s=t.y,r=t.z,o=Math.cos(n),a=Math.sin(n),c=Math.cos(s),l=Math.sin(s),u=Math.cos(r),h=Math.sin(r);if(t.order==="XYZ"){const d=o*u,p=o*h,_=a*u,g=a*h;e[0]=c*u,e[4]=-c*h,e[8]=l,e[1]=p+_*l,e[5]=d-g*l,e[9]=-a*c,e[2]=g-d*l,e[6]=_+p*l,e[10]=o*c}else if(t.order==="YXZ"){const d=c*u,p=c*h,_=l*u,g=l*h;e[0]=d+g*a,e[4]=_*a-p,e[8]=o*l,e[1]=o*h,e[5]=o*u,e[9]=-a,e[2]=p*a-_,e[6]=g+d*a,e[10]=o*c}else if(t.order==="ZXY"){const d=c*u,p=c*h,_=l*u,g=l*h;e[0]=d-g*a,e[4]=-o*h,e[8]=_+p*a,e[1]=p+_*a,e[5]=o*u,e[9]=g-d*a,e[2]=-o*l,e[6]=a,e[10]=o*c}else if(t.order==="ZYX"){const d=o*u,p=o*h,_=a*u,g=a*h;e[0]=c*u,e[4]=_*l-p,e[8]=d*l+g,e[1]=c*h,e[5]=g*l+d,e[9]=p*l-_,e[2]=-l,e[6]=a*c,e[10]=o*c}else if(t.order==="YZX"){const d=o*c,p=o*l,_=a*c,g=a*l;e[0]=c*u,e[4]=g-d*h,e[8]=_*h+p,e[1]=h,e[5]=o*u,e[9]=-a*u,e[2]=-l*u,e[6]=p*h+_,e[10]=d-g*h}else if(t.order==="XZY"){const d=o*c,p=o*l,_=a*c,g=a*l;e[0]=c*u,e[4]=-h,e[8]=l*u,e[1]=d*h+g,e[5]=o*u,e[9]=p*h-_,e[2]=_*h-p,e[6]=a*u,e[10]=g*h+d}return e[3]=0,e[7]=0,e[11]=0,e[12]=0,e[13]=0,e[14]=0,e[15]=1,this}makeRotationFromQuaternion(t){return this.compose(Km,t,Zm)}lookAt(t,e,n){const s=this.elements;return Ze.subVectors(t,e),Ze.lengthSq()===0&&(Ze.z=1),Ze.normalize(),Yn.crossVectors(n,Ze),Yn.lengthSq()===0&&(Math.abs(n.z)===1?Ze.x+=1e-4:Ze.z+=1e-4,Ze.normalize(),Yn.crossVectors(n,Ze)),Yn.normalize(),or.crossVectors(Ze,Yn),s[0]=Yn.x,s[4]=or.x,s[8]=Ze.x,s[1]=Yn.y,s[5]=or.y,s[9]=Ze.y,s[2]=Yn.z,s[6]=or.z,s[10]=Ze.z,this}multiply(t){return this.multiplyMatrices(this,t)}premultiply(t){return this.multiplyMatrices(t,this)}multiplyMatrices(t,e){const n=t.elements,s=e.elements,r=this.elements,o=n[0],a=n[4],c=n[8],l=n[12],u=n[1],h=n[5],d=n[9],p=n[13],_=n[2],g=n[6],m=n[10],f=n[14],T=n[3],E=n[7],x=n[11],C=n[15],R=s[0],L=s[4],I=s[8],y=s[12],w=s[1],S=s[5],D=s[9],F=s[13],z=s[2],X=s[6],W=s[10],J=s[14],H=s[3],it=s[7],ht=s[11],vt=s[15];return r[0]=o*R+a*w+c*z+l*H,r[4]=o*L+a*S+c*X+l*it,r[8]=o*I+a*D+c*W+l*ht,r[12]=o*y+a*F+c*J+l*vt,r[1]=u*R+h*w+d*z+p*H,r[5]=u*L+h*S+d*X+p*it,r[9]=u*I+h*D+d*W+p*ht,r[13]=u*y+h*F+d*J+p*vt,r[2]=_*R+g*w+m*z+f*H,r[6]=_*L+g*S+m*X+f*it,r[10]=_*I+g*D+m*W+f*ht,r[14]=_*y+g*F+m*J+f*vt,r[3]=T*R+E*w+x*z+C*H,r[7]=T*L+E*S+x*X+C*it,r[11]=T*I+E*D+x*W+C*ht,r[15]=T*y+E*F+x*J+C*vt,this}multiplyScalar(t){const e=this.elements;return e[0]*=t,e[4]*=t,e[8]*=t,e[12]*=t,e[1]*=t,e[5]*=t,e[9]*=t,e[13]*=t,e[2]*=t,e[6]*=t,e[10]*=t,e[14]*=t,e[3]*=t,e[7]*=t,e[11]*=t,e[15]*=t,this}determinant(){const t=this.elements,e=t[0],n=t[4],s=t[8],r=t[12],o=t[1],a=t[5],c=t[9],l=t[13],u=t[2],h=t[6],d=t[10],p=t[14],_=t[3],g=t[7],m=t[11],f=t[15];return _*(+r*c*h-s*l*h-r*a*d+n*l*d+s*a*p-n*c*p)+g*(+e*c*p-e*l*d+r*o*d-s*o*p+s*l*u-r*c*u)+m*(+e*l*h-e*a*p-r*o*h+n*o*p+r*a*u-n*l*u)+f*(-s*a*u-e*c*h+e*a*d+s*o*h-n*o*d+n*c*u)}transpose(){const t=this.elements;let e;return e=t[1],t[1]=t[4],t[4]=e,e=t[2],t[2]=t[8],t[8]=e,e=t[6],t[6]=t[9],t[9]=e,e=t[3],t[3]=t[12],t[12]=e,e=t[7],t[7]=t[13],t[13]=e,e=t[11],t[11]=t[14],t[14]=e,this}setPosition(t,e,n){const s=this.elements;return t.isVector3?(s[12]=t.x,s[13]=t.y,s[14]=t.z):(s[12]=t,s[13]=e,s[14]=n),this}invert(){const t=this.elements,e=t[0],n=t[1],s=t[2],r=t[3],o=t[4],a=t[5],c=t[6],l=t[7],u=t[8],h=t[9],d=t[10],p=t[11],_=t[12],g=t[13],m=t[14],f=t[15],T=h*m*l-g*d*l+g*c*p-a*m*p-h*c*f+a*d*f,E=_*d*l-u*m*l-_*c*p+o*m*p+u*c*f-o*d*f,x=u*g*l-_*h*l+_*a*p-o*g*p-u*a*f+o*h*f,C=_*h*c-u*g*c-_*a*d+o*g*d+u*a*m-o*h*m,R=e*T+n*E+s*x+r*C;if(R===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);const L=1/R;return t[0]=T*L,t[1]=(g*d*r-h*m*r-g*s*p+n*m*p+h*s*f-n*d*f)*L,t[2]=(a*m*r-g*c*r+g*s*l-n*m*l-a*s*f+n*c*f)*L,t[3]=(h*c*r-a*d*r-h*s*l+n*d*l+a*s*p-n*c*p)*L,t[4]=E*L,t[5]=(u*m*r-_*d*r+_*s*p-e*m*p-u*s*f+e*d*f)*L,t[6]=(_*c*r-o*m*r-_*s*l+e*m*l+o*s*f-e*c*f)*L,t[7]=(o*d*r-u*c*r+u*s*l-e*d*l-o*s*p+e*c*p)*L,t[8]=x*L,t[9]=(_*h*r-u*g*r-_*n*p+e*g*p+u*n*f-e*h*f)*L,t[10]=(o*g*r-_*a*r+_*n*l-e*g*l-o*n*f+e*a*f)*L,t[11]=(u*a*r-o*h*r-u*n*l+e*h*l+o*n*p-e*a*p)*L,t[12]=C*L,t[13]=(u*g*s-_*h*s+_*n*d-e*g*d-u*n*m+e*h*m)*L,t[14]=(_*a*s-o*g*s-_*n*c+e*g*c+o*n*m-e*a*m)*L,t[15]=(o*h*s-u*a*s+u*n*c-e*h*c-o*n*d+e*a*d)*L,this}scale(t){const e=this.elements,n=t.x,s=t.y,r=t.z;return e[0]*=n,e[4]*=s,e[8]*=r,e[1]*=n,e[5]*=s,e[9]*=r,e[2]*=n,e[6]*=s,e[10]*=r,e[3]*=n,e[7]*=s,e[11]*=r,this}getMaxScaleOnAxis(){const t=this.elements,e=t[0]*t[0]+t[1]*t[1]+t[2]*t[2],n=t[4]*t[4]+t[5]*t[5]+t[6]*t[6],s=t[8]*t[8]+t[9]*t[9]+t[10]*t[10];return Math.sqrt(Math.max(e,n,s))}makeTranslation(t,e,n){return t.isVector3?this.set(1,0,0,t.x,0,1,0,t.y,0,0,1,t.z,0,0,0,1):this.set(1,0,0,t,0,1,0,e,0,0,1,n,0,0,0,1),this}makeRotationX(t){const e=Math.cos(t),n=Math.sin(t);return this.set(1,0,0,0,0,e,-n,0,0,n,e,0,0,0,0,1),this}makeRotationY(t){const e=Math.cos(t),n=Math.sin(t);return this.set(e,0,n,0,0,1,0,0,-n,0,e,0,0,0,0,1),this}makeRotationZ(t){const e=Math.cos(t),n=Math.sin(t);return this.set(e,-n,0,0,n,e,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(t,e){const n=Math.cos(e),s=Math.sin(e),r=1-n,o=t.x,a=t.y,c=t.z,l=r*o,u=r*a;return this.set(l*o+n,l*a-s*c,l*c+s*a,0,l*a+s*c,u*a+n,u*c-s*o,0,l*c-s*a,u*c+s*o,r*c*c+n,0,0,0,0,1),this}makeScale(t,e,n){return this.set(t,0,0,0,0,e,0,0,0,0,n,0,0,0,0,1),this}makeShear(t,e,n,s,r,o){return this.set(1,n,r,0,t,1,o,0,e,s,1,0,0,0,0,1),this}compose(t,e,n){const s=this.elements,r=e._x,o=e._y,a=e._z,c=e._w,l=r+r,u=o+o,h=a+a,d=r*l,p=r*u,_=r*h,g=o*u,m=o*h,f=a*h,T=c*l,E=c*u,x=c*h,C=n.x,R=n.y,L=n.z;return s[0]=(1-(g+f))*C,s[1]=(p+x)*C,s[2]=(_-E)*C,s[3]=0,s[4]=(p-x)*R,s[5]=(1-(d+f))*R,s[6]=(m+T)*R,s[7]=0,s[8]=(_+E)*L,s[9]=(m-T)*L,s[10]=(1-(d+g))*L,s[11]=0,s[12]=t.x,s[13]=t.y,s[14]=t.z,s[15]=1,this}decompose(t,e,n){const s=this.elements;let r=Ii.set(s[0],s[1],s[2]).length();const o=Ii.set(s[4],s[5],s[6]).length(),a=Ii.set(s[8],s[9],s[10]).length();this.determinant()<0&&(r=-r),t.x=s[12],t.y=s[13],t.z=s[14],hn.copy(this);const l=1/r,u=1/o,h=1/a;return hn.elements[0]*=l,hn.elements[1]*=l,hn.elements[2]*=l,hn.elements[4]*=u,hn.elements[5]*=u,hn.elements[6]*=u,hn.elements[8]*=h,hn.elements[9]*=h,hn.elements[10]*=h,e.setFromRotationMatrix(hn),n.x=r,n.y=o,n.z=a,this}makePerspective(t,e,n,s,r,o,a=wn,c=!1){const l=this.elements,u=2*r/(e-t),h=2*r/(n-s),d=(e+t)/(e-t),p=(n+s)/(n-s);let _,g;if(c)_=r/(o-r),g=o*r/(o-r);else if(a===wn)_=-(o+r)/(o-r),g=-2*o*r/(o-r);else if(a===sa)_=-o/(o-r),g=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return l[0]=u,l[4]=0,l[8]=d,l[12]=0,l[1]=0,l[5]=h,l[9]=p,l[13]=0,l[2]=0,l[6]=0,l[10]=_,l[14]=g,l[3]=0,l[7]=0,l[11]=-1,l[15]=0,this}makeOrthographic(t,e,n,s,r,o,a=wn,c=!1){const l=this.elements,u=2/(e-t),h=2/(n-s),d=-(e+t)/(e-t),p=-(n+s)/(n-s);let _,g;if(c)_=1/(o-r),g=o/(o-r);else if(a===wn)_=-2/(o-r),g=-(o+r)/(o-r);else if(a===sa)_=-1/(o-r),g=-r/(o-r);else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return l[0]=u,l[4]=0,l[8]=0,l[12]=d,l[1]=0,l[5]=h,l[9]=0,l[13]=p,l[2]=0,l[6]=0,l[10]=_,l[14]=g,l[3]=0,l[7]=0,l[11]=0,l[15]=1,this}equals(t){const e=this.elements,n=t.elements;for(let s=0;s<16;s++)if(e[s]!==n[s])return!1;return!0}fromArray(t,e=0){for(let n=0;n<16;n++)this.elements[n]=t[n+e];return this}toArray(t=[],e=0){const n=this.elements;return t[e]=n[0],t[e+1]=n[1],t[e+2]=n[2],t[e+3]=n[3],t[e+4]=n[4],t[e+5]=n[5],t[e+6]=n[6],t[e+7]=n[7],t[e+8]=n[8],t[e+9]=n[9],t[e+10]=n[10],t[e+11]=n[11],t[e+12]=n[12],t[e+13]=n[13],t[e+14]=n[14],t[e+15]=n[15],t}}const Ii=new P,hn=new Jt,Km=new P(0,0,0),Zm=new P(1,1,1),Yn=new P,or=new P,Ze=new P,Dc=new Jt,Ic=new Ei;class An{constructor(t=0,e=0,n=0,s=An.DEFAULT_ORDER){this.isEuler=!0,this._x=t,this._y=e,this._z=n,this._order=s}get x(){return this._x}set x(t){this._x=t,this._onChangeCallback()}get y(){return this._y}set y(t){this._y=t,this._onChangeCallback()}get z(){return this._z}set z(t){this._z=t,this._onChangeCallback()}get order(){return this._order}set order(t){this._order=t,this._onChangeCallback()}set(t,e,n,s=this._order){return this._x=t,this._y=e,this._z=n,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(t){return this._x=t._x,this._y=t._y,this._z=t._z,this._order=t._order,this._onChangeCallback(),this}setFromRotationMatrix(t,e=this._order,n=!0){const s=t.elements,r=s[0],o=s[4],a=s[8],c=s[1],l=s[5],u=s[9],h=s[2],d=s[6],p=s[10];switch(e){case"XYZ":this._y=Math.asin(Dt(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-u,p),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(d,l),this._z=0);break;case"YXZ":this._x=Math.asin(-Dt(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(a,p),this._z=Math.atan2(c,l)):(this._y=Math.atan2(-h,r),this._z=0);break;case"ZXY":this._x=Math.asin(Dt(d,-1,1)),Math.abs(d)<.9999999?(this._y=Math.atan2(-h,p),this._z=Math.atan2(-o,l)):(this._y=0,this._z=Math.atan2(c,r));break;case"ZYX":this._y=Math.asin(-Dt(h,-1,1)),Math.abs(h)<.9999999?(this._x=Math.atan2(d,p),this._z=Math.atan2(c,r)):(this._x=0,this._z=Math.atan2(-o,l));break;case"YZX":this._z=Math.asin(Dt(c,-1,1)),Math.abs(c)<.9999999?(this._x=Math.atan2(-u,l),this._y=Math.atan2(-h,r)):(this._x=0,this._y=Math.atan2(a,p));break;case"XZY":this._z=Math.asin(-Dt(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(d,l),this._y=Math.atan2(a,r)):(this._x=Math.atan2(-u,p),this._y=0);break;default:console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: "+e)}return this._order=e,n===!0&&this._onChangeCallback(),this}setFromQuaternion(t,e,n){return Dc.makeRotationFromQuaternion(t),this.setFromRotationMatrix(Dc,e,n)}setFromVector3(t,e=this._order){return this.set(t.x,t.y,t.z,e)}reorder(t){return Ic.setFromEuler(this),this.setFromQuaternion(Ic,t)}equals(t){return t._x===this._x&&t._y===this._y&&t._z===this._z&&t._order===this._order}fromArray(t){return this._x=t[0],this._y=t[1],this._z=t[2],t[3]!==void 0&&(this._order=t[3]),this._onChangeCallback(),this}toArray(t=[],e=0){return t[e]=this._x,t[e+1]=this._y,t[e+2]=this._z,t[e+3]=this._order,t}_onChange(t){return this._onChangeCallback=t,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}}An.DEFAULT_ORDER="XYZ";let Ou=class{constructor(){this.mask=1}set(t){this.mask=(1<<t|0)>>>0}enable(t){this.mask|=1<<t|0}enableAll(){this.mask=-1}toggle(t){this.mask^=1<<t|0}disable(t){this.mask&=~(1<<t|0)}disableAll(){this.mask=0}test(t){return(this.mask&t.mask)!==0}isEnabled(t){return(this.mask&(1<<t|0))!==0}},Jm=0;const Nc=new P,Ni=new Ei,Dn=new Jt,lr=new P,ws=new P,Qm=new P,tg=new Ei,Fc=new P(1,0,0),Oc=new P(0,1,0),Bc=new P(0,0,1),zc={type:"added"},eg={type:"removed"},Fi={type:"childadded",child:null},Na={type:"childremoved",child:null};class ye extends Ai{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:Jm++}),this.uuid=zn(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=ye.DEFAULT_UP.clone();const t=new P,e=new An,n=new Ei,s=new P(1,1,1);function r(){n.setFromEuler(e,!1)}function o(){e.setFromQuaternion(n,void 0,!1)}e._onChange(r),n._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:t},rotation:{configurable:!0,enumerable:!0,value:e},quaternion:{configurable:!0,enumerable:!0,value:n},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new Jt},normalMatrix:{value:new Bt}}),this.matrix=new Jt,this.matrixWorld=new Jt,this.matrixAutoUpdate=ye.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=ye.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new Ou,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.customDepthMaterial=void 0,this.customDistanceMaterial=void 0,this.userData={}}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(t){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(t),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(t){return this.quaternion.premultiply(t),this}setRotationFromAxisAngle(t,e){this.quaternion.setFromAxisAngle(t,e)}setRotationFromEuler(t){this.quaternion.setFromEuler(t,!0)}setRotationFromMatrix(t){this.quaternion.setFromRotationMatrix(t)}setRotationFromQuaternion(t){this.quaternion.copy(t)}rotateOnAxis(t,e){return Ni.setFromAxisAngle(t,e),this.quaternion.multiply(Ni),this}rotateOnWorldAxis(t,e){return Ni.setFromAxisAngle(t,e),this.quaternion.premultiply(Ni),this}rotateX(t){return this.rotateOnAxis(Fc,t)}rotateY(t){return this.rotateOnAxis(Oc,t)}rotateZ(t){return this.rotateOnAxis(Bc,t)}translateOnAxis(t,e){return Nc.copy(t).applyQuaternion(this.quaternion),this.position.add(Nc.multiplyScalar(e)),this}translateX(t){return this.translateOnAxis(Fc,t)}translateY(t){return this.translateOnAxis(Oc,t)}translateZ(t){return this.translateOnAxis(Bc,t)}localToWorld(t){return this.updateWorldMatrix(!0,!1),t.applyMatrix4(this.matrixWorld)}worldToLocal(t){return this.updateWorldMatrix(!0,!1),t.applyMatrix4(Dn.copy(this.matrixWorld).invert())}lookAt(t,e,n){t.isVector3?lr.copy(t):lr.set(t,e,n);const s=this.parent;this.updateWorldMatrix(!0,!1),ws.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?Dn.lookAt(ws,lr,this.up):Dn.lookAt(lr,ws,this.up),this.quaternion.setFromRotationMatrix(Dn),s&&(Dn.extractRotation(s.matrixWorld),Ni.setFromRotationMatrix(Dn),this.quaternion.premultiply(Ni.invert()))}add(t){if(arguments.length>1){for(let e=0;e<arguments.length;e++)this.add(arguments[e]);return this}return t===this?(console.error("THREE.Object3D.add: object can't be added as a child of itself.",t),this):(t&&t.isObject3D?(t.removeFromParent(),t.parent=this,this.children.push(t),t.dispatchEvent(zc),Fi.child=t,this.dispatchEvent(Fi),Fi.child=null):console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.",t),this)}remove(t){if(arguments.length>1){for(let n=0;n<arguments.length;n++)this.remove(arguments[n]);return this}const e=this.children.indexOf(t);return e!==-1&&(t.parent=null,this.children.splice(e,1),t.dispatchEvent(eg),Na.child=t,this.dispatchEvent(Na),Na.child=null),this}removeFromParent(){const t=this.parent;return t!==null&&t.remove(this),this}clear(){return this.remove(...this.children)}attach(t){return this.updateWorldMatrix(!0,!1),Dn.copy(this.matrixWorld).invert(),t.parent!==null&&(t.parent.updateWorldMatrix(!0,!1),Dn.multiply(t.parent.matrixWorld)),t.applyMatrix4(Dn),t.removeFromParent(),t.parent=this,this.children.push(t),t.updateWorldMatrix(!1,!0),t.dispatchEvent(zc),Fi.child=t,this.dispatchEvent(Fi),Fi.child=null,this}getObjectById(t){return this.getObjectByProperty("id",t)}getObjectByName(t){return this.getObjectByProperty("name",t)}getObjectByProperty(t,e){if(this[t]===e)return this;for(let n=0,s=this.children.length;n<s;n++){const o=this.children[n].getObjectByProperty(t,e);if(o!==void 0)return o}}getObjectsByProperty(t,e,n=[]){this[t]===e&&n.push(this);const s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(t,e,n);return n}getWorldPosition(t){return this.updateWorldMatrix(!0,!1),t.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(t){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(ws,t,Qm),t}getWorldScale(t){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(ws,tg,t),t}getWorldDirection(t){this.updateWorldMatrix(!0,!1);const e=this.matrixWorld.elements;return t.set(e[8],e[9],e[10]).normalize()}raycast(){}traverse(t){t(this);const e=this.children;for(let n=0,s=e.length;n<s;n++)e[n].traverse(t)}traverseVisible(t){if(this.visible===!1)return;t(this);const e=this.children;for(let n=0,s=e.length;n<s;n++)e[n].traverseVisible(t)}traverseAncestors(t){const e=this.parent;e!==null&&(t(e),e.traverseAncestors(t))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale),this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(t){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||t)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,t=!0);const e=this.children;for(let n=0,s=e.length;n<s;n++)e[n].updateMatrixWorld(t)}updateWorldMatrix(t,e){const n=this.parent;if(t===!0&&n!==null&&n.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),e===!0){const s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].updateWorldMatrix(!1,!0)}}toJSON(t){const e=t===void 0||typeof t=="string",n={};e&&(t={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},n.metadata={version:4.7,type:"Object",generator:"Object3D.toJSON"});const s={};s.uuid=this.uuid,s.type=this.type,this.name!==""&&(s.name=this.name),this.castShadow===!0&&(s.castShadow=!0),this.receiveShadow===!0&&(s.receiveShadow=!0),this.visible===!1&&(s.visible=!1),this.frustumCulled===!1&&(s.frustumCulled=!1),this.renderOrder!==0&&(s.renderOrder=this.renderOrder),Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.matrixAutoUpdate===!1&&(s.matrixAutoUpdate=!1),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.geometryInfo=this._geometryInfo.map(a=>({...a,boundingBox:a.boundingBox?a.boundingBox.toJSON():void 0,boundingSphere:a.boundingSphere?a.boundingSphere.toJSON():void 0})),s.instanceInfo=this._instanceInfo.map(a=>({...a})),s.availableInstanceIds=this._availableInstanceIds.slice(),s.availableGeometryIds=this._availableGeometryIds.slice(),s.nextIndexStart=this._nextIndexStart,s.nextVertexStart=this._nextVertexStart,s.geometryCount=this._geometryCount,s.maxInstanceCount=this._maxInstanceCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.matricesTexture=this._matricesTexture.toJSON(t),s.indirectTexture=this._indirectTexture.toJSON(t),this._colorsTexture!==null&&(s.colorsTexture=this._colorsTexture.toJSON(t)),this.boundingSphere!==null&&(s.boundingSphere=this.boundingSphere.toJSON()),this.boundingBox!==null&&(s.boundingBox=this.boundingBox.toJSON()));function r(a,c){return a[c.uuid]===void 0&&(a[c.uuid]=c.toJSON(t)),c.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(t).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(t).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(t.geometries,this.geometry);const a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){const c=a.shapes;if(Array.isArray(c))for(let l=0,u=c.length;l<u;l++){const h=c[l];r(t.shapes,h)}else r(t.shapes,c)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(t.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){const a=[];for(let c=0,l=this.material.length;c<l;c++)a.push(r(t.materials,this.material[c]));s.material=a}else s.material=r(t.materials,this.material);if(this.children.length>0){s.children=[];for(let a=0;a<this.children.length;a++)s.children.push(this.children[a].toJSON(t).object)}if(this.animations.length>0){s.animations=[];for(let a=0;a<this.animations.length;a++){const c=this.animations[a];s.animations.push(r(t.animations,c))}}if(e){const a=o(t.geometries),c=o(t.materials),l=o(t.textures),u=o(t.images),h=o(t.shapes),d=o(t.skeletons),p=o(t.animations),_=o(t.nodes);a.length>0&&(n.geometries=a),c.length>0&&(n.materials=c),l.length>0&&(n.textures=l),u.length>0&&(n.images=u),h.length>0&&(n.shapes=h),d.length>0&&(n.skeletons=d),p.length>0&&(n.animations=p),_.length>0&&(n.nodes=_)}return n.object=s,n;function o(a){const c=[];for(const l in a){const u=a[l];delete u.metadata,c.push(u)}return c}}clone(t){return new this.constructor().copy(this,t)}copy(t,e=!0){if(this.name=t.name,this.up.copy(t.up),this.position.copy(t.position),this.rotation.order=t.rotation.order,this.quaternion.copy(t.quaternion),this.scale.copy(t.scale),this.matrix.copy(t.matrix),this.matrixWorld.copy(t.matrixWorld),this.matrixAutoUpdate=t.matrixAutoUpdate,this.matrixWorldAutoUpdate=t.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=t.matrixWorldNeedsUpdate,this.layers.mask=t.layers.mask,this.visible=t.visible,this.castShadow=t.castShadow,this.receiveShadow=t.receiveShadow,this.frustumCulled=t.frustumCulled,this.renderOrder=t.renderOrder,this.animations=t.animations.slice(),this.userData=JSON.parse(JSON.stringify(t.userData)),e===!0)for(let n=0;n<t.children.length;n++){const s=t.children[n];this.add(s.clone())}return this}}ye.DEFAULT_UP=new P(0,1,0);ye.DEFAULT_MATRIX_AUTO_UPDATE=!0;ye.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;const un=new P,In=new P,Fa=new P,Nn=new P,Oi=new P,Bi=new P,kc=new P,Oa=new P,Ba=new P,za=new P,ka=new Xt,Ha=new Xt,Ga=new Xt;let ts=class es{constructor(t=new P,e=new P,n=new P){this.a=t,this.b=e,this.c=n}static getNormal(t,e,n,s){s.subVectors(n,e),un.subVectors(t,e),s.cross(un);const r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(t,e,n,s,r){un.subVectors(s,e),In.subVectors(n,e),Fa.subVectors(t,e);const o=un.dot(un),a=un.dot(In),c=un.dot(Fa),l=In.dot(In),u=In.dot(Fa),h=o*l-a*a;if(h===0)return r.set(0,0,0),null;const d=1/h,p=(l*c-a*u)*d,_=(o*u-a*c)*d;return r.set(1-p-_,_,p)}static containsPoint(t,e,n,s){return this.getBarycoord(t,e,n,s,Nn)===null?!1:Nn.x>=0&&Nn.y>=0&&Nn.x+Nn.y<=1}static getInterpolation(t,e,n,s,r,o,a,c){return this.getBarycoord(t,e,n,s,Nn)===null?(c.x=0,c.y=0,"z"in c&&(c.z=0),"w"in c&&(c.w=0),null):(c.setScalar(0),c.addScaledVector(r,Nn.x),c.addScaledVector(o,Nn.y),c.addScaledVector(a,Nn.z),c)}static getInterpolatedAttribute(t,e,n,s,r,o){return ka.setScalar(0),Ha.setScalar(0),Ga.setScalar(0),ka.fromBufferAttribute(t,e),Ha.fromBufferAttribute(t,n),Ga.fromBufferAttribute(t,s),o.setScalar(0),o.addScaledVector(ka,r.x),o.addScaledVector(Ha,r.y),o.addScaledVector(Ga,r.z),o}static isFrontFacing(t,e,n,s){return un.subVectors(n,e),In.subVectors(t,e),un.cross(In).dot(s)<0}set(t,e,n){return this.a.copy(t),this.b.copy(e),this.c.copy(n),this}setFromPointsAndIndices(t,e,n,s){return this.a.copy(t[e]),this.b.copy(t[n]),this.c.copy(t[s]),this}setFromAttributeAndIndices(t,e,n,s){return this.a.fromBufferAttribute(t,e),this.b.fromBufferAttribute(t,n),this.c.fromBufferAttribute(t,s),this}clone(){return new this.constructor().copy(this)}copy(t){return this.a.copy(t.a),this.b.copy(t.b),this.c.copy(t.c),this}getArea(){return un.subVectors(this.c,this.b),In.subVectors(this.a,this.b),un.cross(In).length()*.5}getMidpoint(t){return t.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(t){return es.getNormal(this.a,this.b,this.c,t)}getPlane(t){return t.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(t,e){return es.getBarycoord(t,this.a,this.b,this.c,e)}getInterpolation(t,e,n,s,r){return es.getInterpolation(t,this.a,this.b,this.c,e,n,s,r)}containsPoint(t){return es.containsPoint(t,this.a,this.b,this.c)}isFrontFacing(t){return es.isFrontFacing(this.a,this.b,this.c,t)}intersectsBox(t){return t.intersectsTriangle(this)}closestPointToPoint(t,e){const n=this.a,s=this.b,r=this.c;let o,a;Oi.subVectors(s,n),Bi.subVectors(r,n),Oa.subVectors(t,n);const c=Oi.dot(Oa),l=Bi.dot(Oa);if(c<=0&&l<=0)return e.copy(n);Ba.subVectors(t,s);const u=Oi.dot(Ba),h=Bi.dot(Ba);if(u>=0&&h<=u)return e.copy(s);const d=c*h-u*l;if(d<=0&&c>=0&&u<=0)return o=c/(c-u),e.copy(n).addScaledVector(Oi,o);za.subVectors(t,r);const p=Oi.dot(za),_=Bi.dot(za);if(_>=0&&p<=_)return e.copy(r);const g=p*l-c*_;if(g<=0&&l>=0&&_<=0)return a=l/(l-_),e.copy(n).addScaledVector(Bi,a);const m=u*_-p*h;if(m<=0&&h-u>=0&&p-_>=0)return kc.subVectors(r,s),a=(h-u)/(h-u+(p-_)),e.copy(s).addScaledVector(kc,a);const f=1/(m+g+d);return o=g*f,a=d*f,e.copy(n).addScaledVector(Oi,o).addScaledVector(Bi,a)}equals(t){return t.a.equals(this.a)&&t.b.equals(this.b)&&t.c.equals(this.c)}};const Bu={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},qn={h:0,s:0,l:0},cr={h:0,s:0,l:0};function Va(i,t,e){return e<0&&(e+=1),e>1&&(e-=1),e<1/6?i+(t-i)*6*e:e<1/2?t:e<2/3?i+(t-i)*6*(2/3-e):i}class Vt{constructor(t,e,n){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(t,e,n)}set(t,e,n){if(e===void 0&&n===void 0){const s=t;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(t,e,n);return this}setScalar(t){return this.r=t,this.g=t,this.b=t,this}setHex(t,e=ze){return t=Math.floor(t),this.r=(t>>16&255)/255,this.g=(t>>8&255)/255,this.b=(t&255)/255,qt.colorSpaceToWorking(this,e),this}setRGB(t,e,n,s=qt.workingColorSpace){return this.r=t,this.g=e,this.b=n,qt.colorSpaceToWorking(this,s),this}setHSL(t,e,n,s=qt.workingColorSpace){if(t=Pl(t,1),e=Dt(e,0,1),n=Dt(n,0,1),e===0)this.r=this.g=this.b=n;else{const r=n<=.5?n*(1+e):n+e-n*e,o=2*n-r;this.r=Va(o,r,t+1/3),this.g=Va(o,r,t),this.b=Va(o,r,t-1/3)}return qt.colorSpaceToWorking(this,s),this}setStyle(t,e=ze){function n(r){r!==void 0&&parseFloat(r)<1&&console.warn("THREE.Color: Alpha component of "+t+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(t)){let r;const o=s[1],a=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return n(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,e);if(r=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return n(r[4]),this.setRGB(Math.min(100,parseInt(r[1],10))/100,Math.min(100,parseInt(r[2],10))/100,Math.min(100,parseInt(r[3],10))/100,e);break;case"hsl":case"hsla":if(r=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return n(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,e);break;default:console.warn("THREE.Color: Unknown color model "+t)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(t)){const r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,e);if(o===6)return this.setHex(parseInt(r,16),e);console.warn("THREE.Color: Invalid hex color "+t)}else if(t&&t.length>0)return this.setColorName(t,e);return this}setColorName(t,e=ze){const n=Bu[t.toLowerCase()];return n!==void 0?this.setHex(n,e):console.warn("THREE.Color: Unknown color "+t),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(t){return this.r=t.r,this.g=t.g,this.b=t.b,this}copySRGBToLinear(t){return this.r=kn(t.r),this.g=kn(t.g),this.b=kn(t.b),this}copyLinearToSRGB(t){return this.r=ls(t.r),this.g=ls(t.g),this.b=ls(t.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(t=ze){return qt.workingToColorSpace(Oe.copy(this),t),Math.round(Dt(Oe.r*255,0,255))*65536+Math.round(Dt(Oe.g*255,0,255))*256+Math.round(Dt(Oe.b*255,0,255))}getHexString(t=ze){return("000000"+this.getHex(t).toString(16)).slice(-6)}getHSL(t,e=qt.workingColorSpace){qt.workingToColorSpace(Oe.copy(this),e);const n=Oe.r,s=Oe.g,r=Oe.b,o=Math.max(n,s,r),a=Math.min(n,s,r);let c,l;const u=(a+o)/2;if(a===o)c=0,l=0;else{const h=o-a;switch(l=u<=.5?h/(o+a):h/(2-o-a),o){case n:c=(s-r)/h+(s<r?6:0);break;case s:c=(r-n)/h+2;break;case r:c=(n-s)/h+4;break}c/=6}return t.h=c,t.s=l,t.l=u,t}getRGB(t,e=qt.workingColorSpace){return qt.workingToColorSpace(Oe.copy(this),e),t.r=Oe.r,t.g=Oe.g,t.b=Oe.b,t}getStyle(t=ze){qt.workingToColorSpace(Oe.copy(this),t);const e=Oe.r,n=Oe.g,s=Oe.b;return t!==ze?`color(${t} ${e.toFixed(3)} ${n.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(e*255)},${Math.round(n*255)},${Math.round(s*255)})`}offsetHSL(t,e,n){return this.getHSL(qn),this.setHSL(qn.h+t,qn.s+e,qn.l+n)}add(t){return this.r+=t.r,this.g+=t.g,this.b+=t.b,this}addColors(t,e){return this.r=t.r+e.r,this.g=t.g+e.g,this.b=t.b+e.b,this}addScalar(t){return this.r+=t,this.g+=t,this.b+=t,this}sub(t){return this.r=Math.max(0,this.r-t.r),this.g=Math.max(0,this.g-t.g),this.b=Math.max(0,this.b-t.b),this}multiply(t){return this.r*=t.r,this.g*=t.g,this.b*=t.b,this}multiplyScalar(t){return this.r*=t,this.g*=t,this.b*=t,this}lerp(t,e){return this.r+=(t.r-this.r)*e,this.g+=(t.g-this.g)*e,this.b+=(t.b-this.b)*e,this}lerpColors(t,e,n){return this.r=t.r+(e.r-t.r)*n,this.g=t.g+(e.g-t.g)*n,this.b=t.b+(e.b-t.b)*n,this}lerpHSL(t,e){this.getHSL(qn),t.getHSL(cr);const n=Gs(qn.h,cr.h,e),s=Gs(qn.s,cr.s,e),r=Gs(qn.l,cr.l,e);return this.setHSL(n,s,r),this}setFromVector3(t){return this.r=t.x,this.g=t.y,this.b=t.z,this}applyMatrix3(t){const e=this.r,n=this.g,s=this.b,r=t.elements;return this.r=r[0]*e+r[3]*n+r[6]*s,this.g=r[1]*e+r[4]*n+r[7]*s,this.b=r[2]*e+r[5]*n+r[8]*s,this}equals(t){return t.r===this.r&&t.g===this.g&&t.b===this.b}fromArray(t,e=0){return this.r=t[e],this.g=t[e+1],this.b=t[e+2],this}toArray(t=[],e=0){return t[e]=this.r,t[e+1]=this.g,t[e+2]=this.b,t}fromBufferAttribute(t,e){return this.r=t.getX(e),this.g=t.getY(e),this.b=t.getZ(e),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}}const Oe=new Vt;Vt.NAMES=Bu;let ng=0;class ri extends Ai{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:ng++}),this.uuid=zn(),this.name="",this.type="Material",this.blending=as,this.side=si,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=Ao,this.blendDst=Ro,this.blendEquation=gi,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new Vt(0,0,0),this.blendAlpha=0,this.depthFunc=us,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=Tc,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=Ci,this.stencilZFail=Ci,this.stencilZPass=Ci,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.allowOverride=!0,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(t){this._alphaTest>0!=t>0&&this.version++,this._alphaTest=t}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(t){if(t!==void 0)for(const e in t){const n=t[e];if(n===void 0){console.warn(`THREE.Material: parameter '${e}' has value of undefined.`);continue}const s=this[e];if(s===void 0){console.warn(`THREE.Material: '${e}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(n):s&&s.isVector3&&n&&n.isVector3?s.copy(n):this[e]=n}}toJSON(t){const e=t===void 0||typeof t=="string";e&&(t={textures:{},images:{}});const n={metadata:{version:4.7,type:"Material",generator:"Material.toJSON"}};n.uuid=this.uuid,n.type=this.type,this.name!==""&&(n.name=this.name),this.color&&this.color.isColor&&(n.color=this.color.getHex()),this.roughness!==void 0&&(n.roughness=this.roughness),this.metalness!==void 0&&(n.metalness=this.metalness),this.sheen!==void 0&&(n.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(n.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(n.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(n.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&this.emissiveIntensity!==1&&(n.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(n.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(n.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(n.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(n.shininess=this.shininess),this.clearcoat!==void 0&&(n.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(n.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(n.clearcoatMap=this.clearcoatMap.toJSON(t).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(n.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(t).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(n.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(t).uuid,n.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.dispersion!==void 0&&(n.dispersion=this.dispersion),this.iridescence!==void 0&&(n.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(n.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(n.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(n.iridescenceMap=this.iridescenceMap.toJSON(t).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(n.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(t).uuid),this.anisotropy!==void 0&&(n.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(n.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(n.anisotropyMap=this.anisotropyMap.toJSON(t).uuid),this.map&&this.map.isTexture&&(n.map=this.map.toJSON(t).uuid),this.matcap&&this.matcap.isTexture&&(n.matcap=this.matcap.toJSON(t).uuid),this.alphaMap&&this.alphaMap.isTexture&&(n.alphaMap=this.alphaMap.toJSON(t).uuid),this.lightMap&&this.lightMap.isTexture&&(n.lightMap=this.lightMap.toJSON(t).uuid,n.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(n.aoMap=this.aoMap.toJSON(t).uuid,n.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(n.bumpMap=this.bumpMap.toJSON(t).uuid,n.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(n.normalMap=this.normalMap.toJSON(t).uuid,n.normalMapType=this.normalMapType,n.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(n.displacementMap=this.displacementMap.toJSON(t).uuid,n.displacementScale=this.displacementScale,n.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(n.roughnessMap=this.roughnessMap.toJSON(t).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(n.metalnessMap=this.metalnessMap.toJSON(t).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(n.emissiveMap=this.emissiveMap.toJSON(t).uuid),this.specularMap&&this.specularMap.isTexture&&(n.specularMap=this.specularMap.toJSON(t).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(n.specularIntensityMap=this.specularIntensityMap.toJSON(t).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(n.specularColorMap=this.specularColorMap.toJSON(t).uuid),this.envMap&&this.envMap.isTexture&&(n.envMap=this.envMap.toJSON(t).uuid,this.combine!==void 0&&(n.combine=this.combine)),this.envMapRotation!==void 0&&(n.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(n.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(n.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(n.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(n.gradientMap=this.gradientMap.toJSON(t).uuid),this.transmission!==void 0&&(n.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(n.transmissionMap=this.transmissionMap.toJSON(t).uuid),this.thickness!==void 0&&(n.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(n.thicknessMap=this.thicknessMap.toJSON(t).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(n.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(n.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(n.size=this.size),this.shadowSide!==null&&(n.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(n.sizeAttenuation=this.sizeAttenuation),this.blending!==as&&(n.blending=this.blending),this.side!==si&&(n.side=this.side),this.vertexColors===!0&&(n.vertexColors=!0),this.opacity<1&&(n.opacity=this.opacity),this.transparent===!0&&(n.transparent=!0),this.blendSrc!==Ao&&(n.blendSrc=this.blendSrc),this.blendDst!==Ro&&(n.blendDst=this.blendDst),this.blendEquation!==gi&&(n.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(n.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(n.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(n.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(n.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(n.blendAlpha=this.blendAlpha),this.depthFunc!==us&&(n.depthFunc=this.depthFunc),this.depthTest===!1&&(n.depthTest=this.depthTest),this.depthWrite===!1&&(n.depthWrite=this.depthWrite),this.colorWrite===!1&&(n.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(n.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==Tc&&(n.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(n.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(n.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==Ci&&(n.stencilFail=this.stencilFail),this.stencilZFail!==Ci&&(n.stencilZFail=this.stencilZFail),this.stencilZPass!==Ci&&(n.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(n.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(n.rotation=this.rotation),this.polygonOffset===!0&&(n.polygonOffset=!0),this.polygonOffsetFactor!==0&&(n.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(n.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(n.linewidth=this.linewidth),this.dashSize!==void 0&&(n.dashSize=this.dashSize),this.gapSize!==void 0&&(n.gapSize=this.gapSize),this.scale!==void 0&&(n.scale=this.scale),this.dithering===!0&&(n.dithering=!0),this.alphaTest>0&&(n.alphaTest=this.alphaTest),this.alphaHash===!0&&(n.alphaHash=!0),this.alphaToCoverage===!0&&(n.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(n.premultipliedAlpha=!0),this.forceSinglePass===!0&&(n.forceSinglePass=!0),this.wireframe===!0&&(n.wireframe=!0),this.wireframeLinewidth>1&&(n.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(n.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(n.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(n.flatShading=!0),this.visible===!1&&(n.visible=!1),this.toneMapped===!1&&(n.toneMapped=!1),this.fog===!1&&(n.fog=!1),Object.keys(this.userData).length>0&&(n.userData=this.userData);function s(r){const o=[];for(const a in r){const c=r[a];delete c.metadata,o.push(c)}return o}if(e){const r=s(t.textures),o=s(t.images);r.length>0&&(n.textures=r),o.length>0&&(n.images=o)}return n}clone(){return new this.constructor().copy(this)}copy(t){this.name=t.name,this.blending=t.blending,this.side=t.side,this.vertexColors=t.vertexColors,this.opacity=t.opacity,this.transparent=t.transparent,this.blendSrc=t.blendSrc,this.blendDst=t.blendDst,this.blendEquation=t.blendEquation,this.blendSrcAlpha=t.blendSrcAlpha,this.blendDstAlpha=t.blendDstAlpha,this.blendEquationAlpha=t.blendEquationAlpha,this.blendColor.copy(t.blendColor),this.blendAlpha=t.blendAlpha,this.depthFunc=t.depthFunc,this.depthTest=t.depthTest,this.depthWrite=t.depthWrite,this.stencilWriteMask=t.stencilWriteMask,this.stencilFunc=t.stencilFunc,this.stencilRef=t.stencilRef,this.stencilFuncMask=t.stencilFuncMask,this.stencilFail=t.stencilFail,this.stencilZFail=t.stencilZFail,this.stencilZPass=t.stencilZPass,this.stencilWrite=t.stencilWrite;const e=t.clippingPlanes;let n=null;if(e!==null){const s=e.length;n=new Array(s);for(let r=0;r!==s;++r)n[r]=e[r].clone()}return this.clippingPlanes=n,this.clipIntersection=t.clipIntersection,this.clipShadows=t.clipShadows,this.shadowSide=t.shadowSide,this.colorWrite=t.colorWrite,this.precision=t.precision,this.polygonOffset=t.polygonOffset,this.polygonOffsetFactor=t.polygonOffsetFactor,this.polygonOffsetUnits=t.polygonOffsetUnits,this.dithering=t.dithering,this.alphaTest=t.alphaTest,this.alphaHash=t.alphaHash,this.alphaToCoverage=t.alphaToCoverage,this.premultipliedAlpha=t.premultipliedAlpha,this.forceSinglePass=t.forceSinglePass,this.visible=t.visible,this.toneMapped=t.toneMapped,this.userData=JSON.parse(JSON.stringify(t.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(t){t===!0&&this.version++}}class _i extends ri{constructor(t){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new Vt(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new An,this.combine=Su,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.lightMap=t.lightMap,this.lightMapIntensity=t.lightMapIntensity,this.aoMap=t.aoMap,this.aoMapIntensity=t.aoMapIntensity,this.specularMap=t.specularMap,this.alphaMap=t.alphaMap,this.envMap=t.envMap,this.envMapRotation.copy(t.envMapRotation),this.combine=t.combine,this.reflectivity=t.reflectivity,this.refractionRatio=t.refractionRatio,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.wireframeLinecap=t.wireframeLinecap,this.wireframeLinejoin=t.wireframeLinejoin,this.fog=t.fog,this}}const xe=new P,hr=new wt;let ig=0;class Ie{constructor(t,e,n=!1){if(Array.isArray(t))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,Object.defineProperty(this,"id",{value:ig++}),this.name="",this.array=t,this.itemSize=e,this.count=t!==void 0?t.length/e:0,this.normalized=n,this.usage=dl,this.updateRanges=[],this.gpuType=bn,this.version=0}onUploadCallback(){}set needsUpdate(t){t===!0&&this.version++}setUsage(t){return this.usage=t,this}addUpdateRange(t,e){this.updateRanges.push({start:t,count:e})}clearUpdateRanges(){this.updateRanges.length=0}copy(t){return this.name=t.name,this.array=new t.array.constructor(t.array),this.itemSize=t.itemSize,this.count=t.count,this.normalized=t.normalized,this.usage=t.usage,this.gpuType=t.gpuType,this}copyAt(t,e,n){t*=this.itemSize,n*=e.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[t+s]=e.array[n+s];return this}copyArray(t){return this.array.set(t),this}applyMatrix3(t){if(this.itemSize===2)for(let e=0,n=this.count;e<n;e++)hr.fromBufferAttribute(this,e),hr.applyMatrix3(t),this.setXY(e,hr.x,hr.y);else if(this.itemSize===3)for(let e=0,n=this.count;e<n;e++)xe.fromBufferAttribute(this,e),xe.applyMatrix3(t),this.setXYZ(e,xe.x,xe.y,xe.z);return this}applyMatrix4(t){for(let e=0,n=this.count;e<n;e++)xe.fromBufferAttribute(this,e),xe.applyMatrix4(t),this.setXYZ(e,xe.x,xe.y,xe.z);return this}applyNormalMatrix(t){for(let e=0,n=this.count;e<n;e++)xe.fromBufferAttribute(this,e),xe.applyNormalMatrix(t),this.setXYZ(e,xe.x,xe.y,xe.z);return this}transformDirection(t){for(let e=0,n=this.count;e<n;e++)xe.fromBufferAttribute(this,e),xe.transformDirection(t),this.setXYZ(e,xe.x,xe.y,xe.z);return this}set(t,e=0){return this.array.set(t,e),this}getComponent(t,e){let n=this.array[t*this.itemSize+e];return this.normalized&&(n=fn(n,this.array)),n}setComponent(t,e,n){return this.normalized&&(n=Qt(n,this.array)),this.array[t*this.itemSize+e]=n,this}getX(t){let e=this.array[t*this.itemSize];return this.normalized&&(e=fn(e,this.array)),e}setX(t,e){return this.normalized&&(e=Qt(e,this.array)),this.array[t*this.itemSize]=e,this}getY(t){let e=this.array[t*this.itemSize+1];return this.normalized&&(e=fn(e,this.array)),e}setY(t,e){return this.normalized&&(e=Qt(e,this.array)),this.array[t*this.itemSize+1]=e,this}getZ(t){let e=this.array[t*this.itemSize+2];return this.normalized&&(e=fn(e,this.array)),e}setZ(t,e){return this.normalized&&(e=Qt(e,this.array)),this.array[t*this.itemSize+2]=e,this}getW(t){let e=this.array[t*this.itemSize+3];return this.normalized&&(e=fn(e,this.array)),e}setW(t,e){return this.normalized&&(e=Qt(e,this.array)),this.array[t*this.itemSize+3]=e,this}setXY(t,e,n){return t*=this.itemSize,this.normalized&&(e=Qt(e,this.array),n=Qt(n,this.array)),this.array[t+0]=e,this.array[t+1]=n,this}setXYZ(t,e,n,s){return t*=this.itemSize,this.normalized&&(e=Qt(e,this.array),n=Qt(n,this.array),s=Qt(s,this.array)),this.array[t+0]=e,this.array[t+1]=n,this.array[t+2]=s,this}setXYZW(t,e,n,s,r){return t*=this.itemSize,this.normalized&&(e=Qt(e,this.array),n=Qt(n,this.array),s=Qt(s,this.array),r=Qt(r,this.array)),this.array[t+0]=e,this.array[t+1]=n,this.array[t+2]=s,this.array[t+3]=r,this}onUpload(t){return this.onUploadCallback=t,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){const t={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(t.name=this.name),this.usage!==dl&&(t.usage=this.usage),t}}class zu extends Ie{constructor(t,e,n){super(new Uint16Array(t),e,n)}}class ku extends Ie{constructor(t,e,n){super(new Uint32Array(t),e,n)}}class ae extends Ie{constructor(t,e,n){super(new Float32Array(t),e,n)}}let sg=0;const rn=new Jt,Wa=new ye,zi=new P,Je=new Rn,Es=new Rn,Ae=new P;class ne extends Ai{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:sg++}),this.uuid=zn(),this.name="",this.type="BufferGeometry",this.index=null,this.indirect=null,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={}}getIndex(){return this.index}setIndex(t){return Array.isArray(t)?this.index=new(Nu(t)?ku:zu)(t,1):this.index=t,this}setIndirect(t){return this.indirect=t,this}getIndirect(){return this.indirect}getAttribute(t){return this.attributes[t]}setAttribute(t,e){return this.attributes[t]=e,this}deleteAttribute(t){return delete this.attributes[t],this}hasAttribute(t){return this.attributes[t]!==void 0}addGroup(t,e,n=0){this.groups.push({start:t,count:e,materialIndex:n})}clearGroups(){this.groups=[]}setDrawRange(t,e){this.drawRange.start=t,this.drawRange.count=e}applyMatrix4(t){const e=this.attributes.position;e!==void 0&&(e.applyMatrix4(t),e.needsUpdate=!0);const n=this.attributes.normal;if(n!==void 0){const r=new Bt().getNormalMatrix(t);n.applyNormalMatrix(r),n.needsUpdate=!0}const s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(t),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}applyQuaternion(t){return rn.makeRotationFromQuaternion(t),this.applyMatrix4(rn),this}rotateX(t){return rn.makeRotationX(t),this.applyMatrix4(rn),this}rotateY(t){return rn.makeRotationY(t),this.applyMatrix4(rn),this}rotateZ(t){return rn.makeRotationZ(t),this.applyMatrix4(rn),this}translate(t,e,n){return rn.makeTranslation(t,e,n),this.applyMatrix4(rn),this}scale(t,e,n){return rn.makeScale(t,e,n),this.applyMatrix4(rn),this}lookAt(t){return Wa.lookAt(t),Wa.updateMatrix(),this.applyMatrix4(Wa.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(zi).negate(),this.translate(zi.x,zi.y,zi.z),this}setFromPoints(t){const e=this.getAttribute("position");if(e===void 0){const n=[];for(let s=0,r=t.length;s<r;s++){const o=t[s];n.push(o.x,o.y,o.z||0)}this.setAttribute("position",new ae(n,3))}else{const n=Math.min(t.length,e.count);for(let s=0;s<n;s++){const r=t[s];e.setXYZ(s,r.x,r.y,r.z||0)}t.length>e.count&&console.warn("THREE.BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry."),e.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new Rn);const t=this.attributes.position,e=this.morphAttributes.position;if(t&&t.isGLBufferAttribute){console.error("THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new P(-1/0,-1/0,-1/0),new P(1/0,1/0,1/0));return}if(t!==void 0){if(this.boundingBox.setFromBufferAttribute(t),e)for(let n=0,s=e.length;n<s;n++){const r=e[n];Je.setFromBufferAttribute(r),this.morphTargetsRelative?(Ae.addVectors(this.boundingBox.min,Je.min),this.boundingBox.expandByPoint(Ae),Ae.addVectors(this.boundingBox.max,Je.max),this.boundingBox.expandByPoint(Ae)):(this.boundingBox.expandByPoint(Je.min),this.boundingBox.expandByPoint(Je.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new Gn);const t=this.attributes.position,e=this.morphAttributes.position;if(t&&t.isGLBufferAttribute){console.error("THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new P,1/0);return}if(t){const n=this.boundingSphere.center;if(Je.setFromBufferAttribute(t),e)for(let r=0,o=e.length;r<o;r++){const a=e[r];Es.setFromBufferAttribute(a),this.morphTargetsRelative?(Ae.addVectors(Je.min,Es.min),Je.expandByPoint(Ae),Ae.addVectors(Je.max,Es.max),Je.expandByPoint(Ae)):(Je.expandByPoint(Es.min),Je.expandByPoint(Es.max))}Je.getCenter(n);let s=0;for(let r=0,o=t.count;r<o;r++)Ae.fromBufferAttribute(t,r),s=Math.max(s,n.distanceToSquared(Ae));if(e)for(let r=0,o=e.length;r<o;r++){const a=e[r],c=this.morphTargetsRelative;for(let l=0,u=a.count;l<u;l++)Ae.fromBufferAttribute(a,l),c&&(zi.fromBufferAttribute(t,l),Ae.add(zi)),s=Math.max(s,n.distanceToSquared(Ae))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){const t=this.index,e=this.attributes;if(t===null||e.position===void 0||e.normal===void 0||e.uv===void 0){console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}const n=e.position,s=e.normal,r=e.uv;this.hasAttribute("tangent")===!1&&this.setAttribute("tangent",new Ie(new Float32Array(4*n.count),4));const o=this.getAttribute("tangent"),a=[],c=[];for(let I=0;I<n.count;I++)a[I]=new P,c[I]=new P;const l=new P,u=new P,h=new P,d=new wt,p=new wt,_=new wt,g=new P,m=new P;function f(I,y,w){l.fromBufferAttribute(n,I),u.fromBufferAttribute(n,y),h.fromBufferAttribute(n,w),d.fromBufferAttribute(r,I),p.fromBufferAttribute(r,y),_.fromBufferAttribute(r,w),u.sub(l),h.sub(l),p.sub(d),_.sub(d);const S=1/(p.x*_.y-_.x*p.y);isFinite(S)&&(g.copy(u).multiplyScalar(_.y).addScaledVector(h,-p.y).multiplyScalar(S),m.copy(h).multiplyScalar(p.x).addScaledVector(u,-_.x).multiplyScalar(S),a[I].add(g),a[y].add(g),a[w].add(g),c[I].add(m),c[y].add(m),c[w].add(m))}let T=this.groups;T.length===0&&(T=[{start:0,count:t.count}]);for(let I=0,y=T.length;I<y;++I){const w=T[I],S=w.start,D=w.count;for(let F=S,z=S+D;F<z;F+=3)f(t.getX(F+0),t.getX(F+1),t.getX(F+2))}const E=new P,x=new P,C=new P,R=new P;function L(I){C.fromBufferAttribute(s,I),R.copy(C);const y=a[I];E.copy(y),E.sub(C.multiplyScalar(C.dot(y))).normalize(),x.crossVectors(R,y);const S=x.dot(c[I])<0?-1:1;o.setXYZW(I,E.x,E.y,E.z,S)}for(let I=0,y=T.length;I<y;++I){const w=T[I],S=w.start,D=w.count;for(let F=S,z=S+D;F<z;F+=3)L(t.getX(F+0)),L(t.getX(F+1)),L(t.getX(F+2))}}computeVertexNormals(){const t=this.index,e=this.getAttribute("position");if(e!==void 0){let n=this.getAttribute("normal");if(n===void 0)n=new Ie(new Float32Array(e.count*3),3),this.setAttribute("normal",n);else for(let d=0,p=n.count;d<p;d++)n.setXYZ(d,0,0,0);const s=new P,r=new P,o=new P,a=new P,c=new P,l=new P,u=new P,h=new P;if(t)for(let d=0,p=t.count;d<p;d+=3){const _=t.getX(d+0),g=t.getX(d+1),m=t.getX(d+2);s.fromBufferAttribute(e,_),r.fromBufferAttribute(e,g),o.fromBufferAttribute(e,m),u.subVectors(o,r),h.subVectors(s,r),u.cross(h),a.fromBufferAttribute(n,_),c.fromBufferAttribute(n,g),l.fromBufferAttribute(n,m),a.add(u),c.add(u),l.add(u),n.setXYZ(_,a.x,a.y,a.z),n.setXYZ(g,c.x,c.y,c.z),n.setXYZ(m,l.x,l.y,l.z)}else for(let d=0,p=e.count;d<p;d+=3)s.fromBufferAttribute(e,d+0),r.fromBufferAttribute(e,d+1),o.fromBufferAttribute(e,d+2),u.subVectors(o,r),h.subVectors(s,r),u.cross(h),n.setXYZ(d+0,u.x,u.y,u.z),n.setXYZ(d+1,u.x,u.y,u.z),n.setXYZ(d+2,u.x,u.y,u.z);this.normalizeNormals(),n.needsUpdate=!0}}normalizeNormals(){const t=this.attributes.normal;for(let e=0,n=t.count;e<n;e++)Ae.fromBufferAttribute(t,e),Ae.normalize(),t.setXYZ(e,Ae.x,Ae.y,Ae.z)}toNonIndexed(){function t(a,c){const l=a.array,u=a.itemSize,h=a.normalized,d=new l.constructor(c.length*u);let p=0,_=0;for(let g=0,m=c.length;g<m;g++){a.isInterleavedBufferAttribute?p=c[g]*a.data.stride+a.offset:p=c[g]*u;for(let f=0;f<u;f++)d[_++]=l[p++]}return new Ie(d,u,h)}if(this.index===null)return console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;const e=new ne,n=this.index.array,s=this.attributes;for(const a in s){const c=s[a],l=t(c,n);e.setAttribute(a,l)}const r=this.morphAttributes;for(const a in r){const c=[],l=r[a];for(let u=0,h=l.length;u<h;u++){const d=l[u],p=t(d,n);c.push(p)}e.morphAttributes[a]=c}e.morphTargetsRelative=this.morphTargetsRelative;const o=this.groups;for(let a=0,c=o.length;a<c;a++){const l=o[a];e.addGroup(l.start,l.count,l.materialIndex)}return e}toJSON(){const t={metadata:{version:4.7,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(t.uuid=this.uuid,t.type=this.type,this.name!==""&&(t.name=this.name),Object.keys(this.userData).length>0&&(t.userData=this.userData),this.parameters!==void 0){const c=this.parameters;for(const l in c)c[l]!==void 0&&(t[l]=c[l]);return t}t.data={attributes:{}};const e=this.index;e!==null&&(t.data.index={type:e.array.constructor.name,array:Array.prototype.slice.call(e.array)});const n=this.attributes;for(const c in n){const l=n[c];t.data.attributes[c]=l.toJSON(t.data)}const s={};let r=!1;for(const c in this.morphAttributes){const l=this.morphAttributes[c],u=[];for(let h=0,d=l.length;h<d;h++){const p=l[h];u.push(p.toJSON(t.data))}u.length>0&&(s[c]=u,r=!0)}r&&(t.data.morphAttributes=s,t.data.morphTargetsRelative=this.morphTargetsRelative);const o=this.groups;o.length>0&&(t.data.groups=JSON.parse(JSON.stringify(o)));const a=this.boundingSphere;return a!==null&&(t.data.boundingSphere=a.toJSON()),t}clone(){return new this.constructor().copy(this)}copy(t){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;const e={};this.name=t.name;const n=t.index;n!==null&&this.setIndex(n.clone());const s=t.attributes;for(const l in s){const u=s[l];this.setAttribute(l,u.clone(e))}const r=t.morphAttributes;for(const l in r){const u=[],h=r[l];for(let d=0,p=h.length;d<p;d++)u.push(h[d].clone(e));this.morphAttributes[l]=u}this.morphTargetsRelative=t.morphTargetsRelative;const o=t.groups;for(let l=0,u=o.length;l<u;l++){const h=o[l];this.addGroup(h.start,h.count,h.materialIndex)}const a=t.boundingBox;a!==null&&(this.boundingBox=a.clone());const c=t.boundingSphere;return c!==null&&(this.boundingSphere=c.clone()),this.drawRange.start=t.drawRange.start,this.drawRange.count=t.drawRange.count,this.userData=t.userData,this}dispose(){this.dispatchEvent({type:"dispose"})}}const Hc=new Jt,ui=new fa,ur=new Gn,Gc=new P,dr=new P,fr=new P,pr=new P,Xa=new P,mr=new P,Vc=new P,gr=new P;class be extends ye{constructor(t=new ne,e=new _i){super(),this.isMesh=!0,this.type="Mesh",this.geometry=t,this.material=e,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.count=1,this.updateMorphTargets()}copy(t,e){return super.copy(t,e),t.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=t.morphTargetInfluences.slice()),t.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},t.morphTargetDictionary)),this.material=Array.isArray(t.material)?t.material.slice():t.material,this.geometry=t.geometry,this}updateMorphTargets(){const e=this.geometry.morphAttributes,n=Object.keys(e);if(n.length>0){const s=e[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){const a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}getVertexPosition(t,e){const n=this.geometry,s=n.attributes.position,r=n.morphAttributes.position,o=n.morphTargetsRelative;e.fromBufferAttribute(s,t);const a=this.morphTargetInfluences;if(r&&a){mr.set(0,0,0);for(let c=0,l=r.length;c<l;c++){const u=a[c],h=r[c];u!==0&&(Xa.fromBufferAttribute(h,t),o?mr.addScaledVector(Xa,u):mr.addScaledVector(Xa.sub(e),u))}e.add(mr)}return e}raycast(t,e){const n=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(n.boundingSphere===null&&n.computeBoundingSphere(),ur.copy(n.boundingSphere),ur.applyMatrix4(r),ui.copy(t.ray).recast(t.near),!(ur.containsPoint(ui.origin)===!1&&(ui.intersectSphere(ur,Gc)===null||ui.origin.distanceToSquared(Gc)>(t.far-t.near)**2))&&(Hc.copy(r).invert(),ui.copy(t.ray).applyMatrix4(Hc),!(n.boundingBox!==null&&ui.intersectsBox(n.boundingBox)===!1)&&this._computeIntersections(t,e,ui)))}_computeIntersections(t,e,n){let s;const r=this.geometry,o=this.material,a=r.index,c=r.attributes.position,l=r.attributes.uv,u=r.attributes.uv1,h=r.attributes.normal,d=r.groups,p=r.drawRange;if(a!==null)if(Array.isArray(o))for(let _=0,g=d.length;_<g;_++){const m=d[_],f=o[m.materialIndex],T=Math.max(m.start,p.start),E=Math.min(a.count,Math.min(m.start+m.count,p.start+p.count));for(let x=T,C=E;x<C;x+=3){const R=a.getX(x),L=a.getX(x+1),I=a.getX(x+2);s=_r(this,f,t,n,l,u,h,R,L,I),s&&(s.faceIndex=Math.floor(x/3),s.face.materialIndex=m.materialIndex,e.push(s))}}else{const _=Math.max(0,p.start),g=Math.min(a.count,p.start+p.count);for(let m=_,f=g;m<f;m+=3){const T=a.getX(m),E=a.getX(m+1),x=a.getX(m+2);s=_r(this,o,t,n,l,u,h,T,E,x),s&&(s.faceIndex=Math.floor(m/3),e.push(s))}}else if(c!==void 0)if(Array.isArray(o))for(let _=0,g=d.length;_<g;_++){const m=d[_],f=o[m.materialIndex],T=Math.max(m.start,p.start),E=Math.min(c.count,Math.min(m.start+m.count,p.start+p.count));for(let x=T,C=E;x<C;x+=3){const R=x,L=x+1,I=x+2;s=_r(this,f,t,n,l,u,h,R,L,I),s&&(s.faceIndex=Math.floor(x/3),s.face.materialIndex=m.materialIndex,e.push(s))}}else{const _=Math.max(0,p.start),g=Math.min(c.count,p.start+p.count);for(let m=_,f=g;m<f;m+=3){const T=m,E=m+1,x=m+2;s=_r(this,o,t,n,l,u,h,T,E,x),s&&(s.faceIndex=Math.floor(m/3),e.push(s))}}}}function rg(i,t,e,n,s,r,o,a){let c;if(t.side===qe?c=n.intersectTriangle(o,r,s,!0,a):c=n.intersectTriangle(s,r,o,t.side===si,a),c===null)return null;gr.copy(a),gr.applyMatrix4(i.matrixWorld);const l=e.ray.origin.distanceTo(gr);return l<e.near||l>e.far?null:{distance:l,point:gr.clone(),object:i}}function _r(i,t,e,n,s,r,o,a,c,l){i.getVertexPosition(a,dr),i.getVertexPosition(c,fr),i.getVertexPosition(l,pr);const u=rg(i,t,e,n,dr,fr,pr,Vc);if(u){const h=new P;ts.getBarycoord(Vc,dr,fr,pr,h),s&&(u.uv=ts.getInterpolatedAttribute(s,a,c,l,h,new wt)),r&&(u.uv1=ts.getInterpolatedAttribute(r,a,c,l,h,new wt)),o&&(u.normal=ts.getInterpolatedAttribute(o,a,c,l,h,new P),u.normal.dot(n.direction)>0&&u.normal.multiplyScalar(-1));const d={a,b:c,c:l,normal:new P,materialIndex:0};ts.getNormal(dr,fr,pr,d.normal),u.face=d,u.barycoord=h}return u}class Zs extends ne{constructor(t=1,e=1,n=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:t,height:e,depth:n,widthSegments:s,heightSegments:r,depthSegments:o};const a=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);const c=[],l=[],u=[],h=[];let d=0,p=0;_("z","y","x",-1,-1,n,e,t,o,r,0),_("z","y","x",1,-1,n,e,-t,o,r,1),_("x","z","y",1,1,t,n,e,s,o,2),_("x","z","y",1,-1,t,n,-e,s,o,3),_("x","y","z",1,-1,t,e,n,s,r,4),_("x","y","z",-1,-1,t,e,-n,s,r,5),this.setIndex(c),this.setAttribute("position",new ae(l,3)),this.setAttribute("normal",new ae(u,3)),this.setAttribute("uv",new ae(h,2));function _(g,m,f,T,E,x,C,R,L,I,y){const w=x/L,S=C/I,D=x/2,F=C/2,z=R/2,X=L+1,W=I+1;let J=0,H=0;const it=new P;for(let ht=0;ht<W;ht++){const vt=ht*S-F;for(let Ft=0;Ft<X;Ft++){const se=Ft*w-D;it[g]=se*T,it[m]=vt*E,it[f]=z,l.push(it.x,it.y,it.z),it[g]=0,it[m]=0,it[f]=R>0?1:-1,u.push(it.x,it.y,it.z),h.push(Ft/L),h.push(1-ht/I),J+=1}}for(let ht=0;ht<I;ht++)for(let vt=0;vt<L;vt++){const Ft=d+vt+X*ht,se=d+vt+X*(ht+1),jt=d+(vt+1)+X*(ht+1),Y=d+(vt+1)+X*ht;c.push(Ft,se,Y),c.push(se,jt,Y),H+=6}a.addGroup(p,H,y),p+=H,d+=J}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new Zs(t.width,t.height,t.depth,t.widthSegments,t.heightSegments,t.depthSegments)}}function ms(i){const t={};for(const e in i){t[e]={};for(const n in i[e]){const s=i[e][n];s&&(s.isColor||s.isMatrix3||s.isMatrix4||s.isVector2||s.isVector3||s.isVector4||s.isTexture||s.isQuaternion)?s.isRenderTargetTexture?(console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),t[e][n]=null):t[e][n]=s.clone():Array.isArray(s)?t[e][n]=s.slice():t[e][n]=s}}return t}function Ve(i){const t={};for(let e=0;e<i.length;e++){const n=ms(i[e]);for(const s in n)t[s]=n[s]}return t}function ag(i){const t=[];for(let e=0;e<i.length;e++)t.push(i[e].clone());return t}function Hu(i){const t=i.getRenderTarget();return t===null?i.outputColorSpace:t.isXRRenderTarget===!0?t.texture.colorSpace:qt.workingColorSpace}const Ul={clone:ms,merge:Ve};var og=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,lg=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`;class Hn extends ri{constructor(t){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=og,this.fragmentShader=lg,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,t!==void 0&&this.setValues(t)}copy(t){return super.copy(t),this.fragmentShader=t.fragmentShader,this.vertexShader=t.vertexShader,this.uniforms=ms(t.uniforms),this.uniformsGroups=ag(t.uniformsGroups),this.defines=Object.assign({},t.defines),this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.fog=t.fog,this.lights=t.lights,this.clipping=t.clipping,this.extensions=Object.assign({},t.extensions),this.glslVersion=t.glslVersion,this}toJSON(t){const e=super.toJSON(t);e.glslVersion=this.glslVersion,e.uniforms={};for(const s in this.uniforms){const o=this.uniforms[s].value;o&&o.isTexture?e.uniforms[s]={type:"t",value:o.toJSON(t).uuid}:o&&o.isColor?e.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?e.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?e.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?e.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?e.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?e.uniforms[s]={type:"m4",value:o.toArray()}:e.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(e.defines=this.defines),e.vertexShader=this.vertexShader,e.fragmentShader=this.fragmentShader,e.lights=this.lights,e.clipping=this.clipping;const n={};for(const s in this.extensions)this.extensions[s]===!0&&(n[s]=!0);return Object.keys(n).length>0&&(e.extensions=n),e}}class Gu extends ye{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new Jt,this.projectionMatrix=new Jt,this.projectionMatrixInverse=new Jt,this.coordinateSystem=wn,this._reversedDepth=!1}get reversedDepth(){return this._reversedDepth}copy(t,e){return super.copy(t,e),this.matrixWorldInverse.copy(t.matrixWorldInverse),this.projectionMatrix.copy(t.projectionMatrix),this.projectionMatrixInverse.copy(t.projectionMatrixInverse),this.coordinateSystem=t.coordinateSystem,this}getWorldDirection(t){return super.getWorldDirection(t).negate()}updateMatrixWorld(t){super.updateMatrixWorld(t),this.matrixWorldInverse.copy(this.matrixWorld).invert()}updateWorldMatrix(t,e){super.updateWorldMatrix(t,e),this.matrixWorldInverse.copy(this.matrixWorld).invert()}clone(){return new this.constructor().copy(this)}}const jn=new P,Wc=new wt,Xc=new wt;class Qe extends Gu{constructor(t=50,e=1,n=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=t,this.zoom=1,this.near=n,this.far=s,this.focus=10,this.aspect=e,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(t,e){return super.copy(t,e),this.fov=t.fov,this.zoom=t.zoom,this.near=t.near,this.far=t.far,this.focus=t.focus,this.aspect=t.aspect,this.view=t.view===null?null:Object.assign({},t.view),this.filmGauge=t.filmGauge,this.filmOffset=t.filmOffset,this}setFocalLength(t){const e=.5*this.getFilmHeight()/t;this.fov=qs*2*Math.atan(e),this.updateProjectionMatrix()}getFocalLength(){const t=Math.tan(Hs*.5*this.fov);return .5*this.getFilmHeight()/t}getEffectiveFOV(){return qs*2*Math.atan(Math.tan(Hs*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(t,e,n){jn.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),e.set(jn.x,jn.y).multiplyScalar(-t/jn.z),jn.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),n.set(jn.x,jn.y).multiplyScalar(-t/jn.z)}getViewSize(t,e){return this.getViewBounds(t,Wc,Xc),e.subVectors(Xc,Wc)}setViewOffset(t,e,n,s,r,o){this.aspect=t/e,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=t,this.view.fullHeight=e,this.view.offsetX=n,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){const t=this.near;let e=t*Math.tan(Hs*.5*this.fov)/this.zoom,n=2*e,s=this.aspect*n,r=-.5*s;const o=this.view;if(this.view!==null&&this.view.enabled){const c=o.fullWidth,l=o.fullHeight;r+=o.offsetX*s/c,e-=o.offsetY*n/l,s*=o.width/c,n*=o.height/l}const a=this.filmOffset;a!==0&&(r+=t*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,e,e-n,t,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(t){const e=super.toJSON(t);return e.object.fov=this.fov,e.object.zoom=this.zoom,e.object.near=this.near,e.object.far=this.far,e.object.focus=this.focus,e.object.aspect=this.aspect,this.view!==null&&(e.object.view=Object.assign({},this.view)),e.object.filmGauge=this.filmGauge,e.object.filmOffset=this.filmOffset,e}}const ki=-90,Hi=1;class cg extends ye{constructor(t,e,n){super(),this.type="CubeCamera",this.renderTarget=n,this.coordinateSystem=null,this.activeMipmapLevel=0;const s=new Qe(ki,Hi,t,e);s.layers=this.layers,this.add(s);const r=new Qe(ki,Hi,t,e);r.layers=this.layers,this.add(r);const o=new Qe(ki,Hi,t,e);o.layers=this.layers,this.add(o);const a=new Qe(ki,Hi,t,e);a.layers=this.layers,this.add(a);const c=new Qe(ki,Hi,t,e);c.layers=this.layers,this.add(c);const l=new Qe(ki,Hi,t,e);l.layers=this.layers,this.add(l)}updateCoordinateSystem(){const t=this.coordinateSystem,e=this.children.concat(),[n,s,r,o,a,c]=e;for(const l of e)this.remove(l);if(t===wn)n.up.set(0,1,0),n.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),c.up.set(0,1,0),c.lookAt(0,0,-1);else if(t===sa)n.up.set(0,-1,0),n.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),c.up.set(0,-1,0),c.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+t);for(const l of e)this.add(l),l.updateMatrixWorld()}update(t,e){this.parent===null&&this.updateMatrixWorld();const{renderTarget:n,activeMipmapLevel:s}=this;this.coordinateSystem!==t.coordinateSystem&&(this.coordinateSystem=t.coordinateSystem,this.updateCoordinateSystem());const[r,o,a,c,l,u]=this.children,h=t.getRenderTarget(),d=t.getActiveCubeFace(),p=t.getActiveMipmapLevel(),_=t.xr.enabled;t.xr.enabled=!1;const g=n.texture.generateMipmaps;n.texture.generateMipmaps=!1,t.setRenderTarget(n,0,s),t.render(e,r),t.setRenderTarget(n,1,s),t.render(e,o),t.setRenderTarget(n,2,s),t.render(e,a),t.setRenderTarget(n,3,s),t.render(e,c),t.setRenderTarget(n,4,s),t.render(e,l),n.texture.generateMipmaps=g,t.setRenderTarget(n,5,s),t.render(e,u),t.setRenderTarget(h,d,p),t.xr.enabled=_,n.texture.needsPMREMUpdate=!0}}class Vu extends Ne{constructor(t=[],e=ds,n,s,r,o,a,c,l,u){super(t,e,n,s,r,o,a,c,l,u),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(t){this.image=t}}class hg extends Ti{constructor(t=1,e={}){super(t,t,e),this.isWebGLCubeRenderTarget=!0;const n={width:t,height:t,depth:1},s=[n,n,n,n,n,n];this.texture=new Vu(s),this._setTextureOptions(e),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(t,e){this.texture.type=e.type,this.texture.colorSpace=e.colorSpace,this.texture.generateMipmaps=e.generateMipmaps,this.texture.minFilter=e.minFilter,this.texture.magFilter=e.magFilter;const n={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},s=new Zs(5,5,5),r=new Hn({name:"CubemapFromEquirect",uniforms:ms(n.uniforms),vertexShader:n.vertexShader,fragmentShader:n.fragmentShader,side:qe,blending:ei});r.uniforms.tEquirect.value=e;const o=new be(s,r),a=e.minFilter;return e.minFilter===Si&&(e.minFilter=ln),new cg(1,10,this).update(t,o),e.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(t,e=!0,n=!0,s=!0){const r=t.getRenderTarget();for(let o=0;o<6;o++)t.setRenderTarget(this,o),t.clear(e,n,s);t.setRenderTarget(r)}}class Qn extends ye{constructor(){super(),this.isGroup=!0,this.type="Group"}}const ug={type:"move"};class $a{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new Qn,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new Qn,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new P,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new P),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new Qn,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new P,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new P),this._grip}dispatchEvent(t){return this._targetRay!==null&&this._targetRay.dispatchEvent(t),this._grip!==null&&this._grip.dispatchEvent(t),this._hand!==null&&this._hand.dispatchEvent(t),this}connect(t){if(t&&t.hand){const e=this._hand;if(e)for(const n of t.hand.values())this._getHandJoint(e,n)}return this.dispatchEvent({type:"connected",data:t}),this}disconnect(t){return this.dispatchEvent({type:"disconnected",data:t}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(t,e,n){let s=null,r=null,o=null;const a=this._targetRay,c=this._grip,l=this._hand;if(t&&e.session.visibilityState!=="visible-blurred"){if(l&&t.hand){o=!0;for(const g of t.hand.values()){const m=e.getJointPose(g,n),f=this._getHandJoint(l,g);m!==null&&(f.matrix.fromArray(m.transform.matrix),f.matrix.decompose(f.position,f.rotation,f.scale),f.matrixWorldNeedsUpdate=!0,f.jointRadius=m.radius),f.visible=m!==null}const u=l.joints["index-finger-tip"],h=l.joints["thumb-tip"],d=u.position.distanceTo(h.position),p=.02,_=.005;l.inputState.pinching&&d>p+_?(l.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:t.handedness,target:this})):!l.inputState.pinching&&d<=p-_&&(l.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:t.handedness,target:this}))}else c!==null&&t.gripSpace&&(r=e.getPose(t.gripSpace,n),r!==null&&(c.matrix.fromArray(r.transform.matrix),c.matrix.decompose(c.position,c.rotation,c.scale),c.matrixWorldNeedsUpdate=!0,r.linearVelocity?(c.hasLinearVelocity=!0,c.linearVelocity.copy(r.linearVelocity)):c.hasLinearVelocity=!1,r.angularVelocity?(c.hasAngularVelocity=!0,c.angularVelocity.copy(r.angularVelocity)):c.hasAngularVelocity=!1));a!==null&&(s=e.getPose(t.targetRaySpace,n),s===null&&r!==null&&(s=r),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.rotation,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(ug)))}return a!==null&&(a.visible=s!==null),c!==null&&(c.visible=r!==null),l!==null&&(l.visible=o!==null),this}_getHandJoint(t,e){if(t.joints[e.jointName]===void 0){const n=new Qn;n.matrixAutoUpdate=!1,n.visible=!1,t.joints[e.jointName]=n,t.add(n)}return t.joints[e.jointName]}}class dg extends ye{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new An,this.environmentIntensity=1,this.environmentRotation=new An,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(t,e){return super.copy(t,e),t.background!==null&&(this.background=t.background.clone()),t.environment!==null&&(this.environment=t.environment.clone()),t.fog!==null&&(this.fog=t.fog.clone()),this.backgroundBlurriness=t.backgroundBlurriness,this.backgroundIntensity=t.backgroundIntensity,this.backgroundRotation.copy(t.backgroundRotation),this.environmentIntensity=t.environmentIntensity,this.environmentRotation.copy(t.environmentRotation),t.overrideMaterial!==null&&(this.overrideMaterial=t.overrideMaterial.clone()),this.matrixAutoUpdate=t.matrixAutoUpdate,this}toJSON(t){const e=super.toJSON(t);return this.fog!==null&&(e.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(e.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(e.object.backgroundIntensity=this.backgroundIntensity),e.object.backgroundRotation=this.backgroundRotation.toArray(),this.environmentIntensity!==1&&(e.object.environmentIntensity=this.environmentIntensity),e.object.environmentRotation=this.environmentRotation.toArray(),e}}class Wu{constructor(t,e){this.isInterleavedBuffer=!0,this.array=t,this.stride=e,this.count=t!==void 0?t.length/e:0,this.usage=dl,this.updateRanges=[],this.version=0,this.uuid=zn()}onUploadCallback(){}set needsUpdate(t){t===!0&&this.version++}setUsage(t){return this.usage=t,this}addUpdateRange(t,e){this.updateRanges.push({start:t,count:e})}clearUpdateRanges(){this.updateRanges.length=0}copy(t){return this.array=new t.array.constructor(t.array),this.count=t.count,this.stride=t.stride,this.usage=t.usage,this}copyAt(t,e,n){t*=this.stride,n*=e.stride;for(let s=0,r=this.stride;s<r;s++)this.array[t+s]=e.array[n+s];return this}set(t,e=0){return this.array.set(t,e),this}clone(t){t.arrayBuffers===void 0&&(t.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=zn()),t.arrayBuffers[this.array.buffer._uuid]===void 0&&(t.arrayBuffers[this.array.buffer._uuid]=this.array.slice(0).buffer);const e=new this.array.constructor(t.arrayBuffers[this.array.buffer._uuid]),n=new this.constructor(e,this.stride);return n.setUsage(this.usage),n}onUpload(t){return this.onUploadCallback=t,this}toJSON(t){return t.arrayBuffers===void 0&&(t.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=zn()),t.arrayBuffers[this.array.buffer._uuid]===void 0&&(t.arrayBuffers[this.array.buffer._uuid]=Array.from(new Uint32Array(this.array.buffer))),{uuid:this.uuid,buffer:this.array.buffer._uuid,type:this.array.constructor.name,stride:this.stride}}}const Ge=new P;class En{constructor(t,e,n,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=t,this.itemSize=e,this.offset=n,this.normalized=s}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(t){this.data.needsUpdate=t}applyMatrix4(t){for(let e=0,n=this.data.count;e<n;e++)Ge.fromBufferAttribute(this,e),Ge.applyMatrix4(t),this.setXYZ(e,Ge.x,Ge.y,Ge.z);return this}applyNormalMatrix(t){for(let e=0,n=this.count;e<n;e++)Ge.fromBufferAttribute(this,e),Ge.applyNormalMatrix(t),this.setXYZ(e,Ge.x,Ge.y,Ge.z);return this}transformDirection(t){for(let e=0,n=this.count;e<n;e++)Ge.fromBufferAttribute(this,e),Ge.transformDirection(t),this.setXYZ(e,Ge.x,Ge.y,Ge.z);return this}getComponent(t,e){let n=this.array[t*this.data.stride+this.offset+e];return this.normalized&&(n=fn(n,this.array)),n}setComponent(t,e,n){return this.normalized&&(n=Qt(n,this.array)),this.data.array[t*this.data.stride+this.offset+e]=n,this}setX(t,e){return this.normalized&&(e=Qt(e,this.array)),this.data.array[t*this.data.stride+this.offset]=e,this}setY(t,e){return this.normalized&&(e=Qt(e,this.array)),this.data.array[t*this.data.stride+this.offset+1]=e,this}setZ(t,e){return this.normalized&&(e=Qt(e,this.array)),this.data.array[t*this.data.stride+this.offset+2]=e,this}setW(t,e){return this.normalized&&(e=Qt(e,this.array)),this.data.array[t*this.data.stride+this.offset+3]=e,this}getX(t){let e=this.data.array[t*this.data.stride+this.offset];return this.normalized&&(e=fn(e,this.array)),e}getY(t){let e=this.data.array[t*this.data.stride+this.offset+1];return this.normalized&&(e=fn(e,this.array)),e}getZ(t){let e=this.data.array[t*this.data.stride+this.offset+2];return this.normalized&&(e=fn(e,this.array)),e}getW(t){let e=this.data.array[t*this.data.stride+this.offset+3];return this.normalized&&(e=fn(e,this.array)),e}setXY(t,e,n){return t=t*this.data.stride+this.offset,this.normalized&&(e=Qt(e,this.array),n=Qt(n,this.array)),this.data.array[t+0]=e,this.data.array[t+1]=n,this}setXYZ(t,e,n,s){return t=t*this.data.stride+this.offset,this.normalized&&(e=Qt(e,this.array),n=Qt(n,this.array),s=Qt(s,this.array)),this.data.array[t+0]=e,this.data.array[t+1]=n,this.data.array[t+2]=s,this}setXYZW(t,e,n,s,r){return t=t*this.data.stride+this.offset,this.normalized&&(e=Qt(e,this.array),n=Qt(n,this.array),s=Qt(s,this.array),r=Qt(r,this.array)),this.data.array[t+0]=e,this.data.array[t+1]=n,this.data.array[t+2]=s,this.data.array[t+3]=r,this}clone(t){if(t===void 0){console.log("THREE.InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");const e=[];for(let n=0;n<this.count;n++){const s=n*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)e.push(this.data.array[s+r])}return new Ie(new this.array.constructor(e),this.itemSize,this.normalized)}else return t.interleavedBuffers===void 0&&(t.interleavedBuffers={}),t.interleavedBuffers[this.data.uuid]===void 0&&(t.interleavedBuffers[this.data.uuid]=this.data.clone(t)),new En(t.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(t){if(t===void 0){console.log("THREE.InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");const e=[];for(let n=0;n<this.count;n++){const s=n*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)e.push(this.data.array[s+r])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:e,normalized:this.normalized}}else return t.interleavedBuffers===void 0&&(t.interleavedBuffers={}),t.interleavedBuffers[this.data.uuid]===void 0&&(t.interleavedBuffers[this.data.uuid]=this.data.toJSON(t)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}}class Xu extends ri{constructor(t){super(),this.isSpriteMaterial=!0,this.type="SpriteMaterial",this.color=new Vt(16777215),this.map=null,this.alphaMap=null,this.rotation=0,this.sizeAttenuation=!0,this.transparent=!0,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.alphaMap=t.alphaMap,this.rotation=t.rotation,this.sizeAttenuation=t.sizeAttenuation,this.fog=t.fog,this}}let Gi;const Ts=new P,Vi=new P,Wi=new P,Xi=new wt,As=new wt,$u=new Jt,vr=new P,Rs=new P,Mr=new P,$c=new wt,Ya=new wt,Yc=new wt;class fg extends ye{constructor(t=new Xu){if(super(),this.isSprite=!0,this.type="Sprite",Gi===void 0){Gi=new ne;const e=new Float32Array([-.5,-.5,0,0,0,.5,-.5,0,1,0,.5,.5,0,1,1,-.5,.5,0,0,1]),n=new Wu(e,5);Gi.setIndex([0,1,2,0,2,3]),Gi.setAttribute("position",new En(n,3,0,!1)),Gi.setAttribute("uv",new En(n,2,3,!1))}this.geometry=Gi,this.material=t,this.center=new wt(.5,.5),this.count=1}raycast(t,e){t.camera===null&&console.error('THREE.Sprite: "Raycaster.camera" needs to be set in order to raycast against sprites.'),Vi.setFromMatrixScale(this.matrixWorld),$u.copy(t.camera.matrixWorld),this.modelViewMatrix.multiplyMatrices(t.camera.matrixWorldInverse,this.matrixWorld),Wi.setFromMatrixPosition(this.modelViewMatrix),t.camera.isPerspectiveCamera&&this.material.sizeAttenuation===!1&&Vi.multiplyScalar(-Wi.z);const n=this.material.rotation;let s,r;n!==0&&(r=Math.cos(n),s=Math.sin(n));const o=this.center;xr(vr.set(-.5,-.5,0),Wi,o,Vi,s,r),xr(Rs.set(.5,-.5,0),Wi,o,Vi,s,r),xr(Mr.set(.5,.5,0),Wi,o,Vi,s,r),$c.set(0,0),Ya.set(1,0),Yc.set(1,1);let a=t.ray.intersectTriangle(vr,Rs,Mr,!1,Ts);if(a===null&&(xr(Rs.set(-.5,.5,0),Wi,o,Vi,s,r),Ya.set(0,1),a=t.ray.intersectTriangle(vr,Mr,Rs,!1,Ts),a===null))return;const c=t.ray.origin.distanceTo(Ts);c<t.near||c>t.far||e.push({distance:c,point:Ts.clone(),uv:ts.getInterpolation(Ts,vr,Rs,Mr,$c,Ya,Yc,new wt),face:null,object:this})}copy(t,e){return super.copy(t,e),t.center!==void 0&&this.center.copy(t.center),this.material=t.material,this}}function xr(i,t,e,n,s,r){Xi.subVectors(i,e).addScalar(.5).multiply(n),s!==void 0?(As.x=r*Xi.x-s*Xi.y,As.y=s*Xi.x+r*Xi.y):As.copy(Xi),i.copy(t),i.x+=As.x,i.y+=As.y,i.applyMatrix4($u)}class pg extends Ne{constructor(t=null,e=1,n=1,s,r,o,a,c,l=en,u=en,h,d){super(null,o,a,c,l,u,s,r,h,d),this.isDataTexture=!0,this.image={data:t,width:e,height:n},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}}class qc extends Ie{constructor(t,e,n,s=1){super(t,e,n),this.isInstancedBufferAttribute=!0,this.meshPerAttribute=s}copy(t){return super.copy(t),this.meshPerAttribute=t.meshPerAttribute,this}toJSON(){const t=super.toJSON();return t.meshPerAttribute=this.meshPerAttribute,t.isInstancedBufferAttribute=!0,t}}const $i=new Jt,jc=new Jt,yr=[],Kc=new Rn,mg=new Jt,Cs=new be,Ps=new Gn;class gg extends be{constructor(t,e,n){super(t,e),this.isInstancedMesh=!0,this.instanceMatrix=new qc(new Float32Array(n*16),16),this.instanceColor=null,this.morphTexture=null,this.count=n,this.boundingBox=null,this.boundingSphere=null;for(let s=0;s<n;s++)this.setMatrixAt(s,mg)}computeBoundingBox(){const t=this.geometry,e=this.count;this.boundingBox===null&&(this.boundingBox=new Rn),t.boundingBox===null&&t.computeBoundingBox(),this.boundingBox.makeEmpty();for(let n=0;n<e;n++)this.getMatrixAt(n,$i),Kc.copy(t.boundingBox).applyMatrix4($i),this.boundingBox.union(Kc)}computeBoundingSphere(){const t=this.geometry,e=this.count;this.boundingSphere===null&&(this.boundingSphere=new Gn),t.boundingSphere===null&&t.computeBoundingSphere(),this.boundingSphere.makeEmpty();for(let n=0;n<e;n++)this.getMatrixAt(n,$i),Ps.copy(t.boundingSphere).applyMatrix4($i),this.boundingSphere.union(Ps)}copy(t,e){return super.copy(t,e),this.instanceMatrix.copy(t.instanceMatrix),t.morphTexture!==null&&(this.morphTexture=t.morphTexture.clone()),t.instanceColor!==null&&(this.instanceColor=t.instanceColor.clone()),this.count=t.count,t.boundingBox!==null&&(this.boundingBox=t.boundingBox.clone()),t.boundingSphere!==null&&(this.boundingSphere=t.boundingSphere.clone()),this}getColorAt(t,e){e.fromArray(this.instanceColor.array,t*3)}getMatrixAt(t,e){e.fromArray(this.instanceMatrix.array,t*16)}getMorphAt(t,e){const n=e.morphTargetInfluences,s=this.morphTexture.source.data.data,r=n.length+1,o=t*r+1;for(let a=0;a<n.length;a++)n[a]=s[o+a]}raycast(t,e){const n=this.matrixWorld,s=this.count;if(Cs.geometry=this.geometry,Cs.material=this.material,Cs.material!==void 0&&(this.boundingSphere===null&&this.computeBoundingSphere(),Ps.copy(this.boundingSphere),Ps.applyMatrix4(n),t.ray.intersectsSphere(Ps)!==!1))for(let r=0;r<s;r++){this.getMatrixAt(r,$i),jc.multiplyMatrices(n,$i),Cs.matrixWorld=jc,Cs.raycast(t,yr);for(let o=0,a=yr.length;o<a;o++){const c=yr[o];c.instanceId=r,c.object=this,e.push(c)}yr.length=0}}setColorAt(t,e){this.instanceColor===null&&(this.instanceColor=new qc(new Float32Array(this.instanceMatrix.count*3).fill(1),3)),e.toArray(this.instanceColor.array,t*3)}setMatrixAt(t,e){e.toArray(this.instanceMatrix.array,t*16)}setMorphAt(t,e){const n=e.morphTargetInfluences,s=n.length+1;this.morphTexture===null&&(this.morphTexture=new pg(new Float32Array(s*this.count),s,this.count,Tl,bn));const r=this.morphTexture.source.data.data;let o=0;for(let l=0;l<n.length;l++)o+=n[l];const a=this.geometry.morphTargetsRelative?1:1-o,c=s*t;r[c]=a,r.set(n,c+1)}updateMorphTargets(){}dispose(){this.dispatchEvent({type:"dispose"}),this.morphTexture!==null&&(this.morphTexture.dispose(),this.morphTexture=null)}}const qa=new P,_g=new P,vg=new Bt;class Zn{constructor(t=new P(1,0,0),e=0){this.isPlane=!0,this.normal=t,this.constant=e}set(t,e){return this.normal.copy(t),this.constant=e,this}setComponents(t,e,n,s){return this.normal.set(t,e,n),this.constant=s,this}setFromNormalAndCoplanarPoint(t,e){return this.normal.copy(t),this.constant=-e.dot(this.normal),this}setFromCoplanarPoints(t,e,n){const s=qa.subVectors(n,e).cross(_g.subVectors(t,e)).normalize();return this.setFromNormalAndCoplanarPoint(s,t),this}copy(t){return this.normal.copy(t.normal),this.constant=t.constant,this}normalize(){const t=1/this.normal.length();return this.normal.multiplyScalar(t),this.constant*=t,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(t){return this.normal.dot(t)+this.constant}distanceToSphere(t){return this.distanceToPoint(t.center)-t.radius}projectPoint(t,e){return e.copy(t).addScaledVector(this.normal,-this.distanceToPoint(t))}intersectLine(t,e){const n=t.delta(qa),s=this.normal.dot(n);if(s===0)return this.distanceToPoint(t.start)===0?e.copy(t.start):null;const r=-(t.start.dot(this.normal)+this.constant)/s;return r<0||r>1?null:e.copy(t.start).addScaledVector(n,r)}intersectsLine(t){const e=this.distanceToPoint(t.start),n=this.distanceToPoint(t.end);return e<0&&n>0||n<0&&e>0}intersectsBox(t){return t.intersectsPlane(this)}intersectsSphere(t){return t.intersectsPlane(this)}coplanarPoint(t){return t.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(t,e){const n=e||vg.getNormalMatrix(t),s=this.coplanarPoint(qa).applyMatrix4(t),r=this.normal.applyMatrix3(n).normalize();return this.constant=-s.dot(r),this}translate(t){return this.constant-=t.dot(this.normal),this}equals(t){return t.normal.equals(this.normal)&&t.constant===this.constant}clone(){return new this.constructor().copy(this)}}const di=new Gn,Mg=new wt(.5,.5),Sr=new P;class Dl{constructor(t=new Zn,e=new Zn,n=new Zn,s=new Zn,r=new Zn,o=new Zn){this.planes=[t,e,n,s,r,o]}set(t,e,n,s,r,o){const a=this.planes;return a[0].copy(t),a[1].copy(e),a[2].copy(n),a[3].copy(s),a[4].copy(r),a[5].copy(o),this}copy(t){const e=this.planes;for(let n=0;n<6;n++)e[n].copy(t.planes[n]);return this}setFromProjectionMatrix(t,e=wn,n=!1){const s=this.planes,r=t.elements,o=r[0],a=r[1],c=r[2],l=r[3],u=r[4],h=r[5],d=r[6],p=r[7],_=r[8],g=r[9],m=r[10],f=r[11],T=r[12],E=r[13],x=r[14],C=r[15];if(s[0].setComponents(l-o,p-u,f-_,C-T).normalize(),s[1].setComponents(l+o,p+u,f+_,C+T).normalize(),s[2].setComponents(l+a,p+h,f+g,C+E).normalize(),s[3].setComponents(l-a,p-h,f-g,C-E).normalize(),n)s[4].setComponents(c,d,m,x).normalize(),s[5].setComponents(l-c,p-d,f-m,C-x).normalize();else if(s[4].setComponents(l-c,p-d,f-m,C-x).normalize(),e===wn)s[5].setComponents(l+c,p+d,f+m,C+x).normalize();else if(e===sa)s[5].setComponents(c,d,m,x).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+e);return this}intersectsObject(t){if(t.boundingSphere!==void 0)t.boundingSphere===null&&t.computeBoundingSphere(),di.copy(t.boundingSphere).applyMatrix4(t.matrixWorld);else{const e=t.geometry;e.boundingSphere===null&&e.computeBoundingSphere(),di.copy(e.boundingSphere).applyMatrix4(t.matrixWorld)}return this.intersectsSphere(di)}intersectsSprite(t){di.center.set(0,0,0);const e=Mg.distanceTo(t.center);return di.radius=.7071067811865476+e,di.applyMatrix4(t.matrixWorld),this.intersectsSphere(di)}intersectsSphere(t){const e=this.planes,n=t.center,s=-t.radius;for(let r=0;r<6;r++)if(e[r].distanceToPoint(n)<s)return!1;return!0}intersectsBox(t){const e=this.planes;for(let n=0;n<6;n++){const s=e[n];if(Sr.x=s.normal.x>0?t.max.x:t.min.x,Sr.y=s.normal.y>0?t.max.y:t.min.y,Sr.z=s.normal.z>0?t.max.z:t.min.z,s.distanceToPoint(Sr)<0)return!1}return!0}containsPoint(t){const e=this.planes;for(let n=0;n<6;n++)if(e[n].distanceToPoint(t)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}}class vi extends ri{constructor(t){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new Vt(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.linewidth=t.linewidth,this.linecap=t.linecap,this.linejoin=t.linejoin,this.fog=t.fog,this}}const aa=new P,oa=new P,Zc=new Jt,Ls=new fa,br=new Gn,ja=new P,Jc=new P;class Fs extends ye{constructor(t=new ne,e=new vi){super(),this.isLine=!0,this.type="Line",this.geometry=t,this.material=e,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(t,e){return super.copy(t,e),this.material=Array.isArray(t.material)?t.material.slice():t.material,this.geometry=t.geometry,this}computeLineDistances(){const t=this.geometry;if(t.index===null){const e=t.attributes.position,n=[0];for(let s=1,r=e.count;s<r;s++)aa.fromBufferAttribute(e,s-1),oa.fromBufferAttribute(e,s),n[s]=n[s-1],n[s]+=aa.distanceTo(oa);t.setAttribute("lineDistance",new ae(n,1))}else console.warn("THREE.Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}raycast(t,e){const n=this.geometry,s=this.matrixWorld,r=t.params.Line.threshold,o=n.drawRange;if(n.boundingSphere===null&&n.computeBoundingSphere(),br.copy(n.boundingSphere),br.applyMatrix4(s),br.radius+=r,t.ray.intersectsSphere(br)===!1)return;Zc.copy(s).invert(),Ls.copy(t.ray).applyMatrix4(Zc);const a=r/((this.scale.x+this.scale.y+this.scale.z)/3),c=a*a,l=this.isLineSegments?2:1,u=n.index,d=n.attributes.position;if(u!==null){const p=Math.max(0,o.start),_=Math.min(u.count,o.start+o.count);for(let g=p,m=_-1;g<m;g+=l){const f=u.getX(g),T=u.getX(g+1),E=wr(this,t,Ls,c,f,T,g);E&&e.push(E)}if(this.isLineLoop){const g=u.getX(_-1),m=u.getX(p),f=wr(this,t,Ls,c,g,m,_-1);f&&e.push(f)}}else{const p=Math.max(0,o.start),_=Math.min(d.count,o.start+o.count);for(let g=p,m=_-1;g<m;g+=l){const f=wr(this,t,Ls,c,g,g+1,g);f&&e.push(f)}if(this.isLineLoop){const g=wr(this,t,Ls,c,_-1,p,_-1);g&&e.push(g)}}}updateMorphTargets(){const e=this.geometry.morphAttributes,n=Object.keys(e);if(n.length>0){const s=e[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){const a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}}function wr(i,t,e,n,s,r,o){const a=i.geometry.attributes.position;if(aa.fromBufferAttribute(a,s),oa.fromBufferAttribute(a,r),e.distanceSqToSegment(aa,oa,ja,Jc)>n)return;ja.applyMatrix4(i.matrixWorld);const l=t.ray.origin.distanceTo(ja);if(!(l<t.near||l>t.far))return{distance:l,point:Jc.clone().applyMatrix4(i.matrixWorld),index:o,face:null,faceIndex:null,barycoord:null,object:i}}const Qc=new P,th=new P;class Ka extends Fs{constructor(t,e){super(t,e),this.isLineSegments=!0,this.type="LineSegments"}computeLineDistances(){const t=this.geometry;if(t.index===null){const e=t.attributes.position,n=[];for(let s=0,r=e.count;s<r;s+=2)Qc.fromBufferAttribute(e,s),th.fromBufferAttribute(e,s+1),n[s]=s===0?0:n[s-1],n[s+1]=n[s]+Qc.distanceTo(th);t.setAttribute("lineDistance",new ae(n,1))}else console.warn("THREE.LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}}class Os extends ri{constructor(t){super(),this.isPointsMaterial=!0,this.type="PointsMaterial",this.color=new Vt(16777215),this.map=null,this.alphaMap=null,this.size=1,this.sizeAttenuation=!0,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.alphaMap=t.alphaMap,this.size=t.size,this.sizeAttenuation=t.sizeAttenuation,this.fog=t.fog,this}}const eh=new Jt,fl=new fa,Er=new Gn,Tr=new P;class Ar extends ye{constructor(t=new ne,e=new Os){super(),this.isPoints=!0,this.type="Points",this.geometry=t,this.material=e,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(t,e){return super.copy(t,e),this.material=Array.isArray(t.material)?t.material.slice():t.material,this.geometry=t.geometry,this}raycast(t,e){const n=this.geometry,s=this.matrixWorld,r=t.params.Points.threshold,o=n.drawRange;if(n.boundingSphere===null&&n.computeBoundingSphere(),Er.copy(n.boundingSphere),Er.applyMatrix4(s),Er.radius+=r,t.ray.intersectsSphere(Er)===!1)return;eh.copy(s).invert(),fl.copy(t.ray).applyMatrix4(eh);const a=r/((this.scale.x+this.scale.y+this.scale.z)/3),c=a*a,l=n.index,h=n.attributes.position;if(l!==null){const d=Math.max(0,o.start),p=Math.min(l.count,o.start+o.count);for(let _=d,g=p;_<g;_++){const m=l.getX(_);Tr.fromBufferAttribute(h,m),nh(Tr,m,c,s,t,e,this)}}else{const d=Math.max(0,o.start),p=Math.min(h.count,o.start+o.count);for(let _=d,g=p;_<g;_++)Tr.fromBufferAttribute(h,_),nh(Tr,_,c,s,t,e,this)}}updateMorphTargets(){const e=this.geometry.morphAttributes,n=Object.keys(e);if(n.length>0){const s=e[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){const a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}}function nh(i,t,e,n,s,r,o){const a=fl.distanceSqToPoint(i);if(a<e){const c=new P;fl.closestPointToPoint(i,c),c.applyMatrix4(n);const l=s.ray.origin.distanceTo(c);if(l<s.near||l>s.far)return;r.push({distance:l,distanceToRay:Math.sqrt(a),point:c,index:t,face:null,faceIndex:null,barycoord:null,object:o})}}class Il extends Ne{constructor(t,e,n,s,r,o,a,c,l){super(t,e,n,s,r,o,a,c,l),this.isCanvasTexture=!0,this.needsUpdate=!0}}class Yu extends Ne{constructor(t,e,n=wi,s,r,o,a=en,c=en,l,u=$s,h=1){if(u!==$s&&u!==Ys)throw new Error("DepthTexture format must be either THREE.DepthFormat or THREE.DepthStencilFormat");const d={width:t,height:e,depth:h};super(d,s,r,o,a,c,u,n,l),this.isDepthTexture=!0,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(t){return super.copy(t),this.source=new Ll(Object.assign({},t.image)),this.compareFunction=t.compareFunction,this}toJSON(t){const e=super.toJSON(t);return this.compareFunction!==null&&(e.compareFunction=this.compareFunction),e}}class Nl extends ne{constructor(t=1,e=32,n=0,s=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:t,segments:e,thetaStart:n,thetaLength:s},e=Math.max(3,e);const r=[],o=[],a=[],c=[],l=new P,u=new wt;o.push(0,0,0),a.push(0,0,1),c.push(.5,.5);for(let h=0,d=3;h<=e;h++,d+=3){const p=n+h/e*s;l.x=t*Math.cos(p),l.y=t*Math.sin(p),o.push(l.x,l.y,l.z),a.push(0,0,1),u.x=(o[d]/t+1)/2,u.y=(o[d+1]/t+1)/2,c.push(u.x,u.y)}for(let h=1;h<=e;h++)r.push(h,h+1,0);this.setIndex(r),this.setAttribute("position",new ae(o,3)),this.setAttribute("normal",new ae(a,3)),this.setAttribute("uv",new ae(c,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new Nl(t.radius,t.segments,t.thetaStart,t.thetaLength)}}class la extends ne{constructor(t=1,e=1,n=1,s=32,r=1,o=!1,a=0,c=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:t,radiusBottom:e,height:n,radialSegments:s,heightSegments:r,openEnded:o,thetaStart:a,thetaLength:c};const l=this;s=Math.floor(s),r=Math.floor(r);const u=[],h=[],d=[],p=[];let _=0;const g=[],m=n/2;let f=0;T(),o===!1&&(t>0&&E(!0),e>0&&E(!1)),this.setIndex(u),this.setAttribute("position",new ae(h,3)),this.setAttribute("normal",new ae(d,3)),this.setAttribute("uv",new ae(p,2));function T(){const x=new P,C=new P;let R=0;const L=(e-t)/n;for(let I=0;I<=r;I++){const y=[],w=I/r,S=w*(e-t)+t;for(let D=0;D<=s;D++){const F=D/s,z=F*c+a,X=Math.sin(z),W=Math.cos(z);C.x=S*X,C.y=-w*n+m,C.z=S*W,h.push(C.x,C.y,C.z),x.set(X,L,W).normalize(),d.push(x.x,x.y,x.z),p.push(F,1-w),y.push(_++)}g.push(y)}for(let I=0;I<s;I++)for(let y=0;y<r;y++){const w=g[y][I],S=g[y+1][I],D=g[y+1][I+1],F=g[y][I+1];(t>0||y!==0)&&(u.push(w,S,F),R+=3),(e>0||y!==r-1)&&(u.push(S,D,F),R+=3)}l.addGroup(f,R,0),f+=R}function E(x){const C=_,R=new wt,L=new P;let I=0;const y=x===!0?t:e,w=x===!0?1:-1;for(let D=1;D<=s;D++)h.push(0,m*w,0),d.push(0,w,0),p.push(.5,.5),_++;const S=_;for(let D=0;D<=s;D++){const z=D/s*c+a,X=Math.cos(z),W=Math.sin(z);L.x=y*W,L.y=m*w,L.z=y*X,h.push(L.x,L.y,L.z),d.push(0,w,0),R.x=X*.5+.5,R.y=W*.5*w+.5,p.push(R.x,R.y),_++}for(let D=0;D<s;D++){const F=C+D,z=S+D;x===!0?u.push(z,z+1,F):u.push(z+1,z,F),I+=3}l.addGroup(f,I,x===!0?1:2),f+=I}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new la(t.radiusTop,t.radiusBottom,t.height,t.radialSegments,t.heightSegments,t.openEnded,t.thetaStart,t.thetaLength)}}class Js extends ne{constructor(t=1,e=1,n=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:t,height:e,widthSegments:n,heightSegments:s};const r=t/2,o=e/2,a=Math.floor(n),c=Math.floor(s),l=a+1,u=c+1,h=t/a,d=e/c,p=[],_=[],g=[],m=[];for(let f=0;f<u;f++){const T=f*d-o;for(let E=0;E<l;E++){const x=E*h-r;_.push(x,-T,0),g.push(0,0,1),m.push(E/a),m.push(1-f/c)}}for(let f=0;f<c;f++)for(let T=0;T<a;T++){const E=T+l*f,x=T+l*(f+1),C=T+1+l*(f+1),R=T+1+l*f;p.push(E,x,R),p.push(x,C,R)}this.setIndex(p),this.setAttribute("position",new ae(_,3)),this.setAttribute("normal",new ae(g,3)),this.setAttribute("uv",new ae(m,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new Js(t.width,t.height,t.widthSegments,t.heightSegments)}}class Fl extends ne{constructor(t=.5,e=1,n=32,s=1,r=0,o=Math.PI*2){super(),this.type="RingGeometry",this.parameters={innerRadius:t,outerRadius:e,thetaSegments:n,phiSegments:s,thetaStart:r,thetaLength:o},n=Math.max(3,n),s=Math.max(1,s);const a=[],c=[],l=[],u=[];let h=t;const d=(e-t)/s,p=new P,_=new wt;for(let g=0;g<=s;g++){for(let m=0;m<=n;m++){const f=r+m/n*o;p.x=h*Math.cos(f),p.y=h*Math.sin(f),c.push(p.x,p.y,p.z),l.push(0,0,1),_.x=(p.x/e+1)/2,_.y=(p.y/e+1)/2,u.push(_.x,_.y)}h+=d}for(let g=0;g<s;g++){const m=g*(n+1);for(let f=0;f<n;f++){const T=f+m,E=T,x=T+n+1,C=T+n+2,R=T+1;a.push(E,x,R),a.push(x,C,R)}}this.setIndex(a),this.setAttribute("position",new ae(c,3)),this.setAttribute("normal",new ae(l,3)),this.setAttribute("uv",new ae(u,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new Fl(t.innerRadius,t.outerRadius,t.thetaSegments,t.phiSegments,t.thetaStart,t.thetaLength)}}class Ol extends ne{constructor(t=1,e=32,n=16,s=0,r=Math.PI*2,o=0,a=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:t,widthSegments:e,heightSegments:n,phiStart:s,phiLength:r,thetaStart:o,thetaLength:a},e=Math.max(3,Math.floor(e)),n=Math.max(2,Math.floor(n));const c=Math.min(o+a,Math.PI);let l=0;const u=[],h=new P,d=new P,p=[],_=[],g=[],m=[];for(let f=0;f<=n;f++){const T=[],E=f/n;let x=0;f===0&&o===0?x=.5/e:f===n&&c===Math.PI&&(x=-.5/e);for(let C=0;C<=e;C++){const R=C/e;h.x=-t*Math.cos(s+R*r)*Math.sin(o+E*a),h.y=t*Math.cos(o+E*a),h.z=t*Math.sin(s+R*r)*Math.sin(o+E*a),_.push(h.x,h.y,h.z),d.copy(h).normalize(),g.push(d.x,d.y,d.z),m.push(R+x,1-E),T.push(l++)}u.push(T)}for(let f=0;f<n;f++)for(let T=0;T<e;T++){const E=u[f][T+1],x=u[f][T],C=u[f+1][T],R=u[f+1][T+1];(f!==0||o>0)&&p.push(E,x,R),(f!==n-1||c<Math.PI)&&p.push(x,C,R)}this.setIndex(p),this.setAttribute("position",new ae(_,3)),this.setAttribute("normal",new ae(g,3)),this.setAttribute("uv",new ae(m,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new Ol(t.radius,t.widthSegments,t.heightSegments,t.phiStart,t.phiLength,t.thetaStart,t.thetaLength)}}class ca extends ne{constructor(t=1,e=.4,n=12,s=48,r=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:t,tube:e,radialSegments:n,tubularSegments:s,arc:r},n=Math.floor(n),s=Math.floor(s);const o=[],a=[],c=[],l=[],u=new P,h=new P,d=new P;for(let p=0;p<=n;p++)for(let _=0;_<=s;_++){const g=_/s*r,m=p/n*Math.PI*2;h.x=(t+e*Math.cos(m))*Math.cos(g),h.y=(t+e*Math.cos(m))*Math.sin(g),h.z=e*Math.sin(m),a.push(h.x,h.y,h.z),u.x=t*Math.cos(g),u.y=t*Math.sin(g),d.subVectors(h,u).normalize(),c.push(d.x,d.y,d.z),l.push(_/s),l.push(p/n)}for(let p=1;p<=n;p++)for(let _=1;_<=s;_++){const g=(s+1)*p+_-1,m=(s+1)*(p-1)+_-1,f=(s+1)*(p-1)+_,T=(s+1)*p+_;o.push(g,m,T),o.push(m,f,T)}this.setIndex(o),this.setAttribute("position",new ae(a,3)),this.setAttribute("normal",new ae(c,3)),this.setAttribute("uv",new ae(l,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new ca(t.radius,t.tube,t.radialSegments,t.tubularSegments,t.arc)}}class xg extends ne{constructor(t=null){if(super(),this.type="WireframeGeometry",this.parameters={geometry:t},t!==null){const e=[],n=new Set,s=new P,r=new P;if(t.index!==null){const o=t.attributes.position,a=t.index;let c=t.groups;c.length===0&&(c=[{start:0,count:a.count,materialIndex:0}]);for(let l=0,u=c.length;l<u;++l){const h=c[l],d=h.start,p=h.count;for(let _=d,g=d+p;_<g;_+=3)for(let m=0;m<3;m++){const f=a.getX(_+m),T=a.getX(_+(m+1)%3);s.fromBufferAttribute(o,f),r.fromBufferAttribute(o,T),ih(s,r,n)===!0&&(e.push(s.x,s.y,s.z),e.push(r.x,r.y,r.z))}}}else{const o=t.attributes.position;for(let a=0,c=o.count/3;a<c;a++)for(let l=0;l<3;l++){const u=3*a+l,h=3*a+(l+1)%3;s.fromBufferAttribute(o,u),r.fromBufferAttribute(o,h),ih(s,r,n)===!0&&(e.push(s.x,s.y,s.z),e.push(r.x,r.y,r.z))}}this.setAttribute("position",new ae(e,3))}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}}function ih(i,t,e){const n=`${i.x},${i.y},${i.z}-${t.x},${t.y},${t.z}`,s=`${t.x},${t.y},${t.z}-${i.x},${i.y},${i.z}`;return e.has(n)===!0||e.has(s)===!0?!1:(e.add(n),e.add(s),!0)}class Za extends ri{constructor(t){super(),this.isMeshStandardMaterial=!0,this.type="MeshStandardMaterial",this.defines={STANDARD:""},this.color=new Vt(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new Vt(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=Uu,this.normalScale=new wt(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new An,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.defines={STANDARD:""},this.color.copy(t.color),this.roughness=t.roughness,this.metalness=t.metalness,this.map=t.map,this.lightMap=t.lightMap,this.lightMapIntensity=t.lightMapIntensity,this.aoMap=t.aoMap,this.aoMapIntensity=t.aoMapIntensity,this.emissive.copy(t.emissive),this.emissiveMap=t.emissiveMap,this.emissiveIntensity=t.emissiveIntensity,this.bumpMap=t.bumpMap,this.bumpScale=t.bumpScale,this.normalMap=t.normalMap,this.normalMapType=t.normalMapType,this.normalScale.copy(t.normalScale),this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this.roughnessMap=t.roughnessMap,this.metalnessMap=t.metalnessMap,this.alphaMap=t.alphaMap,this.envMap=t.envMap,this.envMapRotation.copy(t.envMapRotation),this.envMapIntensity=t.envMapIntensity,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.wireframeLinecap=t.wireframeLinecap,this.wireframeLinejoin=t.wireframeLinejoin,this.flatShading=t.flatShading,this.fog=t.fog,this}}class yg extends ri{constructor(t){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=mm,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(t)}copy(t){return super.copy(t),this.depthPacking=t.depthPacking,this.map=t.map,this.alphaMap=t.alphaMap,this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this}}class Sg extends ri{constructor(t){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(t)}copy(t){return super.copy(t),this.map=t.map,this.alphaMap=t.alphaMap,this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this}}class bg extends vi{constructor(t){super(),this.isLineDashedMaterial=!0,this.type="LineDashedMaterial",this.scale=1,this.dashSize=3,this.gapSize=1,this.setValues(t)}copy(t){return super.copy(t),this.scale=t.scale,this.dashSize=t.dashSize,this.gapSize=t.gapSize,this}}class Bl extends ye{constructor(t,e=1){super(),this.isLight=!0,this.type="Light",this.color=new Vt(t),this.intensity=e}dispose(){}copy(t,e){return super.copy(t,e),this.color.copy(t.color),this.intensity=t.intensity,this}toJSON(t){const e=super.toJSON(t);return e.object.color=this.color.getHex(),e.object.intensity=this.intensity,this.groundColor!==void 0&&(e.object.groundColor=this.groundColor.getHex()),this.distance!==void 0&&(e.object.distance=this.distance),this.angle!==void 0&&(e.object.angle=this.angle),this.decay!==void 0&&(e.object.decay=this.decay),this.penumbra!==void 0&&(e.object.penumbra=this.penumbra),this.shadow!==void 0&&(e.object.shadow=this.shadow.toJSON()),this.target!==void 0&&(e.object.target=this.target.uuid),e}}class wg extends Bl{constructor(t,e,n){super(t,n),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(ye.DEFAULT_UP),this.updateMatrix(),this.groundColor=new Vt(e)}copy(t,e){return super.copy(t,e),this.groundColor.copy(t.groundColor),this}}const Ja=new Jt,sh=new P,rh=new P;class qu{constructor(t){this.camera=t,this.intensity=1,this.bias=0,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new wt(512,512),this.mapType=Tn,this.map=null,this.mapPass=null,this.matrix=new Jt,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new Dl,this._frameExtents=new wt(1,1),this._viewportCount=1,this._viewports=[new Xt(0,0,1,1)]}getViewportCount(){return this._viewportCount}getFrustum(){return this._frustum}updateMatrices(t){const e=this.camera,n=this.matrix;sh.setFromMatrixPosition(t.matrixWorld),e.position.copy(sh),rh.setFromMatrixPosition(t.target.matrixWorld),e.lookAt(rh),e.updateMatrixWorld(),Ja.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),this._frustum.setFromProjectionMatrix(Ja,e.coordinateSystem,e.reversedDepth),e.reversedDepth?n.set(.5,0,0,.5,0,.5,0,.5,0,0,1,0,0,0,0,1):n.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),n.multiply(Ja)}getViewport(t){return this._viewports[t]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(t){return this.camera=t.camera.clone(),this.intensity=t.intensity,this.bias=t.bias,this.radius=t.radius,this.autoUpdate=t.autoUpdate,this.needsUpdate=t.needsUpdate,this.normalBias=t.normalBias,this.blurSamples=t.blurSamples,this.mapSize.copy(t.mapSize),this}clone(){return new this.constructor().copy(this)}toJSON(){const t={};return this.intensity!==1&&(t.intensity=this.intensity),this.bias!==0&&(t.bias=this.bias),this.normalBias!==0&&(t.normalBias=this.normalBias),this.radius!==1&&(t.radius=this.radius),(this.mapSize.x!==512||this.mapSize.y!==512)&&(t.mapSize=this.mapSize.toArray()),t.camera=this.camera.toJSON(!1).object,delete t.camera.matrix,t}}const ah=new Jt,Us=new P,Qa=new P;class Eg extends qu{constructor(){super(new Qe(90,1,.5,500)),this.isPointLightShadow=!0,this._frameExtents=new wt(4,2),this._viewportCount=6,this._viewports=[new Xt(2,1,1,1),new Xt(0,1,1,1),new Xt(3,1,1,1),new Xt(1,1,1,1),new Xt(3,0,1,1),new Xt(1,0,1,1)],this._cubeDirections=[new P(1,0,0),new P(-1,0,0),new P(0,0,1),new P(0,0,-1),new P(0,1,0),new P(0,-1,0)],this._cubeUps=[new P(0,1,0),new P(0,1,0),new P(0,1,0),new P(0,1,0),new P(0,0,1),new P(0,0,-1)]}updateMatrices(t,e=0){const n=this.camera,s=this.matrix,r=t.distance||n.far;r!==n.far&&(n.far=r,n.updateProjectionMatrix()),Us.setFromMatrixPosition(t.matrixWorld),n.position.copy(Us),Qa.copy(n.position),Qa.add(this._cubeDirections[e]),n.up.copy(this._cubeUps[e]),n.lookAt(Qa),n.updateMatrixWorld(),s.makeTranslation(-Us.x,-Us.y,-Us.z),ah.multiplyMatrices(n.projectionMatrix,n.matrixWorldInverse),this._frustum.setFromProjectionMatrix(ah,n.coordinateSystem,n.reversedDepth)}}class to extends Bl{constructor(t,e,n=0,s=2){super(t,e),this.isPointLight=!0,this.type="PointLight",this.distance=n,this.decay=s,this.shadow=new Eg}get power(){return this.intensity*4*Math.PI}set power(t){this.intensity=t/(4*Math.PI)}dispose(){this.shadow.dispose()}copy(t,e){return super.copy(t,e),this.distance=t.distance,this.decay=t.decay,this.shadow=t.shadow.clone(),this}}class ju extends Gu{constructor(t=-1,e=1,n=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=t,this.right=e,this.top=n,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(t,e){return super.copy(t,e),this.left=t.left,this.right=t.right,this.top=t.top,this.bottom=t.bottom,this.near=t.near,this.far=t.far,this.zoom=t.zoom,this.view=t.view===null?null:Object.assign({},t.view),this}setViewOffset(t,e,n,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=t,this.view.fullHeight=e,this.view.offsetX=n,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){const t=(this.right-this.left)/(2*this.zoom),e=(this.top-this.bottom)/(2*this.zoom),n=(this.right+this.left)/2,s=(this.top+this.bottom)/2;let r=n-t,o=n+t,a=s+e,c=s-e;if(this.view!==null&&this.view.enabled){const l=(this.right-this.left)/this.view.fullWidth/this.zoom,u=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=l*this.view.offsetX,o=r+l*this.view.width,a-=u*this.view.offsetY,c=a-u*this.view.height}this.projectionMatrix.makeOrthographic(r,o,a,c,this.near,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(t){const e=super.toJSON(t);return e.object.zoom=this.zoom,e.object.left=this.left,e.object.right=this.right,e.object.top=this.top,e.object.bottom=this.bottom,e.object.near=this.near,e.object.far=this.far,this.view!==null&&(e.object.view=Object.assign({},this.view)),e}}class Tg extends qu{constructor(){super(new ju(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}}class Ag extends Bl{constructor(t,e){super(t,e),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(ye.DEFAULT_UP),this.updateMatrix(),this.target=new ye,this.shadow=new Tg}dispose(){this.shadow.dispose()}copy(t){return super.copy(t),this.target=t.target.clone(),this.shadow=t.shadow.clone(),this}}class Rg extends ne{constructor(){super(),this.isInstancedBufferGeometry=!0,this.type="InstancedBufferGeometry",this.instanceCount=1/0}copy(t){return super.copy(t),this.instanceCount=t.instanceCount,this}toJSON(){const t=super.toJSON();return t.instanceCount=this.instanceCount,t.isInstancedBufferGeometry=!0,t}}class Cg extends Qe{constructor(t=[]){super(),this.isArrayCamera=!0,this.isMultiViewCamera=!1,this.cameras=t}}class pl extends Wu{constructor(t,e,n=1){super(t,e),this.isInstancedInterleavedBuffer=!0,this.meshPerAttribute=n}copy(t){return super.copy(t),this.meshPerAttribute=t.meshPerAttribute,this}clone(t){const e=super.clone(t);return e.meshPerAttribute=this.meshPerAttribute,e}toJSON(t){const e=super.toJSON(t);return e.isInstancedInterleavedBuffer=!0,e.meshPerAttribute=this.meshPerAttribute,e}}class oh{constructor(t=1,e=0,n=0){this.radius=t,this.phi=e,this.theta=n}set(t,e,n){return this.radius=t,this.phi=e,this.theta=n,this}copy(t){return this.radius=t.radius,this.phi=t.phi,this.theta=t.theta,this}makeSafe(){return this.phi=Dt(this.phi,1e-6,Math.PI-1e-6),this}setFromVector3(t){return this.setFromCartesianCoords(t.x,t.y,t.z)}setFromCartesianCoords(t,e,n){return this.radius=Math.sqrt(t*t+e*e+n*n),this.radius===0?(this.theta=0,this.phi=0):(this.theta=Math.atan2(t,n),this.phi=Math.acos(Dt(e/this.radius,-1,1))),this}clone(){return new this.constructor().copy(this)}}const lh=new P,Rr=new P,Yi=new P,qi=new P,eo=new P,Pg=new P,Lg=new P;class Ug{constructor(t=new P,e=new P){this.start=t,this.end=e}set(t,e){return this.start.copy(t),this.end.copy(e),this}copy(t){return this.start.copy(t.start),this.end.copy(t.end),this}getCenter(t){return t.addVectors(this.start,this.end).multiplyScalar(.5)}delta(t){return t.subVectors(this.end,this.start)}distanceSq(){return this.start.distanceToSquared(this.end)}distance(){return this.start.distanceTo(this.end)}at(t,e){return this.delta(e).multiplyScalar(t).add(this.start)}closestPointToPointParameter(t,e){lh.subVectors(t,this.start),Rr.subVectors(this.end,this.start);const n=Rr.dot(Rr);let r=Rr.dot(lh)/n;return e&&(r=Dt(r,0,1)),r}closestPointToPoint(t,e,n){const s=this.closestPointToPointParameter(t,e);return this.delta(n).multiplyScalar(s).add(this.start)}distanceSqToLine3(t,e=Pg,n=Lg){const s=10000000000000001e-32;let r,o;const a=this.start,c=t.start,l=this.end,u=t.end;Yi.subVectors(l,a),qi.subVectors(u,c),eo.subVectors(a,c);const h=Yi.dot(Yi),d=qi.dot(qi),p=qi.dot(eo);if(h<=s&&d<=s)return e.copy(a),n.copy(c),e.sub(n),e.dot(e);if(h<=s)r=0,o=p/d,o=Dt(o,0,1);else{const _=Yi.dot(eo);if(d<=s)o=0,r=Dt(-_/h,0,1);else{const g=Yi.dot(qi),m=h*d-g*g;m!==0?r=Dt((g*p-_*d)/m,0,1):r=0,o=(g*r+p)/d,o<0?(o=0,r=Dt(-_/h,0,1)):o>1&&(o=1,r=Dt((g-_)/h,0,1))}}return e.copy(a).add(Yi.multiplyScalar(r)),n.copy(c).add(qi.multiplyScalar(o)),e.sub(n),e.dot(e)}applyMatrix4(t){return this.start.applyMatrix4(t),this.end.applyMatrix4(t),this}equals(t){return t.start.equals(this.start)&&t.end.equals(this.end)}clone(){return new this.constructor().copy(this)}}class Dg extends Ai{constructor(t,e=null){super(),this.object=t,this.domElement=e,this.enabled=!0,this.state=-1,this.keys={},this.mouseButtons={LEFT:null,MIDDLE:null,RIGHT:null},this.touches={ONE:null,TWO:null}}connect(t){if(t===void 0){console.warn("THREE.Controls: connect() now requires an element.");return}this.domElement!==null&&this.disconnect(),this.domElement=t}disconnect(){}dispose(){}update(){}}function ch(i,t,e,n){const s=Ig(n);switch(e){case Ru:return i*t;case Tl:return i*t/s.components*s.byteLength;case Al:return i*t/s.components*s.byteLength;case Pu:return i*t*2/s.components*s.byteLength;case Rl:return i*t*2/s.components*s.byteLength;case Cu:return i*t*3/s.components*s.byteLength;case pn:return i*t*4/s.components*s.byteLength;case Cl:return i*t*4/s.components*s.byteLength;case Hr:case Gr:return Math.floor((i+3)/4)*Math.floor((t+3)/4)*8;case Vr:case Wr:return Math.floor((i+3)/4)*Math.floor((t+3)/4)*16;case Ho:case Vo:return Math.max(i,16)*Math.max(t,8)/4;case ko:case Go:return Math.max(i,8)*Math.max(t,8)/2;case Wo:case Xo:return Math.floor((i+3)/4)*Math.floor((t+3)/4)*8;case $o:return Math.floor((i+3)/4)*Math.floor((t+3)/4)*16;case Yo:return Math.floor((i+3)/4)*Math.floor((t+3)/4)*16;case qo:return Math.floor((i+4)/5)*Math.floor((t+3)/4)*16;case jo:return Math.floor((i+4)/5)*Math.floor((t+4)/5)*16;case Ko:return Math.floor((i+5)/6)*Math.floor((t+4)/5)*16;case Zo:return Math.floor((i+5)/6)*Math.floor((t+5)/6)*16;case Jo:return Math.floor((i+7)/8)*Math.floor((t+4)/5)*16;case Qo:return Math.floor((i+7)/8)*Math.floor((t+5)/6)*16;case tl:return Math.floor((i+7)/8)*Math.floor((t+7)/8)*16;case el:return Math.floor((i+9)/10)*Math.floor((t+4)/5)*16;case nl:return Math.floor((i+9)/10)*Math.floor((t+5)/6)*16;case il:return Math.floor((i+9)/10)*Math.floor((t+7)/8)*16;case sl:return Math.floor((i+9)/10)*Math.floor((t+9)/10)*16;case rl:return Math.floor((i+11)/12)*Math.floor((t+9)/10)*16;case al:return Math.floor((i+11)/12)*Math.floor((t+11)/12)*16;case Xr:case ol:case ll:return Math.ceil(i/4)*Math.ceil(t/4)*16;case Lu:case cl:return Math.ceil(i/4)*Math.ceil(t/4)*8;case hl:case ul:return Math.ceil(i/4)*Math.ceil(t/4)*16}throw new Error(`Unable to determine texture byte length for ${e} format.`)}function Ig(i){switch(i){case Tn:case Eu:return{byteLength:1,components:1};case Ws:case Tu:case Ks:return{byteLength:2,components:1};case wl:case El:return{byteLength:2,components:4};case wi:case bl:case bn:return{byteLength:4,components:1};case Au:return{byteLength:4,components:3}}throw new Error(`Unknown texture type ${i}.`)}typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:Sl}}));typeof window<"u"&&(window.__THREE__?console.warn("WARNING: Multiple instances of Three.js being imported."):window.__THREE__=Sl);function Ku(){let i=null,t=!1,e=null,n=null;function s(r,o){e(r,o),n=i.requestAnimationFrame(s)}return{start:function(){t!==!0&&e!==null&&(n=i.requestAnimationFrame(s),t=!0)},stop:function(){i.cancelAnimationFrame(n),t=!1},setAnimationLoop:function(r){e=r},setContext:function(r){i=r}}}function Ng(i){const t=new WeakMap;function e(a,c){const l=a.array,u=a.usage,h=l.byteLength,d=i.createBuffer();i.bindBuffer(c,d),i.bufferData(c,l,u),a.onUploadCallback();let p;if(l instanceof Float32Array)p=i.FLOAT;else if(typeof Float16Array<"u"&&l instanceof Float16Array)p=i.HALF_FLOAT;else if(l instanceof Uint16Array)a.isFloat16BufferAttribute?p=i.HALF_FLOAT:p=i.UNSIGNED_SHORT;else if(l instanceof Int16Array)p=i.SHORT;else if(l instanceof Uint32Array)p=i.UNSIGNED_INT;else if(l instanceof Int32Array)p=i.INT;else if(l instanceof Int8Array)p=i.BYTE;else if(l instanceof Uint8Array)p=i.UNSIGNED_BYTE;else if(l instanceof Uint8ClampedArray)p=i.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+l);return{buffer:d,type:p,bytesPerElement:l.BYTES_PER_ELEMENT,version:a.version,size:h}}function n(a,c,l){const u=c.array,h=c.updateRanges;if(i.bindBuffer(l,a),h.length===0)i.bufferSubData(l,0,u);else{h.sort((p,_)=>p.start-_.start);let d=0;for(let p=1;p<h.length;p++){const _=h[d],g=h[p];g.start<=_.start+_.count+1?_.count=Math.max(_.count,g.start+g.count-_.start):(++d,h[d]=g)}h.length=d+1;for(let p=0,_=h.length;p<_;p++){const g=h[p];i.bufferSubData(l,g.start*u.BYTES_PER_ELEMENT,u,g.start,g.count)}c.clearUpdateRanges()}c.onUploadCallback()}function s(a){return a.isInterleavedBufferAttribute&&(a=a.data),t.get(a)}function r(a){a.isInterleavedBufferAttribute&&(a=a.data);const c=t.get(a);c&&(i.deleteBuffer(c.buffer),t.delete(a))}function o(a,c){if(a.isInterleavedBufferAttribute&&(a=a.data),a.isGLBufferAttribute){const u=t.get(a);(!u||u.version<a.version)&&t.set(a,{buffer:a.buffer,type:a.type,bytesPerElement:a.elementSize,version:a.version});return}const l=t.get(a);if(l===void 0)t.set(a,e(a,c));else if(l.version<a.version){if(l.size!==a.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");n(l.buffer,a,c),l.version=a.version}}return{get:s,remove:r,update:o}}var Fg=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,Og=`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,Bg=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,zg=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,kg=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,Hg=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,Gg=`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,Vg=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,Wg=`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec3 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 ).rgb;
	}
#endif`,Xg=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,$g=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,Yg=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,qg=`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,jg=`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,Kg=`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,Zg=`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,Jg=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,Qg=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,t0=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,e0=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,n0=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,i0=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec3 vColor;
#endif`,s0=`#if defined( USE_COLOR_ALPHA )
	vColor = vec4( 1.0 );
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec3( 1.0 );
#endif
#ifdef USE_COLOR
	vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.xyz *= instanceColor.xyz;
#endif
#ifdef USE_BATCHING_COLOR
	vec3 batchingColor = getBatchingColor( getIndirectIndex( gl_DrawID ) );
	vColor.xyz *= batchingColor.xyz;
#endif`,r0=`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
vec3 inverseTransformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( vec4( dir, 0.0 ) * matrix ).xyz );
}
mat3 transposeMat3( const in mat3 m ) {
	mat3 tmp;
	tmp[ 0 ] = vec3( m[ 0 ].x, m[ 1 ].x, m[ 2 ].x );
	tmp[ 1 ] = vec3( m[ 0 ].y, m[ 1 ].y, m[ 2 ].y );
	tmp[ 2 ] = vec3( m[ 0 ].z, m[ 1 ].z, m[ 2 ].z );
	return tmp;
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,a0=`#ifdef ENVMAP_TYPE_CUBE_UV
	#define cubeUV_minMipLevel 4.0
	#define cubeUV_minTileSize 16.0
	float getFace( vec3 direction ) {
		vec3 absDirection = abs( direction );
		float face = - 1.0;
		if ( absDirection.x > absDirection.z ) {
			if ( absDirection.x > absDirection.y )
				face = direction.x > 0.0 ? 0.0 : 3.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		} else {
			if ( absDirection.z > absDirection.y )
				face = direction.z > 0.0 ? 2.0 : 5.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		}
		return face;
	}
	vec2 getUV( vec3 direction, float face ) {
		vec2 uv;
		if ( face == 0.0 ) {
			uv = vec2( direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 1.0 ) {
			uv = vec2( - direction.x, - direction.z ) / abs( direction.y );
		} else if ( face == 2.0 ) {
			uv = vec2( - direction.x, direction.y ) / abs( direction.z );
		} else if ( face == 3.0 ) {
			uv = vec2( - direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 4.0 ) {
			uv = vec2( - direction.x, direction.z ) / abs( direction.y );
		} else {
			uv = vec2( direction.x, direction.y ) / abs( direction.z );
		}
		return 0.5 * ( uv + 1.0 );
	}
	vec3 bilinearCubeUV( sampler2D envMap, vec3 direction, float mipInt ) {
		float face = getFace( direction );
		float filterInt = max( cubeUV_minMipLevel - mipInt, 0.0 );
		mipInt = max( mipInt, cubeUV_minMipLevel );
		float faceSize = exp2( mipInt );
		highp vec2 uv = getUV( direction, face ) * ( faceSize - 2.0 ) + 1.0;
		if ( face > 2.0 ) {
			uv.y += faceSize;
			face -= 3.0;
		}
		uv.x += face * faceSize;
		uv.x += filterInt * 3.0 * cubeUV_minTileSize;
		uv.y += 4.0 * ( exp2( CUBEUV_MAX_MIP ) - faceSize );
		uv.x *= CUBEUV_TEXEL_WIDTH;
		uv.y *= CUBEUV_TEXEL_HEIGHT;
		#ifdef texture2DGradEXT
			return texture2DGradEXT( envMap, uv, vec2( 0.0 ), vec2( 0.0 ) ).rgb;
		#else
			return texture2D( envMap, uv ).rgb;
		#endif
	}
	#define cubeUV_r0 1.0
	#define cubeUV_m0 - 2.0
	#define cubeUV_r1 0.8
	#define cubeUV_m1 - 1.0
	#define cubeUV_r4 0.4
	#define cubeUV_m4 2.0
	#define cubeUV_r5 0.305
	#define cubeUV_m5 3.0
	#define cubeUV_r6 0.21
	#define cubeUV_m6 4.0
	float roughnessToMip( float roughness ) {
		float mip = 0.0;
		if ( roughness >= cubeUV_r1 ) {
			mip = ( cubeUV_r0 - roughness ) * ( cubeUV_m1 - cubeUV_m0 ) / ( cubeUV_r0 - cubeUV_r1 ) + cubeUV_m0;
		} else if ( roughness >= cubeUV_r4 ) {
			mip = ( cubeUV_r1 - roughness ) * ( cubeUV_m4 - cubeUV_m1 ) / ( cubeUV_r1 - cubeUV_r4 ) + cubeUV_m1;
		} else if ( roughness >= cubeUV_r5 ) {
			mip = ( cubeUV_r4 - roughness ) * ( cubeUV_m5 - cubeUV_m4 ) / ( cubeUV_r4 - cubeUV_r5 ) + cubeUV_m4;
		} else if ( roughness >= cubeUV_r6 ) {
			mip = ( cubeUV_r5 - roughness ) * ( cubeUV_m6 - cubeUV_m5 ) / ( cubeUV_r5 - cubeUV_r6 ) + cubeUV_m5;
		} else {
			mip = - 2.0 * log2( 1.16 * roughness );		}
		return mip;
	}
	vec4 textureCubeUV( sampler2D envMap, vec3 sampleDir, float roughness ) {
		float mip = clamp( roughnessToMip( roughness ), cubeUV_m0, CUBEUV_MAX_MIP );
		float mipF = fract( mip );
		float mipInt = floor( mip );
		vec3 color0 = bilinearCubeUV( envMap, sampleDir, mipInt );
		if ( mipF == 0.0 ) {
			return vec4( color0, 1.0 );
		} else {
			vec3 color1 = bilinearCubeUV( envMap, sampleDir, mipInt + 1.0 );
			return vec4( mix( color0, color1, mipF ), 1.0 );
		}
	}
#endif`,o0=`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
	#ifdef FLIP_SIDED
		transformedTangent = - transformedTangent;
	#endif
#endif`,l0=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,c0=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,h0=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,u0=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,d0="gl_FragColor = linearToOutputTexel( gl_FragColor );",f0=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,p0=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * vec3( flipEnvMap * reflectVec.x, reflectVec.yz ) );
	#else
		vec4 envColor = vec4( 0.0 );
	#endif
	#ifdef ENVMAP_BLENDING_MULTIPLY
		outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
	#elif defined( ENVMAP_BLENDING_MIX )
		outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
	#elif defined( ENVMAP_BLENDING_ADD )
		outgoingLight += envColor.xyz * specularStrength * reflectivity;
	#endif
#endif`,m0=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	uniform mat3 envMapRotation;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
	
#endif`,g0=`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,_0=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,v0=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = inverseTransformDirection( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,M0=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,x0=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,y0=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,S0=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,b0=`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,w0=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,E0=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,T0=`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,A0=`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif`,R0=`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, roughness * roughness) );
			reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_CUBE_UV
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
#endif`,C0=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,P0=`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,L0=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,U0=`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,D0=`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb * ( 1.0 - metalnessFactor );
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.0525 );material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = mix( min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = mix( vec3( 0.04 ), diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.0525 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.07, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,I0=`struct PhysicalMaterial {
	vec3 diffuseColor;
	float roughness;
	vec3 specularColor;
	float specularF90;
	float dispersion;
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		float v = 0.5 / ( gv + gl );
		return saturate(v);
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = material.clearcoatRoughness;
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColor;
	float f90 = material.specularF90;
	float roughness = material.roughness;
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float V = V_GGX_SmithCorrelated_Anisotropic( material.alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( material.alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transposeMat3( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float a = roughness < 0.25 ? -339.2 * r2 + 161.4 * roughness - 25.9 : -8.48 * r2 + 14.3 * roughness - 9.95;
	float b = roughness < 0.25 ? 44.0 * r2 - 23.7 * roughness + 3.26 : 1.97 * r2 - 3.27 * roughness + 0.72;
	float DG = exp( a * dotNV + b ) + ( roughness < 0.25 ? 0.0 : 0.1 * ( roughness - 0.25 ) );
	return saturate( DG * RECIPROCAL_PI );
}
vec2 DFGApprox( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	const vec4 c0 = vec4( - 1, - 0.0275, - 0.572, 0.022 );
	const vec4 c1 = vec4( 1, 0.0425, 1.04, - 0.04 );
	vec4 r = roughness * c0 + c1;
	float a004 = min( r.x * r.x, exp2( - 9.28 * dotNV ) ) * r.x + r.y;
	vec2 fab = vec2( - 1.04, 1.04 ) * a004 + r.zw;
	return fab;
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	vec2 fab = DFGApprox( normal, viewDir, roughness );
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	vec2 fab = DFGApprox( normal, viewDir, roughness );
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColor * t2.x + ( vec3( 1.0 ) - material.specularColor ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseColor * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
	#endif
	reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
	#endif
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.iridescence, material.iridescenceFresnel, material.roughness, singleScattering, multiScattering );
	#else
		computeMultiscattering( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.roughness, singleScattering, multiScattering );
	#endif
	vec3 totalScattering = singleScattering + multiScattering;
	vec3 diffuse = material.diffuseColor * ( 1.0 - max( max( totalScattering.r, totalScattering.g ), totalScattering.b ) );
	reflectedLight.indirectSpecular += radiance * singleScattering;
	reflectedLight.indirectSpecular += multiScattering * cosineWeightedIrradiance;
	reflectedLight.indirectDiffuse += diffuse * cosineWeightedIrradiance;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,N0=`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		material.iridescenceFresnel = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		material.iridescenceF0 = Schlick_to_F0( material.iridescenceFresnel, 1.0, dotNVi );
	}
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,F0=`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )
		iblIrradiance += getIBLIrradiance( geometryNormal );
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		radiance += getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,O0=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,B0=`#if defined( USE_LOGDEPTHBUF )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,z0=`#if defined( USE_LOGDEPTHBUF )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,k0=`#ifdef USE_LOGDEPTHBUF
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,H0=`#ifdef USE_LOGDEPTHBUF
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,G0=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,V0=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,W0=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,X0=`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,$0=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,Y0=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,q0=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,j0=`#if defined( USE_MORPHCOLORS )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,K0=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,Z0=`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,J0=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,Q0=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,t_=`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,e_=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,n_=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,i_=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,s_=`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,r_=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,a_=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,o_=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,l_=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,c_=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,h_=`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	return depth * ( near - far ) - near;
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	return ( near * far ) / ( ( far - near ) * depth - far );
}`,u_=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,d_=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,f_=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,p_=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,m_=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,g_=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,__=`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform sampler2D pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	float texture2DCompare( sampler2D depths, vec2 uv, float compare ) {
		float depth = unpackRGBAToDepth( texture2D( depths, uv ) );
		#ifdef USE_REVERSEDEPTHBUF
			return step( depth, compare );
		#else
			return step( compare, depth );
		#endif
	}
	vec2 texture2DDistribution( sampler2D shadow, vec2 uv ) {
		return unpackRGBATo2Half( texture2D( shadow, uv ) );
	}
	float VSMShadow (sampler2D shadow, vec2 uv, float compare ){
		float occlusion = 1.0;
		vec2 distribution = texture2DDistribution( shadow, uv );
		#ifdef USE_REVERSEDEPTHBUF
			float hard_shadow = step( distribution.x, compare );
		#else
			float hard_shadow = step( compare , distribution.x );
		#endif
		if (hard_shadow != 1.0 ) {
			float distance = compare - distribution.x ;
			float variance = max( 0.00000, distribution.y * distribution.y );
			float softness_probability = variance / (variance + distance * distance );			softness_probability = clamp( ( softness_probability - 0.3 ) / ( 0.95 - 0.3 ), 0.0, 1.0 );			occlusion = clamp( max( hard_shadow, softness_probability ), 0.0, 1.0 );
		}
		return occlusion;
	}
	float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		float shadow = 1.0;
		shadowCoord.xyz /= shadowCoord.w;
		shadowCoord.z += shadowBias;
		bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
		bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
		if ( frustumTest ) {
		#if defined( SHADOWMAP_TYPE_PCF )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			float dx0 = - texelSize.x * shadowRadius;
			float dy0 = - texelSize.y * shadowRadius;
			float dx1 = + texelSize.x * shadowRadius;
			float dy1 = + texelSize.y * shadowRadius;
			float dx2 = dx0 / 2.0;
			float dy2 = dy0 / 2.0;
			float dx3 = dx1 / 2.0;
			float dy3 = dy1 / 2.0;
			shadow = (
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, dy1 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy1 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, dy1 ), shadowCoord.z )
			) * ( 1.0 / 17.0 );
		#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			float dx = texelSize.x;
			float dy = texelSize.y;
			vec2 uv = shadowCoord.xy;
			vec2 f = fract( uv * shadowMapSize + 0.5 );
			uv -= f * texelSize;
			shadow = (
				texture2DCompare( shadowMap, uv, shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + vec2( dx, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + vec2( 0.0, dy ), shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + texelSize, shadowCoord.z ) +
				mix( texture2DCompare( shadowMap, uv + vec2( -dx, 0.0 ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, 0.0 ), shadowCoord.z ),
					 f.x ) +
				mix( texture2DCompare( shadowMap, uv + vec2( -dx, dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, dy ), shadowCoord.z ),
					 f.x ) +
				mix( texture2DCompare( shadowMap, uv + vec2( 0.0, -dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 0.0, 2.0 * dy ), shadowCoord.z ),
					 f.y ) +
				mix( texture2DCompare( shadowMap, uv + vec2( dx, -dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( dx, 2.0 * dy ), shadowCoord.z ),
					 f.y ) +
				mix( mix( texture2DCompare( shadowMap, uv + vec2( -dx, -dy ), shadowCoord.z ),
						  texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, -dy ), shadowCoord.z ),
						  f.x ),
					 mix( texture2DCompare( shadowMap, uv + vec2( -dx, 2.0 * dy ), shadowCoord.z ),
						  texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, 2.0 * dy ), shadowCoord.z ),
						  f.x ),
					 f.y )
			) * ( 1.0 / 9.0 );
		#elif defined( SHADOWMAP_TYPE_VSM )
			shadow = VSMShadow( shadowMap, shadowCoord.xy, shadowCoord.z );
		#else
			shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );
		#endif
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	vec2 cubeToUV( vec3 v, float texelSizeY ) {
		vec3 absV = abs( v );
		float scaleToCube = 1.0 / max( absV.x, max( absV.y, absV.z ) );
		absV *= scaleToCube;
		v *= scaleToCube * ( 1.0 - 2.0 * texelSizeY );
		vec2 planar = v.xy;
		float almostATexel = 1.5 * texelSizeY;
		float almostOne = 1.0 - almostATexel;
		if ( absV.z >= almostOne ) {
			if ( v.z > 0.0 )
				planar.x = 4.0 - v.x;
		} else if ( absV.x >= almostOne ) {
			float signX = sign( v.x );
			planar.x = v.z * signX + 2.0 * signX;
		} else if ( absV.y >= almostOne ) {
			float signY = sign( v.y );
			planar.x = v.x + 2.0 * signY + 2.0;
			planar.y = v.z * signY - 2.0;
		}
		return vec2( 0.125, 0.25 ) * planar + vec2( 0.375, 0.75 );
	}
	float getPointShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		
		float lightToPositionLength = length( lightToPosition );
		if ( lightToPositionLength - shadowCameraFar <= 0.0 && lightToPositionLength - shadowCameraNear >= 0.0 ) {
			float dp = ( lightToPositionLength - shadowCameraNear ) / ( shadowCameraFar - shadowCameraNear );			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			vec2 texelSize = vec2( 1.0 ) / ( shadowMapSize * vec2( 4.0, 2.0 ) );
			#if defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_PCF_SOFT ) || defined( SHADOWMAP_TYPE_VSM )
				vec2 offset = vec2( - 1, 1 ) * shadowRadius * texelSize.y;
				shadow = (
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xyy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yyy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xyx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yyx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xxy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yxy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xxx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yxx, texelSize.y ), dp )
				) * ( 1.0 / 9.0 );
			#else
				shadow = texture2DCompare( shadowMap, cubeToUV( bd3D, texelSize.y ), dp );
			#endif
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
#endif`,v_=`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,M_=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	vec3 shadowWorldNormal = inverseTransformDirection( transformedNormal, viewMatrix );
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,x_=`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,y_=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,S_=`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,b_=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,w_=`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,E_=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,T_=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,A_=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,R_=`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,C_=`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = inverseTransformDirection( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseColor, material.specularColor, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,P_=`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,L_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,U_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,D_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,I_=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`;const N_=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,F_=`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,O_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,B_=`#ifdef ENVMAP_TYPE_CUBE
	uniform samplerCube envMap;
#elif defined( ENVMAP_TYPE_CUBE_UV )
	uniform sampler2D envMap;
#endif
uniform float flipEnvMap;
uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <cube_uv_reflection_fragment>
void main() {
	#ifdef ENVMAP_TYPE_CUBE
		vec4 texColor = textureCube( envMap, backgroundRotation * vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) );
	#elif defined( ENVMAP_TYPE_CUBE_UV )
		vec4 texColor = textureCubeUV( envMap, backgroundRotation * vWorldDirection, backgroundBlurriness );
	#else
		vec4 texColor = vec4( 0.0, 0.0, 0.0, 1.0 );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,z_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,k_=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,H_=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,G_=`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSEDEPTHBUF
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,V_=`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,W_=`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main () {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = packDepthToRGBA( dist );
}`,X_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,$_=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Y_=`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,q_=`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,j_=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,K_=`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Z_=`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,J_=`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Q_=`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,tv=`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,ev=`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,nv=`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <packing>
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( packNormalToRGB( normal ), diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,iv=`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,sv=`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,rv=`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,av=`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
		float sheenEnergyComp = 1.0 - 0.157 * max3( material.sheenColor );
		outgoingLight = outgoingLight * sheenEnergyComp + sheenSpecularDirect + sheenSpecularIndirect;
	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,ov=`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,lv=`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,cv=`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,hv=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,uv=`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,dv=`uniform vec3 color;
uniform float opacity;
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,fv=`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,pv=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,zt={alphahash_fragment:Fg,alphahash_pars_fragment:Og,alphamap_fragment:Bg,alphamap_pars_fragment:zg,alphatest_fragment:kg,alphatest_pars_fragment:Hg,aomap_fragment:Gg,aomap_pars_fragment:Vg,batching_pars_vertex:Wg,batching_vertex:Xg,begin_vertex:$g,beginnormal_vertex:Yg,bsdfs:qg,iridescence_fragment:jg,bumpmap_pars_fragment:Kg,clipping_planes_fragment:Zg,clipping_planes_pars_fragment:Jg,clipping_planes_pars_vertex:Qg,clipping_planes_vertex:t0,color_fragment:e0,color_pars_fragment:n0,color_pars_vertex:i0,color_vertex:s0,common:r0,cube_uv_reflection_fragment:a0,defaultnormal_vertex:o0,displacementmap_pars_vertex:l0,displacementmap_vertex:c0,emissivemap_fragment:h0,emissivemap_pars_fragment:u0,colorspace_fragment:d0,colorspace_pars_fragment:f0,envmap_fragment:p0,envmap_common_pars_fragment:m0,envmap_pars_fragment:g0,envmap_pars_vertex:_0,envmap_physical_pars_fragment:R0,envmap_vertex:v0,fog_vertex:M0,fog_pars_vertex:x0,fog_fragment:y0,fog_pars_fragment:S0,gradientmap_pars_fragment:b0,lightmap_pars_fragment:w0,lights_lambert_fragment:E0,lights_lambert_pars_fragment:T0,lights_pars_begin:A0,lights_toon_fragment:C0,lights_toon_pars_fragment:P0,lights_phong_fragment:L0,lights_phong_pars_fragment:U0,lights_physical_fragment:D0,lights_physical_pars_fragment:I0,lights_fragment_begin:N0,lights_fragment_maps:F0,lights_fragment_end:O0,logdepthbuf_fragment:B0,logdepthbuf_pars_fragment:z0,logdepthbuf_pars_vertex:k0,logdepthbuf_vertex:H0,map_fragment:G0,map_pars_fragment:V0,map_particle_fragment:W0,map_particle_pars_fragment:X0,metalnessmap_fragment:$0,metalnessmap_pars_fragment:Y0,morphinstance_vertex:q0,morphcolor_vertex:j0,morphnormal_vertex:K0,morphtarget_pars_vertex:Z0,morphtarget_vertex:J0,normal_fragment_begin:Q0,normal_fragment_maps:t_,normal_pars_fragment:e_,normal_pars_vertex:n_,normal_vertex:i_,normalmap_pars_fragment:s_,clearcoat_normal_fragment_begin:r_,clearcoat_normal_fragment_maps:a_,clearcoat_pars_fragment:o_,iridescence_pars_fragment:l_,opaque_fragment:c_,packing:h_,premultiplied_alpha_fragment:u_,project_vertex:d_,dithering_fragment:f_,dithering_pars_fragment:p_,roughnessmap_fragment:m_,roughnessmap_pars_fragment:g_,shadowmap_pars_fragment:__,shadowmap_pars_vertex:v_,shadowmap_vertex:M_,shadowmask_pars_fragment:x_,skinbase_vertex:y_,skinning_pars_vertex:S_,skinning_vertex:b_,skinnormal_vertex:w_,specularmap_fragment:E_,specularmap_pars_fragment:T_,tonemapping_fragment:A_,tonemapping_pars_fragment:R_,transmission_fragment:C_,transmission_pars_fragment:P_,uv_pars_fragment:L_,uv_pars_vertex:U_,uv_vertex:D_,worldpos_vertex:I_,background_vert:N_,background_frag:F_,backgroundCube_vert:O_,backgroundCube_frag:B_,cube_vert:z_,cube_frag:k_,depth_vert:H_,depth_frag:G_,distanceRGBA_vert:V_,distanceRGBA_frag:W_,equirect_vert:X_,equirect_frag:$_,linedashed_vert:Y_,linedashed_frag:q_,meshbasic_vert:j_,meshbasic_frag:K_,meshlambert_vert:Z_,meshlambert_frag:J_,meshmatcap_vert:Q_,meshmatcap_frag:tv,meshnormal_vert:ev,meshnormal_frag:nv,meshphong_vert:iv,meshphong_frag:sv,meshphysical_vert:rv,meshphysical_frag:av,meshtoon_vert:ov,meshtoon_frag:lv,points_vert:cv,points_frag:hv,shadow_vert:uv,shadow_frag:dv,sprite_vert:fv,sprite_frag:pv},ot={common:{diffuse:{value:new Vt(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new Bt},alphaMap:{value:null},alphaMapTransform:{value:new Bt},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new Bt}},envmap:{envMap:{value:null},envMapRotation:{value:new Bt},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new Bt}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new Bt}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new Bt},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new Bt},normalScale:{value:new wt(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new Bt},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new Bt}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new Bt}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new Bt}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new Vt(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new Vt(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new Bt},alphaTest:{value:0},uvTransform:{value:new Bt}},sprite:{diffuse:{value:new Vt(16777215)},opacity:{value:1},center:{value:new wt(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new Bt},alphaMap:{value:null},alphaMapTransform:{value:new Bt},alphaTest:{value:0}}},Ye={basic:{uniforms:Ve([ot.common,ot.specularmap,ot.envmap,ot.aomap,ot.lightmap,ot.fog]),vertexShader:zt.meshbasic_vert,fragmentShader:zt.meshbasic_frag},lambert:{uniforms:Ve([ot.common,ot.specularmap,ot.envmap,ot.aomap,ot.lightmap,ot.emissivemap,ot.bumpmap,ot.normalmap,ot.displacementmap,ot.fog,ot.lights,{emissive:{value:new Vt(0)}}]),vertexShader:zt.meshlambert_vert,fragmentShader:zt.meshlambert_frag},phong:{uniforms:Ve([ot.common,ot.specularmap,ot.envmap,ot.aomap,ot.lightmap,ot.emissivemap,ot.bumpmap,ot.normalmap,ot.displacementmap,ot.fog,ot.lights,{emissive:{value:new Vt(0)},specular:{value:new Vt(1118481)},shininess:{value:30}}]),vertexShader:zt.meshphong_vert,fragmentShader:zt.meshphong_frag},standard:{uniforms:Ve([ot.common,ot.envmap,ot.aomap,ot.lightmap,ot.emissivemap,ot.bumpmap,ot.normalmap,ot.displacementmap,ot.roughnessmap,ot.metalnessmap,ot.fog,ot.lights,{emissive:{value:new Vt(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:zt.meshphysical_vert,fragmentShader:zt.meshphysical_frag},toon:{uniforms:Ve([ot.common,ot.aomap,ot.lightmap,ot.emissivemap,ot.bumpmap,ot.normalmap,ot.displacementmap,ot.gradientmap,ot.fog,ot.lights,{emissive:{value:new Vt(0)}}]),vertexShader:zt.meshtoon_vert,fragmentShader:zt.meshtoon_frag},matcap:{uniforms:Ve([ot.common,ot.bumpmap,ot.normalmap,ot.displacementmap,ot.fog,{matcap:{value:null}}]),vertexShader:zt.meshmatcap_vert,fragmentShader:zt.meshmatcap_frag},points:{uniforms:Ve([ot.points,ot.fog]),vertexShader:zt.points_vert,fragmentShader:zt.points_frag},dashed:{uniforms:Ve([ot.common,ot.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:zt.linedashed_vert,fragmentShader:zt.linedashed_frag},depth:{uniforms:Ve([ot.common,ot.displacementmap]),vertexShader:zt.depth_vert,fragmentShader:zt.depth_frag},normal:{uniforms:Ve([ot.common,ot.bumpmap,ot.normalmap,ot.displacementmap,{opacity:{value:1}}]),vertexShader:zt.meshnormal_vert,fragmentShader:zt.meshnormal_frag},sprite:{uniforms:Ve([ot.sprite,ot.fog]),vertexShader:zt.sprite_vert,fragmentShader:zt.sprite_frag},background:{uniforms:{uvTransform:{value:new Bt},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:zt.background_vert,fragmentShader:zt.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new Bt}},vertexShader:zt.backgroundCube_vert,fragmentShader:zt.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:zt.cube_vert,fragmentShader:zt.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:zt.equirect_vert,fragmentShader:zt.equirect_frag},distanceRGBA:{uniforms:Ve([ot.common,ot.displacementmap,{referencePosition:{value:new P},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:zt.distanceRGBA_vert,fragmentShader:zt.distanceRGBA_frag},shadow:{uniforms:Ve([ot.lights,ot.fog,{color:{value:new Vt(0)},opacity:{value:1}}]),vertexShader:zt.shadow_vert,fragmentShader:zt.shadow_frag}};Ye.physical={uniforms:Ve([Ye.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new Bt},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new Bt},clearcoatNormalScale:{value:new wt(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new Bt},dispersion:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new Bt},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new Bt},sheen:{value:0},sheenColor:{value:new Vt(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new Bt},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new Bt},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new Bt},transmissionSamplerSize:{value:new wt},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new Bt},attenuationDistance:{value:0},attenuationColor:{value:new Vt(0)},specularColor:{value:new Vt(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new Bt},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new Bt},anisotropyVector:{value:new wt},anisotropyMap:{value:null},anisotropyMapTransform:{value:new Bt}}]),vertexShader:zt.meshphysical_vert,fragmentShader:zt.meshphysical_frag};const Cr={r:0,b:0,g:0},fi=new An,mv=new Jt;function gv(i,t,e,n,s,r,o){const a=new Vt(0);let c=r===!0?0:1,l,u,h=null,d=0,p=null;function _(E){let x=E.isScene===!0?E.background:null;return x&&x.isTexture&&(x=(E.backgroundBlurriness>0?e:t).get(x)),x}function g(E){let x=!1;const C=_(E);C===null?f(a,c):C&&C.isColor&&(f(C,1),x=!0);const R=i.xr.getEnvironmentBlendMode();R==="additive"?n.buffers.color.setClear(0,0,0,1,o):R==="alpha-blend"&&n.buffers.color.setClear(0,0,0,0,o),(i.autoClear||x)&&(n.buffers.depth.setTest(!0),n.buffers.depth.setMask(!0),n.buffers.color.setMask(!0),i.clear(i.autoClearColor,i.autoClearDepth,i.autoClearStencil))}function m(E,x){const C=_(x);C&&(C.isCubeTexture||C.mapping===da)?(u===void 0&&(u=new be(new Zs(1,1,1),new Hn({name:"BackgroundCubeMaterial",uniforms:ms(Ye.backgroundCube.uniforms),vertexShader:Ye.backgroundCube.vertexShader,fragmentShader:Ye.backgroundCube.fragmentShader,side:qe,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),u.geometry.deleteAttribute("normal"),u.geometry.deleteAttribute("uv"),u.onBeforeRender=function(R,L,I){this.matrixWorld.copyPosition(I.matrixWorld)},Object.defineProperty(u.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),s.update(u)),fi.copy(x.backgroundRotation),fi.x*=-1,fi.y*=-1,fi.z*=-1,C.isCubeTexture&&C.isRenderTargetTexture===!1&&(fi.y*=-1,fi.z*=-1),u.material.uniforms.envMap.value=C,u.material.uniforms.flipEnvMap.value=C.isCubeTexture&&C.isRenderTargetTexture===!1?-1:1,u.material.uniforms.backgroundBlurriness.value=x.backgroundBlurriness,u.material.uniforms.backgroundIntensity.value=x.backgroundIntensity,u.material.uniforms.backgroundRotation.value.setFromMatrix4(mv.makeRotationFromEuler(fi)),u.material.toneMapped=qt.getTransfer(C.colorSpace)!==ee,(h!==C||d!==C.version||p!==i.toneMapping)&&(u.material.needsUpdate=!0,h=C,d=C.version,p=i.toneMapping),u.layers.enableAll(),E.unshift(u,u.geometry,u.material,0,0,null)):C&&C.isTexture&&(l===void 0&&(l=new be(new Js(2,2),new Hn({name:"BackgroundMaterial",uniforms:ms(Ye.background.uniforms),vertexShader:Ye.background.vertexShader,fragmentShader:Ye.background.fragmentShader,side:si,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),l.geometry.deleteAttribute("normal"),Object.defineProperty(l.material,"map",{get:function(){return this.uniforms.t2D.value}}),s.update(l)),l.material.uniforms.t2D.value=C,l.material.uniforms.backgroundIntensity.value=x.backgroundIntensity,l.material.toneMapped=qt.getTransfer(C.colorSpace)!==ee,C.matrixAutoUpdate===!0&&C.updateMatrix(),l.material.uniforms.uvTransform.value.copy(C.matrix),(h!==C||d!==C.version||p!==i.toneMapping)&&(l.material.needsUpdate=!0,h=C,d=C.version,p=i.toneMapping),l.layers.enableAll(),E.unshift(l,l.geometry,l.material,0,0,null))}function f(E,x){E.getRGB(Cr,Hu(i)),n.buffers.color.setClear(Cr.r,Cr.g,Cr.b,x,o)}function T(){u!==void 0&&(u.geometry.dispose(),u.material.dispose(),u=void 0),l!==void 0&&(l.geometry.dispose(),l.material.dispose(),l=void 0)}return{getClearColor:function(){return a},setClearColor:function(E,x=1){a.set(E),c=x,f(a,c)},getClearAlpha:function(){return c},setClearAlpha:function(E){c=E,f(a,c)},render:g,addToRenderList:m,dispose:T}}function _v(i,t){const e=i.getParameter(i.MAX_VERTEX_ATTRIBS),n={},s=d(null);let r=s,o=!1;function a(w,S,D,F,z){let X=!1;const W=h(F,D,S);r!==W&&(r=W,l(r.object)),X=p(w,F,D,z),X&&_(w,F,D,z),z!==null&&t.update(z,i.ELEMENT_ARRAY_BUFFER),(X||o)&&(o=!1,x(w,S,D,F),z!==null&&i.bindBuffer(i.ELEMENT_ARRAY_BUFFER,t.get(z).buffer))}function c(){return i.createVertexArray()}function l(w){return i.bindVertexArray(w)}function u(w){return i.deleteVertexArray(w)}function h(w,S,D){const F=D.wireframe===!0;let z=n[w.id];z===void 0&&(z={},n[w.id]=z);let X=z[S.id];X===void 0&&(X={},z[S.id]=X);let W=X[F];return W===void 0&&(W=d(c()),X[F]=W),W}function d(w){const S=[],D=[],F=[];for(let z=0;z<e;z++)S[z]=0,D[z]=0,F[z]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:S,enabledAttributes:D,attributeDivisors:F,object:w,attributes:{},index:null}}function p(w,S,D,F){const z=r.attributes,X=S.attributes;let W=0;const J=D.getAttributes();for(const H in J)if(J[H].location>=0){const ht=z[H];let vt=X[H];if(vt===void 0&&(H==="instanceMatrix"&&w.instanceMatrix&&(vt=w.instanceMatrix),H==="instanceColor"&&w.instanceColor&&(vt=w.instanceColor)),ht===void 0||ht.attribute!==vt||vt&&ht.data!==vt.data)return!0;W++}return r.attributesNum!==W||r.index!==F}function _(w,S,D,F){const z={},X=S.attributes;let W=0;const J=D.getAttributes();for(const H in J)if(J[H].location>=0){let ht=X[H];ht===void 0&&(H==="instanceMatrix"&&w.instanceMatrix&&(ht=w.instanceMatrix),H==="instanceColor"&&w.instanceColor&&(ht=w.instanceColor));const vt={};vt.attribute=ht,ht&&ht.data&&(vt.data=ht.data),z[H]=vt,W++}r.attributes=z,r.attributesNum=W,r.index=F}function g(){const w=r.newAttributes;for(let S=0,D=w.length;S<D;S++)w[S]=0}function m(w){f(w,0)}function f(w,S){const D=r.newAttributes,F=r.enabledAttributes,z=r.attributeDivisors;D[w]=1,F[w]===0&&(i.enableVertexAttribArray(w),F[w]=1),z[w]!==S&&(i.vertexAttribDivisor(w,S),z[w]=S)}function T(){const w=r.newAttributes,S=r.enabledAttributes;for(let D=0,F=S.length;D<F;D++)S[D]!==w[D]&&(i.disableVertexAttribArray(D),S[D]=0)}function E(w,S,D,F,z,X,W){W===!0?i.vertexAttribIPointer(w,S,D,z,X):i.vertexAttribPointer(w,S,D,F,z,X)}function x(w,S,D,F){g();const z=F.attributes,X=D.getAttributes(),W=S.defaultAttributeValues;for(const J in X){const H=X[J];if(H.location>=0){let it=z[J];if(it===void 0&&(J==="instanceMatrix"&&w.instanceMatrix&&(it=w.instanceMatrix),J==="instanceColor"&&w.instanceColor&&(it=w.instanceColor)),it!==void 0){const ht=it.normalized,vt=it.itemSize,Ft=t.get(it);if(Ft===void 0)continue;const se=Ft.buffer,jt=Ft.type,Y=Ft.bytesPerElement,lt=jt===i.INT||jt===i.UNSIGNED_INT||it.gpuType===bl;if(it.isInterleavedBufferAttribute){const st=it.data,Et=st.stride,Tt=it.offset;if(st.isInstancedInterleavedBuffer){for(let It=0;It<H.locationSize;It++)f(H.location+It,st.meshPerAttribute);w.isInstancedMesh!==!0&&F._maxInstanceCount===void 0&&(F._maxInstanceCount=st.meshPerAttribute*st.count)}else for(let It=0;It<H.locationSize;It++)m(H.location+It);i.bindBuffer(i.ARRAY_BUFFER,se);for(let It=0;It<H.locationSize;It++)E(H.location+It,vt/H.locationSize,jt,ht,Et*Y,(Tt+vt/H.locationSize*It)*Y,lt)}else{if(it.isInstancedBufferAttribute){for(let st=0;st<H.locationSize;st++)f(H.location+st,it.meshPerAttribute);w.isInstancedMesh!==!0&&F._maxInstanceCount===void 0&&(F._maxInstanceCount=it.meshPerAttribute*it.count)}else for(let st=0;st<H.locationSize;st++)m(H.location+st);i.bindBuffer(i.ARRAY_BUFFER,se);for(let st=0;st<H.locationSize;st++)E(H.location+st,vt/H.locationSize,jt,ht,vt*Y,vt/H.locationSize*st*Y,lt)}}else if(W!==void 0){const ht=W[J];if(ht!==void 0)switch(ht.length){case 2:i.vertexAttrib2fv(H.location,ht);break;case 3:i.vertexAttrib3fv(H.location,ht);break;case 4:i.vertexAttrib4fv(H.location,ht);break;default:i.vertexAttrib1fv(H.location,ht)}}}}T()}function C(){I();for(const w in n){const S=n[w];for(const D in S){const F=S[D];for(const z in F)u(F[z].object),delete F[z];delete S[D]}delete n[w]}}function R(w){if(n[w.id]===void 0)return;const S=n[w.id];for(const D in S){const F=S[D];for(const z in F)u(F[z].object),delete F[z];delete S[D]}delete n[w.id]}function L(w){for(const S in n){const D=n[S];if(D[w.id]===void 0)continue;const F=D[w.id];for(const z in F)u(F[z].object),delete F[z];delete D[w.id]}}function I(){y(),o=!0,r!==s&&(r=s,l(r.object))}function y(){s.geometry=null,s.program=null,s.wireframe=!1}return{setup:a,reset:I,resetDefaultState:y,dispose:C,releaseStatesOfGeometry:R,releaseStatesOfProgram:L,initAttributes:g,enableAttribute:m,disableUnusedAttributes:T}}function vv(i,t,e){let n;function s(l){n=l}function r(l,u){i.drawArrays(n,l,u),e.update(u,n,1)}function o(l,u,h){h!==0&&(i.drawArraysInstanced(n,l,u,h),e.update(u,n,h))}function a(l,u,h){if(h===0)return;t.get("WEBGL_multi_draw").multiDrawArraysWEBGL(n,l,0,u,0,h);let p=0;for(let _=0;_<h;_++)p+=u[_];e.update(p,n,1)}function c(l,u,h,d){if(h===0)return;const p=t.get("WEBGL_multi_draw");if(p===null)for(let _=0;_<l.length;_++)o(l[_],u[_],d[_]);else{p.multiDrawArraysInstancedWEBGL(n,l,0,u,0,d,0,h);let _=0;for(let g=0;g<h;g++)_+=u[g]*d[g];e.update(_,n,1)}}this.setMode=s,this.render=r,this.renderInstances=o,this.renderMultiDraw=a,this.renderMultiDrawInstances=c}function Mv(i,t,e,n){let s;function r(){if(s!==void 0)return s;if(t.has("EXT_texture_filter_anisotropic")===!0){const L=t.get("EXT_texture_filter_anisotropic");s=i.getParameter(L.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else s=0;return s}function o(L){return!(L!==pn&&n.convert(L)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_FORMAT))}function a(L){const I=L===Ks&&(t.has("EXT_color_buffer_half_float")||t.has("EXT_color_buffer_float"));return!(L!==Tn&&n.convert(L)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_TYPE)&&L!==bn&&!I)}function c(L){if(L==="highp"){if(i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.HIGH_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.HIGH_FLOAT).precision>0)return"highp";L="mediump"}return L==="mediump"&&i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.MEDIUM_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let l=e.precision!==void 0?e.precision:"highp";const u=c(l);u!==l&&(console.warn("THREE.WebGLRenderer:",l,"not supported, using",u,"instead."),l=u);const h=e.logarithmicDepthBuffer===!0,d=e.reversedDepthBuffer===!0&&t.has("EXT_clip_control"),p=i.getParameter(i.MAX_TEXTURE_IMAGE_UNITS),_=i.getParameter(i.MAX_VERTEX_TEXTURE_IMAGE_UNITS),g=i.getParameter(i.MAX_TEXTURE_SIZE),m=i.getParameter(i.MAX_CUBE_MAP_TEXTURE_SIZE),f=i.getParameter(i.MAX_VERTEX_ATTRIBS),T=i.getParameter(i.MAX_VERTEX_UNIFORM_VECTORS),E=i.getParameter(i.MAX_VARYING_VECTORS),x=i.getParameter(i.MAX_FRAGMENT_UNIFORM_VECTORS),C=_>0,R=i.getParameter(i.MAX_SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:r,getMaxPrecision:c,textureFormatReadable:o,textureTypeReadable:a,precision:l,logarithmicDepthBuffer:h,reversedDepthBuffer:d,maxTextures:p,maxVertexTextures:_,maxTextureSize:g,maxCubemapSize:m,maxAttributes:f,maxVertexUniforms:T,maxVaryings:E,maxFragmentUniforms:x,vertexTextures:C,maxSamples:R}}function xv(i){const t=this;let e=null,n=0,s=!1,r=!1;const o=new Zn,a=new Bt,c={value:null,needsUpdate:!1};this.uniform=c,this.numPlanes=0,this.numIntersection=0,this.init=function(h,d){const p=h.length!==0||d||n!==0||s;return s=d,n=h.length,p},this.beginShadows=function(){r=!0,u(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(h,d){e=u(h,d,0)},this.setState=function(h,d,p){const _=h.clippingPlanes,g=h.clipIntersection,m=h.clipShadows,f=i.get(h);if(!s||_===null||_.length===0||r&&!m)r?u(null):l();else{const T=r?0:n,E=T*4;let x=f.clippingState||null;c.value=x,x=u(_,d,E,p);for(let C=0;C!==E;++C)x[C]=e[C];f.clippingState=x,this.numIntersection=g?this.numPlanes:0,this.numPlanes+=T}};function l(){c.value!==e&&(c.value=e,c.needsUpdate=n>0),t.numPlanes=n,t.numIntersection=0}function u(h,d,p,_){const g=h!==null?h.length:0;let m=null;if(g!==0){if(m=c.value,_!==!0||m===null){const f=p+g*4,T=d.matrixWorldInverse;a.getNormalMatrix(T),(m===null||m.length<f)&&(m=new Float32Array(f));for(let E=0,x=p;E!==g;++E,x+=4)o.copy(h[E]).applyMatrix4(T,a),o.normal.toArray(m,x),m[x+3]=o.constant}c.value=m,c.needsUpdate=!0}return t.numPlanes=g,t.numIntersection=0,m}}function yv(i){let t=new WeakMap;function e(o,a){return a===Fo?o.mapping=ds:a===Oo&&(o.mapping=fs),o}function n(o){if(o&&o.isTexture){const a=o.mapping;if(a===Fo||a===Oo)if(t.has(o)){const c=t.get(o).texture;return e(c,o.mapping)}else{const c=o.image;if(c&&c.height>0){const l=new hg(c.height);return l.fromEquirectangularTexture(i,o),t.set(o,l),o.addEventListener("dispose",s),e(l.texture,o.mapping)}else return null}}return o}function s(o){const a=o.target;a.removeEventListener("dispose",s);const c=t.get(a);c!==void 0&&(t.delete(a),c.dispose())}function r(){t=new WeakMap}return{get:n,dispose:r}}const ss=4,hh=[.125,.215,.35,.446,.526,.582],Mi=20,no=new ju,uh=new Vt;let io=null,so=0,ro=0,ao=!1;const mi=(1+Math.sqrt(5))/2,ji=1/mi,dh=[new P(-mi,ji,0),new P(mi,ji,0),new P(-ji,0,mi),new P(ji,0,mi),new P(0,mi,-ji),new P(0,mi,ji),new P(-1,1,-1),new P(1,1,-1),new P(-1,1,1),new P(1,1,1)],Sv=new P;class fh{constructor(t){this._renderer=t,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._lodPlanes=[],this._sizeLods=[],this._sigmas=[],this._blurMaterial=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._compileMaterial(this._blurMaterial)}fromScene(t,e=0,n=.1,s=100,r={}){const{size:o=256,position:a=Sv}=r;io=this._renderer.getRenderTarget(),so=this._renderer.getActiveCubeFace(),ro=this._renderer.getActiveMipmapLevel(),ao=this._renderer.xr.enabled,this._renderer.xr.enabled=!1,this._setSize(o);const c=this._allocateTargets();return c.depthBuffer=!0,this._sceneToCubeUV(t,n,s,c,a),e>0&&this._blur(c,0,0,e),this._applyPMREM(c),this._cleanup(c),c}fromEquirectangular(t,e=null){return this._fromTexture(t,e)}fromCubemap(t,e=null){return this._fromTexture(t,e)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=gh(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=mh(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose()}_setSize(t){this._lodMax=Math.floor(Math.log2(t)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let t=0;t<this._lodPlanes.length;t++)this._lodPlanes[t].dispose()}_cleanup(t){this._renderer.setRenderTarget(io,so,ro),this._renderer.xr.enabled=ao,t.scissorTest=!1,Pr(t,0,0,t.width,t.height)}_fromTexture(t,e){t.mapping===ds||t.mapping===fs?this._setSize(t.image.length===0?16:t.image[0].width||t.image[0].image.width):this._setSize(t.image.width/4),io=this._renderer.getRenderTarget(),so=this._renderer.getActiveCubeFace(),ro=this._renderer.getActiveMipmapLevel(),ao=this._renderer.xr.enabled,this._renderer.xr.enabled=!1;const n=e||this._allocateTargets();return this._textureToCubeUV(t,n),this._applyPMREM(n),this._cleanup(n),n}_allocateTargets(){const t=3*Math.max(this._cubeSize,112),e=4*this._cubeSize,n={magFilter:ln,minFilter:ln,generateMipmaps:!1,type:Ks,format:pn,colorSpace:ps,depthBuffer:!1},s=ph(t,e,n);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==t||this._pingPongRenderTarget.height!==e){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=ph(t,e,n);const{_lodMax:r}=this;({sizeLods:this._sizeLods,lodPlanes:this._lodPlanes,sigmas:this._sigmas}=bv(r)),this._blurMaterial=wv(r,t,e)}return s}_compileMaterial(t){const e=new be(this._lodPlanes[0],t);this._renderer.compile(e,no)}_sceneToCubeUV(t,e,n,s,r){const c=new Qe(90,1,e,n),l=[1,-1,1,1,1,1],u=[1,1,1,-1,-1,-1],h=this._renderer,d=h.autoClear,p=h.toneMapping;h.getClearColor(uh),h.toneMapping=ni,h.autoClear=!1,h.state.buffers.depth.getReversed()&&(h.setRenderTarget(s),h.clearDepth(),h.setRenderTarget(null));const g=new _i({name:"PMREM.Background",side:qe,depthWrite:!1,depthTest:!1}),m=new be(new Zs,g);let f=!1;const T=t.background;T?T.isColor&&(g.color.copy(T),t.background=null,f=!0):(g.color.copy(uh),f=!0);for(let E=0;E<6;E++){const x=E%3;x===0?(c.up.set(0,l[E],0),c.position.set(r.x,r.y,r.z),c.lookAt(r.x+u[E],r.y,r.z)):x===1?(c.up.set(0,0,l[E]),c.position.set(r.x,r.y,r.z),c.lookAt(r.x,r.y+u[E],r.z)):(c.up.set(0,l[E],0),c.position.set(r.x,r.y,r.z),c.lookAt(r.x,r.y,r.z+u[E]));const C=this._cubeSize;Pr(s,x*C,E>2?C:0,C,C),h.setRenderTarget(s),f&&h.render(m,c),h.render(t,c)}m.geometry.dispose(),m.material.dispose(),h.toneMapping=p,h.autoClear=d,t.background=T}_textureToCubeUV(t,e){const n=this._renderer,s=t.mapping===ds||t.mapping===fs;s?(this._cubemapMaterial===null&&(this._cubemapMaterial=gh()),this._cubemapMaterial.uniforms.flipEnvMap.value=t.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=mh());const r=s?this._cubemapMaterial:this._equirectMaterial,o=new be(this._lodPlanes[0],r),a=r.uniforms;a.envMap.value=t;const c=this._cubeSize;Pr(e,0,0,3*c,2*c),n.setRenderTarget(e),n.render(o,no)}_applyPMREM(t){const e=this._renderer,n=e.autoClear;e.autoClear=!1;const s=this._lodPlanes.length;for(let r=1;r<s;r++){const o=Math.sqrt(this._sigmas[r]*this._sigmas[r]-this._sigmas[r-1]*this._sigmas[r-1]),a=dh[(s-r-1)%dh.length];this._blur(t,r-1,r,o,a)}e.autoClear=n}_blur(t,e,n,s,r){const o=this._pingPongRenderTarget;this._halfBlur(t,o,e,n,s,"latitudinal",r),this._halfBlur(o,t,n,n,s,"longitudinal",r)}_halfBlur(t,e,n,s,r,o,a){const c=this._renderer,l=this._blurMaterial;o!=="latitudinal"&&o!=="longitudinal"&&console.error("blur direction must be either latitudinal or longitudinal!");const u=3,h=new be(this._lodPlanes[s],l),d=l.uniforms,p=this._sizeLods[n]-1,_=isFinite(r)?Math.PI/(2*p):2*Math.PI/(2*Mi-1),g=r/_,m=isFinite(r)?1+Math.floor(u*g):Mi;m>Mi&&console.warn(`sigmaRadians, ${r}, is too large and will clip, as it requested ${m} samples when the maximum is set to ${Mi}`);const f=[];let T=0;for(let L=0;L<Mi;++L){const I=L/g,y=Math.exp(-I*I/2);f.push(y),L===0?T+=y:L<m&&(T+=2*y)}for(let L=0;L<f.length;L++)f[L]=f[L]/T;d.envMap.value=t.texture,d.samples.value=m,d.weights.value=f,d.latitudinal.value=o==="latitudinal",a&&(d.poleAxis.value=a);const{_lodMax:E}=this;d.dTheta.value=_,d.mipInt.value=E-n;const x=this._sizeLods[s],C=3*x*(s>E-ss?s-E+ss:0),R=4*(this._cubeSize-x);Pr(e,C,R,3*x,2*x),c.setRenderTarget(e),c.render(h,no)}}function bv(i){const t=[],e=[],n=[];let s=i;const r=i-ss+1+hh.length;for(let o=0;o<r;o++){const a=Math.pow(2,s);e.push(a);let c=1/a;o>i-ss?c=hh[o-i+ss-1]:o===0&&(c=0),n.push(c);const l=1/(a-2),u=-l,h=1+l,d=[u,u,h,u,h,h,u,u,h,h,u,h],p=6,_=6,g=3,m=2,f=1,T=new Float32Array(g*_*p),E=new Float32Array(m*_*p),x=new Float32Array(f*_*p);for(let R=0;R<p;R++){const L=R%3*2/3-1,I=R>2?0:-1,y=[L,I,0,L+2/3,I,0,L+2/3,I+1,0,L,I,0,L+2/3,I+1,0,L,I+1,0];T.set(y,g*_*R),E.set(d,m*_*R);const w=[R,R,R,R,R,R];x.set(w,f*_*R)}const C=new ne;C.setAttribute("position",new Ie(T,g)),C.setAttribute("uv",new Ie(E,m)),C.setAttribute("faceIndex",new Ie(x,f)),t.push(C),s>ss&&s--}return{lodPlanes:t,sizeLods:e,sigmas:n}}function ph(i,t,e){const n=new Ti(i,t,e);return n.texture.mapping=da,n.texture.name="PMREM.cubeUv",n.scissorTest=!0,n}function Pr(i,t,e,n,s){i.viewport.set(t,e,n,s),i.scissor.set(t,e,n,s)}function wv(i,t,e){const n=new Float32Array(Mi),s=new P(0,1,0);return new Hn({name:"SphericalGaussianBlur",defines:{n:Mi,CUBEUV_TEXEL_WIDTH:1/t,CUBEUV_TEXEL_HEIGHT:1/e,CUBEUV_MAX_MIP:`${i}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:n},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:s}},vertexShader:zl(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;
			uniform int samples;
			uniform float weights[ n ];
			uniform bool latitudinal;
			uniform float dTheta;
			uniform float mipInt;
			uniform vec3 poleAxis;

			#define ENVMAP_TYPE_CUBE_UV
			#include <cube_uv_reflection_fragment>

			vec3 getSample( float theta, vec3 axis ) {

				float cosTheta = cos( theta );
				// Rodrigues' axis-angle rotation
				vec3 sampleDirection = vOutputDirection * cosTheta
					+ cross( axis, vOutputDirection ) * sin( theta )
					+ axis * dot( axis, vOutputDirection ) * ( 1.0 - cosTheta );

				return bilinearCubeUV( envMap, sampleDirection, mipInt );

			}

			void main() {

				vec3 axis = latitudinal ? poleAxis : cross( poleAxis, vOutputDirection );

				if ( all( equal( axis, vec3( 0.0 ) ) ) ) {

					axis = vec3( vOutputDirection.z, 0.0, - vOutputDirection.x );

				}

				axis = normalize( axis );

				gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 );
				gl_FragColor.rgb += weights[ 0 ] * getSample( 0.0, axis );

				for ( int i = 1; i < n; i++ ) {

					if ( i >= samples ) {

						break;

					}

					float theta = dTheta * float( i );
					gl_FragColor.rgb += weights[ i ] * getSample( -1.0 * theta, axis );
					gl_FragColor.rgb += weights[ i ] * getSample( theta, axis );

				}

			}
		`,blending:ei,depthTest:!1,depthWrite:!1})}function mh(){return new Hn({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:zl(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;

			#include <common>

			void main() {

				vec3 outputDirection = normalize( vOutputDirection );
				vec2 uv = equirectUv( outputDirection );

				gl_FragColor = vec4( texture2D ( envMap, uv ).rgb, 1.0 );

			}
		`,blending:ei,depthTest:!1,depthWrite:!1})}function gh(){return new Hn({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:zl(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:ei,depthTest:!1,depthWrite:!1})}function zl(){return`

		precision mediump float;
		precision mediump int;

		attribute float faceIndex;

		varying vec3 vOutputDirection;

		// RH coordinate system; PMREM face-indexing convention
		vec3 getDirection( vec2 uv, float face ) {

			uv = 2.0 * uv - 1.0;

			vec3 direction = vec3( uv, 1.0 );

			if ( face == 0.0 ) {

				direction = direction.zyx; // ( 1, v, u ) pos x

			} else if ( face == 1.0 ) {

				direction = direction.xzy;
				direction.xz *= -1.0; // ( -u, 1, -v ) pos y

			} else if ( face == 2.0 ) {

				direction.x *= -1.0; // ( -u, v, 1 ) pos z

			} else if ( face == 3.0 ) {

				direction = direction.zyx;
				direction.xz *= -1.0; // ( -1, v, -u ) neg x

			} else if ( face == 4.0 ) {

				direction = direction.xzy;
				direction.xy *= -1.0; // ( -u, -1, v ) neg y

			} else if ( face == 5.0 ) {

				direction.z *= -1.0; // ( u, v, -1 ) neg z

			}

			return direction;

		}

		void main() {

			vOutputDirection = getDirection( uv, faceIndex );
			gl_Position = vec4( position, 1.0 );

		}
	`}function Ev(i){let t=new WeakMap,e=null;function n(a){if(a&&a.isTexture){const c=a.mapping,l=c===Fo||c===Oo,u=c===ds||c===fs;if(l||u){let h=t.get(a);const d=h!==void 0?h.texture.pmremVersion:0;if(a.isRenderTargetTexture&&a.pmremVersion!==d)return e===null&&(e=new fh(i)),h=l?e.fromEquirectangular(a,h):e.fromCubemap(a,h),h.texture.pmremVersion=a.pmremVersion,t.set(a,h),h.texture;if(h!==void 0)return h.texture;{const p=a.image;return l&&p&&p.height>0||u&&p&&s(p)?(e===null&&(e=new fh(i)),h=l?e.fromEquirectangular(a):e.fromCubemap(a),h.texture.pmremVersion=a.pmremVersion,t.set(a,h),a.addEventListener("dispose",r),h.texture):null}}}return a}function s(a){let c=0;const l=6;for(let u=0;u<l;u++)a[u]!==void 0&&c++;return c===l}function r(a){const c=a.target;c.removeEventListener("dispose",r);const l=t.get(c);l!==void 0&&(t.delete(c),l.dispose())}function o(){t=new WeakMap,e!==null&&(e.dispose(),e=null)}return{get:n,dispose:o}}function Tv(i){const t={};function e(n){if(t[n]!==void 0)return t[n];let s;switch(n){case"WEBGL_depth_texture":s=i.getExtension("WEBGL_depth_texture")||i.getExtension("MOZ_WEBGL_depth_texture")||i.getExtension("WEBKIT_WEBGL_depth_texture");break;case"EXT_texture_filter_anisotropic":s=i.getExtension("EXT_texture_filter_anisotropic")||i.getExtension("MOZ_EXT_texture_filter_anisotropic")||i.getExtension("WEBKIT_EXT_texture_filter_anisotropic");break;case"WEBGL_compressed_texture_s3tc":s=i.getExtension("WEBGL_compressed_texture_s3tc")||i.getExtension("MOZ_WEBGL_compressed_texture_s3tc")||i.getExtension("WEBKIT_WEBGL_compressed_texture_s3tc");break;case"WEBGL_compressed_texture_pvrtc":s=i.getExtension("WEBGL_compressed_texture_pvrtc")||i.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");break;default:s=i.getExtension(n)}return t[n]=s,s}return{has:function(n){return e(n)!==null},init:function(){e("EXT_color_buffer_float"),e("WEBGL_clip_cull_distance"),e("OES_texture_float_linear"),e("EXT_color_buffer_half_float"),e("WEBGL_multisampled_render_to_texture"),e("WEBGL_render_shared_exponent")},get:function(n){const s=e(n);return s===null&&os("THREE.WebGLRenderer: "+n+" extension not supported."),s}}}function Av(i,t,e,n){const s={},r=new WeakMap;function o(h){const d=h.target;d.index!==null&&t.remove(d.index);for(const _ in d.attributes)t.remove(d.attributes[_]);d.removeEventListener("dispose",o),delete s[d.id];const p=r.get(d);p&&(t.remove(p),r.delete(d)),n.releaseStatesOfGeometry(d),d.isInstancedBufferGeometry===!0&&delete d._maxInstanceCount,e.memory.geometries--}function a(h,d){return s[d.id]===!0||(d.addEventListener("dispose",o),s[d.id]=!0,e.memory.geometries++),d}function c(h){const d=h.attributes;for(const p in d)t.update(d[p],i.ARRAY_BUFFER)}function l(h){const d=[],p=h.index,_=h.attributes.position;let g=0;if(p!==null){const T=p.array;g=p.version;for(let E=0,x=T.length;E<x;E+=3){const C=T[E+0],R=T[E+1],L=T[E+2];d.push(C,R,R,L,L,C)}}else if(_!==void 0){const T=_.array;g=_.version;for(let E=0,x=T.length/3-1;E<x;E+=3){const C=E+0,R=E+1,L=E+2;d.push(C,R,R,L,L,C)}}else return;const m=new(Nu(d)?ku:zu)(d,1);m.version=g;const f=r.get(h);f&&t.remove(f),r.set(h,m)}function u(h){const d=r.get(h);if(d){const p=h.index;p!==null&&d.version<p.version&&l(h)}else l(h);return r.get(h)}return{get:a,update:c,getWireframeAttribute:u}}function Rv(i,t,e){let n;function s(d){n=d}let r,o;function a(d){r=d.type,o=d.bytesPerElement}function c(d,p){i.drawElements(n,p,r,d*o),e.update(p,n,1)}function l(d,p,_){_!==0&&(i.drawElementsInstanced(n,p,r,d*o,_),e.update(p,n,_))}function u(d,p,_){if(_===0)return;t.get("WEBGL_multi_draw").multiDrawElementsWEBGL(n,p,0,r,d,0,_);let m=0;for(let f=0;f<_;f++)m+=p[f];e.update(m,n,1)}function h(d,p,_,g){if(_===0)return;const m=t.get("WEBGL_multi_draw");if(m===null)for(let f=0;f<d.length;f++)l(d[f]/o,p[f],g[f]);else{m.multiDrawElementsInstancedWEBGL(n,p,0,r,d,0,g,0,_);let f=0;for(let T=0;T<_;T++)f+=p[T]*g[T];e.update(f,n,1)}}this.setMode=s,this.setIndex=a,this.render=c,this.renderInstances=l,this.renderMultiDraw=u,this.renderMultiDrawInstances=h}function Cv(i){const t={geometries:0,textures:0},e={frame:0,calls:0,triangles:0,points:0,lines:0};function n(r,o,a){switch(e.calls++,o){case i.TRIANGLES:e.triangles+=a*(r/3);break;case i.LINES:e.lines+=a*(r/2);break;case i.LINE_STRIP:e.lines+=a*(r-1);break;case i.LINE_LOOP:e.lines+=a*r;break;case i.POINTS:e.points+=a*r;break;default:console.error("THREE.WebGLInfo: Unknown draw mode:",o);break}}function s(){e.calls=0,e.triangles=0,e.points=0,e.lines=0}return{memory:t,render:e,programs:null,autoReset:!0,reset:s,update:n}}function Pv(i,t,e){const n=new WeakMap,s=new Xt;function r(o,a,c){const l=o.morphTargetInfluences,u=a.morphAttributes.position||a.morphAttributes.normal||a.morphAttributes.color,h=u!==void 0?u.length:0;let d=n.get(a);if(d===void 0||d.count!==h){let y=function(){L.dispose(),n.delete(a),a.removeEventListener("dispose",y)};d!==void 0&&d.texture.dispose();const p=a.morphAttributes.position!==void 0,_=a.morphAttributes.normal!==void 0,g=a.morphAttributes.color!==void 0,m=a.morphAttributes.position||[],f=a.morphAttributes.normal||[],T=a.morphAttributes.color||[];let E=0;p===!0&&(E=1),_===!0&&(E=2),g===!0&&(E=3);let x=a.attributes.position.count*E,C=1;x>t.maxTextureSize&&(C=Math.ceil(x/t.maxTextureSize),x=t.maxTextureSize);const R=new Float32Array(x*C*4*h),L=new Fu(R,x,C,h);L.type=bn,L.needsUpdate=!0;const I=E*4;for(let w=0;w<h;w++){const S=m[w],D=f[w],F=T[w],z=x*C*4*w;for(let X=0;X<S.count;X++){const W=X*I;p===!0&&(s.fromBufferAttribute(S,X),R[z+W+0]=s.x,R[z+W+1]=s.y,R[z+W+2]=s.z,R[z+W+3]=0),_===!0&&(s.fromBufferAttribute(D,X),R[z+W+4]=s.x,R[z+W+5]=s.y,R[z+W+6]=s.z,R[z+W+7]=0),g===!0&&(s.fromBufferAttribute(F,X),R[z+W+8]=s.x,R[z+W+9]=s.y,R[z+W+10]=s.z,R[z+W+11]=F.itemSize===4?s.w:1)}}d={count:h,texture:L,size:new wt(x,C)},n.set(a,d),a.addEventListener("dispose",y)}if(o.isInstancedMesh===!0&&o.morphTexture!==null)c.getUniforms().setValue(i,"morphTexture",o.morphTexture,e);else{let p=0;for(let g=0;g<l.length;g++)p+=l[g];const _=a.morphTargetsRelative?1:1-p;c.getUniforms().setValue(i,"morphTargetBaseInfluence",_),c.getUniforms().setValue(i,"morphTargetInfluences",l)}c.getUniforms().setValue(i,"morphTargetsTexture",d.texture,e),c.getUniforms().setValue(i,"morphTargetsTextureSize",d.size)}return{update:r}}function Lv(i,t,e,n){let s=new WeakMap;function r(c){const l=n.render.frame,u=c.geometry,h=t.get(c,u);if(s.get(h)!==l&&(t.update(h),s.set(h,l)),c.isInstancedMesh&&(c.hasEventListener("dispose",a)===!1&&c.addEventListener("dispose",a),s.get(c)!==l&&(e.update(c.instanceMatrix,i.ARRAY_BUFFER),c.instanceColor!==null&&e.update(c.instanceColor,i.ARRAY_BUFFER),s.set(c,l))),c.isSkinnedMesh){const d=c.skeleton;s.get(d)!==l&&(d.update(),s.set(d,l))}return h}function o(){s=new WeakMap}function a(c){const l=c.target;l.removeEventListener("dispose",a),e.remove(l.instanceMatrix),l.instanceColor!==null&&e.remove(l.instanceColor)}return{update:r,dispose:o}}const Zu=new Ne,_h=new Yu(1,1),Ju=new Fu,Qu=new qm,td=new Vu,vh=[],Mh=[],xh=new Float32Array(16),yh=new Float32Array(9),Sh=new Float32Array(4);function gs(i,t,e){const n=i[0];if(n<=0||n>0)return i;const s=t*e;let r=vh[s];if(r===void 0&&(r=new Float32Array(s),vh[s]=r),t!==0){n.toArray(r,0);for(let o=1,a=0;o!==t;++o)a+=e,i[o].toArray(r,a)}return r}function we(i,t){if(i.length!==t.length)return!1;for(let e=0,n=i.length;e<n;e++)if(i[e]!==t[e])return!1;return!0}function Ee(i,t){for(let e=0,n=t.length;e<n;e++)i[e]=t[e]}function pa(i,t){let e=Mh[t];e===void 0&&(e=new Int32Array(t),Mh[t]=e);for(let n=0;n!==t;++n)e[n]=i.allocateTextureUnit();return e}function Uv(i,t){const e=this.cache;e[0]!==t&&(i.uniform1f(this.addr,t),e[0]=t)}function Dv(i,t){const e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y)&&(i.uniform2f(this.addr,t.x,t.y),e[0]=t.x,e[1]=t.y);else{if(we(e,t))return;i.uniform2fv(this.addr,t),Ee(e,t)}}function Iv(i,t){const e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z)&&(i.uniform3f(this.addr,t.x,t.y,t.z),e[0]=t.x,e[1]=t.y,e[2]=t.z);else if(t.r!==void 0)(e[0]!==t.r||e[1]!==t.g||e[2]!==t.b)&&(i.uniform3f(this.addr,t.r,t.g,t.b),e[0]=t.r,e[1]=t.g,e[2]=t.b);else{if(we(e,t))return;i.uniform3fv(this.addr,t),Ee(e,t)}}function Nv(i,t){const e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z||e[3]!==t.w)&&(i.uniform4f(this.addr,t.x,t.y,t.z,t.w),e[0]=t.x,e[1]=t.y,e[2]=t.z,e[3]=t.w);else{if(we(e,t))return;i.uniform4fv(this.addr,t),Ee(e,t)}}function Fv(i,t){const e=this.cache,n=t.elements;if(n===void 0){if(we(e,t))return;i.uniformMatrix2fv(this.addr,!1,t),Ee(e,t)}else{if(we(e,n))return;Sh.set(n),i.uniformMatrix2fv(this.addr,!1,Sh),Ee(e,n)}}function Ov(i,t){const e=this.cache,n=t.elements;if(n===void 0){if(we(e,t))return;i.uniformMatrix3fv(this.addr,!1,t),Ee(e,t)}else{if(we(e,n))return;yh.set(n),i.uniformMatrix3fv(this.addr,!1,yh),Ee(e,n)}}function Bv(i,t){const e=this.cache,n=t.elements;if(n===void 0){if(we(e,t))return;i.uniformMatrix4fv(this.addr,!1,t),Ee(e,t)}else{if(we(e,n))return;xh.set(n),i.uniformMatrix4fv(this.addr,!1,xh),Ee(e,n)}}function zv(i,t){const e=this.cache;e[0]!==t&&(i.uniform1i(this.addr,t),e[0]=t)}function kv(i,t){const e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y)&&(i.uniform2i(this.addr,t.x,t.y),e[0]=t.x,e[1]=t.y);else{if(we(e,t))return;i.uniform2iv(this.addr,t),Ee(e,t)}}function Hv(i,t){const e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z)&&(i.uniform3i(this.addr,t.x,t.y,t.z),e[0]=t.x,e[1]=t.y,e[2]=t.z);else{if(we(e,t))return;i.uniform3iv(this.addr,t),Ee(e,t)}}function Gv(i,t){const e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z||e[3]!==t.w)&&(i.uniform4i(this.addr,t.x,t.y,t.z,t.w),e[0]=t.x,e[1]=t.y,e[2]=t.z,e[3]=t.w);else{if(we(e,t))return;i.uniform4iv(this.addr,t),Ee(e,t)}}function Vv(i,t){const e=this.cache;e[0]!==t&&(i.uniform1ui(this.addr,t),e[0]=t)}function Wv(i,t){const e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y)&&(i.uniform2ui(this.addr,t.x,t.y),e[0]=t.x,e[1]=t.y);else{if(we(e,t))return;i.uniform2uiv(this.addr,t),Ee(e,t)}}function Xv(i,t){const e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z)&&(i.uniform3ui(this.addr,t.x,t.y,t.z),e[0]=t.x,e[1]=t.y,e[2]=t.z);else{if(we(e,t))return;i.uniform3uiv(this.addr,t),Ee(e,t)}}function $v(i,t){const e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z||e[3]!==t.w)&&(i.uniform4ui(this.addr,t.x,t.y,t.z,t.w),e[0]=t.x,e[1]=t.y,e[2]=t.z,e[3]=t.w);else{if(we(e,t))return;i.uniform4uiv(this.addr,t),Ee(e,t)}}function Yv(i,t,e){const n=this.cache,s=e.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s);let r;this.type===i.SAMPLER_2D_SHADOW?(_h.compareFunction=Du,r=_h):r=Zu,e.setTexture2D(t||r,s)}function qv(i,t,e){const n=this.cache,s=e.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s),e.setTexture3D(t||Qu,s)}function jv(i,t,e){const n=this.cache,s=e.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s),e.setTextureCube(t||td,s)}function Kv(i,t,e){const n=this.cache,s=e.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s),e.setTexture2DArray(t||Ju,s)}function Zv(i){switch(i){case 5126:return Uv;case 35664:return Dv;case 35665:return Iv;case 35666:return Nv;case 35674:return Fv;case 35675:return Ov;case 35676:return Bv;case 5124:case 35670:return zv;case 35667:case 35671:return kv;case 35668:case 35672:return Hv;case 35669:case 35673:return Gv;case 5125:return Vv;case 36294:return Wv;case 36295:return Xv;case 36296:return $v;case 35678:case 36198:case 36298:case 36306:case 35682:return Yv;case 35679:case 36299:case 36307:return qv;case 35680:case 36300:case 36308:case 36293:return jv;case 36289:case 36303:case 36311:case 36292:return Kv}}function Jv(i,t){i.uniform1fv(this.addr,t)}function Qv(i,t){const e=gs(t,this.size,2);i.uniform2fv(this.addr,e)}function tM(i,t){const e=gs(t,this.size,3);i.uniform3fv(this.addr,e)}function eM(i,t){const e=gs(t,this.size,4);i.uniform4fv(this.addr,e)}function nM(i,t){const e=gs(t,this.size,4);i.uniformMatrix2fv(this.addr,!1,e)}function iM(i,t){const e=gs(t,this.size,9);i.uniformMatrix3fv(this.addr,!1,e)}function sM(i,t){const e=gs(t,this.size,16);i.uniformMatrix4fv(this.addr,!1,e)}function rM(i,t){i.uniform1iv(this.addr,t)}function aM(i,t){i.uniform2iv(this.addr,t)}function oM(i,t){i.uniform3iv(this.addr,t)}function lM(i,t){i.uniform4iv(this.addr,t)}function cM(i,t){i.uniform1uiv(this.addr,t)}function hM(i,t){i.uniform2uiv(this.addr,t)}function uM(i,t){i.uniform3uiv(this.addr,t)}function dM(i,t){i.uniform4uiv(this.addr,t)}function fM(i,t,e){const n=this.cache,s=t.length,r=pa(e,s);we(n,r)||(i.uniform1iv(this.addr,r),Ee(n,r));for(let o=0;o!==s;++o)e.setTexture2D(t[o]||Zu,r[o])}function pM(i,t,e){const n=this.cache,s=t.length,r=pa(e,s);we(n,r)||(i.uniform1iv(this.addr,r),Ee(n,r));for(let o=0;o!==s;++o)e.setTexture3D(t[o]||Qu,r[o])}function mM(i,t,e){const n=this.cache,s=t.length,r=pa(e,s);we(n,r)||(i.uniform1iv(this.addr,r),Ee(n,r));for(let o=0;o!==s;++o)e.setTextureCube(t[o]||td,r[o])}function gM(i,t,e){const n=this.cache,s=t.length,r=pa(e,s);we(n,r)||(i.uniform1iv(this.addr,r),Ee(n,r));for(let o=0;o!==s;++o)e.setTexture2DArray(t[o]||Ju,r[o])}function _M(i){switch(i){case 5126:return Jv;case 35664:return Qv;case 35665:return tM;case 35666:return eM;case 35674:return nM;case 35675:return iM;case 35676:return sM;case 5124:case 35670:return rM;case 35667:case 35671:return aM;case 35668:case 35672:return oM;case 35669:case 35673:return lM;case 5125:return cM;case 36294:return hM;case 36295:return uM;case 36296:return dM;case 35678:case 36198:case 36298:case 36306:case 35682:return fM;case 35679:case 36299:case 36307:return pM;case 35680:case 36300:case 36308:case 36293:return mM;case 36289:case 36303:case 36311:case 36292:return gM}}class vM{constructor(t,e,n){this.id=t,this.addr=n,this.cache=[],this.type=e.type,this.setValue=Zv(e.type)}}class MM{constructor(t,e,n){this.id=t,this.addr=n,this.cache=[],this.type=e.type,this.size=e.size,this.setValue=_M(e.type)}}class xM{constructor(t){this.id=t,this.seq=[],this.map={}}setValue(t,e,n){const s=this.seq;for(let r=0,o=s.length;r!==o;++r){const a=s[r];a.setValue(t,e[a.id],n)}}}const oo=/(\w+)(\])?(\[|\.)?/g;function bh(i,t){i.seq.push(t),i.map[t.id]=t}function yM(i,t,e){const n=i.name,s=n.length;for(oo.lastIndex=0;;){const r=oo.exec(n),o=oo.lastIndex;let a=r[1];const c=r[2]==="]",l=r[3];if(c&&(a=a|0),l===void 0||l==="["&&o+2===s){bh(e,l===void 0?new vM(a,i,t):new MM(a,i,t));break}else{let h=e.map[a];h===void 0&&(h=new xM(a),bh(e,h)),e=h}}}class $r{constructor(t,e){this.seq=[],this.map={};const n=t.getProgramParameter(e,t.ACTIVE_UNIFORMS);for(let s=0;s<n;++s){const r=t.getActiveUniform(e,s),o=t.getUniformLocation(e,r.name);yM(r,o,this)}}setValue(t,e,n,s){const r=this.map[e];r!==void 0&&r.setValue(t,n,s)}setOptional(t,e,n){const s=e[n];s!==void 0&&this.setValue(t,n,s)}static upload(t,e,n,s){for(let r=0,o=e.length;r!==o;++r){const a=e[r],c=n[a.id];c.needsUpdate!==!1&&a.setValue(t,c.value,s)}}static seqWithValue(t,e){const n=[];for(let s=0,r=t.length;s!==r;++s){const o=t[s];o.id in e&&n.push(o)}return n}}function wh(i,t,e){const n=i.createShader(t);return i.shaderSource(n,e),i.compileShader(n),n}const SM=37297;let bM=0;function wM(i,t){const e=i.split(`
`),n=[],s=Math.max(t-6,0),r=Math.min(t+6,e.length);for(let o=s;o<r;o++){const a=o+1;n.push(`${a===t?">":" "} ${a}: ${e[o]}`)}return n.join(`
`)}const Eh=new Bt;function EM(i){qt._getMatrix(Eh,qt.workingColorSpace,i);const t=`mat3( ${Eh.elements.map(e=>e.toFixed(4))} )`;switch(qt.getTransfer(i)){case ia:return[t,"LinearTransferOETF"];case ee:return[t,"sRGBTransferOETF"];default:return console.warn("THREE.WebGLProgram: Unsupported color space: ",i),[t,"LinearTransferOETF"]}}function Th(i,t,e){const n=i.getShaderParameter(t,i.COMPILE_STATUS),r=(i.getShaderInfoLog(t)||"").trim();if(n&&r==="")return"";const o=/ERROR: 0:(\d+)/.exec(r);if(o){const a=parseInt(o[1]);return e.toUpperCase()+`

`+r+`

`+wM(i.getShaderSource(t),a)}else return r}function TM(i,t){const e=EM(t);return[`vec4 ${i}( vec4 value ) {`,`	return ${e[1]}( vec4( value.rgb * ${e[0]}, value.a ) );`,"}"].join(`
`)}function AM(i,t){let e;switch(t){case lm:e="Linear";break;case cm:e="Reinhard";break;case hm:e="Cineon";break;case bu:e="ACESFilmic";break;case dm:e="AgX";break;case fm:e="Neutral";break;case um:e="Custom";break;default:console.warn("THREE.WebGLProgram: Unsupported toneMapping:",t),e="Linear"}return"vec3 "+i+"( vec3 color ) { return "+e+"ToneMapping( color ); }"}const Lr=new P;function RM(){qt.getLuminanceCoefficients(Lr);const i=Lr.x.toFixed(4),t=Lr.y.toFixed(4),e=Lr.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${i}, ${t}, ${e} );`,"	return dot( weights, rgb );","}"].join(`
`)}function CM(i){return[i.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",i.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(Bs).join(`
`)}function PM(i){const t=[];for(const e in i){const n=i[e];n!==!1&&t.push("#define "+e+" "+n)}return t.join(`
`)}function LM(i,t){const e={},n=i.getProgramParameter(t,i.ACTIVE_ATTRIBUTES);for(let s=0;s<n;s++){const r=i.getActiveAttrib(t,s),o=r.name;let a=1;r.type===i.FLOAT_MAT2&&(a=2),r.type===i.FLOAT_MAT3&&(a=3),r.type===i.FLOAT_MAT4&&(a=4),e[o]={type:r.type,location:i.getAttribLocation(t,o),locationSize:a}}return e}function Bs(i){return i!==""}function Ah(i,t){const e=t.numSpotLightShadows+t.numSpotLightMaps-t.numSpotLightShadowsWithMaps;return i.replace(/NUM_DIR_LIGHTS/g,t.numDirLights).replace(/NUM_SPOT_LIGHTS/g,t.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,t.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,e).replace(/NUM_RECT_AREA_LIGHTS/g,t.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,t.numPointLights).replace(/NUM_HEMI_LIGHTS/g,t.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,t.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,t.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,t.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,t.numPointLightShadows)}function Rh(i,t){return i.replace(/NUM_CLIPPING_PLANES/g,t.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,t.numClippingPlanes-t.numClipIntersection)}const UM=/^[ \t]*#include +<([\w\d./]+)>/gm;function ml(i){return i.replace(UM,IM)}const DM=new Map;function IM(i,t){let e=zt[t];if(e===void 0){const n=DM.get(t);if(n!==void 0)e=zt[n],console.warn('THREE.WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',t,n);else throw new Error("Can not resolve #include <"+t+">")}return ml(e)}const NM=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function Ch(i){return i.replace(NM,FM)}function FM(i,t,e,n){let s="";for(let r=parseInt(t);r<parseInt(e);r++)s+=n.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function Ph(i){let t=`precision ${i.precision} float;
	precision ${i.precision} int;
	precision ${i.precision} sampler2D;
	precision ${i.precision} samplerCube;
	precision ${i.precision} sampler3D;
	precision ${i.precision} sampler2DArray;
	precision ${i.precision} sampler2DShadow;
	precision ${i.precision} samplerCubeShadow;
	precision ${i.precision} sampler2DArrayShadow;
	precision ${i.precision} isampler2D;
	precision ${i.precision} isampler3D;
	precision ${i.precision} isamplerCube;
	precision ${i.precision} isampler2DArray;
	precision ${i.precision} usampler2D;
	precision ${i.precision} usampler3D;
	precision ${i.precision} usamplerCube;
	precision ${i.precision} usampler2DArray;
	`;return i.precision==="highp"?t+=`
#define HIGH_PRECISION`:i.precision==="mediump"?t+=`
#define MEDIUM_PRECISION`:i.precision==="lowp"&&(t+=`
#define LOW_PRECISION`),t}function OM(i){let t="SHADOWMAP_TYPE_BASIC";return i.shadowMapType===yu?t="SHADOWMAP_TYPE_PCF":i.shadowMapType===Hp?t="SHADOWMAP_TYPE_PCF_SOFT":i.shadowMapType===Fn&&(t="SHADOWMAP_TYPE_VSM"),t}function BM(i){let t="ENVMAP_TYPE_CUBE";if(i.envMap)switch(i.envMapMode){case ds:case fs:t="ENVMAP_TYPE_CUBE";break;case da:t="ENVMAP_TYPE_CUBE_UV";break}return t}function zM(i){let t="ENVMAP_MODE_REFLECTION";return i.envMap&&i.envMapMode===fs&&(t="ENVMAP_MODE_REFRACTION"),t}function kM(i){let t="ENVMAP_BLENDING_NONE";if(i.envMap)switch(i.combine){case Su:t="ENVMAP_BLENDING_MULTIPLY";break;case am:t="ENVMAP_BLENDING_MIX";break;case om:t="ENVMAP_BLENDING_ADD";break}return t}function HM(i){const t=i.envMapCubeUVHeight;if(t===null)return null;const e=Math.log2(t)-2,n=1/t;return{texelWidth:1/(3*Math.max(Math.pow(2,e),112)),texelHeight:n,maxMip:e}}function GM(i,t,e,n){const s=i.getContext(),r=e.defines;let o=e.vertexShader,a=e.fragmentShader;const c=OM(e),l=BM(e),u=zM(e),h=kM(e),d=HM(e),p=CM(e),_=PM(r),g=s.createProgram();let m,f,T=e.glslVersion?"#version "+e.glslVersion+`
`:"";e.isRawShaderMaterial?(m=["#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,_].filter(Bs).join(`
`),m.length>0&&(m+=`
`),f=["#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,_].filter(Bs).join(`
`),f.length>0&&(f+=`
`)):(m=[Ph(e),"#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,_,e.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",e.batching?"#define USE_BATCHING":"",e.batchingColor?"#define USE_BATCHING_COLOR":"",e.instancing?"#define USE_INSTANCING":"",e.instancingColor?"#define USE_INSTANCING_COLOR":"",e.instancingMorph?"#define USE_INSTANCING_MORPH":"",e.useFog&&e.fog?"#define USE_FOG":"",e.useFog&&e.fogExp2?"#define FOG_EXP2":"",e.map?"#define USE_MAP":"",e.envMap?"#define USE_ENVMAP":"",e.envMap?"#define "+u:"",e.lightMap?"#define USE_LIGHTMAP":"",e.aoMap?"#define USE_AOMAP":"",e.bumpMap?"#define USE_BUMPMAP":"",e.normalMap?"#define USE_NORMALMAP":"",e.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",e.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",e.displacementMap?"#define USE_DISPLACEMENTMAP":"",e.emissiveMap?"#define USE_EMISSIVEMAP":"",e.anisotropy?"#define USE_ANISOTROPY":"",e.anisotropyMap?"#define USE_ANISOTROPYMAP":"",e.clearcoatMap?"#define USE_CLEARCOATMAP":"",e.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",e.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",e.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",e.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",e.specularMap?"#define USE_SPECULARMAP":"",e.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",e.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",e.roughnessMap?"#define USE_ROUGHNESSMAP":"",e.metalnessMap?"#define USE_METALNESSMAP":"",e.alphaMap?"#define USE_ALPHAMAP":"",e.alphaHash?"#define USE_ALPHAHASH":"",e.transmission?"#define USE_TRANSMISSION":"",e.transmissionMap?"#define USE_TRANSMISSIONMAP":"",e.thicknessMap?"#define USE_THICKNESSMAP":"",e.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",e.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",e.mapUv?"#define MAP_UV "+e.mapUv:"",e.alphaMapUv?"#define ALPHAMAP_UV "+e.alphaMapUv:"",e.lightMapUv?"#define LIGHTMAP_UV "+e.lightMapUv:"",e.aoMapUv?"#define AOMAP_UV "+e.aoMapUv:"",e.emissiveMapUv?"#define EMISSIVEMAP_UV "+e.emissiveMapUv:"",e.bumpMapUv?"#define BUMPMAP_UV "+e.bumpMapUv:"",e.normalMapUv?"#define NORMALMAP_UV "+e.normalMapUv:"",e.displacementMapUv?"#define DISPLACEMENTMAP_UV "+e.displacementMapUv:"",e.metalnessMapUv?"#define METALNESSMAP_UV "+e.metalnessMapUv:"",e.roughnessMapUv?"#define ROUGHNESSMAP_UV "+e.roughnessMapUv:"",e.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+e.anisotropyMapUv:"",e.clearcoatMapUv?"#define CLEARCOATMAP_UV "+e.clearcoatMapUv:"",e.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+e.clearcoatNormalMapUv:"",e.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+e.clearcoatRoughnessMapUv:"",e.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+e.iridescenceMapUv:"",e.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+e.iridescenceThicknessMapUv:"",e.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+e.sheenColorMapUv:"",e.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+e.sheenRoughnessMapUv:"",e.specularMapUv?"#define SPECULARMAP_UV "+e.specularMapUv:"",e.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+e.specularColorMapUv:"",e.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+e.specularIntensityMapUv:"",e.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+e.transmissionMapUv:"",e.thicknessMapUv?"#define THICKNESSMAP_UV "+e.thicknessMapUv:"",e.vertexTangents&&e.flatShading===!1?"#define USE_TANGENT":"",e.vertexColors?"#define USE_COLOR":"",e.vertexAlphas?"#define USE_COLOR_ALPHA":"",e.vertexUv1s?"#define USE_UV1":"",e.vertexUv2s?"#define USE_UV2":"",e.vertexUv3s?"#define USE_UV3":"",e.pointsUvs?"#define USE_POINTS_UV":"",e.flatShading?"#define FLAT_SHADED":"",e.skinning?"#define USE_SKINNING":"",e.morphTargets?"#define USE_MORPHTARGETS":"",e.morphNormals&&e.flatShading===!1?"#define USE_MORPHNORMALS":"",e.morphColors?"#define USE_MORPHCOLORS":"",e.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+e.morphTextureStride:"",e.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+e.morphTargetsCount:"",e.doubleSided?"#define DOUBLE_SIDED":"",e.flipSided?"#define FLIP_SIDED":"",e.shadowMapEnabled?"#define USE_SHADOWMAP":"",e.shadowMapEnabled?"#define "+c:"",e.sizeAttenuation?"#define USE_SIZEATTENUATION":"",e.numLightProbes>0?"#define USE_LIGHT_PROBES":"",e.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",e.reversedDepthBuffer?"#define USE_REVERSEDEPTHBUF":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(Bs).join(`
`),f=[Ph(e),"#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,_,e.useFog&&e.fog?"#define USE_FOG":"",e.useFog&&e.fogExp2?"#define FOG_EXP2":"",e.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",e.map?"#define USE_MAP":"",e.matcap?"#define USE_MATCAP":"",e.envMap?"#define USE_ENVMAP":"",e.envMap?"#define "+l:"",e.envMap?"#define "+u:"",e.envMap?"#define "+h:"",d?"#define CUBEUV_TEXEL_WIDTH "+d.texelWidth:"",d?"#define CUBEUV_TEXEL_HEIGHT "+d.texelHeight:"",d?"#define CUBEUV_MAX_MIP "+d.maxMip+".0":"",e.lightMap?"#define USE_LIGHTMAP":"",e.aoMap?"#define USE_AOMAP":"",e.bumpMap?"#define USE_BUMPMAP":"",e.normalMap?"#define USE_NORMALMAP":"",e.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",e.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",e.emissiveMap?"#define USE_EMISSIVEMAP":"",e.anisotropy?"#define USE_ANISOTROPY":"",e.anisotropyMap?"#define USE_ANISOTROPYMAP":"",e.clearcoat?"#define USE_CLEARCOAT":"",e.clearcoatMap?"#define USE_CLEARCOATMAP":"",e.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",e.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",e.dispersion?"#define USE_DISPERSION":"",e.iridescence?"#define USE_IRIDESCENCE":"",e.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",e.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",e.specularMap?"#define USE_SPECULARMAP":"",e.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",e.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",e.roughnessMap?"#define USE_ROUGHNESSMAP":"",e.metalnessMap?"#define USE_METALNESSMAP":"",e.alphaMap?"#define USE_ALPHAMAP":"",e.alphaTest?"#define USE_ALPHATEST":"",e.alphaHash?"#define USE_ALPHAHASH":"",e.sheen?"#define USE_SHEEN":"",e.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",e.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",e.transmission?"#define USE_TRANSMISSION":"",e.transmissionMap?"#define USE_TRANSMISSIONMAP":"",e.thicknessMap?"#define USE_THICKNESSMAP":"",e.vertexTangents&&e.flatShading===!1?"#define USE_TANGENT":"",e.vertexColors||e.instancingColor||e.batchingColor?"#define USE_COLOR":"",e.vertexAlphas?"#define USE_COLOR_ALPHA":"",e.vertexUv1s?"#define USE_UV1":"",e.vertexUv2s?"#define USE_UV2":"",e.vertexUv3s?"#define USE_UV3":"",e.pointsUvs?"#define USE_POINTS_UV":"",e.gradientMap?"#define USE_GRADIENTMAP":"",e.flatShading?"#define FLAT_SHADED":"",e.doubleSided?"#define DOUBLE_SIDED":"",e.flipSided?"#define FLIP_SIDED":"",e.shadowMapEnabled?"#define USE_SHADOWMAP":"",e.shadowMapEnabled?"#define "+c:"",e.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",e.numLightProbes>0?"#define USE_LIGHT_PROBES":"",e.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",e.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",e.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",e.reversedDepthBuffer?"#define USE_REVERSEDEPTHBUF":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",e.toneMapping!==ni?"#define TONE_MAPPING":"",e.toneMapping!==ni?zt.tonemapping_pars_fragment:"",e.toneMapping!==ni?AM("toneMapping",e.toneMapping):"",e.dithering?"#define DITHERING":"",e.opaque?"#define OPAQUE":"",zt.colorspace_pars_fragment,TM("linearToOutputTexel",e.outputColorSpace),RM(),e.useDepthPacking?"#define DEPTH_PACKING "+e.depthPacking:"",`
`].filter(Bs).join(`
`)),o=ml(o),o=Ah(o,e),o=Rh(o,e),a=ml(a),a=Ah(a,e),a=Rh(a,e),o=Ch(o),a=Ch(a),e.isRawShaderMaterial!==!0&&(T=`#version 300 es
`,m=[p,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+m,f=["#define varying in",e.glslVersion===Ac?"":"layout(location = 0) out highp vec4 pc_fragColor;",e.glslVersion===Ac?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+f);const E=T+m+o,x=T+f+a,C=wh(s,s.VERTEX_SHADER,E),R=wh(s,s.FRAGMENT_SHADER,x);s.attachShader(g,C),s.attachShader(g,R),e.index0AttributeName!==void 0?s.bindAttribLocation(g,0,e.index0AttributeName):e.morphTargets===!0&&s.bindAttribLocation(g,0,"position"),s.linkProgram(g);function L(S){if(i.debug.checkShaderErrors){const D=s.getProgramInfoLog(g)||"",F=s.getShaderInfoLog(C)||"",z=s.getShaderInfoLog(R)||"",X=D.trim(),W=F.trim(),J=z.trim();let H=!0,it=!0;if(s.getProgramParameter(g,s.LINK_STATUS)===!1)if(H=!1,typeof i.debug.onShaderError=="function")i.debug.onShaderError(s,g,C,R);else{const ht=Th(s,C,"vertex"),vt=Th(s,R,"fragment");console.error("THREE.WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(g,s.VALIDATE_STATUS)+`

Material Name: `+S.name+`
Material Type: `+S.type+`

Program Info Log: `+X+`
`+ht+`
`+vt)}else X!==""?console.warn("THREE.WebGLProgram: Program Info Log:",X):(W===""||J==="")&&(it=!1);it&&(S.diagnostics={runnable:H,programLog:X,vertexShader:{log:W,prefix:m},fragmentShader:{log:J,prefix:f}})}s.deleteShader(C),s.deleteShader(R),I=new $r(s,g),y=LM(s,g)}let I;this.getUniforms=function(){return I===void 0&&L(this),I};let y;this.getAttributes=function(){return y===void 0&&L(this),y};let w=e.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return w===!1&&(w=s.getProgramParameter(g,SM)),w},this.destroy=function(){n.releaseStatesOfProgram(this),s.deleteProgram(g),this.program=void 0},this.type=e.shaderType,this.name=e.shaderName,this.id=bM++,this.cacheKey=t,this.usedTimes=1,this.program=g,this.vertexShader=C,this.fragmentShader=R,this}let VM=0;class WM{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(t){const e=t.vertexShader,n=t.fragmentShader,s=this._getShaderStage(e),r=this._getShaderStage(n),o=this._getShaderCacheForMaterial(t);return o.has(s)===!1&&(o.add(s),s.usedTimes++),o.has(r)===!1&&(o.add(r),r.usedTimes++),this}remove(t){const e=this.materialCache.get(t);for(const n of e)n.usedTimes--,n.usedTimes===0&&this.shaderCache.delete(n.code);return this.materialCache.delete(t),this}getVertexShaderID(t){return this._getShaderStage(t.vertexShader).id}getFragmentShaderID(t){return this._getShaderStage(t.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(t){const e=this.materialCache;let n=e.get(t);return n===void 0&&(n=new Set,e.set(t,n)),n}_getShaderStage(t){const e=this.shaderCache;let n=e.get(t);return n===void 0&&(n=new XM(t),e.set(t,n)),n}}class XM{constructor(t){this.id=VM++,this.code=t,this.usedTimes=0}}function $M(i,t,e,n,s,r,o){const a=new Ou,c=new WM,l=new Set,u=[],h=s.logarithmicDepthBuffer,d=s.vertexTextures;let p=s.precision;const _={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distanceRGBA",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function g(y){return l.add(y),y===0?"uv":`uv${y}`}function m(y,w,S,D,F){const z=D.fog,X=F.geometry,W=y.isMeshStandardMaterial?D.environment:null,J=(y.isMeshStandardMaterial?e:t).get(y.envMap||W),H=J&&J.mapping===da?J.image.height:null,it=_[y.type];y.precision!==null&&(p=s.getMaxPrecision(y.precision),p!==y.precision&&console.warn("THREE.WebGLProgram.getParameters:",y.precision,"not supported, using",p,"instead."));const ht=X.morphAttributes.position||X.morphAttributes.normal||X.morphAttributes.color,vt=ht!==void 0?ht.length:0;let Ft=0;X.morphAttributes.position!==void 0&&(Ft=1),X.morphAttributes.normal!==void 0&&(Ft=2),X.morphAttributes.color!==void 0&&(Ft=3);let se,jt,Y,lt;if(it){const Zt=Ye[it];se=Zt.vertexShader,jt=Zt.fragmentShader}else se=y.vertexShader,jt=y.fragmentShader,c.update(y),Y=c.getVertexShaderID(y),lt=c.getFragmentShaderID(y);const st=i.getRenderTarget(),Et=i.state.buffers.depth.getReversed(),Tt=F.isInstancedMesh===!0,It=F.isBatchedMesh===!0,ve=!!y.map,Wt=!!y.matcap,U=!!J,oe=!!y.aoMap,Rt=!!y.lightMap,Kt=!!y.bumpMap,bt=!!y.normalMap,fe=!!y.displacementMap,mt=!!y.emissiveMap,kt=!!y.metalnessMap,Te=!!y.roughnessMap,Me=y.anisotropy>0,A=y.clearcoat>0,v=y.dispersion>0,k=y.iridescence>0,q=y.sheen>0,Z=y.transmission>0,$=Me&&!!y.anisotropyMap,St=A&&!!y.clearcoatMap,rt=A&&!!y.clearcoatNormalMap,Mt=A&&!!y.clearcoatRoughnessMap,xt=k&&!!y.iridescenceMap,et=k&&!!y.iridescenceThicknessMap,dt=q&&!!y.sheenColorMap,Lt=q&&!!y.sheenRoughnessMap,yt=!!y.specularMap,ct=!!y.specularColorMap,Ot=!!y.specularIntensityMap,N=Z&&!!y.transmissionMap,nt=Z&&!!y.thicknessMap,at=!!y.gradientMap,pt=!!y.alphaMap,Q=y.alphaTest>0,j=!!y.alphaHash,_t=!!y.extensions;let Nt=ni;y.toneMapped&&(st===null||st.isXRRenderTarget===!0)&&(Nt=i.toneMapping);const le={shaderID:it,shaderType:y.type,shaderName:y.name,vertexShader:se,fragmentShader:jt,defines:y.defines,customVertexShaderID:Y,customFragmentShaderID:lt,isRawShaderMaterial:y.isRawShaderMaterial===!0,glslVersion:y.glslVersion,precision:p,batching:It,batchingColor:It&&F._colorsTexture!==null,instancing:Tt,instancingColor:Tt&&F.instanceColor!==null,instancingMorph:Tt&&F.morphTexture!==null,supportsVertexTextures:d,outputColorSpace:st===null?i.outputColorSpace:st.isXRRenderTarget===!0?st.texture.colorSpace:ps,alphaToCoverage:!!y.alphaToCoverage,map:ve,matcap:Wt,envMap:U,envMapMode:U&&J.mapping,envMapCubeUVHeight:H,aoMap:oe,lightMap:Rt,bumpMap:Kt,normalMap:bt,displacementMap:d&&fe,emissiveMap:mt,normalMapObjectSpace:bt&&y.normalMapType===_m,normalMapTangentSpace:bt&&y.normalMapType===Uu,metalnessMap:kt,roughnessMap:Te,anisotropy:Me,anisotropyMap:$,clearcoat:A,clearcoatMap:St,clearcoatNormalMap:rt,clearcoatRoughnessMap:Mt,dispersion:v,iridescence:k,iridescenceMap:xt,iridescenceThicknessMap:et,sheen:q,sheenColorMap:dt,sheenRoughnessMap:Lt,specularMap:yt,specularColorMap:ct,specularIntensityMap:Ot,transmission:Z,transmissionMap:N,thicknessMap:nt,gradientMap:at,opaque:y.transparent===!1&&y.blending===as&&y.alphaToCoverage===!1,alphaMap:pt,alphaTest:Q,alphaHash:j,combine:y.combine,mapUv:ve&&g(y.map.channel),aoMapUv:oe&&g(y.aoMap.channel),lightMapUv:Rt&&g(y.lightMap.channel),bumpMapUv:Kt&&g(y.bumpMap.channel),normalMapUv:bt&&g(y.normalMap.channel),displacementMapUv:fe&&g(y.displacementMap.channel),emissiveMapUv:mt&&g(y.emissiveMap.channel),metalnessMapUv:kt&&g(y.metalnessMap.channel),roughnessMapUv:Te&&g(y.roughnessMap.channel),anisotropyMapUv:$&&g(y.anisotropyMap.channel),clearcoatMapUv:St&&g(y.clearcoatMap.channel),clearcoatNormalMapUv:rt&&g(y.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:Mt&&g(y.clearcoatRoughnessMap.channel),iridescenceMapUv:xt&&g(y.iridescenceMap.channel),iridescenceThicknessMapUv:et&&g(y.iridescenceThicknessMap.channel),sheenColorMapUv:dt&&g(y.sheenColorMap.channel),sheenRoughnessMapUv:Lt&&g(y.sheenRoughnessMap.channel),specularMapUv:yt&&g(y.specularMap.channel),specularColorMapUv:ct&&g(y.specularColorMap.channel),specularIntensityMapUv:Ot&&g(y.specularIntensityMap.channel),transmissionMapUv:N&&g(y.transmissionMap.channel),thicknessMapUv:nt&&g(y.thicknessMap.channel),alphaMapUv:pt&&g(y.alphaMap.channel),vertexTangents:!!X.attributes.tangent&&(bt||Me),vertexColors:y.vertexColors,vertexAlphas:y.vertexColors===!0&&!!X.attributes.color&&X.attributes.color.itemSize===4,pointsUvs:F.isPoints===!0&&!!X.attributes.uv&&(ve||pt),fog:!!z,useFog:y.fog===!0,fogExp2:!!z&&z.isFogExp2,flatShading:y.flatShading===!0&&y.wireframe===!1,sizeAttenuation:y.sizeAttenuation===!0,logarithmicDepthBuffer:h,reversedDepthBuffer:Et,skinning:F.isSkinnedMesh===!0,morphTargets:X.morphAttributes.position!==void 0,morphNormals:X.morphAttributes.normal!==void 0,morphColors:X.morphAttributes.color!==void 0,morphTargetsCount:vt,morphTextureStride:Ft,numDirLights:w.directional.length,numPointLights:w.point.length,numSpotLights:w.spot.length,numSpotLightMaps:w.spotLightMap.length,numRectAreaLights:w.rectArea.length,numHemiLights:w.hemi.length,numDirLightShadows:w.directionalShadowMap.length,numPointLightShadows:w.pointShadowMap.length,numSpotLightShadows:w.spotShadowMap.length,numSpotLightShadowsWithMaps:w.numSpotLightShadowsWithMaps,numLightProbes:w.numLightProbes,numClippingPlanes:o.numPlanes,numClipIntersection:o.numIntersection,dithering:y.dithering,shadowMapEnabled:i.shadowMap.enabled&&S.length>0,shadowMapType:i.shadowMap.type,toneMapping:Nt,decodeVideoTexture:ve&&y.map.isVideoTexture===!0&&qt.getTransfer(y.map.colorSpace)===ee,decodeVideoTextureEmissive:mt&&y.emissiveMap.isVideoTexture===!0&&qt.getTransfer(y.emissiveMap.colorSpace)===ee,premultipliedAlpha:y.premultipliedAlpha,doubleSided:y.side===dn,flipSided:y.side===qe,useDepthPacking:y.depthPacking>=0,depthPacking:y.depthPacking||0,index0AttributeName:y.index0AttributeName,extensionClipCullDistance:_t&&y.extensions.clipCullDistance===!0&&n.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(_t&&y.extensions.multiDraw===!0||It)&&n.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:n.has("KHR_parallel_shader_compile"),customProgramCacheKey:y.customProgramCacheKey()};return le.vertexUv1s=l.has(1),le.vertexUv2s=l.has(2),le.vertexUv3s=l.has(3),l.clear(),le}function f(y){const w=[];if(y.shaderID?w.push(y.shaderID):(w.push(y.customVertexShaderID),w.push(y.customFragmentShaderID)),y.defines!==void 0)for(const S in y.defines)w.push(S),w.push(y.defines[S]);return y.isRawShaderMaterial===!1&&(T(w,y),E(w,y),w.push(i.outputColorSpace)),w.push(y.customProgramCacheKey),w.join()}function T(y,w){y.push(w.precision),y.push(w.outputColorSpace),y.push(w.envMapMode),y.push(w.envMapCubeUVHeight),y.push(w.mapUv),y.push(w.alphaMapUv),y.push(w.lightMapUv),y.push(w.aoMapUv),y.push(w.bumpMapUv),y.push(w.normalMapUv),y.push(w.displacementMapUv),y.push(w.emissiveMapUv),y.push(w.metalnessMapUv),y.push(w.roughnessMapUv),y.push(w.anisotropyMapUv),y.push(w.clearcoatMapUv),y.push(w.clearcoatNormalMapUv),y.push(w.clearcoatRoughnessMapUv),y.push(w.iridescenceMapUv),y.push(w.iridescenceThicknessMapUv),y.push(w.sheenColorMapUv),y.push(w.sheenRoughnessMapUv),y.push(w.specularMapUv),y.push(w.specularColorMapUv),y.push(w.specularIntensityMapUv),y.push(w.transmissionMapUv),y.push(w.thicknessMapUv),y.push(w.combine),y.push(w.fogExp2),y.push(w.sizeAttenuation),y.push(w.morphTargetsCount),y.push(w.morphAttributeCount),y.push(w.numDirLights),y.push(w.numPointLights),y.push(w.numSpotLights),y.push(w.numSpotLightMaps),y.push(w.numHemiLights),y.push(w.numRectAreaLights),y.push(w.numDirLightShadows),y.push(w.numPointLightShadows),y.push(w.numSpotLightShadows),y.push(w.numSpotLightShadowsWithMaps),y.push(w.numLightProbes),y.push(w.shadowMapType),y.push(w.toneMapping),y.push(w.numClippingPlanes),y.push(w.numClipIntersection),y.push(w.depthPacking)}function E(y,w){a.disableAll(),w.supportsVertexTextures&&a.enable(0),w.instancing&&a.enable(1),w.instancingColor&&a.enable(2),w.instancingMorph&&a.enable(3),w.matcap&&a.enable(4),w.envMap&&a.enable(5),w.normalMapObjectSpace&&a.enable(6),w.normalMapTangentSpace&&a.enable(7),w.clearcoat&&a.enable(8),w.iridescence&&a.enable(9),w.alphaTest&&a.enable(10),w.vertexColors&&a.enable(11),w.vertexAlphas&&a.enable(12),w.vertexUv1s&&a.enable(13),w.vertexUv2s&&a.enable(14),w.vertexUv3s&&a.enable(15),w.vertexTangents&&a.enable(16),w.anisotropy&&a.enable(17),w.alphaHash&&a.enable(18),w.batching&&a.enable(19),w.dispersion&&a.enable(20),w.batchingColor&&a.enable(21),w.gradientMap&&a.enable(22),y.push(a.mask),a.disableAll(),w.fog&&a.enable(0),w.useFog&&a.enable(1),w.flatShading&&a.enable(2),w.logarithmicDepthBuffer&&a.enable(3),w.reversedDepthBuffer&&a.enable(4),w.skinning&&a.enable(5),w.morphTargets&&a.enable(6),w.morphNormals&&a.enable(7),w.morphColors&&a.enable(8),w.premultipliedAlpha&&a.enable(9),w.shadowMapEnabled&&a.enable(10),w.doubleSided&&a.enable(11),w.flipSided&&a.enable(12),w.useDepthPacking&&a.enable(13),w.dithering&&a.enable(14),w.transmission&&a.enable(15),w.sheen&&a.enable(16),w.opaque&&a.enable(17),w.pointsUvs&&a.enable(18),w.decodeVideoTexture&&a.enable(19),w.decodeVideoTextureEmissive&&a.enable(20),w.alphaToCoverage&&a.enable(21),y.push(a.mask)}function x(y){const w=_[y.type];let S;if(w){const D=Ye[w];S=Ul.clone(D.uniforms)}else S=y.uniforms;return S}function C(y,w){let S;for(let D=0,F=u.length;D<F;D++){const z=u[D];if(z.cacheKey===w){S=z,++S.usedTimes;break}}return S===void 0&&(S=new GM(i,w,y,r),u.push(S)),S}function R(y){if(--y.usedTimes===0){const w=u.indexOf(y);u[w]=u[u.length-1],u.pop(),y.destroy()}}function L(y){c.remove(y)}function I(){c.dispose()}return{getParameters:m,getProgramCacheKey:f,getUniforms:x,acquireProgram:C,releaseProgram:R,releaseShaderCache:L,programs:u,dispose:I}}function YM(){let i=new WeakMap;function t(o){return i.has(o)}function e(o){let a=i.get(o);return a===void 0&&(a={},i.set(o,a)),a}function n(o){i.delete(o)}function s(o,a,c){i.get(o)[a]=c}function r(){i=new WeakMap}return{has:t,get:e,remove:n,update:s,dispose:r}}function qM(i,t){return i.groupOrder!==t.groupOrder?i.groupOrder-t.groupOrder:i.renderOrder!==t.renderOrder?i.renderOrder-t.renderOrder:i.material.id!==t.material.id?i.material.id-t.material.id:i.z!==t.z?i.z-t.z:i.id-t.id}function Lh(i,t){return i.groupOrder!==t.groupOrder?i.groupOrder-t.groupOrder:i.renderOrder!==t.renderOrder?i.renderOrder-t.renderOrder:i.z!==t.z?t.z-i.z:i.id-t.id}function Uh(){const i=[];let t=0;const e=[],n=[],s=[];function r(){t=0,e.length=0,n.length=0,s.length=0}function o(h,d,p,_,g,m){let f=i[t];return f===void 0?(f={id:h.id,object:h,geometry:d,material:p,groupOrder:_,renderOrder:h.renderOrder,z:g,group:m},i[t]=f):(f.id=h.id,f.object=h,f.geometry=d,f.material=p,f.groupOrder=_,f.renderOrder=h.renderOrder,f.z=g,f.group=m),t++,f}function a(h,d,p,_,g,m){const f=o(h,d,p,_,g,m);p.transmission>0?n.push(f):p.transparent===!0?s.push(f):e.push(f)}function c(h,d,p,_,g,m){const f=o(h,d,p,_,g,m);p.transmission>0?n.unshift(f):p.transparent===!0?s.unshift(f):e.unshift(f)}function l(h,d){e.length>1&&e.sort(h||qM),n.length>1&&n.sort(d||Lh),s.length>1&&s.sort(d||Lh)}function u(){for(let h=t,d=i.length;h<d;h++){const p=i[h];if(p.id===null)break;p.id=null,p.object=null,p.geometry=null,p.material=null,p.group=null}}return{opaque:e,transmissive:n,transparent:s,init:r,push:a,unshift:c,finish:u,sort:l}}function jM(){let i=new WeakMap;function t(n,s){const r=i.get(n);let o;return r===void 0?(o=new Uh,i.set(n,[o])):s>=r.length?(o=new Uh,r.push(o)):o=r[s],o}function e(){i=new WeakMap}return{get:t,dispose:e}}function KM(){const i={};return{get:function(t){if(i[t.id]!==void 0)return i[t.id];let e;switch(t.type){case"DirectionalLight":e={direction:new P,color:new Vt};break;case"SpotLight":e={position:new P,direction:new P,color:new Vt,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":e={position:new P,color:new Vt,distance:0,decay:0};break;case"HemisphereLight":e={direction:new P,skyColor:new Vt,groundColor:new Vt};break;case"RectAreaLight":e={color:new Vt,position:new P,halfWidth:new P,halfHeight:new P};break}return i[t.id]=e,e}}}function ZM(){const i={};return{get:function(t){if(i[t.id]!==void 0)return i[t.id];let e;switch(t.type){case"DirectionalLight":e={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new wt};break;case"SpotLight":e={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new wt};break;case"PointLight":e={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new wt,shadowCameraNear:1,shadowCameraFar:1e3};break}return i[t.id]=e,e}}}let JM=0;function QM(i,t){return(t.castShadow?2:0)-(i.castShadow?2:0)+(t.map?1:0)-(i.map?1:0)}function tx(i){const t=new KM,e=ZM(),n={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let l=0;l<9;l++)n.probe.push(new P);const s=new P,r=new Jt,o=new Jt;function a(l){let u=0,h=0,d=0;for(let y=0;y<9;y++)n.probe[y].set(0,0,0);let p=0,_=0,g=0,m=0,f=0,T=0,E=0,x=0,C=0,R=0,L=0;l.sort(QM);for(let y=0,w=l.length;y<w;y++){const S=l[y],D=S.color,F=S.intensity,z=S.distance,X=S.shadow&&S.shadow.map?S.shadow.map.texture:null;if(S.isAmbientLight)u+=D.r*F,h+=D.g*F,d+=D.b*F;else if(S.isLightProbe){for(let W=0;W<9;W++)n.probe[W].addScaledVector(S.sh.coefficients[W],F);L++}else if(S.isDirectionalLight){const W=t.get(S);if(W.color.copy(S.color).multiplyScalar(S.intensity),S.castShadow){const J=S.shadow,H=e.get(S);H.shadowIntensity=J.intensity,H.shadowBias=J.bias,H.shadowNormalBias=J.normalBias,H.shadowRadius=J.radius,H.shadowMapSize=J.mapSize,n.directionalShadow[p]=H,n.directionalShadowMap[p]=X,n.directionalShadowMatrix[p]=S.shadow.matrix,T++}n.directional[p]=W,p++}else if(S.isSpotLight){const W=t.get(S);W.position.setFromMatrixPosition(S.matrixWorld),W.color.copy(D).multiplyScalar(F),W.distance=z,W.coneCos=Math.cos(S.angle),W.penumbraCos=Math.cos(S.angle*(1-S.penumbra)),W.decay=S.decay,n.spot[g]=W;const J=S.shadow;if(S.map&&(n.spotLightMap[C]=S.map,C++,J.updateMatrices(S),S.castShadow&&R++),n.spotLightMatrix[g]=J.matrix,S.castShadow){const H=e.get(S);H.shadowIntensity=J.intensity,H.shadowBias=J.bias,H.shadowNormalBias=J.normalBias,H.shadowRadius=J.radius,H.shadowMapSize=J.mapSize,n.spotShadow[g]=H,n.spotShadowMap[g]=X,x++}g++}else if(S.isRectAreaLight){const W=t.get(S);W.color.copy(D).multiplyScalar(F),W.halfWidth.set(S.width*.5,0,0),W.halfHeight.set(0,S.height*.5,0),n.rectArea[m]=W,m++}else if(S.isPointLight){const W=t.get(S);if(W.color.copy(S.color).multiplyScalar(S.intensity),W.distance=S.distance,W.decay=S.decay,S.castShadow){const J=S.shadow,H=e.get(S);H.shadowIntensity=J.intensity,H.shadowBias=J.bias,H.shadowNormalBias=J.normalBias,H.shadowRadius=J.radius,H.shadowMapSize=J.mapSize,H.shadowCameraNear=J.camera.near,H.shadowCameraFar=J.camera.far,n.pointShadow[_]=H,n.pointShadowMap[_]=X,n.pointShadowMatrix[_]=S.shadow.matrix,E++}n.point[_]=W,_++}else if(S.isHemisphereLight){const W=t.get(S);W.skyColor.copy(S.color).multiplyScalar(F),W.groundColor.copy(S.groundColor).multiplyScalar(F),n.hemi[f]=W,f++}}m>0&&(i.has("OES_texture_float_linear")===!0?(n.rectAreaLTC1=ot.LTC_FLOAT_1,n.rectAreaLTC2=ot.LTC_FLOAT_2):(n.rectAreaLTC1=ot.LTC_HALF_1,n.rectAreaLTC2=ot.LTC_HALF_2)),n.ambient[0]=u,n.ambient[1]=h,n.ambient[2]=d;const I=n.hash;(I.directionalLength!==p||I.pointLength!==_||I.spotLength!==g||I.rectAreaLength!==m||I.hemiLength!==f||I.numDirectionalShadows!==T||I.numPointShadows!==E||I.numSpotShadows!==x||I.numSpotMaps!==C||I.numLightProbes!==L)&&(n.directional.length=p,n.spot.length=g,n.rectArea.length=m,n.point.length=_,n.hemi.length=f,n.directionalShadow.length=T,n.directionalShadowMap.length=T,n.pointShadow.length=E,n.pointShadowMap.length=E,n.spotShadow.length=x,n.spotShadowMap.length=x,n.directionalShadowMatrix.length=T,n.pointShadowMatrix.length=E,n.spotLightMatrix.length=x+C-R,n.spotLightMap.length=C,n.numSpotLightShadowsWithMaps=R,n.numLightProbes=L,I.directionalLength=p,I.pointLength=_,I.spotLength=g,I.rectAreaLength=m,I.hemiLength=f,I.numDirectionalShadows=T,I.numPointShadows=E,I.numSpotShadows=x,I.numSpotMaps=C,I.numLightProbes=L,n.version=JM++)}function c(l,u){let h=0,d=0,p=0,_=0,g=0;const m=u.matrixWorldInverse;for(let f=0,T=l.length;f<T;f++){const E=l[f];if(E.isDirectionalLight){const x=n.directional[h];x.direction.setFromMatrixPosition(E.matrixWorld),s.setFromMatrixPosition(E.target.matrixWorld),x.direction.sub(s),x.direction.transformDirection(m),h++}else if(E.isSpotLight){const x=n.spot[p];x.position.setFromMatrixPosition(E.matrixWorld),x.position.applyMatrix4(m),x.direction.setFromMatrixPosition(E.matrixWorld),s.setFromMatrixPosition(E.target.matrixWorld),x.direction.sub(s),x.direction.transformDirection(m),p++}else if(E.isRectAreaLight){const x=n.rectArea[_];x.position.setFromMatrixPosition(E.matrixWorld),x.position.applyMatrix4(m),o.identity(),r.copy(E.matrixWorld),r.premultiply(m),o.extractRotation(r),x.halfWidth.set(E.width*.5,0,0),x.halfHeight.set(0,E.height*.5,0),x.halfWidth.applyMatrix4(o),x.halfHeight.applyMatrix4(o),_++}else if(E.isPointLight){const x=n.point[d];x.position.setFromMatrixPosition(E.matrixWorld),x.position.applyMatrix4(m),d++}else if(E.isHemisphereLight){const x=n.hemi[g];x.direction.setFromMatrixPosition(E.matrixWorld),x.direction.transformDirection(m),g++}}}return{setup:a,setupView:c,state:n}}function Dh(i){const t=new tx(i),e=[],n=[];function s(u){l.camera=u,e.length=0,n.length=0}function r(u){e.push(u)}function o(u){n.push(u)}function a(){t.setup(e)}function c(u){t.setupView(e,u)}const l={lightsArray:e,shadowsArray:n,camera:null,lights:t,transmissionRenderTarget:{}};return{init:s,state:l,setupLights:a,setupLightsView:c,pushLight:r,pushShadow:o}}function ex(i){let t=new WeakMap;function e(s,r=0){const o=t.get(s);let a;return o===void 0?(a=new Dh(i),t.set(s,[a])):r>=o.length?(a=new Dh(i),o.push(a)):a=o[r],a}function n(){t=new WeakMap}return{get:e,dispose:n}}const nx=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,ix=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
#include <packing>
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = unpackRGBATo2Half( texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ) );
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = unpackRGBAToDepth( texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ) );
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( squared_mean - mean * mean );
	gl_FragColor = pack2HalfToRGBA( vec2( mean, std_dev ) );
}`;function sx(i,t,e){let n=new Dl;const s=new wt,r=new wt,o=new Xt,a=new yg({depthPacking:gm}),c=new Sg,l={},u=e.maxTextureSize,h={[si]:qe,[qe]:si,[dn]:dn},d=new Hn({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new wt},radius:{value:4}},vertexShader:nx,fragmentShader:ix}),p=d.clone();p.defines.HORIZONTAL_PASS=1;const _=new ne;_.setAttribute("position",new Ie(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));const g=new be(_,d),m=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=yu;let f=this.type;this.render=function(R,L,I){if(m.enabled===!1||m.autoUpdate===!1&&m.needsUpdate===!1||R.length===0)return;const y=i.getRenderTarget(),w=i.getActiveCubeFace(),S=i.getActiveMipmapLevel(),D=i.state;D.setBlending(ei),D.buffers.depth.getReversed()?D.buffers.color.setClear(0,0,0,0):D.buffers.color.setClear(1,1,1,1),D.buffers.depth.setTest(!0),D.setScissorTest(!1);const F=f!==Fn&&this.type===Fn,z=f===Fn&&this.type!==Fn;for(let X=0,W=R.length;X<W;X++){const J=R[X],H=J.shadow;if(H===void 0){console.warn("THREE.WebGLShadowMap:",J,"has no shadow.");continue}if(H.autoUpdate===!1&&H.needsUpdate===!1)continue;s.copy(H.mapSize);const it=H.getFrameExtents();if(s.multiply(it),r.copy(H.mapSize),(s.x>u||s.y>u)&&(s.x>u&&(r.x=Math.floor(u/it.x),s.x=r.x*it.x,H.mapSize.x=r.x),s.y>u&&(r.y=Math.floor(u/it.y),s.y=r.y*it.y,H.mapSize.y=r.y)),H.map===null||F===!0||z===!0){const vt=this.type!==Fn?{minFilter:en,magFilter:en}:{};H.map!==null&&H.map.dispose(),H.map=new Ti(s.x,s.y,vt),H.map.texture.name=J.name+".shadowMap",H.camera.updateProjectionMatrix()}i.setRenderTarget(H.map),i.clear();const ht=H.getViewportCount();for(let vt=0;vt<ht;vt++){const Ft=H.getViewport(vt);o.set(r.x*Ft.x,r.y*Ft.y,r.x*Ft.z,r.y*Ft.w),D.viewport(o),H.updateMatrices(J,vt),n=H.getFrustum(),x(L,I,H.camera,J,this.type)}H.isPointLightShadow!==!0&&this.type===Fn&&T(H,I),H.needsUpdate=!1}f=this.type,m.needsUpdate=!1,i.setRenderTarget(y,w,S)};function T(R,L){const I=t.update(g);d.defines.VSM_SAMPLES!==R.blurSamples&&(d.defines.VSM_SAMPLES=R.blurSamples,p.defines.VSM_SAMPLES=R.blurSamples,d.needsUpdate=!0,p.needsUpdate=!0),R.mapPass===null&&(R.mapPass=new Ti(s.x,s.y)),d.uniforms.shadow_pass.value=R.map.texture,d.uniforms.resolution.value=R.mapSize,d.uniforms.radius.value=R.radius,i.setRenderTarget(R.mapPass),i.clear(),i.renderBufferDirect(L,null,I,d,g,null),p.uniforms.shadow_pass.value=R.mapPass.texture,p.uniforms.resolution.value=R.mapSize,p.uniforms.radius.value=R.radius,i.setRenderTarget(R.map),i.clear(),i.renderBufferDirect(L,null,I,p,g,null)}function E(R,L,I,y){let w=null;const S=I.isPointLight===!0?R.customDistanceMaterial:R.customDepthMaterial;if(S!==void 0)w=S;else if(w=I.isPointLight===!0?c:a,i.localClippingEnabled&&L.clipShadows===!0&&Array.isArray(L.clippingPlanes)&&L.clippingPlanes.length!==0||L.displacementMap&&L.displacementScale!==0||L.alphaMap&&L.alphaTest>0||L.map&&L.alphaTest>0||L.alphaToCoverage===!0){const D=w.uuid,F=L.uuid;let z=l[D];z===void 0&&(z={},l[D]=z);let X=z[F];X===void 0&&(X=w.clone(),z[F]=X,L.addEventListener("dispose",C)),w=X}if(w.visible=L.visible,w.wireframe=L.wireframe,y===Fn?w.side=L.shadowSide!==null?L.shadowSide:L.side:w.side=L.shadowSide!==null?L.shadowSide:h[L.side],w.alphaMap=L.alphaMap,w.alphaTest=L.alphaToCoverage===!0?.5:L.alphaTest,w.map=L.map,w.clipShadows=L.clipShadows,w.clippingPlanes=L.clippingPlanes,w.clipIntersection=L.clipIntersection,w.displacementMap=L.displacementMap,w.displacementScale=L.displacementScale,w.displacementBias=L.displacementBias,w.wireframeLinewidth=L.wireframeLinewidth,w.linewidth=L.linewidth,I.isPointLight===!0&&w.isMeshDistanceMaterial===!0){const D=i.properties.get(w);D.light=I}return w}function x(R,L,I,y,w){if(R.visible===!1)return;if(R.layers.test(L.layers)&&(R.isMesh||R.isLine||R.isPoints)&&(R.castShadow||R.receiveShadow&&w===Fn)&&(!R.frustumCulled||n.intersectsObject(R))){R.modelViewMatrix.multiplyMatrices(I.matrixWorldInverse,R.matrixWorld);const F=t.update(R),z=R.material;if(Array.isArray(z)){const X=F.groups;for(let W=0,J=X.length;W<J;W++){const H=X[W],it=z[H.materialIndex];if(it&&it.visible){const ht=E(R,it,y,w);R.onBeforeShadow(i,R,L,I,F,ht,H),i.renderBufferDirect(I,null,F,ht,R,H),R.onAfterShadow(i,R,L,I,F,ht,H)}}}else if(z.visible){const X=E(R,z,y,w);R.onBeforeShadow(i,R,L,I,F,X,null),i.renderBufferDirect(I,null,F,X,R,null),R.onAfterShadow(i,R,L,I,F,X,null)}}const D=R.children;for(let F=0,z=D.length;F<z;F++)x(D[F],L,I,y,w)}function C(R){R.target.removeEventListener("dispose",C);for(const I in l){const y=l[I],w=R.target.uuid;w in y&&(y[w].dispose(),delete y[w])}}}const rx={[Co]:Po,[Lo]:Io,[Uo]:No,[us]:Do,[Po]:Co,[Io]:Lo,[No]:Uo,[Do]:us};function ax(i,t){function e(){let N=!1;const nt=new Xt;let at=null;const pt=new Xt(0,0,0,0);return{setMask:function(Q){at!==Q&&!N&&(i.colorMask(Q,Q,Q,Q),at=Q)},setLocked:function(Q){N=Q},setClear:function(Q,j,_t,Nt,le){le===!0&&(Q*=Nt,j*=Nt,_t*=Nt),nt.set(Q,j,_t,Nt),pt.equals(nt)===!1&&(i.clearColor(Q,j,_t,Nt),pt.copy(nt))},reset:function(){N=!1,at=null,pt.set(-1,0,0,0)}}}function n(){let N=!1,nt=!1,at=null,pt=null,Q=null;return{setReversed:function(j){if(nt!==j){const _t=t.get("EXT_clip_control");j?_t.clipControlEXT(_t.LOWER_LEFT_EXT,_t.ZERO_TO_ONE_EXT):_t.clipControlEXT(_t.LOWER_LEFT_EXT,_t.NEGATIVE_ONE_TO_ONE_EXT),nt=j;const Nt=Q;Q=null,this.setClear(Nt)}},getReversed:function(){return nt},setTest:function(j){j?st(i.DEPTH_TEST):Et(i.DEPTH_TEST)},setMask:function(j){at!==j&&!N&&(i.depthMask(j),at=j)},setFunc:function(j){if(nt&&(j=rx[j]),pt!==j){switch(j){case Co:i.depthFunc(i.NEVER);break;case Po:i.depthFunc(i.ALWAYS);break;case Lo:i.depthFunc(i.LESS);break;case us:i.depthFunc(i.LEQUAL);break;case Uo:i.depthFunc(i.EQUAL);break;case Do:i.depthFunc(i.GEQUAL);break;case Io:i.depthFunc(i.GREATER);break;case No:i.depthFunc(i.NOTEQUAL);break;default:i.depthFunc(i.LEQUAL)}pt=j}},setLocked:function(j){N=j},setClear:function(j){Q!==j&&(nt&&(j=1-j),i.clearDepth(j),Q=j)},reset:function(){N=!1,at=null,pt=null,Q=null,nt=!1}}}function s(){let N=!1,nt=null,at=null,pt=null,Q=null,j=null,_t=null,Nt=null,le=null;return{setTest:function(Zt){N||(Zt?st(i.STENCIL_TEST):Et(i.STENCIL_TEST))},setMask:function(Zt){nt!==Zt&&!N&&(i.stencilMask(Zt),nt=Zt)},setFunc:function(Zt,Cn,mn){(at!==Zt||pt!==Cn||Q!==mn)&&(i.stencilFunc(Zt,Cn,mn),at=Zt,pt=Cn,Q=mn)},setOp:function(Zt,Cn,mn){(j!==Zt||_t!==Cn||Nt!==mn)&&(i.stencilOp(Zt,Cn,mn),j=Zt,_t=Cn,Nt=mn)},setLocked:function(Zt){N=Zt},setClear:function(Zt){le!==Zt&&(i.clearStencil(Zt),le=Zt)},reset:function(){N=!1,nt=null,at=null,pt=null,Q=null,j=null,_t=null,Nt=null,le=null}}}const r=new e,o=new n,a=new s,c=new WeakMap,l=new WeakMap;let u={},h={},d=new WeakMap,p=[],_=null,g=!1,m=null,f=null,T=null,E=null,x=null,C=null,R=null,L=new Vt(0,0,0),I=0,y=!1,w=null,S=null,D=null,F=null,z=null;const X=i.getParameter(i.MAX_COMBINED_TEXTURE_IMAGE_UNITS);let W=!1,J=0;const H=i.getParameter(i.VERSION);H.indexOf("WebGL")!==-1?(J=parseFloat(/^WebGL (\d)/.exec(H)[1]),W=J>=1):H.indexOf("OpenGL ES")!==-1&&(J=parseFloat(/^OpenGL ES (\d)/.exec(H)[1]),W=J>=2);let it=null,ht={};const vt=i.getParameter(i.SCISSOR_BOX),Ft=i.getParameter(i.VIEWPORT),se=new Xt().fromArray(vt),jt=new Xt().fromArray(Ft);function Y(N,nt,at,pt){const Q=new Uint8Array(4),j=i.createTexture();i.bindTexture(N,j),i.texParameteri(N,i.TEXTURE_MIN_FILTER,i.NEAREST),i.texParameteri(N,i.TEXTURE_MAG_FILTER,i.NEAREST);for(let _t=0;_t<at;_t++)N===i.TEXTURE_3D||N===i.TEXTURE_2D_ARRAY?i.texImage3D(nt,0,i.RGBA,1,1,pt,0,i.RGBA,i.UNSIGNED_BYTE,Q):i.texImage2D(nt+_t,0,i.RGBA,1,1,0,i.RGBA,i.UNSIGNED_BYTE,Q);return j}const lt={};lt[i.TEXTURE_2D]=Y(i.TEXTURE_2D,i.TEXTURE_2D,1),lt[i.TEXTURE_CUBE_MAP]=Y(i.TEXTURE_CUBE_MAP,i.TEXTURE_CUBE_MAP_POSITIVE_X,6),lt[i.TEXTURE_2D_ARRAY]=Y(i.TEXTURE_2D_ARRAY,i.TEXTURE_2D_ARRAY,1,1),lt[i.TEXTURE_3D]=Y(i.TEXTURE_3D,i.TEXTURE_3D,1,1),r.setClear(0,0,0,1),o.setClear(1),a.setClear(0),st(i.DEPTH_TEST),o.setFunc(us),Kt(!1),bt(bc),st(i.CULL_FACE),oe(ei);function st(N){u[N]!==!0&&(i.enable(N),u[N]=!0)}function Et(N){u[N]!==!1&&(i.disable(N),u[N]=!1)}function Tt(N,nt){return h[N]!==nt?(i.bindFramebuffer(N,nt),h[N]=nt,N===i.DRAW_FRAMEBUFFER&&(h[i.FRAMEBUFFER]=nt),N===i.FRAMEBUFFER&&(h[i.DRAW_FRAMEBUFFER]=nt),!0):!1}function It(N,nt){let at=p,pt=!1;if(N){at=d.get(nt),at===void 0&&(at=[],d.set(nt,at));const Q=N.textures;if(at.length!==Q.length||at[0]!==i.COLOR_ATTACHMENT0){for(let j=0,_t=Q.length;j<_t;j++)at[j]=i.COLOR_ATTACHMENT0+j;at.length=Q.length,pt=!0}}else at[0]!==i.BACK&&(at[0]=i.BACK,pt=!0);pt&&i.drawBuffers(at)}function ve(N){return _!==N?(i.useProgram(N),_=N,!0):!1}const Wt={[gi]:i.FUNC_ADD,[Vp]:i.FUNC_SUBTRACT,[Wp]:i.FUNC_REVERSE_SUBTRACT};Wt[Xp]=i.MIN,Wt[$p]=i.MAX;const U={[Yp]:i.ZERO,[qp]:i.ONE,[jp]:i.SRC_COLOR,[Ao]:i.SRC_ALPHA,[em]:i.SRC_ALPHA_SATURATE,[Qp]:i.DST_COLOR,[Zp]:i.DST_ALPHA,[Kp]:i.ONE_MINUS_SRC_COLOR,[Ro]:i.ONE_MINUS_SRC_ALPHA,[tm]:i.ONE_MINUS_DST_COLOR,[Jp]:i.ONE_MINUS_DST_ALPHA,[nm]:i.CONSTANT_COLOR,[im]:i.ONE_MINUS_CONSTANT_COLOR,[sm]:i.CONSTANT_ALPHA,[rm]:i.ONE_MINUS_CONSTANT_ALPHA};function oe(N,nt,at,pt,Q,j,_t,Nt,le,Zt){if(N===ei){g===!0&&(Et(i.BLEND),g=!1);return}if(g===!1&&(st(i.BLEND),g=!0),N!==Gp){if(N!==m||Zt!==y){if((f!==gi||x!==gi)&&(i.blendEquation(i.FUNC_ADD),f=gi,x=gi),Zt)switch(N){case as:i.blendFuncSeparate(i.ONE,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case xn:i.blendFunc(i.ONE,i.ONE);break;case wc:i.blendFuncSeparate(i.ZERO,i.ONE_MINUS_SRC_COLOR,i.ZERO,i.ONE);break;case Ec:i.blendFuncSeparate(i.DST_COLOR,i.ONE_MINUS_SRC_ALPHA,i.ZERO,i.ONE);break;default:console.error("THREE.WebGLState: Invalid blending: ",N);break}else switch(N){case as:i.blendFuncSeparate(i.SRC_ALPHA,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case xn:i.blendFuncSeparate(i.SRC_ALPHA,i.ONE,i.ONE,i.ONE);break;case wc:console.error("THREE.WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true");break;case Ec:console.error("THREE.WebGLState: MultiplyBlending requires material.premultipliedAlpha = true");break;default:console.error("THREE.WebGLState: Invalid blending: ",N);break}T=null,E=null,C=null,R=null,L.set(0,0,0),I=0,m=N,y=Zt}return}Q=Q||nt,j=j||at,_t=_t||pt,(nt!==f||Q!==x)&&(i.blendEquationSeparate(Wt[nt],Wt[Q]),f=nt,x=Q),(at!==T||pt!==E||j!==C||_t!==R)&&(i.blendFuncSeparate(U[at],U[pt],U[j],U[_t]),T=at,E=pt,C=j,R=_t),(Nt.equals(L)===!1||le!==I)&&(i.blendColor(Nt.r,Nt.g,Nt.b,le),L.copy(Nt),I=le),m=N,y=!1}function Rt(N,nt){N.side===dn?Et(i.CULL_FACE):st(i.CULL_FACE);let at=N.side===qe;nt&&(at=!at),Kt(at),N.blending===as&&N.transparent===!1?oe(ei):oe(N.blending,N.blendEquation,N.blendSrc,N.blendDst,N.blendEquationAlpha,N.blendSrcAlpha,N.blendDstAlpha,N.blendColor,N.blendAlpha,N.premultipliedAlpha),o.setFunc(N.depthFunc),o.setTest(N.depthTest),o.setMask(N.depthWrite),r.setMask(N.colorWrite);const pt=N.stencilWrite;a.setTest(pt),pt&&(a.setMask(N.stencilWriteMask),a.setFunc(N.stencilFunc,N.stencilRef,N.stencilFuncMask),a.setOp(N.stencilFail,N.stencilZFail,N.stencilZPass)),mt(N.polygonOffset,N.polygonOffsetFactor,N.polygonOffsetUnits),N.alphaToCoverage===!0?st(i.SAMPLE_ALPHA_TO_COVERAGE):Et(i.SAMPLE_ALPHA_TO_COVERAGE)}function Kt(N){w!==N&&(N?i.frontFace(i.CW):i.frontFace(i.CCW),w=N)}function bt(N){N!==zp?(st(i.CULL_FACE),N!==S&&(N===bc?i.cullFace(i.BACK):N===kp?i.cullFace(i.FRONT):i.cullFace(i.FRONT_AND_BACK))):Et(i.CULL_FACE),S=N}function fe(N){N!==D&&(W&&i.lineWidth(N),D=N)}function mt(N,nt,at){N?(st(i.POLYGON_OFFSET_FILL),(F!==nt||z!==at)&&(i.polygonOffset(nt,at),F=nt,z=at)):Et(i.POLYGON_OFFSET_FILL)}function kt(N){N?st(i.SCISSOR_TEST):Et(i.SCISSOR_TEST)}function Te(N){N===void 0&&(N=i.TEXTURE0+X-1),it!==N&&(i.activeTexture(N),it=N)}function Me(N,nt,at){at===void 0&&(it===null?at=i.TEXTURE0+X-1:at=it);let pt=ht[at];pt===void 0&&(pt={type:void 0,texture:void 0},ht[at]=pt),(pt.type!==N||pt.texture!==nt)&&(it!==at&&(i.activeTexture(at),it=at),i.bindTexture(N,nt||lt[N]),pt.type=N,pt.texture=nt)}function A(){const N=ht[it];N!==void 0&&N.type!==void 0&&(i.bindTexture(N.type,null),N.type=void 0,N.texture=void 0)}function v(){try{i.compressedTexImage2D(...arguments)}catch(N){console.error("THREE.WebGLState:",N)}}function k(){try{i.compressedTexImage3D(...arguments)}catch(N){console.error("THREE.WebGLState:",N)}}function q(){try{i.texSubImage2D(...arguments)}catch(N){console.error("THREE.WebGLState:",N)}}function Z(){try{i.texSubImage3D(...arguments)}catch(N){console.error("THREE.WebGLState:",N)}}function $(){try{i.compressedTexSubImage2D(...arguments)}catch(N){console.error("THREE.WebGLState:",N)}}function St(){try{i.compressedTexSubImage3D(...arguments)}catch(N){console.error("THREE.WebGLState:",N)}}function rt(){try{i.texStorage2D(...arguments)}catch(N){console.error("THREE.WebGLState:",N)}}function Mt(){try{i.texStorage3D(...arguments)}catch(N){console.error("THREE.WebGLState:",N)}}function xt(){try{i.texImage2D(...arguments)}catch(N){console.error("THREE.WebGLState:",N)}}function et(){try{i.texImage3D(...arguments)}catch(N){console.error("THREE.WebGLState:",N)}}function dt(N){se.equals(N)===!1&&(i.scissor(N.x,N.y,N.z,N.w),se.copy(N))}function Lt(N){jt.equals(N)===!1&&(i.viewport(N.x,N.y,N.z,N.w),jt.copy(N))}function yt(N,nt){let at=l.get(nt);at===void 0&&(at=new WeakMap,l.set(nt,at));let pt=at.get(N);pt===void 0&&(pt=i.getUniformBlockIndex(nt,N.name),at.set(N,pt))}function ct(N,nt){const pt=l.get(nt).get(N);c.get(nt)!==pt&&(i.uniformBlockBinding(nt,pt,N.__bindingPointIndex),c.set(nt,pt))}function Ot(){i.disable(i.BLEND),i.disable(i.CULL_FACE),i.disable(i.DEPTH_TEST),i.disable(i.POLYGON_OFFSET_FILL),i.disable(i.SCISSOR_TEST),i.disable(i.STENCIL_TEST),i.disable(i.SAMPLE_ALPHA_TO_COVERAGE),i.blendEquation(i.FUNC_ADD),i.blendFunc(i.ONE,i.ZERO),i.blendFuncSeparate(i.ONE,i.ZERO,i.ONE,i.ZERO),i.blendColor(0,0,0,0),i.colorMask(!0,!0,!0,!0),i.clearColor(0,0,0,0),i.depthMask(!0),i.depthFunc(i.LESS),o.setReversed(!1),i.clearDepth(1),i.stencilMask(4294967295),i.stencilFunc(i.ALWAYS,0,4294967295),i.stencilOp(i.KEEP,i.KEEP,i.KEEP),i.clearStencil(0),i.cullFace(i.BACK),i.frontFace(i.CCW),i.polygonOffset(0,0),i.activeTexture(i.TEXTURE0),i.bindFramebuffer(i.FRAMEBUFFER,null),i.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),i.bindFramebuffer(i.READ_FRAMEBUFFER,null),i.useProgram(null),i.lineWidth(1),i.scissor(0,0,i.canvas.width,i.canvas.height),i.viewport(0,0,i.canvas.width,i.canvas.height),u={},it=null,ht={},h={},d=new WeakMap,p=[],_=null,g=!1,m=null,f=null,T=null,E=null,x=null,C=null,R=null,L=new Vt(0,0,0),I=0,y=!1,w=null,S=null,D=null,F=null,z=null,se.set(0,0,i.canvas.width,i.canvas.height),jt.set(0,0,i.canvas.width,i.canvas.height),r.reset(),o.reset(),a.reset()}return{buffers:{color:r,depth:o,stencil:a},enable:st,disable:Et,bindFramebuffer:Tt,drawBuffers:It,useProgram:ve,setBlending:oe,setMaterial:Rt,setFlipSided:Kt,setCullFace:bt,setLineWidth:fe,setPolygonOffset:mt,setScissorTest:kt,activeTexture:Te,bindTexture:Me,unbindTexture:A,compressedTexImage2D:v,compressedTexImage3D:k,texImage2D:xt,texImage3D:et,updateUBOMapping:yt,uniformBlockBinding:ct,texStorage2D:rt,texStorage3D:Mt,texSubImage2D:q,texSubImage3D:Z,compressedTexSubImage2D:$,compressedTexSubImage3D:St,scissor:dt,viewport:Lt,reset:Ot}}function ox(i,t,e,n,s,r,o){const a=t.has("WEBGL_multisampled_render_to_texture")?t.get("WEBGL_multisampled_render_to_texture"):null,c=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),l=new wt,u=new WeakMap;let h;const d=new WeakMap;let p=!1;try{p=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function _(A,v){return p?new OffscreenCanvas(A,v):ra("canvas")}function g(A,v,k){let q=1;const Z=Me(A);if((Z.width>k||Z.height>k)&&(q=k/Math.max(Z.width,Z.height)),q<1)if(typeof HTMLImageElement<"u"&&A instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&A instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&A instanceof ImageBitmap||typeof VideoFrame<"u"&&A instanceof VideoFrame){const $=Math.floor(q*Z.width),St=Math.floor(q*Z.height);h===void 0&&(h=_($,St));const rt=v?_($,St):h;return rt.width=$,rt.height=St,rt.getContext("2d").drawImage(A,0,0,$,St),console.warn("THREE.WebGLRenderer: Texture has been resized from ("+Z.width+"x"+Z.height+") to ("+$+"x"+St+")."),rt}else return"data"in A&&console.warn("THREE.WebGLRenderer: Image in DataTexture is too big ("+Z.width+"x"+Z.height+")."),A;return A}function m(A){return A.generateMipmaps}function f(A){i.generateMipmap(A)}function T(A){return A.isWebGLCubeRenderTarget?i.TEXTURE_CUBE_MAP:A.isWebGL3DRenderTarget?i.TEXTURE_3D:A.isWebGLArrayRenderTarget||A.isCompressedArrayTexture?i.TEXTURE_2D_ARRAY:i.TEXTURE_2D}function E(A,v,k,q,Z=!1){if(A!==null){if(i[A]!==void 0)return i[A];console.warn("THREE.WebGLRenderer: Attempt to use non-existing WebGL internal format '"+A+"'")}let $=v;if(v===i.RED&&(k===i.FLOAT&&($=i.R32F),k===i.HALF_FLOAT&&($=i.R16F),k===i.UNSIGNED_BYTE&&($=i.R8)),v===i.RED_INTEGER&&(k===i.UNSIGNED_BYTE&&($=i.R8UI),k===i.UNSIGNED_SHORT&&($=i.R16UI),k===i.UNSIGNED_INT&&($=i.R32UI),k===i.BYTE&&($=i.R8I),k===i.SHORT&&($=i.R16I),k===i.INT&&($=i.R32I)),v===i.RG&&(k===i.FLOAT&&($=i.RG32F),k===i.HALF_FLOAT&&($=i.RG16F),k===i.UNSIGNED_BYTE&&($=i.RG8)),v===i.RG_INTEGER&&(k===i.UNSIGNED_BYTE&&($=i.RG8UI),k===i.UNSIGNED_SHORT&&($=i.RG16UI),k===i.UNSIGNED_INT&&($=i.RG32UI),k===i.BYTE&&($=i.RG8I),k===i.SHORT&&($=i.RG16I),k===i.INT&&($=i.RG32I)),v===i.RGB_INTEGER&&(k===i.UNSIGNED_BYTE&&($=i.RGB8UI),k===i.UNSIGNED_SHORT&&($=i.RGB16UI),k===i.UNSIGNED_INT&&($=i.RGB32UI),k===i.BYTE&&($=i.RGB8I),k===i.SHORT&&($=i.RGB16I),k===i.INT&&($=i.RGB32I)),v===i.RGBA_INTEGER&&(k===i.UNSIGNED_BYTE&&($=i.RGBA8UI),k===i.UNSIGNED_SHORT&&($=i.RGBA16UI),k===i.UNSIGNED_INT&&($=i.RGBA32UI),k===i.BYTE&&($=i.RGBA8I),k===i.SHORT&&($=i.RGBA16I),k===i.INT&&($=i.RGBA32I)),v===i.RGB&&k===i.UNSIGNED_INT_5_9_9_9_REV&&($=i.RGB9_E5),v===i.RGBA){const St=Z?ia:qt.getTransfer(q);k===i.FLOAT&&($=i.RGBA32F),k===i.HALF_FLOAT&&($=i.RGBA16F),k===i.UNSIGNED_BYTE&&($=St===ee?i.SRGB8_ALPHA8:i.RGBA8),k===i.UNSIGNED_SHORT_4_4_4_4&&($=i.RGBA4),k===i.UNSIGNED_SHORT_5_5_5_1&&($=i.RGB5_A1)}return($===i.R16F||$===i.R32F||$===i.RG16F||$===i.RG32F||$===i.RGBA16F||$===i.RGBA32F)&&t.get("EXT_color_buffer_float"),$}function x(A,v){let k;return A?v===null||v===wi||v===Xs?k=i.DEPTH24_STENCIL8:v===bn?k=i.DEPTH32F_STENCIL8:v===Ws&&(k=i.DEPTH24_STENCIL8,console.warn("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):v===null||v===wi||v===Xs?k=i.DEPTH_COMPONENT24:v===bn?k=i.DEPTH_COMPONENT32F:v===Ws&&(k=i.DEPTH_COMPONENT16),k}function C(A,v){return m(A)===!0||A.isFramebufferTexture&&A.minFilter!==en&&A.minFilter!==ln?Math.log2(Math.max(v.width,v.height))+1:A.mipmaps!==void 0&&A.mipmaps.length>0?A.mipmaps.length:A.isCompressedTexture&&Array.isArray(A.image)?v.mipmaps.length:1}function R(A){const v=A.target;v.removeEventListener("dispose",R),I(v),v.isVideoTexture&&u.delete(v)}function L(A){const v=A.target;v.removeEventListener("dispose",L),w(v)}function I(A){const v=n.get(A);if(v.__webglInit===void 0)return;const k=A.source,q=d.get(k);if(q){const Z=q[v.__cacheKey];Z.usedTimes--,Z.usedTimes===0&&y(A),Object.keys(q).length===0&&d.delete(k)}n.remove(A)}function y(A){const v=n.get(A);i.deleteTexture(v.__webglTexture);const k=A.source,q=d.get(k);delete q[v.__cacheKey],o.memory.textures--}function w(A){const v=n.get(A);if(A.depthTexture&&(A.depthTexture.dispose(),n.remove(A.depthTexture)),A.isWebGLCubeRenderTarget)for(let q=0;q<6;q++){if(Array.isArray(v.__webglFramebuffer[q]))for(let Z=0;Z<v.__webglFramebuffer[q].length;Z++)i.deleteFramebuffer(v.__webglFramebuffer[q][Z]);else i.deleteFramebuffer(v.__webglFramebuffer[q]);v.__webglDepthbuffer&&i.deleteRenderbuffer(v.__webglDepthbuffer[q])}else{if(Array.isArray(v.__webglFramebuffer))for(let q=0;q<v.__webglFramebuffer.length;q++)i.deleteFramebuffer(v.__webglFramebuffer[q]);else i.deleteFramebuffer(v.__webglFramebuffer);if(v.__webglDepthbuffer&&i.deleteRenderbuffer(v.__webglDepthbuffer),v.__webglMultisampledFramebuffer&&i.deleteFramebuffer(v.__webglMultisampledFramebuffer),v.__webglColorRenderbuffer)for(let q=0;q<v.__webglColorRenderbuffer.length;q++)v.__webglColorRenderbuffer[q]&&i.deleteRenderbuffer(v.__webglColorRenderbuffer[q]);v.__webglDepthRenderbuffer&&i.deleteRenderbuffer(v.__webglDepthRenderbuffer)}const k=A.textures;for(let q=0,Z=k.length;q<Z;q++){const $=n.get(k[q]);$.__webglTexture&&(i.deleteTexture($.__webglTexture),o.memory.textures--),n.remove(k[q])}n.remove(A)}let S=0;function D(){S=0}function F(){const A=S;return A>=s.maxTextures&&console.warn("THREE.WebGLTextures: Trying to use "+A+" texture units while this GPU supports only "+s.maxTextures),S+=1,A}function z(A){const v=[];return v.push(A.wrapS),v.push(A.wrapT),v.push(A.wrapR||0),v.push(A.magFilter),v.push(A.minFilter),v.push(A.anisotropy),v.push(A.internalFormat),v.push(A.format),v.push(A.type),v.push(A.generateMipmaps),v.push(A.premultiplyAlpha),v.push(A.flipY),v.push(A.unpackAlignment),v.push(A.colorSpace),v.join()}function X(A,v){const k=n.get(A);if(A.isVideoTexture&&kt(A),A.isRenderTargetTexture===!1&&A.isExternalTexture!==!0&&A.version>0&&k.__version!==A.version){const q=A.image;if(q===null)console.warn("THREE.WebGLRenderer: Texture marked for update but no image data found.");else if(q.complete===!1)console.warn("THREE.WebGLRenderer: Texture marked for update but image is incomplete");else{lt(k,A,v);return}}else A.isExternalTexture&&(k.__webglTexture=A.sourceTexture?A.sourceTexture:null);e.bindTexture(i.TEXTURE_2D,k.__webglTexture,i.TEXTURE0+v)}function W(A,v){const k=n.get(A);if(A.isRenderTargetTexture===!1&&A.version>0&&k.__version!==A.version){lt(k,A,v);return}e.bindTexture(i.TEXTURE_2D_ARRAY,k.__webglTexture,i.TEXTURE0+v)}function J(A,v){const k=n.get(A);if(A.isRenderTargetTexture===!1&&A.version>0&&k.__version!==A.version){lt(k,A,v);return}e.bindTexture(i.TEXTURE_3D,k.__webglTexture,i.TEXTURE0+v)}function H(A,v){const k=n.get(A);if(A.version>0&&k.__version!==A.version){st(k,A,v);return}e.bindTexture(i.TEXTURE_CUBE_MAP,k.__webglTexture,i.TEXTURE0+v)}const it={[Bo]:i.REPEAT,[yi]:i.CLAMP_TO_EDGE,[zo]:i.MIRRORED_REPEAT},ht={[en]:i.NEAREST,[pm]:i.NEAREST_MIPMAP_NEAREST,[er]:i.NEAREST_MIPMAP_LINEAR,[ln]:i.LINEAR,[Ea]:i.LINEAR_MIPMAP_NEAREST,[Si]:i.LINEAR_MIPMAP_LINEAR},vt={[vm]:i.NEVER,[wm]:i.ALWAYS,[Mm]:i.LESS,[Du]:i.LEQUAL,[xm]:i.EQUAL,[bm]:i.GEQUAL,[ym]:i.GREATER,[Sm]:i.NOTEQUAL};function Ft(A,v){if(v.type===bn&&t.has("OES_texture_float_linear")===!1&&(v.magFilter===ln||v.magFilter===Ea||v.magFilter===er||v.magFilter===Si||v.minFilter===ln||v.minFilter===Ea||v.minFilter===er||v.minFilter===Si)&&console.warn("THREE.WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),i.texParameteri(A,i.TEXTURE_WRAP_S,it[v.wrapS]),i.texParameteri(A,i.TEXTURE_WRAP_T,it[v.wrapT]),(A===i.TEXTURE_3D||A===i.TEXTURE_2D_ARRAY)&&i.texParameteri(A,i.TEXTURE_WRAP_R,it[v.wrapR]),i.texParameteri(A,i.TEXTURE_MAG_FILTER,ht[v.magFilter]),i.texParameteri(A,i.TEXTURE_MIN_FILTER,ht[v.minFilter]),v.compareFunction&&(i.texParameteri(A,i.TEXTURE_COMPARE_MODE,i.COMPARE_REF_TO_TEXTURE),i.texParameteri(A,i.TEXTURE_COMPARE_FUNC,vt[v.compareFunction])),t.has("EXT_texture_filter_anisotropic")===!0){if(v.magFilter===en||v.minFilter!==er&&v.minFilter!==Si||v.type===bn&&t.has("OES_texture_float_linear")===!1)return;if(v.anisotropy>1||n.get(v).__currentAnisotropy){const k=t.get("EXT_texture_filter_anisotropic");i.texParameterf(A,k.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(v.anisotropy,s.getMaxAnisotropy())),n.get(v).__currentAnisotropy=v.anisotropy}}}function se(A,v){let k=!1;A.__webglInit===void 0&&(A.__webglInit=!0,v.addEventListener("dispose",R));const q=v.source;let Z=d.get(q);Z===void 0&&(Z={},d.set(q,Z));const $=z(v);if($!==A.__cacheKey){Z[$]===void 0&&(Z[$]={texture:i.createTexture(),usedTimes:0},o.memory.textures++,k=!0),Z[$].usedTimes++;const St=Z[A.__cacheKey];St!==void 0&&(Z[A.__cacheKey].usedTimes--,St.usedTimes===0&&y(v)),A.__cacheKey=$,A.__webglTexture=Z[$].texture}return k}function jt(A,v,k){return Math.floor(Math.floor(A/k)/v)}function Y(A,v,k,q){const $=A.updateRanges;if($.length===0)e.texSubImage2D(i.TEXTURE_2D,0,0,0,v.width,v.height,k,q,v.data);else{$.sort((et,dt)=>et.start-dt.start);let St=0;for(let et=1;et<$.length;et++){const dt=$[St],Lt=$[et],yt=dt.start+dt.count,ct=jt(Lt.start,v.width,4),Ot=jt(dt.start,v.width,4);Lt.start<=yt+1&&ct===Ot&&jt(Lt.start+Lt.count-1,v.width,4)===ct?dt.count=Math.max(dt.count,Lt.start+Lt.count-dt.start):(++St,$[St]=Lt)}$.length=St+1;const rt=i.getParameter(i.UNPACK_ROW_LENGTH),Mt=i.getParameter(i.UNPACK_SKIP_PIXELS),xt=i.getParameter(i.UNPACK_SKIP_ROWS);i.pixelStorei(i.UNPACK_ROW_LENGTH,v.width);for(let et=0,dt=$.length;et<dt;et++){const Lt=$[et],yt=Math.floor(Lt.start/4),ct=Math.ceil(Lt.count/4),Ot=yt%v.width,N=Math.floor(yt/v.width),nt=ct,at=1;i.pixelStorei(i.UNPACK_SKIP_PIXELS,Ot),i.pixelStorei(i.UNPACK_SKIP_ROWS,N),e.texSubImage2D(i.TEXTURE_2D,0,Ot,N,nt,at,k,q,v.data)}A.clearUpdateRanges(),i.pixelStorei(i.UNPACK_ROW_LENGTH,rt),i.pixelStorei(i.UNPACK_SKIP_PIXELS,Mt),i.pixelStorei(i.UNPACK_SKIP_ROWS,xt)}}function lt(A,v,k){let q=i.TEXTURE_2D;(v.isDataArrayTexture||v.isCompressedArrayTexture)&&(q=i.TEXTURE_2D_ARRAY),v.isData3DTexture&&(q=i.TEXTURE_3D);const Z=se(A,v),$=v.source;e.bindTexture(q,A.__webglTexture,i.TEXTURE0+k);const St=n.get($);if($.version!==St.__version||Z===!0){e.activeTexture(i.TEXTURE0+k);const rt=qt.getPrimaries(qt.workingColorSpace),Mt=v.colorSpace===Jn?null:qt.getPrimaries(v.colorSpace),xt=v.colorSpace===Jn||rt===Mt?i.NONE:i.BROWSER_DEFAULT_WEBGL;i.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,v.flipY),i.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,v.premultiplyAlpha),i.pixelStorei(i.UNPACK_ALIGNMENT,v.unpackAlignment),i.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,xt);let et=g(v.image,!1,s.maxTextureSize);et=Te(v,et);const dt=r.convert(v.format,v.colorSpace),Lt=r.convert(v.type);let yt=E(v.internalFormat,dt,Lt,v.colorSpace,v.isVideoTexture);Ft(q,v);let ct;const Ot=v.mipmaps,N=v.isVideoTexture!==!0,nt=St.__version===void 0||Z===!0,at=$.dataReady,pt=C(v,et);if(v.isDepthTexture)yt=x(v.format===Ys,v.type),nt&&(N?e.texStorage2D(i.TEXTURE_2D,1,yt,et.width,et.height):e.texImage2D(i.TEXTURE_2D,0,yt,et.width,et.height,0,dt,Lt,null));else if(v.isDataTexture)if(Ot.length>0){N&&nt&&e.texStorage2D(i.TEXTURE_2D,pt,yt,Ot[0].width,Ot[0].height);for(let Q=0,j=Ot.length;Q<j;Q++)ct=Ot[Q],N?at&&e.texSubImage2D(i.TEXTURE_2D,Q,0,0,ct.width,ct.height,dt,Lt,ct.data):e.texImage2D(i.TEXTURE_2D,Q,yt,ct.width,ct.height,0,dt,Lt,ct.data);v.generateMipmaps=!1}else N?(nt&&e.texStorage2D(i.TEXTURE_2D,pt,yt,et.width,et.height),at&&Y(v,et,dt,Lt)):e.texImage2D(i.TEXTURE_2D,0,yt,et.width,et.height,0,dt,Lt,et.data);else if(v.isCompressedTexture)if(v.isCompressedArrayTexture){N&&nt&&e.texStorage3D(i.TEXTURE_2D_ARRAY,pt,yt,Ot[0].width,Ot[0].height,et.depth);for(let Q=0,j=Ot.length;Q<j;Q++)if(ct=Ot[Q],v.format!==pn)if(dt!==null)if(N){if(at)if(v.layerUpdates.size>0){const _t=ch(ct.width,ct.height,v.format,v.type);for(const Nt of v.layerUpdates){const le=ct.data.subarray(Nt*_t/ct.data.BYTES_PER_ELEMENT,(Nt+1)*_t/ct.data.BYTES_PER_ELEMENT);e.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,Q,0,0,Nt,ct.width,ct.height,1,dt,le)}v.clearLayerUpdates()}else e.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,Q,0,0,0,ct.width,ct.height,et.depth,dt,ct.data)}else e.compressedTexImage3D(i.TEXTURE_2D_ARRAY,Q,yt,ct.width,ct.height,et.depth,0,ct.data,0,0);else console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else N?at&&e.texSubImage3D(i.TEXTURE_2D_ARRAY,Q,0,0,0,ct.width,ct.height,et.depth,dt,Lt,ct.data):e.texImage3D(i.TEXTURE_2D_ARRAY,Q,yt,ct.width,ct.height,et.depth,0,dt,Lt,ct.data)}else{N&&nt&&e.texStorage2D(i.TEXTURE_2D,pt,yt,Ot[0].width,Ot[0].height);for(let Q=0,j=Ot.length;Q<j;Q++)ct=Ot[Q],v.format!==pn?dt!==null?N?at&&e.compressedTexSubImage2D(i.TEXTURE_2D,Q,0,0,ct.width,ct.height,dt,ct.data):e.compressedTexImage2D(i.TEXTURE_2D,Q,yt,ct.width,ct.height,0,ct.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):N?at&&e.texSubImage2D(i.TEXTURE_2D,Q,0,0,ct.width,ct.height,dt,Lt,ct.data):e.texImage2D(i.TEXTURE_2D,Q,yt,ct.width,ct.height,0,dt,Lt,ct.data)}else if(v.isDataArrayTexture)if(N){if(nt&&e.texStorage3D(i.TEXTURE_2D_ARRAY,pt,yt,et.width,et.height,et.depth),at)if(v.layerUpdates.size>0){const Q=ch(et.width,et.height,v.format,v.type);for(const j of v.layerUpdates){const _t=et.data.subarray(j*Q/et.data.BYTES_PER_ELEMENT,(j+1)*Q/et.data.BYTES_PER_ELEMENT);e.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,j,et.width,et.height,1,dt,Lt,_t)}v.clearLayerUpdates()}else e.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,0,et.width,et.height,et.depth,dt,Lt,et.data)}else e.texImage3D(i.TEXTURE_2D_ARRAY,0,yt,et.width,et.height,et.depth,0,dt,Lt,et.data);else if(v.isData3DTexture)N?(nt&&e.texStorage3D(i.TEXTURE_3D,pt,yt,et.width,et.height,et.depth),at&&e.texSubImage3D(i.TEXTURE_3D,0,0,0,0,et.width,et.height,et.depth,dt,Lt,et.data)):e.texImage3D(i.TEXTURE_3D,0,yt,et.width,et.height,et.depth,0,dt,Lt,et.data);else if(v.isFramebufferTexture){if(nt)if(N)e.texStorage2D(i.TEXTURE_2D,pt,yt,et.width,et.height);else{let Q=et.width,j=et.height;for(let _t=0;_t<pt;_t++)e.texImage2D(i.TEXTURE_2D,_t,yt,Q,j,0,dt,Lt,null),Q>>=1,j>>=1}}else if(Ot.length>0){if(N&&nt){const Q=Me(Ot[0]);e.texStorage2D(i.TEXTURE_2D,pt,yt,Q.width,Q.height)}for(let Q=0,j=Ot.length;Q<j;Q++)ct=Ot[Q],N?at&&e.texSubImage2D(i.TEXTURE_2D,Q,0,0,dt,Lt,ct):e.texImage2D(i.TEXTURE_2D,Q,yt,dt,Lt,ct);v.generateMipmaps=!1}else if(N){if(nt){const Q=Me(et);e.texStorage2D(i.TEXTURE_2D,pt,yt,Q.width,Q.height)}at&&e.texSubImage2D(i.TEXTURE_2D,0,0,0,dt,Lt,et)}else e.texImage2D(i.TEXTURE_2D,0,yt,dt,Lt,et);m(v)&&f(q),St.__version=$.version,v.onUpdate&&v.onUpdate(v)}A.__version=v.version}function st(A,v,k){if(v.image.length!==6)return;const q=se(A,v),Z=v.source;e.bindTexture(i.TEXTURE_CUBE_MAP,A.__webglTexture,i.TEXTURE0+k);const $=n.get(Z);if(Z.version!==$.__version||q===!0){e.activeTexture(i.TEXTURE0+k);const St=qt.getPrimaries(qt.workingColorSpace),rt=v.colorSpace===Jn?null:qt.getPrimaries(v.colorSpace),Mt=v.colorSpace===Jn||St===rt?i.NONE:i.BROWSER_DEFAULT_WEBGL;i.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,v.flipY),i.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,v.premultiplyAlpha),i.pixelStorei(i.UNPACK_ALIGNMENT,v.unpackAlignment),i.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,Mt);const xt=v.isCompressedTexture||v.image[0].isCompressedTexture,et=v.image[0]&&v.image[0].isDataTexture,dt=[];for(let j=0;j<6;j++)!xt&&!et?dt[j]=g(v.image[j],!0,s.maxCubemapSize):dt[j]=et?v.image[j].image:v.image[j],dt[j]=Te(v,dt[j]);const Lt=dt[0],yt=r.convert(v.format,v.colorSpace),ct=r.convert(v.type),Ot=E(v.internalFormat,yt,ct,v.colorSpace),N=v.isVideoTexture!==!0,nt=$.__version===void 0||q===!0,at=Z.dataReady;let pt=C(v,Lt);Ft(i.TEXTURE_CUBE_MAP,v);let Q;if(xt){N&&nt&&e.texStorage2D(i.TEXTURE_CUBE_MAP,pt,Ot,Lt.width,Lt.height);for(let j=0;j<6;j++){Q=dt[j].mipmaps;for(let _t=0;_t<Q.length;_t++){const Nt=Q[_t];v.format!==pn?yt!==null?N?at&&e.compressedTexSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+j,_t,0,0,Nt.width,Nt.height,yt,Nt.data):e.compressedTexImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+j,_t,Ot,Nt.width,Nt.height,0,Nt.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):N?at&&e.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+j,_t,0,0,Nt.width,Nt.height,yt,ct,Nt.data):e.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+j,_t,Ot,Nt.width,Nt.height,0,yt,ct,Nt.data)}}}else{if(Q=v.mipmaps,N&&nt){Q.length>0&&pt++;const j=Me(dt[0]);e.texStorage2D(i.TEXTURE_CUBE_MAP,pt,Ot,j.width,j.height)}for(let j=0;j<6;j++)if(et){N?at&&e.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+j,0,0,0,dt[j].width,dt[j].height,yt,ct,dt[j].data):e.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+j,0,Ot,dt[j].width,dt[j].height,0,yt,ct,dt[j].data);for(let _t=0;_t<Q.length;_t++){const le=Q[_t].image[j].image;N?at&&e.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+j,_t+1,0,0,le.width,le.height,yt,ct,le.data):e.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+j,_t+1,Ot,le.width,le.height,0,yt,ct,le.data)}}else{N?at&&e.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+j,0,0,0,yt,ct,dt[j]):e.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+j,0,Ot,yt,ct,dt[j]);for(let _t=0;_t<Q.length;_t++){const Nt=Q[_t];N?at&&e.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+j,_t+1,0,0,yt,ct,Nt.image[j]):e.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+j,_t+1,Ot,yt,ct,Nt.image[j])}}}m(v)&&f(i.TEXTURE_CUBE_MAP),$.__version=Z.version,v.onUpdate&&v.onUpdate(v)}A.__version=v.version}function Et(A,v,k,q,Z,$){const St=r.convert(k.format,k.colorSpace),rt=r.convert(k.type),Mt=E(k.internalFormat,St,rt,k.colorSpace),xt=n.get(v),et=n.get(k);if(et.__renderTarget=v,!xt.__hasExternalTextures){const dt=Math.max(1,v.width>>$),Lt=Math.max(1,v.height>>$);Z===i.TEXTURE_3D||Z===i.TEXTURE_2D_ARRAY?e.texImage3D(Z,$,Mt,dt,Lt,v.depth,0,St,rt,null):e.texImage2D(Z,$,Mt,dt,Lt,0,St,rt,null)}e.bindFramebuffer(i.FRAMEBUFFER,A),mt(v)?a.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,q,Z,et.__webglTexture,0,fe(v)):(Z===i.TEXTURE_2D||Z>=i.TEXTURE_CUBE_MAP_POSITIVE_X&&Z<=i.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&i.framebufferTexture2D(i.FRAMEBUFFER,q,Z,et.__webglTexture,$),e.bindFramebuffer(i.FRAMEBUFFER,null)}function Tt(A,v,k){if(i.bindRenderbuffer(i.RENDERBUFFER,A),v.depthBuffer){const q=v.depthTexture,Z=q&&q.isDepthTexture?q.type:null,$=x(v.stencilBuffer,Z),St=v.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,rt=fe(v);mt(v)?a.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,rt,$,v.width,v.height):k?i.renderbufferStorageMultisample(i.RENDERBUFFER,rt,$,v.width,v.height):i.renderbufferStorage(i.RENDERBUFFER,$,v.width,v.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,St,i.RENDERBUFFER,A)}else{const q=v.textures;for(let Z=0;Z<q.length;Z++){const $=q[Z],St=r.convert($.format,$.colorSpace),rt=r.convert($.type),Mt=E($.internalFormat,St,rt,$.colorSpace),xt=fe(v);k&&mt(v)===!1?i.renderbufferStorageMultisample(i.RENDERBUFFER,xt,Mt,v.width,v.height):mt(v)?a.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,xt,Mt,v.width,v.height):i.renderbufferStorage(i.RENDERBUFFER,Mt,v.width,v.height)}}i.bindRenderbuffer(i.RENDERBUFFER,null)}function It(A,v){if(v&&v.isWebGLCubeRenderTarget)throw new Error("Depth Texture with cube render targets is not supported");if(e.bindFramebuffer(i.FRAMEBUFFER,A),!(v.depthTexture&&v.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");const q=n.get(v.depthTexture);q.__renderTarget=v,(!q.__webglTexture||v.depthTexture.image.width!==v.width||v.depthTexture.image.height!==v.height)&&(v.depthTexture.image.width=v.width,v.depthTexture.image.height=v.height,v.depthTexture.needsUpdate=!0),X(v.depthTexture,0);const Z=q.__webglTexture,$=fe(v);if(v.depthTexture.format===$s)mt(v)?a.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,i.DEPTH_ATTACHMENT,i.TEXTURE_2D,Z,0,$):i.framebufferTexture2D(i.FRAMEBUFFER,i.DEPTH_ATTACHMENT,i.TEXTURE_2D,Z,0);else if(v.depthTexture.format===Ys)mt(v)?a.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,i.DEPTH_STENCIL_ATTACHMENT,i.TEXTURE_2D,Z,0,$):i.framebufferTexture2D(i.FRAMEBUFFER,i.DEPTH_STENCIL_ATTACHMENT,i.TEXTURE_2D,Z,0);else throw new Error("Unknown depthTexture format")}function ve(A){const v=n.get(A),k=A.isWebGLCubeRenderTarget===!0;if(v.__boundDepthTexture!==A.depthTexture){const q=A.depthTexture;if(v.__depthDisposeCallback&&v.__depthDisposeCallback(),q){const Z=()=>{delete v.__boundDepthTexture,delete v.__depthDisposeCallback,q.removeEventListener("dispose",Z)};q.addEventListener("dispose",Z),v.__depthDisposeCallback=Z}v.__boundDepthTexture=q}if(A.depthTexture&&!v.__autoAllocateDepthBuffer){if(k)throw new Error("target.depthTexture not supported in Cube render targets");const q=A.texture.mipmaps;q&&q.length>0?It(v.__webglFramebuffer[0],A):It(v.__webglFramebuffer,A)}else if(k){v.__webglDepthbuffer=[];for(let q=0;q<6;q++)if(e.bindFramebuffer(i.FRAMEBUFFER,v.__webglFramebuffer[q]),v.__webglDepthbuffer[q]===void 0)v.__webglDepthbuffer[q]=i.createRenderbuffer(),Tt(v.__webglDepthbuffer[q],A,!1);else{const Z=A.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,$=v.__webglDepthbuffer[q];i.bindRenderbuffer(i.RENDERBUFFER,$),i.framebufferRenderbuffer(i.FRAMEBUFFER,Z,i.RENDERBUFFER,$)}}else{const q=A.texture.mipmaps;if(q&&q.length>0?e.bindFramebuffer(i.FRAMEBUFFER,v.__webglFramebuffer[0]):e.bindFramebuffer(i.FRAMEBUFFER,v.__webglFramebuffer),v.__webglDepthbuffer===void 0)v.__webglDepthbuffer=i.createRenderbuffer(),Tt(v.__webglDepthbuffer,A,!1);else{const Z=A.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,$=v.__webglDepthbuffer;i.bindRenderbuffer(i.RENDERBUFFER,$),i.framebufferRenderbuffer(i.FRAMEBUFFER,Z,i.RENDERBUFFER,$)}}e.bindFramebuffer(i.FRAMEBUFFER,null)}function Wt(A,v,k){const q=n.get(A);v!==void 0&&Et(q.__webglFramebuffer,A,A.texture,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,0),k!==void 0&&ve(A)}function U(A){const v=A.texture,k=n.get(A),q=n.get(v);A.addEventListener("dispose",L);const Z=A.textures,$=A.isWebGLCubeRenderTarget===!0,St=Z.length>1;if(St||(q.__webglTexture===void 0&&(q.__webglTexture=i.createTexture()),q.__version=v.version,o.memory.textures++),$){k.__webglFramebuffer=[];for(let rt=0;rt<6;rt++)if(v.mipmaps&&v.mipmaps.length>0){k.__webglFramebuffer[rt]=[];for(let Mt=0;Mt<v.mipmaps.length;Mt++)k.__webglFramebuffer[rt][Mt]=i.createFramebuffer()}else k.__webglFramebuffer[rt]=i.createFramebuffer()}else{if(v.mipmaps&&v.mipmaps.length>0){k.__webglFramebuffer=[];for(let rt=0;rt<v.mipmaps.length;rt++)k.__webglFramebuffer[rt]=i.createFramebuffer()}else k.__webglFramebuffer=i.createFramebuffer();if(St)for(let rt=0,Mt=Z.length;rt<Mt;rt++){const xt=n.get(Z[rt]);xt.__webglTexture===void 0&&(xt.__webglTexture=i.createTexture(),o.memory.textures++)}if(A.samples>0&&mt(A)===!1){k.__webglMultisampledFramebuffer=i.createFramebuffer(),k.__webglColorRenderbuffer=[],e.bindFramebuffer(i.FRAMEBUFFER,k.__webglMultisampledFramebuffer);for(let rt=0;rt<Z.length;rt++){const Mt=Z[rt];k.__webglColorRenderbuffer[rt]=i.createRenderbuffer(),i.bindRenderbuffer(i.RENDERBUFFER,k.__webglColorRenderbuffer[rt]);const xt=r.convert(Mt.format,Mt.colorSpace),et=r.convert(Mt.type),dt=E(Mt.internalFormat,xt,et,Mt.colorSpace,A.isXRRenderTarget===!0),Lt=fe(A);i.renderbufferStorageMultisample(i.RENDERBUFFER,Lt,dt,A.width,A.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+rt,i.RENDERBUFFER,k.__webglColorRenderbuffer[rt])}i.bindRenderbuffer(i.RENDERBUFFER,null),A.depthBuffer&&(k.__webglDepthRenderbuffer=i.createRenderbuffer(),Tt(k.__webglDepthRenderbuffer,A,!0)),e.bindFramebuffer(i.FRAMEBUFFER,null)}}if($){e.bindTexture(i.TEXTURE_CUBE_MAP,q.__webglTexture),Ft(i.TEXTURE_CUBE_MAP,v);for(let rt=0;rt<6;rt++)if(v.mipmaps&&v.mipmaps.length>0)for(let Mt=0;Mt<v.mipmaps.length;Mt++)Et(k.__webglFramebuffer[rt][Mt],A,v,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+rt,Mt);else Et(k.__webglFramebuffer[rt],A,v,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+rt,0);m(v)&&f(i.TEXTURE_CUBE_MAP),e.unbindTexture()}else if(St){for(let rt=0,Mt=Z.length;rt<Mt;rt++){const xt=Z[rt],et=n.get(xt);let dt=i.TEXTURE_2D;(A.isWebGL3DRenderTarget||A.isWebGLArrayRenderTarget)&&(dt=A.isWebGL3DRenderTarget?i.TEXTURE_3D:i.TEXTURE_2D_ARRAY),e.bindTexture(dt,et.__webglTexture),Ft(dt,xt),Et(k.__webglFramebuffer,A,xt,i.COLOR_ATTACHMENT0+rt,dt,0),m(xt)&&f(dt)}e.unbindTexture()}else{let rt=i.TEXTURE_2D;if((A.isWebGL3DRenderTarget||A.isWebGLArrayRenderTarget)&&(rt=A.isWebGL3DRenderTarget?i.TEXTURE_3D:i.TEXTURE_2D_ARRAY),e.bindTexture(rt,q.__webglTexture),Ft(rt,v),v.mipmaps&&v.mipmaps.length>0)for(let Mt=0;Mt<v.mipmaps.length;Mt++)Et(k.__webglFramebuffer[Mt],A,v,i.COLOR_ATTACHMENT0,rt,Mt);else Et(k.__webglFramebuffer,A,v,i.COLOR_ATTACHMENT0,rt,0);m(v)&&f(rt),e.unbindTexture()}A.depthBuffer&&ve(A)}function oe(A){const v=A.textures;for(let k=0,q=v.length;k<q;k++){const Z=v[k];if(m(Z)){const $=T(A),St=n.get(Z).__webglTexture;e.bindTexture($,St),f($),e.unbindTexture()}}}const Rt=[],Kt=[];function bt(A){if(A.samples>0){if(mt(A)===!1){const v=A.textures,k=A.width,q=A.height;let Z=i.COLOR_BUFFER_BIT;const $=A.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,St=n.get(A),rt=v.length>1;if(rt)for(let xt=0;xt<v.length;xt++)e.bindFramebuffer(i.FRAMEBUFFER,St.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+xt,i.RENDERBUFFER,null),e.bindFramebuffer(i.FRAMEBUFFER,St.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+xt,i.TEXTURE_2D,null,0);e.bindFramebuffer(i.READ_FRAMEBUFFER,St.__webglMultisampledFramebuffer);const Mt=A.texture.mipmaps;Mt&&Mt.length>0?e.bindFramebuffer(i.DRAW_FRAMEBUFFER,St.__webglFramebuffer[0]):e.bindFramebuffer(i.DRAW_FRAMEBUFFER,St.__webglFramebuffer);for(let xt=0;xt<v.length;xt++){if(A.resolveDepthBuffer&&(A.depthBuffer&&(Z|=i.DEPTH_BUFFER_BIT),A.stencilBuffer&&A.resolveStencilBuffer&&(Z|=i.STENCIL_BUFFER_BIT)),rt){i.framebufferRenderbuffer(i.READ_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.RENDERBUFFER,St.__webglColorRenderbuffer[xt]);const et=n.get(v[xt]).__webglTexture;i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,et,0)}i.blitFramebuffer(0,0,k,q,0,0,k,q,Z,i.NEAREST),c===!0&&(Rt.length=0,Kt.length=0,Rt.push(i.COLOR_ATTACHMENT0+xt),A.depthBuffer&&A.resolveDepthBuffer===!1&&(Rt.push($),Kt.push($),i.invalidateFramebuffer(i.DRAW_FRAMEBUFFER,Kt)),i.invalidateFramebuffer(i.READ_FRAMEBUFFER,Rt))}if(e.bindFramebuffer(i.READ_FRAMEBUFFER,null),e.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),rt)for(let xt=0;xt<v.length;xt++){e.bindFramebuffer(i.FRAMEBUFFER,St.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+xt,i.RENDERBUFFER,St.__webglColorRenderbuffer[xt]);const et=n.get(v[xt]).__webglTexture;e.bindFramebuffer(i.FRAMEBUFFER,St.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+xt,i.TEXTURE_2D,et,0)}e.bindFramebuffer(i.DRAW_FRAMEBUFFER,St.__webglMultisampledFramebuffer)}else if(A.depthBuffer&&A.resolveDepthBuffer===!1&&c){const v=A.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;i.invalidateFramebuffer(i.DRAW_FRAMEBUFFER,[v])}}}function fe(A){return Math.min(s.maxSamples,A.samples)}function mt(A){const v=n.get(A);return A.samples>0&&t.has("WEBGL_multisampled_render_to_texture")===!0&&v.__useRenderToTexture!==!1}function kt(A){const v=o.render.frame;u.get(A)!==v&&(u.set(A,v),A.update())}function Te(A,v){const k=A.colorSpace,q=A.format,Z=A.type;return A.isCompressedTexture===!0||A.isVideoTexture===!0||k!==ps&&k!==Jn&&(qt.getTransfer(k)===ee?(q!==pn||Z!==Tn)&&console.warn("THREE.WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):console.error("THREE.WebGLTextures: Unsupported texture color space:",k)),v}function Me(A){return typeof HTMLImageElement<"u"&&A instanceof HTMLImageElement?(l.width=A.naturalWidth||A.width,l.height=A.naturalHeight||A.height):typeof VideoFrame<"u"&&A instanceof VideoFrame?(l.width=A.displayWidth,l.height=A.displayHeight):(l.width=A.width,l.height=A.height),l}this.allocateTextureUnit=F,this.resetTextureUnits=D,this.setTexture2D=X,this.setTexture2DArray=W,this.setTexture3D=J,this.setTextureCube=H,this.rebindTextures=Wt,this.setupRenderTarget=U,this.updateRenderTargetMipmap=oe,this.updateMultisampleRenderTarget=bt,this.setupDepthRenderbuffer=ve,this.setupFrameBufferTexture=Et,this.useMultisampledRTT=mt}function lx(i,t){function e(n,s=Jn){let r;const o=qt.getTransfer(s);if(n===Tn)return i.UNSIGNED_BYTE;if(n===wl)return i.UNSIGNED_SHORT_4_4_4_4;if(n===El)return i.UNSIGNED_SHORT_5_5_5_1;if(n===Au)return i.UNSIGNED_INT_5_9_9_9_REV;if(n===Eu)return i.BYTE;if(n===Tu)return i.SHORT;if(n===Ws)return i.UNSIGNED_SHORT;if(n===bl)return i.INT;if(n===wi)return i.UNSIGNED_INT;if(n===bn)return i.FLOAT;if(n===Ks)return i.HALF_FLOAT;if(n===Ru)return i.ALPHA;if(n===Cu)return i.RGB;if(n===pn)return i.RGBA;if(n===$s)return i.DEPTH_COMPONENT;if(n===Ys)return i.DEPTH_STENCIL;if(n===Tl)return i.RED;if(n===Al)return i.RED_INTEGER;if(n===Pu)return i.RG;if(n===Rl)return i.RG_INTEGER;if(n===Cl)return i.RGBA_INTEGER;if(n===Hr||n===Gr||n===Vr||n===Wr)if(o===ee)if(r=t.get("WEBGL_compressed_texture_s3tc_srgb"),r!==null){if(n===Hr)return r.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(n===Gr)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(n===Vr)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(n===Wr)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(r=t.get("WEBGL_compressed_texture_s3tc"),r!==null){if(n===Hr)return r.COMPRESSED_RGB_S3TC_DXT1_EXT;if(n===Gr)return r.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(n===Vr)return r.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(n===Wr)return r.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(n===ko||n===Ho||n===Go||n===Vo)if(r=t.get("WEBGL_compressed_texture_pvrtc"),r!==null){if(n===ko)return r.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(n===Ho)return r.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(n===Go)return r.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(n===Vo)return r.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(n===Wo||n===Xo||n===$o)if(r=t.get("WEBGL_compressed_texture_etc"),r!==null){if(n===Wo||n===Xo)return o===ee?r.COMPRESSED_SRGB8_ETC2:r.COMPRESSED_RGB8_ETC2;if(n===$o)return o===ee?r.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:r.COMPRESSED_RGBA8_ETC2_EAC}else return null;if(n===Yo||n===qo||n===jo||n===Ko||n===Zo||n===Jo||n===Qo||n===tl||n===el||n===nl||n===il||n===sl||n===rl||n===al)if(r=t.get("WEBGL_compressed_texture_astc"),r!==null){if(n===Yo)return o===ee?r.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:r.COMPRESSED_RGBA_ASTC_4x4_KHR;if(n===qo)return o===ee?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:r.COMPRESSED_RGBA_ASTC_5x4_KHR;if(n===jo)return o===ee?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:r.COMPRESSED_RGBA_ASTC_5x5_KHR;if(n===Ko)return o===ee?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:r.COMPRESSED_RGBA_ASTC_6x5_KHR;if(n===Zo)return o===ee?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:r.COMPRESSED_RGBA_ASTC_6x6_KHR;if(n===Jo)return o===ee?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:r.COMPRESSED_RGBA_ASTC_8x5_KHR;if(n===Qo)return o===ee?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:r.COMPRESSED_RGBA_ASTC_8x6_KHR;if(n===tl)return o===ee?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:r.COMPRESSED_RGBA_ASTC_8x8_KHR;if(n===el)return o===ee?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:r.COMPRESSED_RGBA_ASTC_10x5_KHR;if(n===nl)return o===ee?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:r.COMPRESSED_RGBA_ASTC_10x6_KHR;if(n===il)return o===ee?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:r.COMPRESSED_RGBA_ASTC_10x8_KHR;if(n===sl)return o===ee?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:r.COMPRESSED_RGBA_ASTC_10x10_KHR;if(n===rl)return o===ee?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:r.COMPRESSED_RGBA_ASTC_12x10_KHR;if(n===al)return o===ee?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:r.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(n===Xr||n===ol||n===ll)if(r=t.get("EXT_texture_compression_bptc"),r!==null){if(n===Xr)return o===ee?r.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:r.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(n===ol)return r.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(n===ll)return r.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(n===Lu||n===cl||n===hl||n===ul)if(r=t.get("EXT_texture_compression_rgtc"),r!==null){if(n===Xr)return r.COMPRESSED_RED_RGTC1_EXT;if(n===cl)return r.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(n===hl)return r.COMPRESSED_RED_GREEN_RGTC2_EXT;if(n===ul)return r.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return n===Xs?i.UNSIGNED_INT_24_8:i[n]!==void 0?i[n]:null}return{convert:e}}class ed extends Ne{constructor(t=null){super(),this.sourceTexture=t,this.isExternalTexture=!0}}const cx=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,hx=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`;class ux{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(t,e){if(this.texture===null){const n=new ed(t.texture);(t.depthNear!==e.depthNear||t.depthFar!==e.depthFar)&&(this.depthNear=t.depthNear,this.depthFar=t.depthFar),this.texture=n}}getMesh(t){if(this.texture!==null&&this.mesh===null){const e=t.cameras[0].viewport,n=new Hn({vertexShader:cx,fragmentShader:hx,uniforms:{depthColor:{value:this.texture},depthWidth:{value:e.z},depthHeight:{value:e.w}}});this.mesh=new be(new Js(20,20),n)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}}class dx extends Ai{constructor(t,e){super();const n=this;let s=null,r=1,o=null,a="local-floor",c=1,l=null,u=null,h=null,d=null,p=null,_=null;const g=new ux,m={},f=e.getContextAttributes();let T=null,E=null;const x=[],C=[],R=new wt;let L=null;const I=new Qe;I.viewport=new Xt;const y=new Qe;y.viewport=new Xt;const w=[I,y],S=new Cg;let D=null,F=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(Y){let lt=x[Y];return lt===void 0&&(lt=new $a,x[Y]=lt),lt.getTargetRaySpace()},this.getControllerGrip=function(Y){let lt=x[Y];return lt===void 0&&(lt=new $a,x[Y]=lt),lt.getGripSpace()},this.getHand=function(Y){let lt=x[Y];return lt===void 0&&(lt=new $a,x[Y]=lt),lt.getHandSpace()};function z(Y){const lt=C.indexOf(Y.inputSource);if(lt===-1)return;const st=x[lt];st!==void 0&&(st.update(Y.inputSource,Y.frame,l||o),st.dispatchEvent({type:Y.type,data:Y.inputSource}))}function X(){s.removeEventListener("select",z),s.removeEventListener("selectstart",z),s.removeEventListener("selectend",z),s.removeEventListener("squeeze",z),s.removeEventListener("squeezestart",z),s.removeEventListener("squeezeend",z),s.removeEventListener("end",X),s.removeEventListener("inputsourceschange",W);for(let Y=0;Y<x.length;Y++){const lt=C[Y];lt!==null&&(C[Y]=null,x[Y].disconnect(lt))}D=null,F=null,g.reset();for(const Y in m)delete m[Y];t.setRenderTarget(T),p=null,d=null,h=null,s=null,E=null,jt.stop(),n.isPresenting=!1,t.setPixelRatio(L),t.setSize(R.width,R.height,!1),n.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(Y){r=Y,n.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(Y){a=Y,n.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return l||o},this.setReferenceSpace=function(Y){l=Y},this.getBaseLayer=function(){return d!==null?d:p},this.getBinding=function(){return h},this.getFrame=function(){return _},this.getSession=function(){return s},this.setSession=async function(Y){if(s=Y,s!==null){if(T=t.getRenderTarget(),s.addEventListener("select",z),s.addEventListener("selectstart",z),s.addEventListener("selectend",z),s.addEventListener("squeeze",z),s.addEventListener("squeezestart",z),s.addEventListener("squeezeend",z),s.addEventListener("end",X),s.addEventListener("inputsourceschange",W),f.xrCompatible!==!0&&await e.makeXRCompatible(),L=t.getPixelRatio(),t.getSize(R),typeof XRWebGLBinding<"u"&&(h=new XRWebGLBinding(s,e)),h!==null&&"createProjectionLayer"in XRWebGLBinding.prototype){let st=null,Et=null,Tt=null;f.depth&&(Tt=f.stencil?e.DEPTH24_STENCIL8:e.DEPTH_COMPONENT24,st=f.stencil?Ys:$s,Et=f.stencil?Xs:wi);const It={colorFormat:e.RGBA8,depthFormat:Tt,scaleFactor:r};d=h.createProjectionLayer(It),s.updateRenderState({layers:[d]}),t.setPixelRatio(1),t.setSize(d.textureWidth,d.textureHeight,!1),E=new Ti(d.textureWidth,d.textureHeight,{format:pn,type:Tn,depthTexture:new Yu(d.textureWidth,d.textureHeight,Et,void 0,void 0,void 0,void 0,void 0,void 0,st),stencilBuffer:f.stencil,colorSpace:t.outputColorSpace,samples:f.antialias?4:0,resolveDepthBuffer:d.ignoreDepthValues===!1,resolveStencilBuffer:d.ignoreDepthValues===!1})}else{const st={antialias:f.antialias,alpha:!0,depth:f.depth,stencil:f.stencil,framebufferScaleFactor:r};p=new XRWebGLLayer(s,e,st),s.updateRenderState({baseLayer:p}),t.setPixelRatio(1),t.setSize(p.framebufferWidth,p.framebufferHeight,!1),E=new Ti(p.framebufferWidth,p.framebufferHeight,{format:pn,type:Tn,colorSpace:t.outputColorSpace,stencilBuffer:f.stencil,resolveDepthBuffer:p.ignoreDepthValues===!1,resolveStencilBuffer:p.ignoreDepthValues===!1})}E.isXRRenderTarget=!0,this.setFoveation(c),l=null,o=await s.requestReferenceSpace(a),jt.setContext(s),jt.start(),n.isPresenting=!0,n.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode},this.getDepthTexture=function(){return g.getDepthTexture()};function W(Y){for(let lt=0;lt<Y.removed.length;lt++){const st=Y.removed[lt],Et=C.indexOf(st);Et>=0&&(C[Et]=null,x[Et].disconnect(st))}for(let lt=0;lt<Y.added.length;lt++){const st=Y.added[lt];let Et=C.indexOf(st);if(Et===-1){for(let It=0;It<x.length;It++)if(It>=C.length){C.push(st),Et=It;break}else if(C[It]===null){C[It]=st,Et=It;break}if(Et===-1)break}const Tt=x[Et];Tt&&Tt.connect(st)}}const J=new P,H=new P;function it(Y,lt,st){J.setFromMatrixPosition(lt.matrixWorld),H.setFromMatrixPosition(st.matrixWorld);const Et=J.distanceTo(H),Tt=lt.projectionMatrix.elements,It=st.projectionMatrix.elements,ve=Tt[14]/(Tt[10]-1),Wt=Tt[14]/(Tt[10]+1),U=(Tt[9]+1)/Tt[5],oe=(Tt[9]-1)/Tt[5],Rt=(Tt[8]-1)/Tt[0],Kt=(It[8]+1)/It[0],bt=ve*Rt,fe=ve*Kt,mt=Et/(-Rt+Kt),kt=mt*-Rt;if(lt.matrixWorld.decompose(Y.position,Y.quaternion,Y.scale),Y.translateX(kt),Y.translateZ(mt),Y.matrixWorld.compose(Y.position,Y.quaternion,Y.scale),Y.matrixWorldInverse.copy(Y.matrixWorld).invert(),Tt[10]===-1)Y.projectionMatrix.copy(lt.projectionMatrix),Y.projectionMatrixInverse.copy(lt.projectionMatrixInverse);else{const Te=ve+mt,Me=Wt+mt,A=bt-kt,v=fe+(Et-kt),k=U*Wt/Me*Te,q=oe*Wt/Me*Te;Y.projectionMatrix.makePerspective(A,v,k,q,Te,Me),Y.projectionMatrixInverse.copy(Y.projectionMatrix).invert()}}function ht(Y,lt){lt===null?Y.matrixWorld.copy(Y.matrix):Y.matrixWorld.multiplyMatrices(lt.matrixWorld,Y.matrix),Y.matrixWorldInverse.copy(Y.matrixWorld).invert()}this.updateCamera=function(Y){if(s===null)return;let lt=Y.near,st=Y.far;g.texture!==null&&(g.depthNear>0&&(lt=g.depthNear),g.depthFar>0&&(st=g.depthFar)),S.near=y.near=I.near=lt,S.far=y.far=I.far=st,(D!==S.near||F!==S.far)&&(s.updateRenderState({depthNear:S.near,depthFar:S.far}),D=S.near,F=S.far),S.layers.mask=Y.layers.mask|6,I.layers.mask=S.layers.mask&3,y.layers.mask=S.layers.mask&5;const Et=Y.parent,Tt=S.cameras;ht(S,Et);for(let It=0;It<Tt.length;It++)ht(Tt[It],Et);Tt.length===2?it(S,I,y):S.projectionMatrix.copy(I.projectionMatrix),vt(Y,S,Et)};function vt(Y,lt,st){st===null?Y.matrix.copy(lt.matrixWorld):(Y.matrix.copy(st.matrixWorld),Y.matrix.invert(),Y.matrix.multiply(lt.matrixWorld)),Y.matrix.decompose(Y.position,Y.quaternion,Y.scale),Y.updateMatrixWorld(!0),Y.projectionMatrix.copy(lt.projectionMatrix),Y.projectionMatrixInverse.copy(lt.projectionMatrixInverse),Y.isPerspectiveCamera&&(Y.fov=qs*2*Math.atan(1/Y.projectionMatrix.elements[5]),Y.zoom=1)}this.getCamera=function(){return S},this.getFoveation=function(){if(!(d===null&&p===null))return c},this.setFoveation=function(Y){c=Y,d!==null&&(d.fixedFoveation=Y),p!==null&&p.fixedFoveation!==void 0&&(p.fixedFoveation=Y)},this.hasDepthSensing=function(){return g.texture!==null},this.getDepthSensingMesh=function(){return g.getMesh(S)},this.getCameraTexture=function(Y){return m[Y]};let Ft=null;function se(Y,lt){if(u=lt.getViewerPose(l||o),_=lt,u!==null){const st=u.views;p!==null&&(t.setRenderTargetFramebuffer(E,p.framebuffer),t.setRenderTarget(E));let Et=!1;st.length!==S.cameras.length&&(S.cameras.length=0,Et=!0);for(let Wt=0;Wt<st.length;Wt++){const U=st[Wt];let oe=null;if(p!==null)oe=p.getViewport(U);else{const Kt=h.getViewSubImage(d,U);oe=Kt.viewport,Wt===0&&(t.setRenderTargetTextures(E,Kt.colorTexture,Kt.depthStencilTexture),t.setRenderTarget(E))}let Rt=w[Wt];Rt===void 0&&(Rt=new Qe,Rt.layers.enable(Wt),Rt.viewport=new Xt,w[Wt]=Rt),Rt.matrix.fromArray(U.transform.matrix),Rt.matrix.decompose(Rt.position,Rt.quaternion,Rt.scale),Rt.projectionMatrix.fromArray(U.projectionMatrix),Rt.projectionMatrixInverse.copy(Rt.projectionMatrix).invert(),Rt.viewport.set(oe.x,oe.y,oe.width,oe.height),Wt===0&&(S.matrix.copy(Rt.matrix),S.matrix.decompose(S.position,S.quaternion,S.scale)),Et===!0&&S.cameras.push(Rt)}const Tt=s.enabledFeatures;if(Tt&&Tt.includes("depth-sensing")&&s.depthUsage=="gpu-optimized"&&h){const Wt=h.getDepthInformation(st[0]);Wt&&Wt.isValid&&Wt.texture&&g.init(Wt,s.renderState)}if(Tt&&Tt.includes("camera-access")&&(t.state.unbindTexture(),h))for(let Wt=0;Wt<st.length;Wt++){const U=st[Wt].camera;if(U){let oe=m[U];oe||(oe=new ed,m[U]=oe);const Rt=h.getCameraImage(U);oe.sourceTexture=Rt}}}for(let st=0;st<x.length;st++){const Et=C[st],Tt=x[st];Et!==null&&Tt!==void 0&&Tt.update(Et,lt,l||o)}Ft&&Ft(Y,lt),lt.detectedPlanes&&n.dispatchEvent({type:"planesdetected",data:lt}),_=null}const jt=new Ku;jt.setAnimationLoop(se),this.setAnimationLoop=function(Y){Ft=Y},this.dispose=function(){}}}const pi=new An,fx=new Jt;function px(i,t){function e(m,f){m.matrixAutoUpdate===!0&&m.updateMatrix(),f.value.copy(m.matrix)}function n(m,f){f.color.getRGB(m.fogColor.value,Hu(i)),f.isFog?(m.fogNear.value=f.near,m.fogFar.value=f.far):f.isFogExp2&&(m.fogDensity.value=f.density)}function s(m,f,T,E,x){f.isMeshBasicMaterial||f.isMeshLambertMaterial?r(m,f):f.isMeshToonMaterial?(r(m,f),h(m,f)):f.isMeshPhongMaterial?(r(m,f),u(m,f)):f.isMeshStandardMaterial?(r(m,f),d(m,f),f.isMeshPhysicalMaterial&&p(m,f,x)):f.isMeshMatcapMaterial?(r(m,f),_(m,f)):f.isMeshDepthMaterial?r(m,f):f.isMeshDistanceMaterial?(r(m,f),g(m,f)):f.isMeshNormalMaterial?r(m,f):f.isLineBasicMaterial?(o(m,f),f.isLineDashedMaterial&&a(m,f)):f.isPointsMaterial?c(m,f,T,E):f.isSpriteMaterial?l(m,f):f.isShadowMaterial?(m.color.value.copy(f.color),m.opacity.value=f.opacity):f.isShaderMaterial&&(f.uniformsNeedUpdate=!1)}function r(m,f){m.opacity.value=f.opacity,f.color&&m.diffuse.value.copy(f.color),f.emissive&&m.emissive.value.copy(f.emissive).multiplyScalar(f.emissiveIntensity),f.map&&(m.map.value=f.map,e(f.map,m.mapTransform)),f.alphaMap&&(m.alphaMap.value=f.alphaMap,e(f.alphaMap,m.alphaMapTransform)),f.bumpMap&&(m.bumpMap.value=f.bumpMap,e(f.bumpMap,m.bumpMapTransform),m.bumpScale.value=f.bumpScale,f.side===qe&&(m.bumpScale.value*=-1)),f.normalMap&&(m.normalMap.value=f.normalMap,e(f.normalMap,m.normalMapTransform),m.normalScale.value.copy(f.normalScale),f.side===qe&&m.normalScale.value.negate()),f.displacementMap&&(m.displacementMap.value=f.displacementMap,e(f.displacementMap,m.displacementMapTransform),m.displacementScale.value=f.displacementScale,m.displacementBias.value=f.displacementBias),f.emissiveMap&&(m.emissiveMap.value=f.emissiveMap,e(f.emissiveMap,m.emissiveMapTransform)),f.specularMap&&(m.specularMap.value=f.specularMap,e(f.specularMap,m.specularMapTransform)),f.alphaTest>0&&(m.alphaTest.value=f.alphaTest);const T=t.get(f),E=T.envMap,x=T.envMapRotation;E&&(m.envMap.value=E,pi.copy(x),pi.x*=-1,pi.y*=-1,pi.z*=-1,E.isCubeTexture&&E.isRenderTargetTexture===!1&&(pi.y*=-1,pi.z*=-1),m.envMapRotation.value.setFromMatrix4(fx.makeRotationFromEuler(pi)),m.flipEnvMap.value=E.isCubeTexture&&E.isRenderTargetTexture===!1?-1:1,m.reflectivity.value=f.reflectivity,m.ior.value=f.ior,m.refractionRatio.value=f.refractionRatio),f.lightMap&&(m.lightMap.value=f.lightMap,m.lightMapIntensity.value=f.lightMapIntensity,e(f.lightMap,m.lightMapTransform)),f.aoMap&&(m.aoMap.value=f.aoMap,m.aoMapIntensity.value=f.aoMapIntensity,e(f.aoMap,m.aoMapTransform))}function o(m,f){m.diffuse.value.copy(f.color),m.opacity.value=f.opacity,f.map&&(m.map.value=f.map,e(f.map,m.mapTransform))}function a(m,f){m.dashSize.value=f.dashSize,m.totalSize.value=f.dashSize+f.gapSize,m.scale.value=f.scale}function c(m,f,T,E){m.diffuse.value.copy(f.color),m.opacity.value=f.opacity,m.size.value=f.size*T,m.scale.value=E*.5,f.map&&(m.map.value=f.map,e(f.map,m.uvTransform)),f.alphaMap&&(m.alphaMap.value=f.alphaMap,e(f.alphaMap,m.alphaMapTransform)),f.alphaTest>0&&(m.alphaTest.value=f.alphaTest)}function l(m,f){m.diffuse.value.copy(f.color),m.opacity.value=f.opacity,m.rotation.value=f.rotation,f.map&&(m.map.value=f.map,e(f.map,m.mapTransform)),f.alphaMap&&(m.alphaMap.value=f.alphaMap,e(f.alphaMap,m.alphaMapTransform)),f.alphaTest>0&&(m.alphaTest.value=f.alphaTest)}function u(m,f){m.specular.value.copy(f.specular),m.shininess.value=Math.max(f.shininess,1e-4)}function h(m,f){f.gradientMap&&(m.gradientMap.value=f.gradientMap)}function d(m,f){m.metalness.value=f.metalness,f.metalnessMap&&(m.metalnessMap.value=f.metalnessMap,e(f.metalnessMap,m.metalnessMapTransform)),m.roughness.value=f.roughness,f.roughnessMap&&(m.roughnessMap.value=f.roughnessMap,e(f.roughnessMap,m.roughnessMapTransform)),f.envMap&&(m.envMapIntensity.value=f.envMapIntensity)}function p(m,f,T){m.ior.value=f.ior,f.sheen>0&&(m.sheenColor.value.copy(f.sheenColor).multiplyScalar(f.sheen),m.sheenRoughness.value=f.sheenRoughness,f.sheenColorMap&&(m.sheenColorMap.value=f.sheenColorMap,e(f.sheenColorMap,m.sheenColorMapTransform)),f.sheenRoughnessMap&&(m.sheenRoughnessMap.value=f.sheenRoughnessMap,e(f.sheenRoughnessMap,m.sheenRoughnessMapTransform))),f.clearcoat>0&&(m.clearcoat.value=f.clearcoat,m.clearcoatRoughness.value=f.clearcoatRoughness,f.clearcoatMap&&(m.clearcoatMap.value=f.clearcoatMap,e(f.clearcoatMap,m.clearcoatMapTransform)),f.clearcoatRoughnessMap&&(m.clearcoatRoughnessMap.value=f.clearcoatRoughnessMap,e(f.clearcoatRoughnessMap,m.clearcoatRoughnessMapTransform)),f.clearcoatNormalMap&&(m.clearcoatNormalMap.value=f.clearcoatNormalMap,e(f.clearcoatNormalMap,m.clearcoatNormalMapTransform),m.clearcoatNormalScale.value.copy(f.clearcoatNormalScale),f.side===qe&&m.clearcoatNormalScale.value.negate())),f.dispersion>0&&(m.dispersion.value=f.dispersion),f.iridescence>0&&(m.iridescence.value=f.iridescence,m.iridescenceIOR.value=f.iridescenceIOR,m.iridescenceThicknessMinimum.value=f.iridescenceThicknessRange[0],m.iridescenceThicknessMaximum.value=f.iridescenceThicknessRange[1],f.iridescenceMap&&(m.iridescenceMap.value=f.iridescenceMap,e(f.iridescenceMap,m.iridescenceMapTransform)),f.iridescenceThicknessMap&&(m.iridescenceThicknessMap.value=f.iridescenceThicknessMap,e(f.iridescenceThicknessMap,m.iridescenceThicknessMapTransform))),f.transmission>0&&(m.transmission.value=f.transmission,m.transmissionSamplerMap.value=T.texture,m.transmissionSamplerSize.value.set(T.width,T.height),f.transmissionMap&&(m.transmissionMap.value=f.transmissionMap,e(f.transmissionMap,m.transmissionMapTransform)),m.thickness.value=f.thickness,f.thicknessMap&&(m.thicknessMap.value=f.thicknessMap,e(f.thicknessMap,m.thicknessMapTransform)),m.attenuationDistance.value=f.attenuationDistance,m.attenuationColor.value.copy(f.attenuationColor)),f.anisotropy>0&&(m.anisotropyVector.value.set(f.anisotropy*Math.cos(f.anisotropyRotation),f.anisotropy*Math.sin(f.anisotropyRotation)),f.anisotropyMap&&(m.anisotropyMap.value=f.anisotropyMap,e(f.anisotropyMap,m.anisotropyMapTransform))),m.specularIntensity.value=f.specularIntensity,m.specularColor.value.copy(f.specularColor),f.specularColorMap&&(m.specularColorMap.value=f.specularColorMap,e(f.specularColorMap,m.specularColorMapTransform)),f.specularIntensityMap&&(m.specularIntensityMap.value=f.specularIntensityMap,e(f.specularIntensityMap,m.specularIntensityMapTransform))}function _(m,f){f.matcap&&(m.matcap.value=f.matcap)}function g(m,f){const T=t.get(f).light;m.referencePosition.value.setFromMatrixPosition(T.matrixWorld),m.nearDistance.value=T.shadow.camera.near,m.farDistance.value=T.shadow.camera.far}return{refreshFogUniforms:n,refreshMaterialUniforms:s}}function mx(i,t,e,n){let s={},r={},o=[];const a=i.getParameter(i.MAX_UNIFORM_BUFFER_BINDINGS);function c(T,E){const x=E.program;n.uniformBlockBinding(T,x)}function l(T,E){let x=s[T.id];x===void 0&&(_(T),x=u(T),s[T.id]=x,T.addEventListener("dispose",m));const C=E.program;n.updateUBOMapping(T,C);const R=t.render.frame;r[T.id]!==R&&(d(T),r[T.id]=R)}function u(T){const E=h();T.__bindingPointIndex=E;const x=i.createBuffer(),C=T.__size,R=T.usage;return i.bindBuffer(i.UNIFORM_BUFFER,x),i.bufferData(i.UNIFORM_BUFFER,C,R),i.bindBuffer(i.UNIFORM_BUFFER,null),i.bindBufferBase(i.UNIFORM_BUFFER,E,x),x}function h(){for(let T=0;T<a;T++)if(o.indexOf(T)===-1)return o.push(T),T;return console.error("THREE.WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function d(T){const E=s[T.id],x=T.uniforms,C=T.__cache;i.bindBuffer(i.UNIFORM_BUFFER,E);for(let R=0,L=x.length;R<L;R++){const I=Array.isArray(x[R])?x[R]:[x[R]];for(let y=0,w=I.length;y<w;y++){const S=I[y];if(p(S,R,y,C)===!0){const D=S.__offset,F=Array.isArray(S.value)?S.value:[S.value];let z=0;for(let X=0;X<F.length;X++){const W=F[X],J=g(W);typeof W=="number"||typeof W=="boolean"?(S.__data[0]=W,i.bufferSubData(i.UNIFORM_BUFFER,D+z,S.__data)):W.isMatrix3?(S.__data[0]=W.elements[0],S.__data[1]=W.elements[1],S.__data[2]=W.elements[2],S.__data[3]=0,S.__data[4]=W.elements[3],S.__data[5]=W.elements[4],S.__data[6]=W.elements[5],S.__data[7]=0,S.__data[8]=W.elements[6],S.__data[9]=W.elements[7],S.__data[10]=W.elements[8],S.__data[11]=0):(W.toArray(S.__data,z),z+=J.storage/Float32Array.BYTES_PER_ELEMENT)}i.bufferSubData(i.UNIFORM_BUFFER,D,S.__data)}}}i.bindBuffer(i.UNIFORM_BUFFER,null)}function p(T,E,x,C){const R=T.value,L=E+"_"+x;if(C[L]===void 0)return typeof R=="number"||typeof R=="boolean"?C[L]=R:C[L]=R.clone(),!0;{const I=C[L];if(typeof R=="number"||typeof R=="boolean"){if(I!==R)return C[L]=R,!0}else if(I.equals(R)===!1)return I.copy(R),!0}return!1}function _(T){const E=T.uniforms;let x=0;const C=16;for(let L=0,I=E.length;L<I;L++){const y=Array.isArray(E[L])?E[L]:[E[L]];for(let w=0,S=y.length;w<S;w++){const D=y[w],F=Array.isArray(D.value)?D.value:[D.value];for(let z=0,X=F.length;z<X;z++){const W=F[z],J=g(W),H=x%C,it=H%J.boundary,ht=H+it;x+=it,ht!==0&&C-ht<J.storage&&(x+=C-ht),D.__data=new Float32Array(J.storage/Float32Array.BYTES_PER_ELEMENT),D.__offset=x,x+=J.storage}}}const R=x%C;return R>0&&(x+=C-R),T.__size=x,T.__cache={},this}function g(T){const E={boundary:0,storage:0};return typeof T=="number"||typeof T=="boolean"?(E.boundary=4,E.storage=4):T.isVector2?(E.boundary=8,E.storage=8):T.isVector3||T.isColor?(E.boundary=16,E.storage=12):T.isVector4?(E.boundary=16,E.storage=16):T.isMatrix3?(E.boundary=48,E.storage=48):T.isMatrix4?(E.boundary=64,E.storage=64):T.isTexture?console.warn("THREE.WebGLRenderer: Texture samplers can not be part of an uniforms group."):console.warn("THREE.WebGLRenderer: Unsupported uniform value type.",T),E}function m(T){const E=T.target;E.removeEventListener("dispose",m);const x=o.indexOf(E.__bindingPointIndex);o.splice(x,1),i.deleteBuffer(s[E.id]),delete s[E.id],delete r[E.id]}function f(){for(const T in s)i.deleteBuffer(s[T]);o=[],s={},r={}}return{bind:c,update:l,dispose:f}}class gx{constructor(t={}){const{canvas:e=Hm(),context:n=null,depth:s=!0,stencil:r=!1,alpha:o=!1,antialias:a=!1,premultipliedAlpha:c=!0,preserveDrawingBuffer:l=!1,powerPreference:u="default",failIfMajorPerformanceCaveat:h=!1,reversedDepthBuffer:d=!1}=t;this.isWebGLRenderer=!0;let p;if(n!==null){if(typeof WebGLRenderingContext<"u"&&n instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");p=n.getContextAttributes().alpha}else p=o;const _=new Uint32Array(4),g=new Int32Array(4);let m=null,f=null;const T=[],E=[];this.domElement=e,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=ni,this.toneMappingExposure=1,this.transmissionResolutionScale=1;const x=this;let C=!1;this._outputColorSpace=ze;let R=0,L=0,I=null,y=-1,w=null;const S=new Xt,D=new Xt;let F=null;const z=new Vt(0);let X=0,W=e.width,J=e.height,H=1,it=null,ht=null;const vt=new Xt(0,0,W,J),Ft=new Xt(0,0,W,J);let se=!1;const jt=new Dl;let Y=!1,lt=!1;const st=new Jt,Et=new P,Tt=new Xt,It={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0};let ve=!1;function Wt(){return I===null?H:1}let U=n;function oe(b,O){return e.getContext(b,O)}try{const b={alpha:!0,depth:s,stencil:r,antialias:a,premultipliedAlpha:c,preserveDrawingBuffer:l,powerPreference:u,failIfMajorPerformanceCaveat:h};if("setAttribute"in e&&e.setAttribute("data-engine",`three.js r${Sl}`),e.addEventListener("webglcontextlost",at,!1),e.addEventListener("webglcontextrestored",pt,!1),e.addEventListener("webglcontextcreationerror",Q,!1),U===null){const O="webgl2";if(U=oe(O,b),U===null)throw oe(O)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}}catch(b){throw console.error("THREE.WebGLRenderer: "+b.message),b}let Rt,Kt,bt,fe,mt,kt,Te,Me,A,v,k,q,Z,$,St,rt,Mt,xt,et,dt,Lt,yt,ct,Ot;function N(){Rt=new Tv(U),Rt.init(),yt=new lx(U,Rt),Kt=new Mv(U,Rt,t,yt),bt=new ax(U,Rt),Kt.reversedDepthBuffer&&d&&bt.buffers.depth.setReversed(!0),fe=new Cv(U),mt=new YM,kt=new ox(U,Rt,bt,mt,Kt,yt,fe),Te=new yv(x),Me=new Ev(x),A=new Ng(U),ct=new _v(U,A),v=new Av(U,A,fe,ct),k=new Lv(U,v,A,fe),et=new Pv(U,Kt,kt),rt=new xv(mt),q=new $M(x,Te,Me,Rt,Kt,ct,rt),Z=new px(x,mt),$=new jM,St=new ex(Rt),xt=new gv(x,Te,Me,bt,k,p,c),Mt=new sx(x,k,Kt),Ot=new mx(U,fe,Kt,bt),dt=new vv(U,Rt,fe),Lt=new Rv(U,Rt,fe),fe.programs=q.programs,x.capabilities=Kt,x.extensions=Rt,x.properties=mt,x.renderLists=$,x.shadowMap=Mt,x.state=bt,x.info=fe}N();const nt=new dx(x,U);this.xr=nt,this.getContext=function(){return U},this.getContextAttributes=function(){return U.getContextAttributes()},this.forceContextLoss=function(){const b=Rt.get("WEBGL_lose_context");b&&b.loseContext()},this.forceContextRestore=function(){const b=Rt.get("WEBGL_lose_context");b&&b.restoreContext()},this.getPixelRatio=function(){return H},this.setPixelRatio=function(b){b!==void 0&&(H=b,this.setSize(W,J,!1))},this.getSize=function(b){return b.set(W,J)},this.setSize=function(b,O,G=!0){if(nt.isPresenting){console.warn("THREE.WebGLRenderer: Can't change size while VR device is presenting.");return}W=b,J=O,e.width=Math.floor(b*H),e.height=Math.floor(O*H),G===!0&&(e.style.width=b+"px",e.style.height=O+"px"),this.setViewport(0,0,b,O)},this.getDrawingBufferSize=function(b){return b.set(W*H,J*H).floor()},this.setDrawingBufferSize=function(b,O,G){W=b,J=O,H=G,e.width=Math.floor(b*G),e.height=Math.floor(O*G),this.setViewport(0,0,b,O)},this.getCurrentViewport=function(b){return b.copy(S)},this.getViewport=function(b){return b.copy(vt)},this.setViewport=function(b,O,G,V){b.isVector4?vt.set(b.x,b.y,b.z,b.w):vt.set(b,O,G,V),bt.viewport(S.copy(vt).multiplyScalar(H).round())},this.getScissor=function(b){return b.copy(Ft)},this.setScissor=function(b,O,G,V){b.isVector4?Ft.set(b.x,b.y,b.z,b.w):Ft.set(b,O,G,V),bt.scissor(D.copy(Ft).multiplyScalar(H).round())},this.getScissorTest=function(){return se},this.setScissorTest=function(b){bt.setScissorTest(se=b)},this.setOpaqueSort=function(b){it=b},this.setTransparentSort=function(b){ht=b},this.getClearColor=function(b){return b.copy(xt.getClearColor())},this.setClearColor=function(){xt.setClearColor(...arguments)},this.getClearAlpha=function(){return xt.getClearAlpha()},this.setClearAlpha=function(){xt.setClearAlpha(...arguments)},this.clear=function(b=!0,O=!0,G=!0){let V=0;if(b){let B=!1;if(I!==null){const tt=I.texture.format;B=tt===Cl||tt===Rl||tt===Al}if(B){const tt=I.texture.type,ut=tt===Tn||tt===wi||tt===Ws||tt===Xs||tt===wl||tt===El,gt=xt.getClearColor(),ft=xt.getClearAlpha(),Pt=gt.r,Ut=gt.g,At=gt.b;ut?(_[0]=Pt,_[1]=Ut,_[2]=At,_[3]=ft,U.clearBufferuiv(U.COLOR,0,_)):(g[0]=Pt,g[1]=Ut,g[2]=At,g[3]=ft,U.clearBufferiv(U.COLOR,0,g))}else V|=U.COLOR_BUFFER_BIT}O&&(V|=U.DEPTH_BUFFER_BIT),G&&(V|=U.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),U.clear(V)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){e.removeEventListener("webglcontextlost",at,!1),e.removeEventListener("webglcontextrestored",pt,!1),e.removeEventListener("webglcontextcreationerror",Q,!1),xt.dispose(),$.dispose(),St.dispose(),mt.dispose(),Te.dispose(),Me.dispose(),k.dispose(),ct.dispose(),Ot.dispose(),q.dispose(),nt.dispose(),nt.removeEventListener("sessionstart",mn),nt.removeEventListener("sessionend",Gl),ai.stop()};function at(b){b.preventDefault(),console.log("THREE.WebGLRenderer: Context Lost."),C=!0}function pt(){console.log("THREE.WebGLRenderer: Context Restored."),C=!1;const b=fe.autoReset,O=Mt.enabled,G=Mt.autoUpdate,V=Mt.needsUpdate,B=Mt.type;N(),fe.autoReset=b,Mt.enabled=O,Mt.autoUpdate=G,Mt.needsUpdate=V,Mt.type=B}function Q(b){console.error("THREE.WebGLRenderer: A WebGL context could not be created. Reason: ",b.statusMessage)}function j(b){const O=b.target;O.removeEventListener("dispose",j),_t(O)}function _t(b){Nt(b),mt.remove(b)}function Nt(b){const O=mt.get(b).programs;O!==void 0&&(O.forEach(function(G){q.releaseProgram(G)}),b.isShaderMaterial&&q.releaseShaderCache(b))}this.renderBufferDirect=function(b,O,G,V,B,tt){O===null&&(O=It);const ut=B.isMesh&&B.matrixWorld.determinant()<0,gt=dd(b,O,G,V,B);bt.setMaterial(V,ut);let ft=G.index,Pt=1;if(V.wireframe===!0){if(ft=v.getWireframeAttribute(G),ft===void 0)return;Pt=2}const Ut=G.drawRange,At=G.attributes.position;let Gt=Ut.start*Pt,te=(Ut.start+Ut.count)*Pt;tt!==null&&(Gt=Math.max(Gt,tt.start*Pt),te=Math.min(te,(tt.start+tt.count)*Pt)),ft!==null?(Gt=Math.max(Gt,0),te=Math.min(te,ft.count)):At!=null&&(Gt=Math.max(Gt,0),te=Math.min(te,At.count));const ge=te-Gt;if(ge<0||ge===1/0)return;ct.setup(B,V,gt,G,ft);let ue,re=dt;if(ft!==null&&(ue=A.get(ft),re=Lt,re.setIndex(ue)),B.isMesh)V.wireframe===!0?(bt.setLineWidth(V.wireframeLinewidth*Wt()),re.setMode(U.LINES)):re.setMode(U.TRIANGLES);else if(B.isLine){let Ct=V.linewidth;Ct===void 0&&(Ct=1),bt.setLineWidth(Ct*Wt()),B.isLineSegments?re.setMode(U.LINES):B.isLineLoop?re.setMode(U.LINE_LOOP):re.setMode(U.LINE_STRIP)}else B.isPoints?re.setMode(U.POINTS):B.isSprite&&re.setMode(U.TRIANGLES);if(B.isBatchedMesh)if(B._multiDrawInstances!==null)os("THREE.WebGLRenderer: renderMultiDrawInstances has been deprecated and will be removed in r184. Append to renderMultiDraw arguments and use indirection."),re.renderMultiDrawInstances(B._multiDrawStarts,B._multiDrawCounts,B._multiDrawCount,B._multiDrawInstances);else if(Rt.get("WEBGL_multi_draw"))re.renderMultiDraw(B._multiDrawStarts,B._multiDrawCounts,B._multiDrawCount);else{const Ct=B._multiDrawStarts,pe=B._multiDrawCounts,$t=B._multiDrawCount,je=ft?A.get(ft).bytesPerElement:1,Ri=mt.get(V).currentProgram.getUniforms();for(let Ke=0;Ke<$t;Ke++)Ri.setValue(U,"_gl_DrawID",Ke),re.render(Ct[Ke]/je,pe[Ke])}else if(B.isInstancedMesh)re.renderInstances(Gt,ge,B.count);else if(G.isInstancedBufferGeometry){const Ct=G._maxInstanceCount!==void 0?G._maxInstanceCount:1/0,pe=Math.min(G.instanceCount,Ct);re.renderInstances(Gt,ge,pe)}else re.render(Gt,ge)};function le(b,O,G){b.transparent===!0&&b.side===dn&&b.forceSinglePass===!1?(b.side=qe,b.needsUpdate=!0,tr(b,O,G),b.side=si,b.needsUpdate=!0,tr(b,O,G),b.side=dn):tr(b,O,G)}this.compile=function(b,O,G=null){G===null&&(G=b),f=St.get(G),f.init(O),E.push(f),G.traverseVisible(function(B){B.isLight&&B.layers.test(O.layers)&&(f.pushLight(B),B.castShadow&&f.pushShadow(B))}),b!==G&&b.traverseVisible(function(B){B.isLight&&B.layers.test(O.layers)&&(f.pushLight(B),B.castShadow&&f.pushShadow(B))}),f.setupLights();const V=new Set;return b.traverse(function(B){if(!(B.isMesh||B.isPoints||B.isLine||B.isSprite))return;const tt=B.material;if(tt)if(Array.isArray(tt))for(let ut=0;ut<tt.length;ut++){const gt=tt[ut];le(gt,G,B),V.add(gt)}else le(tt,G,B),V.add(tt)}),f=E.pop(),V},this.compileAsync=function(b,O,G=null){const V=this.compile(b,O,G);return new Promise(B=>{function tt(){if(V.forEach(function(ut){mt.get(ut).currentProgram.isReady()&&V.delete(ut)}),V.size===0){B(b);return}setTimeout(tt,10)}Rt.get("KHR_parallel_shader_compile")!==null?tt():setTimeout(tt,10)})};let Zt=null;function Cn(b){Zt&&Zt(b)}function mn(){ai.stop()}function Gl(){ai.start()}const ai=new Ku;ai.setAnimationLoop(Cn),typeof self<"u"&&ai.setContext(self),this.setAnimationLoop=function(b){Zt=b,nt.setAnimationLoop(b),b===null?ai.stop():ai.start()},nt.addEventListener("sessionstart",mn),nt.addEventListener("sessionend",Gl),this.render=function(b,O){if(O!==void 0&&O.isCamera!==!0){console.error("THREE.WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(C===!0)return;if(b.matrixWorldAutoUpdate===!0&&b.updateMatrixWorld(),O.parent===null&&O.matrixWorldAutoUpdate===!0&&O.updateMatrixWorld(),nt.enabled===!0&&nt.isPresenting===!0&&(nt.cameraAutoUpdate===!0&&nt.updateCamera(O),O=nt.getCamera()),b.isScene===!0&&b.onBeforeRender(x,b,O,I),f=St.get(b,E.length),f.init(O),E.push(f),st.multiplyMatrices(O.projectionMatrix,O.matrixWorldInverse),jt.setFromProjectionMatrix(st,wn,O.reversedDepth),lt=this.localClippingEnabled,Y=rt.init(this.clippingPlanes,lt),m=$.get(b,T.length),m.init(),T.push(m),nt.enabled===!0&&nt.isPresenting===!0){const tt=x.xr.getDepthSensingMesh();tt!==null&&ma(tt,O,-1/0,x.sortObjects)}ma(b,O,0,x.sortObjects),m.finish(),x.sortObjects===!0&&m.sort(it,ht),ve=nt.enabled===!1||nt.isPresenting===!1||nt.hasDepthSensing()===!1,ve&&xt.addToRenderList(m,b),this.info.render.frame++,Y===!0&&rt.beginShadows();const G=f.state.shadowsArray;Mt.render(G,b,O),Y===!0&&rt.endShadows(),this.info.autoReset===!0&&this.info.reset();const V=m.opaque,B=m.transmissive;if(f.setupLights(),O.isArrayCamera){const tt=O.cameras;if(B.length>0)for(let ut=0,gt=tt.length;ut<gt;ut++){const ft=tt[ut];Wl(V,B,b,ft)}ve&&xt.render(b);for(let ut=0,gt=tt.length;ut<gt;ut++){const ft=tt[ut];Vl(m,b,ft,ft.viewport)}}else B.length>0&&Wl(V,B,b,O),ve&&xt.render(b),Vl(m,b,O);I!==null&&L===0&&(kt.updateMultisampleRenderTarget(I),kt.updateRenderTargetMipmap(I)),b.isScene===!0&&b.onAfterRender(x,b,O),ct.resetDefaultState(),y=-1,w=null,E.pop(),E.length>0?(f=E[E.length-1],Y===!0&&rt.setGlobalState(x.clippingPlanes,f.state.camera)):f=null,T.pop(),T.length>0?m=T[T.length-1]:m=null};function ma(b,O,G,V){if(b.visible===!1)return;if(b.layers.test(O.layers)){if(b.isGroup)G=b.renderOrder;else if(b.isLOD)b.autoUpdate===!0&&b.update(O);else if(b.isLight)f.pushLight(b),b.castShadow&&f.pushShadow(b);else if(b.isSprite){if(!b.frustumCulled||jt.intersectsSprite(b)){V&&Tt.setFromMatrixPosition(b.matrixWorld).applyMatrix4(st);const ut=k.update(b),gt=b.material;gt.visible&&m.push(b,ut,gt,G,Tt.z,null)}}else if((b.isMesh||b.isLine||b.isPoints)&&(!b.frustumCulled||jt.intersectsObject(b))){const ut=k.update(b),gt=b.material;if(V&&(b.boundingSphere!==void 0?(b.boundingSphere===null&&b.computeBoundingSphere(),Tt.copy(b.boundingSphere.center)):(ut.boundingSphere===null&&ut.computeBoundingSphere(),Tt.copy(ut.boundingSphere.center)),Tt.applyMatrix4(b.matrixWorld).applyMatrix4(st)),Array.isArray(gt)){const ft=ut.groups;for(let Pt=0,Ut=ft.length;Pt<Ut;Pt++){const At=ft[Pt],Gt=gt[At.materialIndex];Gt&&Gt.visible&&m.push(b,ut,Gt,G,Tt.z,At)}}else gt.visible&&m.push(b,ut,gt,G,Tt.z,null)}}const tt=b.children;for(let ut=0,gt=tt.length;ut<gt;ut++)ma(tt[ut],O,G,V)}function Vl(b,O,G,V){const B=b.opaque,tt=b.transmissive,ut=b.transparent;f.setupLightsView(G),Y===!0&&rt.setGlobalState(x.clippingPlanes,G),V&&bt.viewport(S.copy(V)),B.length>0&&Qs(B,O,G),tt.length>0&&Qs(tt,O,G),ut.length>0&&Qs(ut,O,G),bt.buffers.depth.setTest(!0),bt.buffers.depth.setMask(!0),bt.buffers.color.setMask(!0),bt.setPolygonOffset(!1)}function Wl(b,O,G,V){if((G.isScene===!0?G.overrideMaterial:null)!==null)return;f.state.transmissionRenderTarget[V.id]===void 0&&(f.state.transmissionRenderTarget[V.id]=new Ti(1,1,{generateMipmaps:!0,type:Rt.has("EXT_color_buffer_half_float")||Rt.has("EXT_color_buffer_float")?Ks:Tn,minFilter:Si,samples:4,stencilBuffer:r,resolveDepthBuffer:!1,resolveStencilBuffer:!1,colorSpace:qt.workingColorSpace}));const tt=f.state.transmissionRenderTarget[V.id],ut=V.viewport||S;tt.setSize(ut.z*x.transmissionResolutionScale,ut.w*x.transmissionResolutionScale);const gt=x.getRenderTarget(),ft=x.getActiveCubeFace(),Pt=x.getActiveMipmapLevel();x.setRenderTarget(tt),x.getClearColor(z),X=x.getClearAlpha(),X<1&&x.setClearColor(16777215,.5),x.clear(),ve&&xt.render(G);const Ut=x.toneMapping;x.toneMapping=ni;const At=V.viewport;if(V.viewport!==void 0&&(V.viewport=void 0),f.setupLightsView(V),Y===!0&&rt.setGlobalState(x.clippingPlanes,V),Qs(b,G,V),kt.updateMultisampleRenderTarget(tt),kt.updateRenderTargetMipmap(tt),Rt.has("WEBGL_multisampled_render_to_texture")===!1){let Gt=!1;for(let te=0,ge=O.length;te<ge;te++){const ue=O[te],re=ue.object,Ct=ue.geometry,pe=ue.material,$t=ue.group;if(pe.side===dn&&re.layers.test(V.layers)){const je=pe.side;pe.side=qe,pe.needsUpdate=!0,Xl(re,G,V,Ct,pe,$t),pe.side=je,pe.needsUpdate=!0,Gt=!0}}Gt===!0&&(kt.updateMultisampleRenderTarget(tt),kt.updateRenderTargetMipmap(tt))}x.setRenderTarget(gt,ft,Pt),x.setClearColor(z,X),At!==void 0&&(V.viewport=At),x.toneMapping=Ut}function Qs(b,O,G){const V=O.isScene===!0?O.overrideMaterial:null;for(let B=0,tt=b.length;B<tt;B++){const ut=b[B],gt=ut.object,ft=ut.geometry,Pt=ut.group;let Ut=ut.material;Ut.allowOverride===!0&&V!==null&&(Ut=V),gt.layers.test(G.layers)&&Xl(gt,O,G,ft,Ut,Pt)}}function Xl(b,O,G,V,B,tt){b.onBeforeRender(x,O,G,V,B,tt),b.modelViewMatrix.multiplyMatrices(G.matrixWorldInverse,b.matrixWorld),b.normalMatrix.getNormalMatrix(b.modelViewMatrix),B.onBeforeRender(x,O,G,V,b,tt),B.transparent===!0&&B.side===dn&&B.forceSinglePass===!1?(B.side=qe,B.needsUpdate=!0,x.renderBufferDirect(G,O,V,B,b,tt),B.side=si,B.needsUpdate=!0,x.renderBufferDirect(G,O,V,B,b,tt),B.side=dn):x.renderBufferDirect(G,O,V,B,b,tt),b.onAfterRender(x,O,G,V,B,tt)}function tr(b,O,G){O.isScene!==!0&&(O=It);const V=mt.get(b),B=f.state.lights,tt=f.state.shadowsArray,ut=B.state.version,gt=q.getParameters(b,B.state,tt,O,G),ft=q.getProgramCacheKey(gt);let Pt=V.programs;V.environment=b.isMeshStandardMaterial?O.environment:null,V.fog=O.fog,V.envMap=(b.isMeshStandardMaterial?Me:Te).get(b.envMap||V.environment),V.envMapRotation=V.environment!==null&&b.envMap===null?O.environmentRotation:b.envMapRotation,Pt===void 0&&(b.addEventListener("dispose",j),Pt=new Map,V.programs=Pt);let Ut=Pt.get(ft);if(Ut!==void 0){if(V.currentProgram===Ut&&V.lightsStateVersion===ut)return Yl(b,gt),Ut}else gt.uniforms=q.getUniforms(b),b.onBeforeCompile(gt,x),Ut=q.acquireProgram(gt,ft),Pt.set(ft,Ut),V.uniforms=gt.uniforms;const At=V.uniforms;return(!b.isShaderMaterial&&!b.isRawShaderMaterial||b.clipping===!0)&&(At.clippingPlanes=rt.uniform),Yl(b,gt),V.needsLights=pd(b),V.lightsStateVersion=ut,V.needsLights&&(At.ambientLightColor.value=B.state.ambient,At.lightProbe.value=B.state.probe,At.directionalLights.value=B.state.directional,At.directionalLightShadows.value=B.state.directionalShadow,At.spotLights.value=B.state.spot,At.spotLightShadows.value=B.state.spotShadow,At.rectAreaLights.value=B.state.rectArea,At.ltc_1.value=B.state.rectAreaLTC1,At.ltc_2.value=B.state.rectAreaLTC2,At.pointLights.value=B.state.point,At.pointLightShadows.value=B.state.pointShadow,At.hemisphereLights.value=B.state.hemi,At.directionalShadowMap.value=B.state.directionalShadowMap,At.directionalShadowMatrix.value=B.state.directionalShadowMatrix,At.spotShadowMap.value=B.state.spotShadowMap,At.spotLightMatrix.value=B.state.spotLightMatrix,At.spotLightMap.value=B.state.spotLightMap,At.pointShadowMap.value=B.state.pointShadowMap,At.pointShadowMatrix.value=B.state.pointShadowMatrix),V.currentProgram=Ut,V.uniformsList=null,Ut}function $l(b){if(b.uniformsList===null){const O=b.currentProgram.getUniforms();b.uniformsList=$r.seqWithValue(O.seq,b.uniforms)}return b.uniformsList}function Yl(b,O){const G=mt.get(b);G.outputColorSpace=O.outputColorSpace,G.batching=O.batching,G.batchingColor=O.batchingColor,G.instancing=O.instancing,G.instancingColor=O.instancingColor,G.instancingMorph=O.instancingMorph,G.skinning=O.skinning,G.morphTargets=O.morphTargets,G.morphNormals=O.morphNormals,G.morphColors=O.morphColors,G.morphTargetsCount=O.morphTargetsCount,G.numClippingPlanes=O.numClippingPlanes,G.numIntersection=O.numClipIntersection,G.vertexAlphas=O.vertexAlphas,G.vertexTangents=O.vertexTangents,G.toneMapping=O.toneMapping}function dd(b,O,G,V,B){O.isScene!==!0&&(O=It),kt.resetTextureUnits();const tt=O.fog,ut=V.isMeshStandardMaterial?O.environment:null,gt=I===null?x.outputColorSpace:I.isXRRenderTarget===!0?I.texture.colorSpace:ps,ft=(V.isMeshStandardMaterial?Me:Te).get(V.envMap||ut),Pt=V.vertexColors===!0&&!!G.attributes.color&&G.attributes.color.itemSize===4,Ut=!!G.attributes.tangent&&(!!V.normalMap||V.anisotropy>0),At=!!G.morphAttributes.position,Gt=!!G.morphAttributes.normal,te=!!G.morphAttributes.color;let ge=ni;V.toneMapped&&(I===null||I.isXRRenderTarget===!0)&&(ge=x.toneMapping);const ue=G.morphAttributes.position||G.morphAttributes.normal||G.morphAttributes.color,re=ue!==void 0?ue.length:0,Ct=mt.get(V),pe=f.state.lights;if(Y===!0&&(lt===!0||b!==w)){const ke=b===w&&V.id===y;rt.setState(V,b,ke)}let $t=!1;V.version===Ct.__version?(Ct.needsLights&&Ct.lightsStateVersion!==pe.state.version||Ct.outputColorSpace!==gt||B.isBatchedMesh&&Ct.batching===!1||!B.isBatchedMesh&&Ct.batching===!0||B.isBatchedMesh&&Ct.batchingColor===!0&&B.colorTexture===null||B.isBatchedMesh&&Ct.batchingColor===!1&&B.colorTexture!==null||B.isInstancedMesh&&Ct.instancing===!1||!B.isInstancedMesh&&Ct.instancing===!0||B.isSkinnedMesh&&Ct.skinning===!1||!B.isSkinnedMesh&&Ct.skinning===!0||B.isInstancedMesh&&Ct.instancingColor===!0&&B.instanceColor===null||B.isInstancedMesh&&Ct.instancingColor===!1&&B.instanceColor!==null||B.isInstancedMesh&&Ct.instancingMorph===!0&&B.morphTexture===null||B.isInstancedMesh&&Ct.instancingMorph===!1&&B.morphTexture!==null||Ct.envMap!==ft||V.fog===!0&&Ct.fog!==tt||Ct.numClippingPlanes!==void 0&&(Ct.numClippingPlanes!==rt.numPlanes||Ct.numIntersection!==rt.numIntersection)||Ct.vertexAlphas!==Pt||Ct.vertexTangents!==Ut||Ct.morphTargets!==At||Ct.morphNormals!==Gt||Ct.morphColors!==te||Ct.toneMapping!==ge||Ct.morphTargetsCount!==re)&&($t=!0):($t=!0,Ct.__version=V.version);let je=Ct.currentProgram;$t===!0&&(je=tr(V,O,B));let Ri=!1,Ke=!1,_s=!1;const me=je.getUniforms(),nn=Ct.uniforms;if(bt.useProgram(je.program)&&(Ri=!0,Ke=!0,_s=!0),V.id!==y&&(y=V.id,Ke=!0),Ri||w!==b){bt.buffers.depth.getReversed()&&b.reversedDepth!==!0&&(b._reversedDepth=!0,b.updateProjectionMatrix()),me.setValue(U,"projectionMatrix",b.projectionMatrix),me.setValue(U,"viewMatrix",b.matrixWorldInverse);const We=me.map.cameraPosition;We!==void 0&&We.setValue(U,Et.setFromMatrixPosition(b.matrixWorld)),Kt.logarithmicDepthBuffer&&me.setValue(U,"logDepthBufFC",2/(Math.log(b.far+1)/Math.LN2)),(V.isMeshPhongMaterial||V.isMeshToonMaterial||V.isMeshLambertMaterial||V.isMeshBasicMaterial||V.isMeshStandardMaterial||V.isShaderMaterial)&&me.setValue(U,"isOrthographic",b.isOrthographicCamera===!0),w!==b&&(w=b,Ke=!0,_s=!0)}if(B.isSkinnedMesh){me.setOptional(U,B,"bindMatrix"),me.setOptional(U,B,"bindMatrixInverse");const ke=B.skeleton;ke&&(ke.boneTexture===null&&ke.computeBoneTexture(),me.setValue(U,"boneTexture",ke.boneTexture,kt))}B.isBatchedMesh&&(me.setOptional(U,B,"batchingTexture"),me.setValue(U,"batchingTexture",B._matricesTexture,kt),me.setOptional(U,B,"batchingIdTexture"),me.setValue(U,"batchingIdTexture",B._indirectTexture,kt),me.setOptional(U,B,"batchingColorTexture"),B._colorsTexture!==null&&me.setValue(U,"batchingColorTexture",B._colorsTexture,kt));const sn=G.morphAttributes;if((sn.position!==void 0||sn.normal!==void 0||sn.color!==void 0)&&et.update(B,G,je),(Ke||Ct.receiveShadow!==B.receiveShadow)&&(Ct.receiveShadow=B.receiveShadow,me.setValue(U,"receiveShadow",B.receiveShadow)),V.isMeshGouraudMaterial&&V.envMap!==null&&(nn.envMap.value=ft,nn.flipEnvMap.value=ft.isCubeTexture&&ft.isRenderTargetTexture===!1?-1:1),V.isMeshStandardMaterial&&V.envMap===null&&O.environment!==null&&(nn.envMapIntensity.value=O.environmentIntensity),Ke&&(me.setValue(U,"toneMappingExposure",x.toneMappingExposure),Ct.needsLights&&fd(nn,_s),tt&&V.fog===!0&&Z.refreshFogUniforms(nn,tt),Z.refreshMaterialUniforms(nn,V,H,J,f.state.transmissionRenderTarget[b.id]),$r.upload(U,$l(Ct),nn,kt)),V.isShaderMaterial&&V.uniformsNeedUpdate===!0&&($r.upload(U,$l(Ct),nn,kt),V.uniformsNeedUpdate=!1),V.isSpriteMaterial&&me.setValue(U,"center",B.center),me.setValue(U,"modelViewMatrix",B.modelViewMatrix),me.setValue(U,"normalMatrix",B.normalMatrix),me.setValue(U,"modelMatrix",B.matrixWorld),V.isShaderMaterial||V.isRawShaderMaterial){const ke=V.uniformsGroups;for(let We=0,ga=ke.length;We<ga;We++){const oi=ke[We];Ot.update(oi,je),Ot.bind(oi,je)}}return je}function fd(b,O){b.ambientLightColor.needsUpdate=O,b.lightProbe.needsUpdate=O,b.directionalLights.needsUpdate=O,b.directionalLightShadows.needsUpdate=O,b.pointLights.needsUpdate=O,b.pointLightShadows.needsUpdate=O,b.spotLights.needsUpdate=O,b.spotLightShadows.needsUpdate=O,b.rectAreaLights.needsUpdate=O,b.hemisphereLights.needsUpdate=O}function pd(b){return b.isMeshLambertMaterial||b.isMeshToonMaterial||b.isMeshPhongMaterial||b.isMeshStandardMaterial||b.isShadowMaterial||b.isShaderMaterial&&b.lights===!0}this.getActiveCubeFace=function(){return R},this.getActiveMipmapLevel=function(){return L},this.getRenderTarget=function(){return I},this.setRenderTargetTextures=function(b,O,G){const V=mt.get(b);V.__autoAllocateDepthBuffer=b.resolveDepthBuffer===!1,V.__autoAllocateDepthBuffer===!1&&(V.__useRenderToTexture=!1),mt.get(b.texture).__webglTexture=O,mt.get(b.depthTexture).__webglTexture=V.__autoAllocateDepthBuffer?void 0:G,V.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(b,O){const G=mt.get(b);G.__webglFramebuffer=O,G.__useDefaultFramebuffer=O===void 0};const md=U.createFramebuffer();this.setRenderTarget=function(b,O=0,G=0){I=b,R=O,L=G;let V=!0,B=null,tt=!1,ut=!1;if(b){const ft=mt.get(b);if(ft.__useDefaultFramebuffer!==void 0)bt.bindFramebuffer(U.FRAMEBUFFER,null),V=!1;else if(ft.__webglFramebuffer===void 0)kt.setupRenderTarget(b);else if(ft.__hasExternalTextures)kt.rebindTextures(b,mt.get(b.texture).__webglTexture,mt.get(b.depthTexture).__webglTexture);else if(b.depthBuffer){const At=b.depthTexture;if(ft.__boundDepthTexture!==At){if(At!==null&&mt.has(At)&&(b.width!==At.image.width||b.height!==At.image.height))throw new Error("WebGLRenderTarget: Attached DepthTexture is initialized to the incorrect size.");kt.setupDepthRenderbuffer(b)}}const Pt=b.texture;(Pt.isData3DTexture||Pt.isDataArrayTexture||Pt.isCompressedArrayTexture)&&(ut=!0);const Ut=mt.get(b).__webglFramebuffer;b.isWebGLCubeRenderTarget?(Array.isArray(Ut[O])?B=Ut[O][G]:B=Ut[O],tt=!0):b.samples>0&&kt.useMultisampledRTT(b)===!1?B=mt.get(b).__webglMultisampledFramebuffer:Array.isArray(Ut)?B=Ut[G]:B=Ut,S.copy(b.viewport),D.copy(b.scissor),F=b.scissorTest}else S.copy(vt).multiplyScalar(H).floor(),D.copy(Ft).multiplyScalar(H).floor(),F=se;if(G!==0&&(B=md),bt.bindFramebuffer(U.FRAMEBUFFER,B)&&V&&bt.drawBuffers(b,B),bt.viewport(S),bt.scissor(D),bt.setScissorTest(F),tt){const ft=mt.get(b.texture);U.framebufferTexture2D(U.FRAMEBUFFER,U.COLOR_ATTACHMENT0,U.TEXTURE_CUBE_MAP_POSITIVE_X+O,ft.__webglTexture,G)}else if(ut){const ft=O;for(let Pt=0;Pt<b.textures.length;Pt++){const Ut=mt.get(b.textures[Pt]);U.framebufferTextureLayer(U.FRAMEBUFFER,U.COLOR_ATTACHMENT0+Pt,Ut.__webglTexture,G,ft)}}else if(b!==null&&G!==0){const ft=mt.get(b.texture);U.framebufferTexture2D(U.FRAMEBUFFER,U.COLOR_ATTACHMENT0,U.TEXTURE_2D,ft.__webglTexture,G)}y=-1},this.readRenderTargetPixels=function(b,O,G,V,B,tt,ut,gt=0){if(!(b&&b.isWebGLRenderTarget)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let ft=mt.get(b).__webglFramebuffer;if(b.isWebGLCubeRenderTarget&&ut!==void 0&&(ft=ft[ut]),ft){bt.bindFramebuffer(U.FRAMEBUFFER,ft);try{const Pt=b.textures[gt],Ut=Pt.format,At=Pt.type;if(!Kt.textureFormatReadable(Ut)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(!Kt.textureTypeReadable(At)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}O>=0&&O<=b.width-V&&G>=0&&G<=b.height-B&&(b.textures.length>1&&U.readBuffer(U.COLOR_ATTACHMENT0+gt),U.readPixels(O,G,V,B,yt.convert(Ut),yt.convert(At),tt))}finally{const Pt=I!==null?mt.get(I).__webglFramebuffer:null;bt.bindFramebuffer(U.FRAMEBUFFER,Pt)}}},this.readRenderTargetPixelsAsync=async function(b,O,G,V,B,tt,ut,gt=0){if(!(b&&b.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let ft=mt.get(b).__webglFramebuffer;if(b.isWebGLCubeRenderTarget&&ut!==void 0&&(ft=ft[ut]),ft)if(O>=0&&O<=b.width-V&&G>=0&&G<=b.height-B){bt.bindFramebuffer(U.FRAMEBUFFER,ft);const Pt=b.textures[gt],Ut=Pt.format,At=Pt.type;if(!Kt.textureFormatReadable(Ut))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(!Kt.textureTypeReadable(At))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");const Gt=U.createBuffer();U.bindBuffer(U.PIXEL_PACK_BUFFER,Gt),U.bufferData(U.PIXEL_PACK_BUFFER,tt.byteLength,U.STREAM_READ),b.textures.length>1&&U.readBuffer(U.COLOR_ATTACHMENT0+gt),U.readPixels(O,G,V,B,yt.convert(Ut),yt.convert(At),0);const te=I!==null?mt.get(I).__webglFramebuffer:null;bt.bindFramebuffer(U.FRAMEBUFFER,te);const ge=U.fenceSync(U.SYNC_GPU_COMMANDS_COMPLETE,0);return U.flush(),await Gm(U,ge,4),U.bindBuffer(U.PIXEL_PACK_BUFFER,Gt),U.getBufferSubData(U.PIXEL_PACK_BUFFER,0,tt),U.deleteBuffer(Gt),U.deleteSync(ge),tt}else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")},this.copyFramebufferToTexture=function(b,O=null,G=0){const V=Math.pow(2,-G),B=Math.floor(b.image.width*V),tt=Math.floor(b.image.height*V),ut=O!==null?O.x:0,gt=O!==null?O.y:0;kt.setTexture2D(b,0),U.copyTexSubImage2D(U.TEXTURE_2D,G,0,0,ut,gt,B,tt),bt.unbindTexture()};const gd=U.createFramebuffer(),_d=U.createFramebuffer();this.copyTextureToTexture=function(b,O,G=null,V=null,B=0,tt=null){tt===null&&(B!==0?(os("WebGLRenderer: copyTextureToTexture function signature has changed to support src and dst mipmap levels."),tt=B,B=0):tt=0);let ut,gt,ft,Pt,Ut,At,Gt,te,ge;const ue=b.isCompressedTexture?b.mipmaps[tt]:b.image;if(G!==null)ut=G.max.x-G.min.x,gt=G.max.y-G.min.y,ft=G.isBox3?G.max.z-G.min.z:1,Pt=G.min.x,Ut=G.min.y,At=G.isBox3?G.min.z:0;else{const sn=Math.pow(2,-B);ut=Math.floor(ue.width*sn),gt=Math.floor(ue.height*sn),b.isDataArrayTexture?ft=ue.depth:b.isData3DTexture?ft=Math.floor(ue.depth*sn):ft=1,Pt=0,Ut=0,At=0}V!==null?(Gt=V.x,te=V.y,ge=V.z):(Gt=0,te=0,ge=0);const re=yt.convert(O.format),Ct=yt.convert(O.type);let pe;O.isData3DTexture?(kt.setTexture3D(O,0),pe=U.TEXTURE_3D):O.isDataArrayTexture||O.isCompressedArrayTexture?(kt.setTexture2DArray(O,0),pe=U.TEXTURE_2D_ARRAY):(kt.setTexture2D(O,0),pe=U.TEXTURE_2D),U.pixelStorei(U.UNPACK_FLIP_Y_WEBGL,O.flipY),U.pixelStorei(U.UNPACK_PREMULTIPLY_ALPHA_WEBGL,O.premultiplyAlpha),U.pixelStorei(U.UNPACK_ALIGNMENT,O.unpackAlignment);const $t=U.getParameter(U.UNPACK_ROW_LENGTH),je=U.getParameter(U.UNPACK_IMAGE_HEIGHT),Ri=U.getParameter(U.UNPACK_SKIP_PIXELS),Ke=U.getParameter(U.UNPACK_SKIP_ROWS),_s=U.getParameter(U.UNPACK_SKIP_IMAGES);U.pixelStorei(U.UNPACK_ROW_LENGTH,ue.width),U.pixelStorei(U.UNPACK_IMAGE_HEIGHT,ue.height),U.pixelStorei(U.UNPACK_SKIP_PIXELS,Pt),U.pixelStorei(U.UNPACK_SKIP_ROWS,Ut),U.pixelStorei(U.UNPACK_SKIP_IMAGES,At);const me=b.isDataArrayTexture||b.isData3DTexture,nn=O.isDataArrayTexture||O.isData3DTexture;if(b.isDepthTexture){const sn=mt.get(b),ke=mt.get(O),We=mt.get(sn.__renderTarget),ga=mt.get(ke.__renderTarget);bt.bindFramebuffer(U.READ_FRAMEBUFFER,We.__webglFramebuffer),bt.bindFramebuffer(U.DRAW_FRAMEBUFFER,ga.__webglFramebuffer);for(let oi=0;oi<ft;oi++)me&&(U.framebufferTextureLayer(U.READ_FRAMEBUFFER,U.COLOR_ATTACHMENT0,mt.get(b).__webglTexture,B,At+oi),U.framebufferTextureLayer(U.DRAW_FRAMEBUFFER,U.COLOR_ATTACHMENT0,mt.get(O).__webglTexture,tt,ge+oi)),U.blitFramebuffer(Pt,Ut,ut,gt,Gt,te,ut,gt,U.DEPTH_BUFFER_BIT,U.NEAREST);bt.bindFramebuffer(U.READ_FRAMEBUFFER,null),bt.bindFramebuffer(U.DRAW_FRAMEBUFFER,null)}else if(B!==0||b.isRenderTargetTexture||mt.has(b)){const sn=mt.get(b),ke=mt.get(O);bt.bindFramebuffer(U.READ_FRAMEBUFFER,gd),bt.bindFramebuffer(U.DRAW_FRAMEBUFFER,_d);for(let We=0;We<ft;We++)me?U.framebufferTextureLayer(U.READ_FRAMEBUFFER,U.COLOR_ATTACHMENT0,sn.__webglTexture,B,At+We):U.framebufferTexture2D(U.READ_FRAMEBUFFER,U.COLOR_ATTACHMENT0,U.TEXTURE_2D,sn.__webglTexture,B),nn?U.framebufferTextureLayer(U.DRAW_FRAMEBUFFER,U.COLOR_ATTACHMENT0,ke.__webglTexture,tt,ge+We):U.framebufferTexture2D(U.DRAW_FRAMEBUFFER,U.COLOR_ATTACHMENT0,U.TEXTURE_2D,ke.__webglTexture,tt),B!==0?U.blitFramebuffer(Pt,Ut,ut,gt,Gt,te,ut,gt,U.COLOR_BUFFER_BIT,U.NEAREST):nn?U.copyTexSubImage3D(pe,tt,Gt,te,ge+We,Pt,Ut,ut,gt):U.copyTexSubImage2D(pe,tt,Gt,te,Pt,Ut,ut,gt);bt.bindFramebuffer(U.READ_FRAMEBUFFER,null),bt.bindFramebuffer(U.DRAW_FRAMEBUFFER,null)}else nn?b.isDataTexture||b.isData3DTexture?U.texSubImage3D(pe,tt,Gt,te,ge,ut,gt,ft,re,Ct,ue.data):O.isCompressedArrayTexture?U.compressedTexSubImage3D(pe,tt,Gt,te,ge,ut,gt,ft,re,ue.data):U.texSubImage3D(pe,tt,Gt,te,ge,ut,gt,ft,re,Ct,ue):b.isDataTexture?U.texSubImage2D(U.TEXTURE_2D,tt,Gt,te,ut,gt,re,Ct,ue.data):b.isCompressedTexture?U.compressedTexSubImage2D(U.TEXTURE_2D,tt,Gt,te,ue.width,ue.height,re,ue.data):U.texSubImage2D(U.TEXTURE_2D,tt,Gt,te,ut,gt,re,Ct,ue);U.pixelStorei(U.UNPACK_ROW_LENGTH,$t),U.pixelStorei(U.UNPACK_IMAGE_HEIGHT,je),U.pixelStorei(U.UNPACK_SKIP_PIXELS,Ri),U.pixelStorei(U.UNPACK_SKIP_ROWS,Ke),U.pixelStorei(U.UNPACK_SKIP_IMAGES,_s),tt===0&&O.generateMipmaps&&U.generateMipmap(pe),bt.unbindTexture()},this.copyTextureToTexture3D=function(b,O,G=null,V=null,B=0){return os('WebGLRenderer: copyTextureToTexture3D function has been deprecated. Use "copyTextureToTexture" instead.'),this.copyTextureToTexture(b,O,G,V,B)},this.initRenderTarget=function(b){mt.get(b).__webglFramebuffer===void 0&&kt.setupRenderTarget(b)},this.initTexture=function(b){b.isCubeTexture?kt.setTextureCube(b,0):b.isData3DTexture?kt.setTexture3D(b,0):b.isDataArrayTexture||b.isCompressedArrayTexture?kt.setTexture2DArray(b,0):kt.setTexture2D(b,0),bt.unbindTexture()},this.resetState=function(){R=0,L=0,I=null,bt.reset(),ct.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return wn}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(t){this._outputColorSpace=t;const e=this.getContext();e.drawingBufferColorSpace=qt._getDrawingBufferColorSpace(t),e.unpackColorSpace=qt._getUnpackColorSpace()}}const Ih={type:"change"},kl={type:"start"},nd={type:"end"},Ur=new fa,Nh=new Zn,_x=Math.cos(70*Iu.DEG2RAD),Se=new P,Xe=2*Math.PI,ie={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},lo=1e-6;class vx extends Dg{constructor(t,e=null){super(t,e),this.state=ie.NONE,this.target=new P,this.cursor=new P,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.keyRotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"},this.mouseButtons={LEFT:rs.ROTATE,MIDDLE:rs.DOLLY,RIGHT:rs.PAN},this.touches={ONE:is.ROTATE,TWO:is.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._domElementKeyEvents=null,this._lastPosition=new P,this._lastQuaternion=new Ei,this._lastTargetPosition=new P,this._quat=new Ei().setFromUnitVectors(t.up,new P(0,1,0)),this._quatInverse=this._quat.clone().invert(),this._spherical=new oh,this._sphericalDelta=new oh,this._scale=1,this._panOffset=new P,this._rotateStart=new wt,this._rotateEnd=new wt,this._rotateDelta=new wt,this._panStart=new wt,this._panEnd=new wt,this._panDelta=new wt,this._dollyStart=new wt,this._dollyEnd=new wt,this._dollyDelta=new wt,this._dollyDirection=new P,this._mouse=new wt,this._performCursorZoom=!1,this._pointers=[],this._pointerPositions={},this._controlActive=!1,this._onPointerMove=xx.bind(this),this._onPointerDown=Mx.bind(this),this._onPointerUp=yx.bind(this),this._onContextMenu=Rx.bind(this),this._onMouseWheel=wx.bind(this),this._onKeyDown=Ex.bind(this),this._onTouchStart=Tx.bind(this),this._onTouchMove=Ax.bind(this),this._onMouseDown=Sx.bind(this),this._onMouseMove=bx.bind(this),this._interceptControlDown=Cx.bind(this),this._interceptControlUp=Px.bind(this),this.domElement!==null&&this.connect(this.domElement),this.update()}connect(t){super.connect(t),this.domElement.addEventListener("pointerdown",this._onPointerDown),this.domElement.addEventListener("pointercancel",this._onPointerUp),this.domElement.addEventListener("contextmenu",this._onContextMenu),this.domElement.addEventListener("wheel",this._onMouseWheel,{passive:!1}),this.domElement.getRootNode().addEventListener("keydown",this._interceptControlDown,{passive:!0,capture:!0}),this.domElement.style.touchAction="none"}disconnect(){this.domElement.removeEventListener("pointerdown",this._onPointerDown),this.domElement.removeEventListener("pointermove",this._onPointerMove),this.domElement.removeEventListener("pointerup",this._onPointerUp),this.domElement.removeEventListener("pointercancel",this._onPointerUp),this.domElement.removeEventListener("wheel",this._onMouseWheel),this.domElement.removeEventListener("contextmenu",this._onContextMenu),this.stopListenToKeyEvents(),this.domElement.getRootNode().removeEventListener("keydown",this._interceptControlDown,{capture:!0}),this.domElement.style.touchAction="auto"}dispose(){this.disconnect()}getPolarAngle(){return this._spherical.phi}getAzimuthalAngle(){return this._spherical.theta}getDistance(){return this.object.position.distanceTo(this.target)}listenToKeyEvents(t){t.addEventListener("keydown",this._onKeyDown),this._domElementKeyEvents=t}stopListenToKeyEvents(){this._domElementKeyEvents!==null&&(this._domElementKeyEvents.removeEventListener("keydown",this._onKeyDown),this._domElementKeyEvents=null)}saveState(){this.target0.copy(this.target),this.position0.copy(this.object.position),this.zoom0=this.object.zoom}reset(){this.target.copy(this.target0),this.object.position.copy(this.position0),this.object.zoom=this.zoom0,this.object.updateProjectionMatrix(),this.dispatchEvent(Ih),this.update(),this.state=ie.NONE}update(t=null){const e=this.object.position;Se.copy(e).sub(this.target),Se.applyQuaternion(this._quat),this._spherical.setFromVector3(Se),this.autoRotate&&this.state===ie.NONE&&this._rotateLeft(this._getAutoRotationAngle(t)),this.enableDamping?(this._spherical.theta+=this._sphericalDelta.theta*this.dampingFactor,this._spherical.phi+=this._sphericalDelta.phi*this.dampingFactor):(this._spherical.theta+=this._sphericalDelta.theta,this._spherical.phi+=this._sphericalDelta.phi);let n=this.minAzimuthAngle,s=this.maxAzimuthAngle;isFinite(n)&&isFinite(s)&&(n<-Math.PI?n+=Xe:n>Math.PI&&(n-=Xe),s<-Math.PI?s+=Xe:s>Math.PI&&(s-=Xe),n<=s?this._spherical.theta=Math.max(n,Math.min(s,this._spherical.theta)):this._spherical.theta=this._spherical.theta>(n+s)/2?Math.max(n,this._spherical.theta):Math.min(s,this._spherical.theta)),this._spherical.phi=Math.max(this.minPolarAngle,Math.min(this.maxPolarAngle,this._spherical.phi)),this._spherical.makeSafe(),this.enableDamping===!0?this.target.addScaledVector(this._panOffset,this.dampingFactor):this.target.add(this._panOffset),this.target.sub(this.cursor),this.target.clampLength(this.minTargetRadius,this.maxTargetRadius),this.target.add(this.cursor);let r=!1;if(this.zoomToCursor&&this._performCursorZoom||this.object.isOrthographicCamera)this._spherical.radius=this._clampDistance(this._spherical.radius);else{const o=this._spherical.radius;this._spherical.radius=this._clampDistance(this._spherical.radius*this._scale),r=o!=this._spherical.radius}if(Se.setFromSpherical(this._spherical),Se.applyQuaternion(this._quatInverse),e.copy(this.target).add(Se),this.object.lookAt(this.target),this.enableDamping===!0?(this._sphericalDelta.theta*=1-this.dampingFactor,this._sphericalDelta.phi*=1-this.dampingFactor,this._panOffset.multiplyScalar(1-this.dampingFactor)):(this._sphericalDelta.set(0,0,0),this._panOffset.set(0,0,0)),this.zoomToCursor&&this._performCursorZoom){let o=null;if(this.object.isPerspectiveCamera){const a=Se.length();o=this._clampDistance(a*this._scale);const c=a-o;this.object.position.addScaledVector(this._dollyDirection,c),this.object.updateMatrixWorld(),r=!!c}else if(this.object.isOrthographicCamera){const a=new P(this._mouse.x,this._mouse.y,0);a.unproject(this.object);const c=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),this.object.updateProjectionMatrix(),r=c!==this.object.zoom;const l=new P(this._mouse.x,this._mouse.y,0);l.unproject(this.object),this.object.position.sub(l).add(a),this.object.updateMatrixWorld(),o=Se.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),this.zoomToCursor=!1;o!==null&&(this.screenSpacePanning?this.target.set(0,0,-1).transformDirection(this.object.matrix).multiplyScalar(o).add(this.object.position):(Ur.origin.copy(this.object.position),Ur.direction.set(0,0,-1).transformDirection(this.object.matrix),Math.abs(this.object.up.dot(Ur.direction))<_x?this.object.lookAt(this.target):(Nh.setFromNormalAndCoplanarPoint(this.object.up,this.target),Ur.intersectPlane(Nh,this.target))))}else if(this.object.isOrthographicCamera){const o=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),o!==this.object.zoom&&(this.object.updateProjectionMatrix(),r=!0)}return this._scale=1,this._performCursorZoom=!1,r||this._lastPosition.distanceToSquared(this.object.position)>lo||8*(1-this._lastQuaternion.dot(this.object.quaternion))>lo||this._lastTargetPosition.distanceToSquared(this.target)>lo?(this.dispatchEvent(Ih),this._lastPosition.copy(this.object.position),this._lastQuaternion.copy(this.object.quaternion),this._lastTargetPosition.copy(this.target),!0):!1}_getAutoRotationAngle(t){return t!==null?Xe/60*this.autoRotateSpeed*t:Xe/60/60*this.autoRotateSpeed}_getZoomScale(t){const e=Math.abs(t*.01);return Math.pow(.95,this.zoomSpeed*e)}_rotateLeft(t){this._sphericalDelta.theta-=t}_rotateUp(t){this._sphericalDelta.phi-=t}_panLeft(t,e){Se.setFromMatrixColumn(e,0),Se.multiplyScalar(-t),this._panOffset.add(Se)}_panUp(t,e){this.screenSpacePanning===!0?Se.setFromMatrixColumn(e,1):(Se.setFromMatrixColumn(e,0),Se.crossVectors(this.object.up,Se)),Se.multiplyScalar(t),this._panOffset.add(Se)}_pan(t,e){const n=this.domElement;if(this.object.isPerspectiveCamera){const s=this.object.position;Se.copy(s).sub(this.target);let r=Se.length();r*=Math.tan(this.object.fov/2*Math.PI/180),this._panLeft(2*t*r/n.clientHeight,this.object.matrix),this._panUp(2*e*r/n.clientHeight,this.object.matrix)}else this.object.isOrthographicCamera?(this._panLeft(t*(this.object.right-this.object.left)/this.object.zoom/n.clientWidth,this.object.matrix),this._panUp(e*(this.object.top-this.object.bottom)/this.object.zoom/n.clientHeight,this.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),this.enablePan=!1)}_dollyOut(t){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale/=t:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),this.enableZoom=!1)}_dollyIn(t){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale*=t:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),this.enableZoom=!1)}_updateZoomParameters(t,e){if(!this.zoomToCursor)return;this._performCursorZoom=!0;const n=this.domElement.getBoundingClientRect(),s=t-n.left,r=e-n.top,o=n.width,a=n.height;this._mouse.x=s/o*2-1,this._mouse.y=-(r/a)*2+1,this._dollyDirection.set(this._mouse.x,this._mouse.y,1).unproject(this.object).sub(this.object.position).normalize()}_clampDistance(t){return Math.max(this.minDistance,Math.min(this.maxDistance,t))}_handleMouseDownRotate(t){this._rotateStart.set(t.clientX,t.clientY)}_handleMouseDownDolly(t){this._updateZoomParameters(t.clientX,t.clientX),this._dollyStart.set(t.clientX,t.clientY)}_handleMouseDownPan(t){this._panStart.set(t.clientX,t.clientY)}_handleMouseMoveRotate(t){this._rotateEnd.set(t.clientX,t.clientY),this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);const e=this.domElement;this._rotateLeft(Xe*this._rotateDelta.x/e.clientHeight),this._rotateUp(Xe*this._rotateDelta.y/e.clientHeight),this._rotateStart.copy(this._rotateEnd),this.update()}_handleMouseMoveDolly(t){this._dollyEnd.set(t.clientX,t.clientY),this._dollyDelta.subVectors(this._dollyEnd,this._dollyStart),this._dollyDelta.y>0?this._dollyOut(this._getZoomScale(this._dollyDelta.y)):this._dollyDelta.y<0&&this._dollyIn(this._getZoomScale(this._dollyDelta.y)),this._dollyStart.copy(this._dollyEnd),this.update()}_handleMouseMovePan(t){this._panEnd.set(t.clientX,t.clientY),this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd),this.update()}_handleMouseWheel(t){this._updateZoomParameters(t.clientX,t.clientY),t.deltaY<0?this._dollyIn(this._getZoomScale(t.deltaY)):t.deltaY>0&&this._dollyOut(this._getZoomScale(t.deltaY)),this.update()}_handleKeyDown(t){let e=!1;switch(t.code){case this.keys.UP:t.ctrlKey||t.metaKey||t.shiftKey?this.enableRotate&&this._rotateUp(Xe*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,this.keyPanSpeed),e=!0;break;case this.keys.BOTTOM:t.ctrlKey||t.metaKey||t.shiftKey?this.enableRotate&&this._rotateUp(-Xe*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,-this.keyPanSpeed),e=!0;break;case this.keys.LEFT:t.ctrlKey||t.metaKey||t.shiftKey?this.enableRotate&&this._rotateLeft(Xe*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(this.keyPanSpeed,0),e=!0;break;case this.keys.RIGHT:t.ctrlKey||t.metaKey||t.shiftKey?this.enableRotate&&this._rotateLeft(-Xe*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(-this.keyPanSpeed,0),e=!0;break}e&&(t.preventDefault(),this.update())}_handleTouchStartRotate(t){if(this._pointers.length===1)this._rotateStart.set(t.pageX,t.pageY);else{const e=this._getSecondPointerPosition(t),n=.5*(t.pageX+e.x),s=.5*(t.pageY+e.y);this._rotateStart.set(n,s)}}_handleTouchStartPan(t){if(this._pointers.length===1)this._panStart.set(t.pageX,t.pageY);else{const e=this._getSecondPointerPosition(t),n=.5*(t.pageX+e.x),s=.5*(t.pageY+e.y);this._panStart.set(n,s)}}_handleTouchStartDolly(t){const e=this._getSecondPointerPosition(t),n=t.pageX-e.x,s=t.pageY-e.y,r=Math.sqrt(n*n+s*s);this._dollyStart.set(0,r)}_handleTouchStartDollyPan(t){this.enableZoom&&this._handleTouchStartDolly(t),this.enablePan&&this._handleTouchStartPan(t)}_handleTouchStartDollyRotate(t){this.enableZoom&&this._handleTouchStartDolly(t),this.enableRotate&&this._handleTouchStartRotate(t)}_handleTouchMoveRotate(t){if(this._pointers.length==1)this._rotateEnd.set(t.pageX,t.pageY);else{const n=this._getSecondPointerPosition(t),s=.5*(t.pageX+n.x),r=.5*(t.pageY+n.y);this._rotateEnd.set(s,r)}this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);const e=this.domElement;this._rotateLeft(Xe*this._rotateDelta.x/e.clientHeight),this._rotateUp(Xe*this._rotateDelta.y/e.clientHeight),this._rotateStart.copy(this._rotateEnd)}_handleTouchMovePan(t){if(this._pointers.length===1)this._panEnd.set(t.pageX,t.pageY);else{const e=this._getSecondPointerPosition(t),n=.5*(t.pageX+e.x),s=.5*(t.pageY+e.y);this._panEnd.set(n,s)}this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd)}_handleTouchMoveDolly(t){const e=this._getSecondPointerPosition(t),n=t.pageX-e.x,s=t.pageY-e.y,r=Math.sqrt(n*n+s*s);this._dollyEnd.set(0,r),this._dollyDelta.set(0,Math.pow(this._dollyEnd.y/this._dollyStart.y,this.zoomSpeed)),this._dollyOut(this._dollyDelta.y),this._dollyStart.copy(this._dollyEnd);const o=(t.pageX+e.x)*.5,a=(t.pageY+e.y)*.5;this._updateZoomParameters(o,a)}_handleTouchMoveDollyPan(t){this.enableZoom&&this._handleTouchMoveDolly(t),this.enablePan&&this._handleTouchMovePan(t)}_handleTouchMoveDollyRotate(t){this.enableZoom&&this._handleTouchMoveDolly(t),this.enableRotate&&this._handleTouchMoveRotate(t)}_addPointer(t){this._pointers.push(t.pointerId)}_removePointer(t){delete this._pointerPositions[t.pointerId];for(let e=0;e<this._pointers.length;e++)if(this._pointers[e]==t.pointerId){this._pointers.splice(e,1);return}}_isTrackingPointer(t){for(let e=0;e<this._pointers.length;e++)if(this._pointers[e]==t.pointerId)return!0;return!1}_trackPointer(t){let e=this._pointerPositions[t.pointerId];e===void 0&&(e=new wt,this._pointerPositions[t.pointerId]=e),e.set(t.pageX,t.pageY)}_getSecondPointerPosition(t){const e=t.pointerId===this._pointers[0]?this._pointers[1]:this._pointers[0];return this._pointerPositions[e]}_customWheelEvent(t){const e=t.deltaMode,n={clientX:t.clientX,clientY:t.clientY,deltaY:t.deltaY};switch(e){case 1:n.deltaY*=16;break;case 2:n.deltaY*=100;break}return t.ctrlKey&&!this._controlActive&&(n.deltaY*=10),n}}function Mx(i){this.enabled!==!1&&(this._pointers.length===0&&(this.domElement.setPointerCapture(i.pointerId),this.domElement.addEventListener("pointermove",this._onPointerMove),this.domElement.addEventListener("pointerup",this._onPointerUp)),!this._isTrackingPointer(i)&&(this._addPointer(i),i.pointerType==="touch"?this._onTouchStart(i):this._onMouseDown(i)))}function xx(i){this.enabled!==!1&&(i.pointerType==="touch"?this._onTouchMove(i):this._onMouseMove(i))}function yx(i){switch(this._removePointer(i),this._pointers.length){case 0:this.domElement.releasePointerCapture(i.pointerId),this.domElement.removeEventListener("pointermove",this._onPointerMove),this.domElement.removeEventListener("pointerup",this._onPointerUp),this.dispatchEvent(nd),this.state=ie.NONE;break;case 1:const t=this._pointers[0],e=this._pointerPositions[t];this._onTouchStart({pointerId:t,pageX:e.x,pageY:e.y});break}}function Sx(i){let t;switch(i.button){case 0:t=this.mouseButtons.LEFT;break;case 1:t=this.mouseButtons.MIDDLE;break;case 2:t=this.mouseButtons.RIGHT;break;default:t=-1}switch(t){case rs.DOLLY:if(this.enableZoom===!1)return;this._handleMouseDownDolly(i),this.state=ie.DOLLY;break;case rs.ROTATE:if(i.ctrlKey||i.metaKey||i.shiftKey){if(this.enablePan===!1)return;this._handleMouseDownPan(i),this.state=ie.PAN}else{if(this.enableRotate===!1)return;this._handleMouseDownRotate(i),this.state=ie.ROTATE}break;case rs.PAN:if(i.ctrlKey||i.metaKey||i.shiftKey){if(this.enableRotate===!1)return;this._handleMouseDownRotate(i),this.state=ie.ROTATE}else{if(this.enablePan===!1)return;this._handleMouseDownPan(i),this.state=ie.PAN}break;default:this.state=ie.NONE}this.state!==ie.NONE&&this.dispatchEvent(kl)}function bx(i){switch(this.state){case ie.ROTATE:if(this.enableRotate===!1)return;this._handleMouseMoveRotate(i);break;case ie.DOLLY:if(this.enableZoom===!1)return;this._handleMouseMoveDolly(i);break;case ie.PAN:if(this.enablePan===!1)return;this._handleMouseMovePan(i);break}}function wx(i){this.enabled===!1||this.enableZoom===!1||this.state!==ie.NONE||(i.preventDefault(),this.dispatchEvent(kl),this._handleMouseWheel(this._customWheelEvent(i)),this.dispatchEvent(nd))}function Ex(i){this.enabled!==!1&&this._handleKeyDown(i)}function Tx(i){switch(this._trackPointer(i),this._pointers.length){case 1:switch(this.touches.ONE){case is.ROTATE:if(this.enableRotate===!1)return;this._handleTouchStartRotate(i),this.state=ie.TOUCH_ROTATE;break;case is.PAN:if(this.enablePan===!1)return;this._handleTouchStartPan(i),this.state=ie.TOUCH_PAN;break;default:this.state=ie.NONE}break;case 2:switch(this.touches.TWO){case is.DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchStartDollyPan(i),this.state=ie.TOUCH_DOLLY_PAN;break;case is.DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchStartDollyRotate(i),this.state=ie.TOUCH_DOLLY_ROTATE;break;default:this.state=ie.NONE}break;default:this.state=ie.NONE}this.state!==ie.NONE&&this.dispatchEvent(kl)}function Ax(i){switch(this._trackPointer(i),this.state){case ie.TOUCH_ROTATE:if(this.enableRotate===!1)return;this._handleTouchMoveRotate(i),this.update();break;case ie.TOUCH_PAN:if(this.enablePan===!1)return;this._handleTouchMovePan(i),this.update();break;case ie.TOUCH_DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchMoveDollyPan(i),this.update();break;case ie.TOUCH_DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchMoveDollyRotate(i),this.update();break;default:this.state=ie.NONE}}function Rx(i){this.enabled!==!1&&i.preventDefault()}function Cx(i){i.key==="Control"&&(this._controlActive=!0,this.domElement.getRootNode().addEventListener("keyup",this._interceptControlUp,{passive:!0,capture:!0}))}function Px(i){i.key==="Control"&&(this._controlActive=!1,this.domElement.getRootNode().removeEventListener("keyup",this._interceptControlUp,{passive:!0,capture:!0}))}const Fh=new Rn,Dr=new P;class id extends Rg{constructor(){super(),this.isLineSegmentsGeometry=!0,this.type="LineSegmentsGeometry";const t=[-1,2,0,1,2,0,-1,1,0,1,1,0,-1,0,0,1,0,0,-1,-1,0,1,-1,0],e=[-1,2,1,2,-1,1,1,1,-1,-1,1,-1,-1,-2,1,-2],n=[0,2,1,2,3,1,2,4,3,4,5,3,4,6,5,6,7,5];this.setIndex(n),this.setAttribute("position",new ae(t,3)),this.setAttribute("uv",new ae(e,2))}applyMatrix4(t){const e=this.attributes.instanceStart,n=this.attributes.instanceEnd;return e!==void 0&&(e.applyMatrix4(t),n.applyMatrix4(t),e.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}setPositions(t){let e;t instanceof Float32Array?e=t:Array.isArray(t)&&(e=new Float32Array(t));const n=new pl(e,6,1);return this.setAttribute("instanceStart",new En(n,3,0)),this.setAttribute("instanceEnd",new En(n,3,3)),this.instanceCount=this.attributes.instanceStart.count,this.computeBoundingBox(),this.computeBoundingSphere(),this}setColors(t){let e;t instanceof Float32Array?e=t:Array.isArray(t)&&(e=new Float32Array(t));const n=new pl(e,6,1);return this.setAttribute("instanceColorStart",new En(n,3,0)),this.setAttribute("instanceColorEnd",new En(n,3,3)),this}fromWireframeGeometry(t){return this.setPositions(t.attributes.position.array),this}fromEdgesGeometry(t){return this.setPositions(t.attributes.position.array),this}fromMesh(t){return this.fromWireframeGeometry(new xg(t.geometry)),this}fromLineSegments(t){const e=t.geometry;return this.setPositions(e.attributes.position.array),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new Rn);const t=this.attributes.instanceStart,e=this.attributes.instanceEnd;t!==void 0&&e!==void 0&&(this.boundingBox.setFromBufferAttribute(t),Fh.setFromBufferAttribute(e),this.boundingBox.union(Fh))}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new Gn),this.boundingBox===null&&this.computeBoundingBox();const t=this.attributes.instanceStart,e=this.attributes.instanceEnd;if(t!==void 0&&e!==void 0){const n=this.boundingSphere.center;this.boundingBox.getCenter(n);let s=0;for(let r=0,o=t.count;r<o;r++)Dr.fromBufferAttribute(t,r),s=Math.max(s,n.distanceToSquared(Dr)),Dr.fromBufferAttribute(e,r),s=Math.max(s,n.distanceToSquared(Dr));this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&console.error("THREE.LineSegmentsGeometry.computeBoundingSphere(): Computed radius is NaN. The instanced position data is likely to have NaN values.",this)}}toJSON(){}}ot.line={worldUnits:{value:1},linewidth:{value:1},resolution:{value:new wt(1,1)},dashOffset:{value:0},dashScale:{value:1},dashSize:{value:1},gapSize:{value:1}};Ye.line={uniforms:Ul.merge([ot.common,ot.fog,ot.line]),vertexShader:`
		#include <common>
		#include <color_pars_vertex>
		#include <fog_pars_vertex>
		#include <logdepthbuf_pars_vertex>
		#include <clipping_planes_pars_vertex>

		uniform float linewidth;
		uniform vec2 resolution;

		attribute vec3 instanceStart;
		attribute vec3 instanceEnd;

		attribute vec3 instanceColorStart;
		attribute vec3 instanceColorEnd;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#ifdef USE_DASH

			uniform float dashScale;
			attribute float instanceDistanceStart;
			attribute float instanceDistanceEnd;
			varying float vLineDistance;

		#endif

		void trimSegment( const in vec4 start, inout vec4 end ) {

			// trim end segment so it terminates between the camera plane and the near plane

			// conservative estimate of the near plane
			float a = projectionMatrix[ 2 ][ 2 ]; // 3nd entry in 3th column
			float b = projectionMatrix[ 3 ][ 2 ]; // 3nd entry in 4th column
			float nearEstimate = - 0.5 * b / a;

			float alpha = ( nearEstimate - start.z ) / ( end.z - start.z );

			end.xyz = mix( start.xyz, end.xyz, alpha );

		}

		void main() {

			#ifdef USE_COLOR

				vColor.xyz = ( position.y < 0.5 ) ? instanceColorStart : instanceColorEnd;

			#endif

			#ifdef USE_DASH

				vLineDistance = ( position.y < 0.5 ) ? dashScale * instanceDistanceStart : dashScale * instanceDistanceEnd;
				vUv = uv;

			#endif

			float aspect = resolution.x / resolution.y;

			// camera space
			vec4 start = modelViewMatrix * vec4( instanceStart, 1.0 );
			vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );

			#ifdef WORLD_UNITS

				worldStart = start.xyz;
				worldEnd = end.xyz;

			#else

				vUv = uv;

			#endif

			// special case for perspective projection, and segments that terminate either in, or behind, the camera plane
			// clearly the gpu firmware has a way of addressing this issue when projecting into ndc space
			// but we need to perform ndc-space calculations in the shader, so we must address this issue directly
			// perhaps there is a more elegant solution -- WestLangley

			bool perspective = ( projectionMatrix[ 2 ][ 3 ] == - 1.0 ); // 4th entry in the 3rd column

			if ( perspective ) {

				if ( start.z < 0.0 && end.z >= 0.0 ) {

					trimSegment( start, end );

				} else if ( end.z < 0.0 && start.z >= 0.0 ) {

					trimSegment( end, start );

				}

			}

			// clip space
			vec4 clipStart = projectionMatrix * start;
			vec4 clipEnd = projectionMatrix * end;

			// ndc space
			vec3 ndcStart = clipStart.xyz / clipStart.w;
			vec3 ndcEnd = clipEnd.xyz / clipEnd.w;

			// direction
			vec2 dir = ndcEnd.xy - ndcStart.xy;

			// account for clip-space aspect ratio
			dir.x *= aspect;
			dir = normalize( dir );

			#ifdef WORLD_UNITS

				vec3 worldDir = normalize( end.xyz - start.xyz );
				vec3 tmpFwd = normalize( mix( start.xyz, end.xyz, 0.5 ) );
				vec3 worldUp = normalize( cross( worldDir, tmpFwd ) );
				vec3 worldFwd = cross( worldDir, worldUp );
				worldPos = position.y < 0.5 ? start: end;

				// height offset
				float hw = linewidth * 0.5;
				worldPos.xyz += position.x < 0.0 ? hw * worldUp : - hw * worldUp;

				// don't extend the line if we're rendering dashes because we
				// won't be rendering the endcaps
				#ifndef USE_DASH

					// cap extension
					worldPos.xyz += position.y < 0.5 ? - hw * worldDir : hw * worldDir;

					// add width to the box
					worldPos.xyz += worldFwd * hw;

					// endcaps
					if ( position.y > 1.0 || position.y < 0.0 ) {

						worldPos.xyz -= worldFwd * 2.0 * hw;

					}

				#endif

				// project the worldpos
				vec4 clip = projectionMatrix * worldPos;

				// shift the depth of the projected points so the line
				// segments overlap neatly
				vec3 clipPose = ( position.y < 0.5 ) ? ndcStart : ndcEnd;
				clip.z = clipPose.z * clip.w;

			#else

				vec2 offset = vec2( dir.y, - dir.x );
				// undo aspect ratio adjustment
				dir.x /= aspect;
				offset.x /= aspect;

				// sign flip
				if ( position.x < 0.0 ) offset *= - 1.0;

				// endcaps
				if ( position.y < 0.0 ) {

					offset += - dir;

				} else if ( position.y > 1.0 ) {

					offset += dir;

				}

				// adjust for linewidth
				offset *= linewidth;

				// adjust for clip-space to screen-space conversion // maybe resolution should be based on viewport ...
				offset /= resolution.y;

				// select end
				vec4 clip = ( position.y < 0.5 ) ? clipStart : clipEnd;

				// back to clip space
				offset *= clip.w;

				clip.xy += offset;

			#endif

			gl_Position = clip;

			vec4 mvPosition = ( position.y < 0.5 ) ? start : end; // this is an approximation

			#include <logdepthbuf_vertex>
			#include <clipping_planes_vertex>
			#include <fog_vertex>

		}
		`,fragmentShader:`
		uniform vec3 diffuse;
		uniform float opacity;
		uniform float linewidth;

		#ifdef USE_DASH

			uniform float dashOffset;
			uniform float dashSize;
			uniform float gapSize;

		#endif

		varying float vLineDistance;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#include <common>
		#include <color_pars_fragment>
		#include <fog_pars_fragment>
		#include <logdepthbuf_pars_fragment>
		#include <clipping_planes_pars_fragment>

		vec2 closestLineToLine(vec3 p1, vec3 p2, vec3 p3, vec3 p4) {

			float mua;
			float mub;

			vec3 p13 = p1 - p3;
			vec3 p43 = p4 - p3;

			vec3 p21 = p2 - p1;

			float d1343 = dot( p13, p43 );
			float d4321 = dot( p43, p21 );
			float d1321 = dot( p13, p21 );
			float d4343 = dot( p43, p43 );
			float d2121 = dot( p21, p21 );

			float denom = d2121 * d4343 - d4321 * d4321;

			float numer = d1343 * d4321 - d1321 * d4343;

			mua = numer / denom;
			mua = clamp( mua, 0.0, 1.0 );
			mub = ( d1343 + d4321 * ( mua ) ) / d4343;
			mub = clamp( mub, 0.0, 1.0 );

			return vec2( mua, mub );

		}

		void main() {

			float alpha = opacity;
			vec4 diffuseColor = vec4( diffuse, alpha );

			#include <clipping_planes_fragment>

			#ifdef USE_DASH

				if ( vUv.y < - 1.0 || vUv.y > 1.0 ) discard; // discard endcaps

				if ( mod( vLineDistance + dashOffset, dashSize + gapSize ) > dashSize ) discard; // todo - FIX

			#endif

			#ifdef WORLD_UNITS

				// Find the closest points on the view ray and the line segment
				vec3 rayEnd = normalize( worldPos.xyz ) * 1e5;
				vec3 lineDir = worldEnd - worldStart;
				vec2 params = closestLineToLine( worldStart, worldEnd, vec3( 0.0, 0.0, 0.0 ), rayEnd );

				vec3 p1 = worldStart + lineDir * params.x;
				vec3 p2 = rayEnd * params.y;
				vec3 delta = p1 - p2;
				float len = length( delta );
				float norm = len / linewidth;

				#ifndef USE_DASH

					#ifdef USE_ALPHA_TO_COVERAGE

						float dnorm = fwidth( norm );
						alpha = 1.0 - smoothstep( 0.5 - dnorm, 0.5 + dnorm, norm );

					#else

						if ( norm > 0.5 ) {

							discard;

						}

					#endif

				#endif

			#else

				#ifdef USE_ALPHA_TO_COVERAGE

					// artifacts appear on some hardware if a derivative is taken within a conditional
					float a = vUv.x;
					float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
					float len2 = a * a + b * b;
					float dlen = fwidth( len2 );

					if ( abs( vUv.y ) > 1.0 ) {

						alpha = 1.0 - smoothstep( 1.0 - dlen, 1.0 + dlen, len2 );

					}

				#else

					if ( abs( vUv.y ) > 1.0 ) {

						float a = vUv.x;
						float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
						float len2 = a * a + b * b;

						if ( len2 > 1.0 ) discard;

					}

				#endif

			#endif

			#include <logdepthbuf_fragment>
			#include <color_fragment>

			gl_FragColor = vec4( diffuseColor.rgb, alpha );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>
			#include <fog_fragment>
			#include <premultiplied_alpha_fragment>

		}
		`};class Hl extends Hn{constructor(t){super({type:"LineMaterial",uniforms:Ul.clone(Ye.line.uniforms),vertexShader:Ye.line.vertexShader,fragmentShader:Ye.line.fragmentShader,clipping:!0}),this.isLineMaterial=!0,this.setValues(t)}get color(){return this.uniforms.diffuse.value}set color(t){this.uniforms.diffuse.value=t}get worldUnits(){return"WORLD_UNITS"in this.defines}set worldUnits(t){t===!0?this.defines.WORLD_UNITS="":delete this.defines.WORLD_UNITS}get linewidth(){return this.uniforms.linewidth.value}set linewidth(t){this.uniforms.linewidth&&(this.uniforms.linewidth.value=t)}get dashed(){return"USE_DASH"in this.defines}set dashed(t){t===!0!==this.dashed&&(this.needsUpdate=!0),t===!0?this.defines.USE_DASH="":delete this.defines.USE_DASH}get dashScale(){return this.uniforms.dashScale.value}set dashScale(t){this.uniforms.dashScale.value=t}get dashSize(){return this.uniforms.dashSize.value}set dashSize(t){this.uniforms.dashSize.value=t}get dashOffset(){return this.uniforms.dashOffset.value}set dashOffset(t){this.uniforms.dashOffset.value=t}get gapSize(){return this.uniforms.gapSize.value}set gapSize(t){this.uniforms.gapSize.value=t}get opacity(){return this.uniforms.opacity.value}set opacity(t){this.uniforms&&(this.uniforms.opacity.value=t)}get resolution(){return this.uniforms.resolution.value}set resolution(t){this.uniforms.resolution.value.copy(t)}get alphaToCoverage(){return"USE_ALPHA_TO_COVERAGE"in this.defines}set alphaToCoverage(t){this.defines&&(t===!0!==this.alphaToCoverage&&(this.needsUpdate=!0),t===!0?this.defines.USE_ALPHA_TO_COVERAGE="":delete this.defines.USE_ALPHA_TO_COVERAGE)}}const co=new Xt,Oh=new P,Bh=new P,Pe=new Xt,Le=new Xt,gn=new Xt,ho=new P,uo=new Jt,De=new Ug,zh=new P,Ir=new Rn,Nr=new Gn,_n=new Xt;let Sn,bi;function kh(i,t,e){return _n.set(0,0,-t,1).applyMatrix4(i.projectionMatrix),_n.multiplyScalar(1/_n.w),_n.x=bi/e.width,_n.y=bi/e.height,_n.applyMatrix4(i.projectionMatrixInverse),_n.multiplyScalar(1/_n.w),Math.abs(Math.max(_n.x,_n.y))}function Lx(i,t){const e=i.matrixWorld,n=i.geometry,s=n.attributes.instanceStart,r=n.attributes.instanceEnd,o=Math.min(n.instanceCount,s.count);for(let a=0,c=o;a<c;a++){De.start.fromBufferAttribute(s,a),De.end.fromBufferAttribute(r,a),De.applyMatrix4(e);const l=new P,u=new P;Sn.distanceSqToSegment(De.start,De.end,u,l),u.distanceTo(l)<bi*.5&&t.push({point:u,pointOnLine:l,distance:Sn.origin.distanceTo(u),object:i,face:null,faceIndex:a,uv:null,uv1:null})}}function Ux(i,t,e){const n=t.projectionMatrix,r=i.material.resolution,o=i.matrixWorld,a=i.geometry,c=a.attributes.instanceStart,l=a.attributes.instanceEnd,u=Math.min(a.instanceCount,c.count),h=-t.near;Sn.at(1,gn),gn.w=1,gn.applyMatrix4(t.matrixWorldInverse),gn.applyMatrix4(n),gn.multiplyScalar(1/gn.w),gn.x*=r.x/2,gn.y*=r.y/2,gn.z=0,ho.copy(gn),uo.multiplyMatrices(t.matrixWorldInverse,o);for(let d=0,p=u;d<p;d++){if(Pe.fromBufferAttribute(c,d),Le.fromBufferAttribute(l,d),Pe.w=1,Le.w=1,Pe.applyMatrix4(uo),Le.applyMatrix4(uo),Pe.z>h&&Le.z>h)continue;if(Pe.z>h){const E=Pe.z-Le.z,x=(Pe.z-h)/E;Pe.lerp(Le,x)}else if(Le.z>h){const E=Le.z-Pe.z,x=(Le.z-h)/E;Le.lerp(Pe,x)}Pe.applyMatrix4(n),Le.applyMatrix4(n),Pe.multiplyScalar(1/Pe.w),Le.multiplyScalar(1/Le.w),Pe.x*=r.x/2,Pe.y*=r.y/2,Le.x*=r.x/2,Le.y*=r.y/2,De.start.copy(Pe),De.start.z=0,De.end.copy(Le),De.end.z=0;const g=De.closestPointToPointParameter(ho,!0);De.at(g,zh);const m=Iu.lerp(Pe.z,Le.z,g),f=m>=-1&&m<=1,T=ho.distanceTo(zh)<bi*.5;if(f&&T){De.start.fromBufferAttribute(c,d),De.end.fromBufferAttribute(l,d),De.start.applyMatrix4(o),De.end.applyMatrix4(o);const E=new P,x=new P;Sn.distanceSqToSegment(De.start,De.end,x,E),e.push({point:x,pointOnLine:E,distance:Sn.origin.distanceTo(x),object:i,face:null,faceIndex:d,uv:null,uv1:null})}}}class Dx extends be{constructor(t=new id,e=new Hl({color:Math.random()*16777215})){super(t,e),this.isLineSegments2=!0,this.type="LineSegments2"}computeLineDistances(){const t=this.geometry,e=t.attributes.instanceStart,n=t.attributes.instanceEnd,s=new Float32Array(2*e.count);for(let o=0,a=0,c=e.count;o<c;o++,a+=2)Oh.fromBufferAttribute(e,o),Bh.fromBufferAttribute(n,o),s[a]=a===0?0:s[a-1],s[a+1]=s[a]+Oh.distanceTo(Bh);const r=new pl(s,2,1);return t.setAttribute("instanceDistanceStart",new En(r,1,0)),t.setAttribute("instanceDistanceEnd",new En(r,1,1)),this}raycast(t,e){const n=this.material.worldUnits,s=t.camera;s===null&&!n&&console.error('LineSegments2: "Raycaster.camera" needs to be set in order to raycast against LineSegments2 while worldUnits is set to false.');const r=t.params.Line2!==void 0&&t.params.Line2.threshold||0;Sn=t.ray;const o=this.matrixWorld,a=this.geometry,c=this.material;bi=c.linewidth+r,a.boundingSphere===null&&a.computeBoundingSphere(),Nr.copy(a.boundingSphere).applyMatrix4(o);let l;if(n)l=bi*.5;else{const h=Math.max(s.near,Nr.distanceToPoint(Sn.origin));l=kh(s,h,c.resolution)}if(Nr.radius+=l,Sn.intersectsSphere(Nr)===!1)return;a.boundingBox===null&&a.computeBoundingBox(),Ir.copy(a.boundingBox).applyMatrix4(o);let u;if(n)u=bi*.5;else{const h=Math.max(s.near,Ir.distanceToPoint(Sn.origin));u=kh(s,h,c.resolution)}Ir.expandByScalar(u),Sn.intersectsBox(Ir)!==!1&&(n?Lx(this,e):Ux(this,s,e))}onBeforeRender(t){const e=this.material.uniforms;e&&e.resolution&&(t.getViewport(co),this.material.uniforms.resolution.value.set(co.z,co.w))}}class sd extends id{constructor(){super(),this.isLineGeometry=!0,this.type="LineGeometry"}setPositions(t){const e=t.length-3,n=new Float32Array(2*e);for(let s=0;s<e;s+=3)n[2*s]=t[s],n[2*s+1]=t[s+1],n[2*s+2]=t[s+2],n[2*s+3]=t[s+3],n[2*s+4]=t[s+4],n[2*s+5]=t[s+5];return super.setPositions(n),this}setColors(t){const e=t.length-3,n=new Float32Array(2*e);for(let s=0;s<e;s+=3)n[2*s]=t[s],n[2*s+1]=t[s+1],n[2*s+2]=t[s+2],n[2*s+3]=t[s+3],n[2*s+4]=t[s+4],n[2*s+5]=t[s+5];return super.setColors(n),this}setFromPoints(t){const e=t.length-1,n=new Float32Array(6*e);for(let s=0;s<e;s++)n[6*s]=t[s].x,n[6*s+1]=t[s].y,n[6*s+2]=t[s].z||0,n[6*s+3]=t[s+1].x,n[6*s+4]=t[s+1].y,n[6*s+5]=t[s+1].z||0;return super.setPositions(n),this}fromLine(t){const e=t.geometry;return this.setPositions(e.attributes.position.array),this}}class Ix extends Dx{constructor(t=new sd,e=new Hl({color:Math.random()*16777215})){super(t,e),this.isLine2=!0,this.type="Line2"}}let fo=null;function po(){if(fo)return fo;const i=128,t=document.createElement("canvas");t.width=i,t.height=i;const e=t.getContext("2d"),n=e.createRadialGradient(i/2,i/2,0,i/2,i/2,i/2);n.addColorStop(0,"rgba(255,255,255,1)"),n.addColorStop(.18,"rgba(255,235,190,0.95)"),n.addColorStop(.45,"rgba(255,182,72,0.35)"),n.addColorStop(.75,"rgba(255,140,40,0.08)"),n.addColorStop(1,"rgba(255,120,20,0)"),e.fillStyle=n,e.fillRect(0,0,i,i);const s=new Il(t);return s.colorSpace=ze,fo=s,s}let mo=null;function Nx(){if(mo)return mo;const i=512,t=document.createElement("canvas");t.width=i,t.height=i;const e=t.getContext("2d"),n=e.createRadialGradient(i/2,i/2,i*.05,i/2,i/2,i*.5);n.addColorStop(0,"#111a23"),n.addColorStop(.55,"#0b1118"),n.addColorStop(.9,"#070b10"),n.addColorStop(1,"#05080b"),e.fillStyle=n,e.fillRect(0,0,i,i);const s=new Il(t);return s.colorSpace=ze,mo=s,s}const Ki=[[0,[3,6,10]],[.22,[10,38,54]],[.48,[40,140,160]],[.7,[255,166,60]],[.88,[255,214,140]],[1,[255,248,230]]];function Fx(i){const t=Math.max(0,Math.min(1,i));for(let e=1;e<Ki.length;e++)if(t<=Ki[e][0]){const[n,s]=Ki[e-1],[r,o]=Ki[e],a=(t-n)/(r-n);return[s[0]+(o[0]-s[0])*a,s[1]+(o[1]-s[1])*a,s[2]+(o[2]-s[2])*a]}return Ki[Ki.length-1][1]}function Hh(i){i.traverse(t=>{const e=t;e.geometry&&e.geometry.dispose();const n=e.material;if(Array.isArray(n))n.forEach(s=>s.dispose());else if(n){for(const s of Object.values(n))s instanceof Ne&&s.dispose();n.dispose()}})}const vn=64,Gh=95,an=2.6,Fr={scene:{position:new P(66,56,86),target:new P(0,3,0)},plan:{position:new P(0,84,.01),target:new P(0,0,0)},field:{position:new P(0,132,.01),target:new P(0,0,0)}};class Ox{constructor(t,e){this.canvas=t,this.stage=e,this.renderer=new gx({canvas:t,antialias:!0,alpha:!0,powerPreference:"high-performance"}),this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2)),this.renderer.outputColorSpace=ze,this.renderer.toneMapping=bu,this.renderer.toneMappingExposure=1.12,this.camera=new Qe(42,1,1,2400),this.camera.position.copy(Fr.scene.position),this.controls=new vx(this.camera,t),this.controls.target.copy(Fr.scene.target),this.controls.enableDamping=!0,this.controls.dampingFactor=.07,this.controls.minDistance=45,this.controls.maxDistance=460,this.controls.maxPolarAngle=Math.PI*.495,this.controls.enablePan=!0,this.controls.update(),this.scene.add(new wg(12376319,1708552,1));const n=new Ag(16773596,1.7);n.position.set(80,150,90),this.scene.add(n);const s=new to(4106440,220,220,2);s.position.set(-50,40,-40),this.scene.add(s),this.beadLight=new to(16758344,0,90,2),this.beadLight.position.set(0,12,0),this.scene.add(this.beadLight),this.buildTable(),this.buildArray(),this.scene.add(this.table,this.arrayGroup,this.painting,this.beams);const r=64;this.tailPositions=new Float32Array(r*3),this.tailColors=new Float32Array(r*3);const o=new ne;o.setAttribute("position",new Ie(this.tailPositions,3)),o.setAttribute("color",new Ie(this.tailColors,3)),this.tail=new Ar(o,new Os({size:5.2,map:po(),vertexColors:!0,transparent:!0,opacity:.95,blending:xn,depthWrite:!1,sizeAttenuation:!0})),this.tail.frustumCulled=!1,this.tail.visible=!1,this.scene.add(this.tail),this.bead=new fg(new Xu({map:po(),color:16765578,transparent:!0,blending:xn,depthWrite:!1})),this.bead.scale.setScalar(9),this.bead.visible=!1,this.scene.add(this.bead),this.fieldPlane=new be(new Js(126,126),new _i({transparent:!0,opacity:.82,blending:xn,depthWrite:!1,side:dn})),this.fieldPlane.rotation.x=-Math.PI/2,this.fieldPlane.position.y=.32,this.fieldPlane.visible=!1,this.scene.add(this.fieldPlane);const a=new ne,c=new Float32Array(260*3);for(let u=0;u<260;u++){const h=20+Math.random()*95,d=Math.random()*Math.PI*2;c[u*3]=Math.cos(d)*h,c[u*3+1]=8+Math.random()*110,c[u*3+2]=Math.sin(d)*h}a.setAttribute("position",new Ie(c,3)),this.atmosphere=new Ar(a,new Os({color:16761963,size:.5,transparent:!0,opacity:.34,blending:xn,depthWrite:!1})),this.scene.add(this.atmosphere),this.onResize=()=>this.resize(),window.addEventListener("resize",this.onResize),new ResizeObserver(()=>this.resize()).observe(e),this.resize(),this.lastTime=performance.now(),this.animate=this.animate.bind(this),this.frameHandle=requestAnimationFrame(this.animate)}canvas;stage;renderer;scene=new dg;camera;controls;table=new Qn;arrayGroup=new Qn;painting=new Qn;beams=new Qn;atmosphere;bead;beadLight;fieldPlane;fieldTexture=null;figureLine=null;trapLine=null;devicePoints=null;simLine=null;targetLine=null;tail;tailPositions;tailColors;plan=null;view="scene";cameraTween=null;onResize;frameHandle=0;visible=!0;lastTime=0;fps=0;fpsAccum=0;fpsFrames=0;onStats=null;buildTable(){const t=new be(new Nl(vn,128),new Za({map:Nx(),roughness:.82,metalness:.18}));t.rotation.x=-Math.PI/2,this.table.add(t);const e=new be(new Fl(vn-.7,vn+.2,160),new _i({color:16758344,transparent:!0,opacity:.18,side:dn}));e.rotation.x=-Math.PI/2,e.position.y=.15,this.table.add(e);const n=new vi({color:2899275,transparent:!0,opacity:.36});for(let o=10;o<vn;o+=10){const a=[];for(let c=0;c<=128;c++){const l=c/128*Math.PI*2;a.push(new P(Math.cos(l)*o,.18,Math.sin(l)*o))}this.table.add(new Fs(new ne().setFromPoints(a),n))}const s=[];for(let o=0;o<24;o++){const a=o/24*Math.PI*2;s.push(new P(0,.18,0),new P(Math.cos(a)*vn,.18,Math.sin(a)*vn))}this.table.add(new Ka(new ne().setFromPoints(s),n));const r=new vi({color:16758344,transparent:!0,opacity:.18});this.table.add(new Ka(new ne().setFromPoints([new P(-vn,.2,0),new P(vn,.2,0),new P(0,.2,-vn),new P(0,.2,vn)]),r))}buildArray(){this.arrayGroup.position.y=Gh;const t=new be(new la(52,52,3.2,96),new Za({color:1055525,metalness:.72,roughness:.34,transparent:!0,opacity:.86,emissive:463644,emissiveIntensity:1}));t.position.y=4,this.arrayGroup.add(t);const e=new be(new ca(52,.55,8,160),new _i({color:16758344,transparent:!0,opacity:.7}));e.rotation.x=Math.PI/2,e.position.y=2.4,this.arrayGroup.add(e);const n=new be(new ca(34,.22,6,128),new _i({color:6674663,transparent:!0,opacity:.35}));n.rotation.x=Math.PI/2,n.position.y=2.3,this.arrayGroup.add(n);const s=new la(2.1,2.1,3.4,14),r=new Za({color:3359826,metalness:.85,roughness:.3}),o=new gg(s,r,yn.length),a=new Jt;yn.forEach(([p,_],g)=>{a.makeTranslation(p,.6,_),o.setMatrixAt(g,a)}),o.instanceMatrix.needsUpdate=!0,this.arrayGroup.add(o);const c=new Float32Array(yn.length*3);yn.forEach(([p,_],g)=>{c[g*3]=p,c[g*3+1]=0,c[g*3+2]=_});const l=new ne;l.setAttribute("position",new Ie(c,3)),this.arrayGroup.add(new Ar(l,new Os({color:6674663,size:3.1,map:po(),transparent:!0,opacity:.8,blending:xn,depthWrite:!1}))),[16724e3,2162528,2117887,16769216].forEach((p,_)=>{const g=new be(new Ol(1.5,16,12),new _i({color:p})),m=_/4*Math.PI*2+Math.PI/4;g.position.set(Math.cos(m)*47,2.3,Math.sin(m)*47),this.arrayGroup.add(g),this.arrayGroup.add(new to(p,6,22,2).translateX(g.position.x).translateZ(g.position.z))});const h=new vi({color:16761963,transparent:!0,opacity:.02,blending:xn,depthWrite:!1}),d=[];for(const[p,_]of yn)d.push(new P(p,0,_),new P(p*.25,-an-40,_*.25));this.beams.add(new Ka(new ne().setFromPoints(d),h)),this.beams.position.y=Gh-2}setPlan(t){if(this.plan=t,this.clearPlanObjects(),!t){this.bead.visible=!1,this.tail.visible=!1;return}const e=t.beadX.length,n=new Float32Array((e+1)*3),s=new Float32Array((e+1)*3);for(let d=0;d<e;d++){n[d*3]=t.beadX[d]*1e3,n[d*3+1]=an,n[d*3+2]=t.beadY[d]*1e3;const p=t.ledR[d]+t.ledG[d]+t.ledB[d]>6;s[d*3]=(p?t.ledR[d]/255:.35)**1.1,s[d*3+1]=(p?t.ledG[d]/255:.38)**1.1,s[d*3+2]=(p?t.ledB[d]/255:.42)**1.1}n[e*3]=n[0],n[e*3+1]=an,n[e*3+2]=n[2],s[e*3]=s[0],s[e*3+1]=s[1],s[e*3+2]=s[2];const r=new sd;r.setPositions(n),r.setColors(s);const o=new Hl({vertexColors:!0,linewidth:2.9,transparent:!0,opacity:.72,blending:xn,depthWrite:!1});o.resolution.set(this.canvas.clientWidth||1,this.canvas.clientHeight||1),this.figureLine=new Ix(r,o),this.figureLine.frustumCulled=!1,this.painting.add(this.figureLine);const a=[];for(let d=0;d<t.trapX.length;d+=2)a.push(new P(t.trapX[d]*1e3,an-1.2,t.trapY[d]*1e3));a.push(a[0]?.clone()??new P);const c=new ne().setFromPoints(a);this.trapLine=new Fs(c,new bg({color:11122627,dashSize:1.7,gapSize:1.4,transparent:!0,opacity:.34,depthWrite:!1})),this.trapLine.computeLineDistances(),this.painting.add(this.trapLine);const l=new Float32Array(t.points.length*3);t.points.forEach((d,p)=>{l[p*3]=d.xUm/1e3,l[p*3+1]=an+.4,l[p*3+2]=d.yUm/1e3});const u=new ne;if(u.setAttribute("position",new Ie(l,3)),this.devicePoints=new Ar(u,new Os({color:16758344,size:1.5,transparent:!0,opacity:.55,blending:xn,depthWrite:!1})),this.painting.add(this.devicePoints),t.simBeadX&&t.simBeadY){const d=[];for(let p=0;p<t.simBeadX.length;p+=3)d.push(new P(t.simBeadX[p]*1e3,an+.9,t.simBeadY[p]*1e3));this.simLine=new Fs(new ne().setFromPoints(d),new vi({color:16777215,transparent:!0,opacity:.42,depthWrite:!1})),this.painting.add(this.simLine)}const h=[];for(let d=0;d<t.targetX.length;d++)h.push(new P(t.targetX[d]*1e3,an+1.4,t.targetY[d]*1e3));h.length>1&&(h.push(h[0].clone()),this.targetLine=new Fs(new ne().setFromPoints(h),new vi({color:6674663,transparent:!0,opacity:.16,depthWrite:!1})),this.painting.add(this.targetLine)),this.setProgress(0,!1)}clearPlanObjects(){for(const t of[this.figureLine,this.trapLine,this.devicePoints,this.simLine,this.targetLine])t&&(t.parent?.remove(t),Hh(t));this.figureLine=null,this.trapLine=null,this.devicePoints=null,this.simLine=null,this.targetLine=null}setLiveTarget(t,e,n=!0){this.bead.position.set(t,an+.6,e),this.bead.visible=n,this.beadLight.position.set(t,an+4,e),this.beadLight.intensity=n?26:0,this.beadLight.color.setRGB(1,.72,.3)}setProgress(t,e){if(!this.plan)return;const n=this.plan.beadX.length;if(n===0)return;const s=Math.max(0,Math.min(n-1,Math.floor(t*n))),r=this.plan.beadX[s]*1e3,o=this.plan.beadY[s]*1e3;this.bead.position.set(r,an+.6,o),this.bead.visible=e||t>0,this.beadLight.position.set(r,an+4,o),this.beadLight.intensity=e?26:8,this.beadLight.color.setRGB(1,.72,.3);const a=this.tailPositions.length/3;if(!e){this.tail.visible=!1;return}this.tail.visible=!0;for(let l=0;l<a;l++){const u=(s-l*2+n*2)%n;this.tailPositions[l*3]=this.plan.beadX[u]*1e3,this.tailPositions[l*3+1]=an+.7,this.tailPositions[l*3+2]=this.plan.beadY[u]*1e3;const h=(1-l/a)**1.7,d=this.plan.ledR[u]/255,p=this.plan.ledG[u]/255,_=this.plan.ledB[u]/255;this.tailColors[l*3]=(d*.8+.2)*h,this.tailColors[l*3+1]=(p*.8+.2)*h,this.tailColors[l*3+2]=(_*.8+.2)*h}const c=this.tail.geometry;c.getAttribute("position").needsUpdate=!0,c.getAttribute("color").needsUpdate=!0}setField(t){if(this.fieldTexture&&(this.fieldTexture.dispose(),this.fieldTexture=null),!t){this.fieldPlane.visible=!1;return}const e=document.createElement("canvas");e.width=t.width,e.height=t.height;const n=e.getContext("2d"),s=n.createImageData(t.width,t.height);for(let a=0;a<t.height;a++)for(let c=0;c<t.width;c++){const l=t.values[(t.height-1-a)*t.width+c],[u,h,d]=Fx(l),p=(a*t.width+c)*4;s.data[p]=u,s.data[p+1]=h,s.data[p+2]=d,s.data[p+3]=255}n.putImageData(s,0,0);const r=new Il(e);r.colorSpace=ze,r.minFilter=ln,r.magFilter=ln;const o=this.fieldPlane.material;o.map=r,o.needsUpdate=!0,this.fieldTexture=r,this.fieldPlane.visible=this.view==="field"}setView(t){this.view=t,this.arrayGroup.visible=t==="scene",this.beams.visible=t==="scene",this.fieldPlane.visible=t==="field"&&!!this.fieldTexture,this.figureLine&&(this.figureLine.material.opacity=t==="field"?.44:.62),this.startCameraTween(Fr[t]),t!=="scene"?this.controls.enableRotate=!1:this.controls.enableRotate=!0}startCameraTween(t){this.cameraTween={from:{position:this.camera.position.clone(),target:this.controls.target.clone()},to:{position:t.position.clone(),target:t.target.clone()},t:0}}resetView(){this.setView(this.view==="field"||this.view==="plan"?"scene":this.view),this.startCameraTween(Fr[this.view])}setVisible(t){this.visible!==t&&(this.visible=t,cancelAnimationFrame(this.frameHandle),t&&(this.lastTime=performance.now(),this.frameHandle=requestAnimationFrame(this.animate)))}resize(){const t=this.stage.clientWidth,e=this.stage.clientHeight;t===0||e===0||(this.renderer.setSize(t,e,!1),this.camera.aspect=t/e,this.camera.updateProjectionMatrix(),this.figureLine&&this.figureLine.material.resolution.set(t,e))}animate(t){const e=Math.min(.05,(t-this.lastTime)/1e3);if(this.lastTime=t,this.fpsAccum+=e,this.fpsFrames++,this.fpsAccum>=.5&&(this.fps=this.fpsFrames/this.fpsAccum,this.fpsAccum=0,this.fpsFrames=0,this.onStats?.(this.fps)),this.cameraTween){this.cameraTween.t=Math.min(1,this.cameraTween.t+e*1.9);const n=this.cameraTween.t,s=1-(1-n)**3;this.camera.position.lerpVectors(this.cameraTween.from.position,this.cameraTween.to.position,s),this.controls.target.lerpVectors(this.cameraTween.from.target,this.cameraTween.to.target,s),n>=1&&(this.cameraTween=null)}this.view==="scene"&&(this.atmosphere.rotation.y+=e*.014),this.controls.update(),this.visible&&(this.renderer.render(this.scene,this.camera),this.frameHandle=requestAnimationFrame(this.animate))}dispose(){cancelAnimationFrame(this.frameHandle),window.removeEventListener("resize",this.onResize),this.controls.dispose(),this.renderer.dispose(),Hh(this.scene)}}const rd={xmlns:"http://www.w3.org/2000/svg",width:24,height:24,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":2,"stroke-linecap":"round","stroke-linejoin":"round"};const ad=([i,t,e])=>{const n=document.createElementNS("http://www.w3.org/2000/svg",i);return Object.keys(t).forEach(s=>{n.setAttribute(s,String(t[s]))}),e?.length&&e.forEach(s=>{const r=ad(s);n.appendChild(r)}),n},Bx=(i,t={})=>{const n={...rd,...t};return ad(["svg",n,i])};const zx=(...i)=>i.filter((t,e,n)=>!!t&&t.trim()!==""&&n.indexOf(t)===e).join(" ").trim();const kx=i=>{for(const t in i)if(t.startsWith("aria-")||t==="role"||t==="title")return!0;return!1};const Hx=i=>{let t="",e=!1;for(const n of i){if(n==="-"||n==="_"||n<=" "){e=t.length>0;continue}t.length===0?t+=n.toLowerCase():t+=e?n.toUpperCase():n,e=!1}return t};const Gx=i=>{const t=Hx(i);return t.charAt(0).toUpperCase()+t.slice(1)};const Vx=i=>Array.from(i.attributes).reduce((t,e)=>(t[e.name]=e.value,t),{}),Vh=i=>typeof i=="string"?i:!i||!i.class?"":i.class&&typeof i.class=="string"?i.class.split(" "):i.class&&Array.isArray(i.class)?i.class:"",Wh=(i,{nameAttr:t,icons:e,attrs:n})=>{const s=i.getAttribute(t);if(s==null)return;const r=Gx(s),o=e[r];if(!o)return console.warn(`${i.outerHTML} icon name was not found in the provided icons object.`);const a=Vx(i),c=kx(a)?{}:{"aria-hidden":"true"},l={...rd,"data-lucide":s,...c,...n,...a},u=Vh(a),h=Vh(n),d=zx("lucide",`lucide-${s}`,...u,...h);d&&Object.assign(l,{class:d});const p=Bx(o,l);return i.parentNode?.replaceChild(p,i)};const Wx=[["path",{d:"M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"}]];const Xx=[["path",{d:"M12 5v14"}],["path",{d:"m19 12-7 7-7-7"}]];const $x=[["path",{d:"m5 12 7-7 7 7"}],["path",{d:"M12 19V5"}]];const Yx=[["path",{d:"M2 10v3"}],["path",{d:"M6 6v11"}],["path",{d:"M10 3v18"}],["path",{d:"M14 8v7"}],["path",{d:"M18 5v13"}],["path",{d:"M22 10v3"}]];const qx=[["path",{d:"M12 5v16"}],["path",{d:"M20.001 19A2 2 0 0022 17V5a2 2 0 00-1.999-2L16 3.002A5 5 0 0012 5a5 5 0 00-4-2H4a2 2 0 00-2 2v12a2 2 0 001.999 2H8a5 5 0 014 2 5 5 0 014-2z"}]];const jx=[["path",{d:"M20 6 9 17l-5-5"}]];const Kx=[["circle",{cx:"12",cy:"12",r:"1"}],["circle",{cx:"12",cy:"12",r:"10"}]];const Zx=[["path",{d:"M15.6 2.7a10 10 0 1 0 5.7 5.7"}],["circle",{cx:"12",cy:"12",r:"2"}],["path",{d:"M13.4 10.6 19 5"}]];const Jx=[["circle",{cx:"12",cy:"12",r:"10"}],["path",{d:"M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"}],["path",{d:"M12 17h.01"}]];const Qx=[["circle",{cx:"12",cy:"12",r:"10"}]];const ty=[["path",{d:"M12 20v2"}],["path",{d:"M12 2v2"}],["path",{d:"M17 20v2"}],["path",{d:"M17 2v2"}],["path",{d:"M2 12h2"}],["path",{d:"M2 17h2"}],["path",{d:"M2 7h2"}],["path",{d:"M20 12h2"}],["path",{d:"M20 17h2"}],["path",{d:"M20 7h2"}],["path",{d:"M7 20v2"}],["path",{d:"M7 2v2"}],["rect",{x:"4",y:"4",width:"16",height:"16",rx:"2"}],["rect",{x:"8",y:"8",width:"8",height:"8",rx:"1"}]];const ey=[["path",{d:"M12 15V3"}],["path",{d:"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"}],["path",{d:"m7 10 5 5 5-5"}]];const ny=[["path",{d:"M15 3h6v6"}],["path",{d:"M10 14 21 3"}],["path",{d:"M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"}]];const iy=[["path",{d:"M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"}],["path",{d:"M14.084 14.158a3 3 0 0 1-4.242-4.242"}],["path",{d:"M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"}],["path",{d:"m2 2 20 20"}]];const sy=[["path",{d:"M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"}],["circle",{cx:"12",cy:"12",r:"3"}]];const ry=[["path",{d:"M12 5a3 3 0 1 1 3 3m-3-3a3 3 0 1 0-3 3m3-3v1M9 8a3 3 0 1 0 3 3M9 8h1m5 0a3 3 0 1 1-3 3m3-3h-1m-2 3v-1"}],["circle",{cx:"12",cy:"8",r:"2"}],["path",{d:"M12 10v12"}],["path",{d:"M12 22c4.2 0 7-1.667 7-5-4.2 0-7 1.667-7 5Z"}],["path",{d:"M12 22c-4.2 0-7-1.667-7-5 4.2 0 7 1.667 7 5Z"}]];const ay=[["circle",{cx:"12",cy:"12",r:"3"}],["path",{d:"M3 7V5a2 2 0 0 1 2-2h2"}],["path",{d:"M17 3h2a2 2 0 0 1 2 2v2"}],["path",{d:"M21 17v2a2 2 0 0 1-2 2h-2"}],["path",{d:"M7 21H5a2 2 0 0 1-2-2v-2"}]];const oy=[["path",{d:"m12 14 4-4"}],["path",{d:"M3.34 19a10 10 0 1 1 17.32 0"}]];const ly=[["path",{d:"M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"}]];const cy=[["path",{d:"M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"}]];const hy=[["path",{d:"M6 16c5 0 7-8 12-8a4 4 0 0 1 0 8c-5 0-7-8-12-8a4 4 0 1 0 0 8"}]];const uy=[["circle",{cx:"12",cy:"12",r:"10"}],["path",{d:"M12 16v-4"}],["path",{d:"M12 8h.01"}]];const dy=[["path",{d:"M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"}],["path",{d:"M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"}],["path",{d:"M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"}]];const fy=[["path",{d:"M9 17H7A5 5 0 0 1 7 7h2"}],["path",{d:"M15 7h2a5 5 0 1 1 0 10h-2"}],["line",{x1:"8",x2:"16",y1:"12",y2:"12"}]];const py=[["path",{d:"M21 12a9 9 0 1 1-6.219-8.56"}]];const my=[["path",{d:"M15 3h6v6"}],["path",{d:"m21 3-7 7"}],["path",{d:"m3 21 7-7"}],["path",{d:"M9 21H3v-6"}]];const gy=[["path",{d:"M5 12h14"}]];const _y=[["path",{d:"m14.622 17.897-10.68-2.913"}],["path",{d:"M18.376 2.622a1 1 0 1 1 3.002 3.002L17.36 9.643a.5.5 0 0 0 0 .707l.944.944a2.41 2.41 0 0 1 0 3.408l-.944.944a.5.5 0 0 1-.707 0L8.354 7.348a.5.5 0 0 1 0-.707l.944-.944a2.41 2.41 0 0 1 3.408 0l.944.944a.5.5 0 0 0 .707 0z"}],["path",{d:"M9 8c-1.804 2.71-3.97 3.46-6.583 3.948a.507.507 0 0 0-.302.819l7.32 8.883a1 1 0 0 0 1.185.204C12.735 20.405 16 16.792 16 15"}]];const vy=[["path",{d:"M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"}],["circle",{cx:"13.5",cy:"6.5",r:".5",fill:"currentColor"}],["circle",{cx:"17.5",cy:"10.5",r:".5",fill:"currentColor"}],["circle",{cx:"6.5",cy:"12.5",r:".5",fill:"currentColor"}],["circle",{cx:"8.5",cy:"7.5",r:".5",fill:"currentColor"}]];const My=[["rect",{width:"18",height:"18",x:"3",y:"3",rx:"2"}],["path",{d:"M9 3v18"}],["path",{d:"m16 15-3-3 3-3"}]];const xy=[["rect",{width:"18",height:"18",x:"3",y:"3",rx:"2"}],["path",{d:"M9 3v18"}],["path",{d:"m14 9 3 3-3 3"}]];const yy=[["rect",{x:"14",y:"3",width:"5",height:"18",rx:"1"}],["rect",{x:"5",y:"3",width:"5",height:"18",rx:"1"}]];const Sy=[["path",{d:"M13 21h8"}],["path",{d:"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"}]];const by=[["path",{d:"m18 13-.654-4.736a4 4 0 00-2.756-3.266l-9.163-2.9a2 2 0 00-2.017.493l-.82.819a2 2 0 00-.492 2.017l2.9 9.163a4 4 0 003.266 2.756L13 18"}],["path",{d:"M18.648 12.352a1.205 1.205 0 011.704 0l1.296 1.296a1.205 1.205 0 010 1.704l-6.296 6.296a1.205 1.205 0 01-1.704 0l-1.296-1.296a1.205 1.205 0 010-1.704z"}],["path",{d:"m3 3 6.586 6.586"}],["circle",{cx:"11",cy:"11",r:"2"}]];const wy=[["path",{d:"M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"}]];const Ey=[["path",{d:"M12 22v-5"}],["path",{d:"M15 8V2"}],["path",{d:"M17 8a1 1 0 0 1 1 1v4a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1z"}],["path",{d:"M9 8V2"}]];const Ty=[["path",{d:"M12 2v10"}],["path",{d:"M18.4 6.6a9 9 0 1 1-12.77.04"}]];const Ay=[["path",{d:"M16.247 7.761a6 6 0 0 1 0 8.478"}],["path",{d:"M19.075 4.933a10 10 0 0 1 0 14.134"}],["path",{d:"M4.925 19.067a10 10 0 0 1 0-14.134"}],["path",{d:"M7.753 16.239a6 6 0 0 1 0-8.478"}],["circle",{cx:"12",cy:"12",r:"2"}]];const Ry=[["path",{d:"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"}],["path",{d:"M21 3v5h-5"}],["path",{d:"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"}],["path",{d:"M8 16H3v5"}]];const Cy=[["path",{d:"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"}],["path",{d:"M3 3v5h5"}]];const Py=[["path",{d:"M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"}],["path",{d:"m14.5 12.5 2-2"}],["path",{d:"m11.5 9.5 2-2"}],["path",{d:"m8.5 6.5 2-2"}],["path",{d:"m17.5 15.5 2-2"}]];const Ly=[["path",{d:"M3 7V5a2 2 0 0 1 2-2h2"}],["path",{d:"M17 3h2a2 2 0 0 1 2 2v2"}],["path",{d:"M21 17v2a2 2 0 0 1-2 2h-2"}],["path",{d:"M7 21H5a2 2 0 0 1-2-2v-2"}],["path",{d:"M7 12h10"}]];const Uy=[["path",{d:"M14 17H5"}],["path",{d:"M19 7h-9"}],["circle",{cx:"17",cy:"17",r:"3"}],["circle",{cx:"7",cy:"7",r:"3"}]];const Dy=[["path",{d:"M8.3 10a.7.7 0 0 1-.626-1.079L11.4 3a.7.7 0 0 1 1.198-.043L16.3 8.9a.7.7 0 0 1-.572 1.1Z"}],["rect",{x:"3",y:"14",width:"7",height:"7",rx:"1"}],["circle",{cx:"17.5",cy:"17.5",r:"3.5"}]];const Iy=[["path",{d:"M10 5H3"}],["path",{d:"M12 19H3"}],["path",{d:"M14 3v4"}],["path",{d:"M16 17v4"}],["path",{d:"M21 12h-9"}],["path",{d:"M21 19h-5"}],["path",{d:"M21 5h-7"}],["path",{d:"M8 10v4"}],["path",{d:"M8 12H3"}]];const Ny=[["path",{d:"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"}],["path",{d:"M20 2v4"}],["path",{d:"M22 4h-4"}],["circle",{cx:"4",cy:"20",r:"2"}]];const Fy=[["rect",{width:"18",height:"18",x:"3",y:"3",rx:"2"}]];const Oy=[["path",{d:"M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"}]];const By=[["line",{x1:"10",x2:"14",y1:"2",y2:"2"}],["line",{x1:"12",x2:"15",y1:"14",y2:"11"}],["circle",{cx:"12",cy:"14",r:"8"}]];const zy=[["path",{d:"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"}],["path",{d:"M12 9v4"}],["path",{d:"M12 17h.01"}]];const ky=[["path",{d:"M13.73 4a2 2 0 0 0-3.46 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"}]];const Hy=[["path",{d:"M12 4v16"}],["path",{d:"M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2"}],["path",{d:"M9 20h6"}]];const Gy=[["path",{d:"m19 5 3-3"}],["path",{d:"m2 22 3-3"}],["path",{d:"M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4Z"}],["path",{d:"M7.5 13.5 10 11"}],["path",{d:"M10.5 16.5 13 14"}],["path",{d:"m12 6 6 6 2.3-2.3a2.4 2.4 0 0 0 0-3.4l-2.6-2.6a2.4 2.4 0 0 0-3.4 0Z"}]];const Vy=[["path",{d:"M12 3v12"}],["path",{d:"m17 8-5-5-5 5"}],["path",{d:"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"}]];const Wy=[["circle",{cx:"10",cy:"7",r:"1"}],["circle",{cx:"4",cy:"20",r:"1"}],["path",{d:"M4.7 19.3 19 5"}],["path",{d:"m21 3-3 1 2 2Z"}],["path",{d:"M9.26 7.68 5 12l2 5"}],["path",{d:"m10 14 5 2 3.5-3.5"}],["path",{d:"m18 12 1-1 1 1-1 1Z"}]];const Xy=[["path",{d:"M11 4.702a.7.7 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.7.7 0 0 0 11 19.298z"}],["path",{d:"m16.5 14.5 5-5"}],["path",{d:"m16.5 9.5 5 5"}]];const $y=[["path",{d:"M2 12q2.5 2 5 0t5 0 5 0 5 0"}],["path",{d:"M2 19q2.5 2 5 0t5 0 5 0 5 0"}],["path",{d:"M2 5q2.5 2 5 0t5 0 5 0 5 0"}]];const Yy=[["path",{d:"M12 20h.01"}],["path",{d:"M8.5 16.429a5 5 0 0 1 7 0"}],["path",{d:"M5 12.859a10 10 0 0 1 5.17-2.69"}],["path",{d:"M19 12.859a10 10 0 0 0-2.007-1.523"}],["path",{d:"M2 8.82a15 15 0 0 1 4.177-2.643"}],["path",{d:"M22 8.82a15 15 0 0 0-11.288-3.764"}],["path",{d:"m2 2 20 20"}]];const qy=[["path",{d:"M12 20h.01"}],["path",{d:"M2 8.82a15 15 0 0 1 20 0"}],["path",{d:"M5 12.859a10 10 0 0 1 14 0"}],["path",{d:"M8.5 16.429a5 5 0 0 1 7 0"}]];const jy=[["path",{d:"M18 6 6 18"}],["path",{d:"m6 6 12 12"}]];const Ky=[["path",{d:"M15.914 4a1.5 1.5 0 00-2.474-1.561l-9 9A1.5 1.5 0 005.5 14h4.002a.5.5 0 01.471.666L8.086 20a1.5 1.5 0 002.475 1.56l9-9A1.5 1.5 0 0018.5 10h-3.997a.5.5 0 01-.472-.667z"}]];const od=({icons:i={},nameAttr:t="data-lucide",attrs:e={},root:n=document,inTemplates:s}={})=>{if(!Object.values(i).length)throw new Error(`Please provide an icons object.
If you want to use all the icons you can import it like:
 \`import { createIcons, icons } from 'lucide';
lucide.createIcons({icons});\``);if(typeof n>"u")throw new Error("`createIcons()` only works in a browser environment.");if(Array.from(n.querySelectorAll(`[${t}]`)).forEach(o=>Wh(o,{nameAttr:t,icons:i,attrs:e})),s&&Array.from(n.querySelectorAll("template")).forEach(a=>od({icons:i,nameAttr:t,attrs:e,root:a.content,inTemplates:s})),t==="data-lucide"){const o=n.querySelectorAll("[icon-name]");o.length>0&&(console.warn("[Lucide] Some icons were found with the now deprecated icon-name attribute. These will still be replaced for backwards compatibility, but will no longer be supported in v1.0 and you should switch to data-lucide"),Array.from(o).forEach(a=>Wh(a,{nameAttr:"icon-name",icons:i,attrs:e})))}},Zy={Activity:Wx,ArrowDown:Xx,ArrowUp:$x,AudioLines:Yx,BookOpen:qx,Check:jx,Circle:Qx,CircleDot:Kx,CircleGauge:Zx,CircleHelp:Jx,Cpu:ty,Download:ey,ExternalLink:ny,Eye:sy,EyeOff:iy,Flower2:ry,Focus:ay,Gauge:oy,Heart:ly,Hexagon:cy,Infinity:hy,Info:uy,Layers:dy,Link2:fy,Loader2:py,Maximize2:my,Minus:gy,Paintbrush:_y,Palette:vy,PanelLeftClose:My,PanelLeftOpen:xy,Pause:yy,PenLine:Sy,PenTool:by,Play:wy,Plug:Ey,Power:Ty,Radio:Ay,RefreshCw:Ry,RotateCcw:Cy,Ruler:Py,ScanLine:Ly,Settings2:Uy,Shapes:Dy,SlidersHorizontal:Iy,Sparkles:Ny,Square:Fy,Star:Oy,Timer:By,Triangle:ky,TriangleAlert:zy,Type:Hy,Unplug:Gy,Upload:Vy,Usb:Wy,VolumeX:Xy,Waves:$y,Wifi:qy,WifiOff:Yy,X:jy,Zap:Ky};function ii(i=document){od({icons:Zy,root:i,attrs:{"stroke-width":"1.7"}})}function ce(i){const t=i.format??(o=>String(Math.round(o*100)/100)),e=K("span",{class:"control-value"}),n=K("input",{type:"range",min:String(i.min),max:String(i.max),step:String(i.step),value:String(i.value),attrs:{"aria-label":i.label}}),s=(o,a=!1)=>{const c=(o-i.min)/(i.max-i.min)*100;if(n.style.setProperty("--fill",`${Math.max(0,Math.min(100,c))}%`),Qi(e),e.append(t(o)),i.unit&&e.append(K("span",{text:i.unit})),!a){const l=Number(n.value);i.onInput?.(l)}};n.addEventListener("input",()=>s(Number(n.value))),n.addEventListener("change",()=>i.onChange?.(Number(n.value)));const r=K("div",{class:"control"},K("div",{class:"control-head"},K("label",{class:"control-label",text:i.label}),e),n,i.hint?K("p",{class:"section-note",text:i.hint}):null);return s(i.value,!0),{root:r,input:n,setValue(o,a=!0){n.value=String(o),s(o,a)},setDisabled(o){n.disabled=o,r.classList.toggle("is-disabled",o)}}}function Ds(i){const t=K("input",{type:"checkbox",class:"switch-input",attrs:{"aria-label":i.label}});return t.checked=i.checked,t.addEventListener("change",()=>i.onChange(t.checked)),{root:K("div",{class:"control switch-control"},K("div",{class:"switch-copy"},K("span",{class:"control-label",text:i.label}),i.hint?K("p",{class:"section-note",text:i.hint}):null),K("label",{class:"switch"},t,K("span",{class:"switch-track"}))),input:t,setChecked(n){t.checked=n}}}function Or(i,t,e,n=""){const s=K("div",{class:`segmented ${n}`.trim(),attrs:{role:"group"}}),r=i.map(a=>{const c=K("button",{type:"button",text:a.label,title:a.title??a.label,attrs:{"aria-pressed":String(a.value===t)},class:a.value===t?"is-active":""});return c.addEventListener("click",()=>{c.classList.contains("is-active")||(o(a.value),e(a.value))}),s.append(c),{option:a,button:c}}),o=a=>{for(const{option:c,button:l}of r){const u=c.value===a;l.classList.toggle("is-active",u),l.setAttribute("aria-pressed",String(u))}};return{root:s,setValue:o}}function Kn(i,...t){return K("section",{class:`control-section ${i.className??""}`.trim()},K("div",{class:"section-head"},K("h2",{text:i.title}),i.actions??K("span",{class:"eyebrow",text:i.eyebrow??""})),...t)}function Ue(i,t={}){const e=["btn"];t.variant==="primary"?e.push("btn-primary"):t.variant==="danger"?e.push("btn-danger"):t.variant==="ghost"?e.push("btn-ghost"):t.variant==="small"?e.push("btn-small"):t.variant==="small-primary"&&e.push("btn-small","btn-primary"),t.block&&e.push("btn-block");const n=K("button",{type:"button",class:e.join(" "),title:t.title??i,attrs:t.disabled?{disabled:!0}:{}},t.icon?hs(t.icon,14):null,K("span",{text:i}));return t.onClick&&n.addEventListener("click",t.onClick),n}const Jy={circle:{icon:"circle",label:M("圆")},square:{icon:"square",label:M("方")},triangle:{icon:"triangle",label:M("三角")},hexagon:{icon:"hexagon",label:M("六边")},star:{icon:"star",label:M("星")},heart:{icon:"heart",label:M("心")},rose:{icon:"flower-2",label:M("玫瑰")},lissajous:{icon:"waves",label:M("李萨如")},infinity:{icon:"infinity",label:M("无穷")},text:{icon:"type",label:M("文字")}};function Qy(i,t,e){const n=K("div",{class:"shape-grid",attrs:{role:"group","aria-label":M("图形")}}),s=new Map;for(const r of i){const o=Jy[r]??{icon:"circle-dot",label:r},a=K("button",{type:"button",class:r===t?"shape-btn is-active":"shape-btn",title:o.label},hs(o.icon,17),K("span",{text:o.label}));a.addEventListener("click",()=>e(r)),s.set(r,a),n.append(a)}return{root:n,setActive(r){for(const[o,a]of s)a.classList.toggle("is-active",o===r)}}}function Xh(i,t,e){const n=K("input",{type:"color",value:fc(t),attrs:{"aria-label":i}}),s=K("span",{class:"mono",text:fc(t).toUpperCase()});return n.addEventListener("input",()=>{const r=Of(n.value);s.textContent=n.value.toUpperCase(),e(r)}),K("label",{class:"swatch-input",title:`${i}${M(" 颜色")}`},n,`${i} `,s)}function tS(i,t={}){const e=K("input",{class:"text-input",type:"text",value:i,placeholder:t.placeholder??"",spellcheck:!1,autocomplete:"off",attrs:{maxlength:t.maxLength??24,"aria-label":t.ariaLabel??M("文字")}});return e.addEventListener("change",()=>t.onCommit?.(e.value)),e.addEventListener("keydown",n=>{n.key==="Enter"&&(e.blur(),t.onCommit?.(e.value))}),e}class $h{values=new Map;constructor(t,e){t.innerHTML="";for(const n of e){const s=document.createTextNode("—"),r=K("small",{text:n.unit??""}),o=K("span",{class:"metric-value"},s,r),a=K("div",{class:`metric-card${n.accent?" is-accent":""}`},K("span",{class:"metric-label",text:n.label}),o);t.append(a),this.values.set(n.key,{text:s,unit:r,card:a,def:n})}}update(t,e=[],n=[]){for(const[s,r]of this.values){const o=t[s],a=r.def.digits??(typeof o=="number"?Math.abs(o)>=100?0:Math.abs(o)>=10?1:2:0);r.text.textContent=typeof o=="number"?$e(o,a):o??"—",r.unit.textContent=r.def.unit??"",r.card.classList.toggle("is-warn",e.includes(s)),r.card.classList.toggle("is-danger",n.includes(s))}}}function eS(i,t){i.innerHTML="";for(const e of t){const n=K("dl",{class:"readout-grid"});for(const s of e.rows)n.append(K("dt",{text:s.label}),K("dd",{class:s.state?`is-${s.state}`:"",text:s.value}));i.append(K("div",{class:"readout-section"},K("div",{class:"readout-title"},K("span",{text:e.title}),e.meta?K("em",{text:e.meta}):null),n))}}function nS(i){const t=[[/^needs (\d+)% of the modelled trap force at ([\d.]+) Hz:.*$/,"$2 Hz 时模型需要 $1% 的陷阱力：前导饱和，小球会滞后或甩出。降低刷新率、提高绘制强度，或先做 Spin 标定。"],[/^LOST: at the modelled lateral strength the simulated bead lags the trap by ([\d.]+) mm \(> ([\d.]+) mm, the escape radius\).*$/,"LOST：仿真小球滞后陷阱 $1 mm（逃逸半径 $2 mm），会掉球。降低刷新率、提高绘制强度，或提高横向强度。"],[/^at risk: the bead escapes in the simulation if the trap is (\d+)% weaker than modelled.*$/,"风险：如果实际陷阱比模型弱 $1%，仿真小球会逃出。建议做 Spin 标定或留出刷新率余量。"],[/^simulated bead is pushed ([\d.]+) mm off the trap, near the force peak \(([\d.]+) mm\) where it slips and bends the trail.*$/,"仿真小球被推离陷阱 $1 mm，接近力峰（$2 mm），会打滑并弯折轨迹。降低刷新率或提高绘制强度。"],[/^shape distortion up to ([\d.]+) mm if the lateral strength is (\d+)% off; the spin test calibrates it$/,"横向强度偏差 $2% 时形状误差可达 $1 mm；Spin 标定可以校准。"],[/^device interpolation error ([\d.]+) mm: the path needs more than (\d+) points - slow it down or shrink it$/,"设备插值误差 $1 mm：路径需要多于 $2 个点。放慢刷新或缩小图形。"],[/^refresh ([\d.]+) Hz is below persistence of vision; use a long camera exposure or a smaller shape$/,"刷新率 $1 Hz 低于视觉暂留阈值；请用长曝光拍摄，或缩小图形。"],[/^the figure reaches ([\d.]+) mm off the array axis, where the trap keeps only (\d+)% of its force; centre or shrink it to draw faster$/,"图形最远到达距阵列轴 $1 mm，那里陷阱只剩 $2% 的力；把图形移到中心或缩小可以画得更快。"],[/^the trap is too weak for motion at this level \(model\): raise the draw level or the lateral strength$/,"这个强度下模型认为陷阱不足以运动：提高绘制强度或横向强度。"]];for(const[e,n]of t)if(e.test(i))return i.replace(e,n);return i}function go(i,t,e="模型检查通过：轨迹在陷阱能力范围内"){if(i.innerHTML="",t.length===0){i.append(K("div",{class:"warning-empty"},hs("check",13),K("span",{text:e}))),ii(i);return}for(const n of t){const s=/^(LOST|at risk)/i.test(n);i.append(K("div",{class:`warning-item${s?" is-bad":""}`},K("span",{text:nS(n)})))}}class iS{constructor(t,e=60){this.container=t,this.limit=e}container;limit;lines=[];add(t,e="info"){const n=new Date,s=`${String(n.getHours()).padStart(2,"0")}:${String(n.getMinutes()).padStart(2,"0")}:${String(n.getSeconds()).padStart(2,"0")}`;this.lines.push({time:s,text:t,kind:e}),this.lines.length>this.limit&&this.lines.shift(),this.render()}clear(){this.lines.length=0,this.render()}render(){this.container.innerHTML="";for(const t of[...this.lines].reverse())this.container.append(K("div",{class:`log-line is-${t.kind}`},K("time",{text:t.time}),K("span",{text:t.text})))}}function Br(i,t,e,n){i.hidden=!e,t&&n&&(t.textContent=n)}const sS="#65d8e7",rS="#ffb648",aS="rgba(255,255,255,0.075)",Yr="rgba(183,196,207,0.62)",ld="rgba(127,142,156,0.8)",cd="10px ui-monospace, SFMono-Regular, Consolas, monospace";function hd(i){const t=i.clientWidth,e=i.clientHeight;if(t<8||e<8)return null;const n=Math.min(window.devicePixelRatio||1,2),s=Math.round(t*n),r=Math.round(e*n);(i.width!==s||i.height!==r)&&(i.width=s,i.height=r);const o=i.getContext("2d");return o?(o.setTransform(n,0,0,n,0,0),o.clearRect(0,0,t,e),{ctx:o,width:t,height:e}):null}function Yh(i,t,e,n,s=1.2){if(t.length!==0){i.beginPath(),i.strokeStyle=n,i.lineWidth=s,i.lineJoin="round";for(let r=0;r<t.length;r++)r===0?i.moveTo(e[r],t[r]):i.lineTo(e[r],t[r]);i.stroke()}}function oS(i,t,e=0){const n=hd(i);if(!n)return;const{ctx:s,width:r,height:o}=n,a=34,c=30,l=10,u=17,h=r-a-c,d=o-l-u;if(h<10||d<10)return;s.fillStyle="rgba(255,255,255,0.018)",s.fillRect(a,l,h,d),s.strokeStyle=aS,s.lineWidth=1,s.fillStyle=Yr,s.font=cd,s.textAlign="right",s.textBaseline="middle";for(let y=0;y<=4;y++){const w=l+d*y/4;s.beginPath(),s.moveTo(a,w),s.lineTo(a+h,w),s.stroke()}if(!t||t.speed.length===0){s.fillStyle=ld,s.textAlign="center",s.fillText(M("无规划数据"),a+h/2,l+d/2);return}let p=0,_=0;for(let y=0;y<t.speed.length;y++)t.speed[y]>p&&(p=t.speed[y]),t.accel[y]>_&&(_=t.accel[y]);const g=t.raw?1e-9:1;p=Math.max(p*1e3*1.12,g),_=Math.max(_*1.12,g);const m=t.speed.length,f=t.periodS*1e3,T=new Float64Array(m),E=new Float64Array(m),x=new Float64Array(m);for(let y=0;y<m;y++)T[y]=a+h*y/(m-1||1),E[y]=l+d-t.speed[y]*1e3*d/p,x[y]=l+d-t.accel[y]*d/_;const C=s.createLinearGradient(0,l,0,l+d);C.addColorStop(0,"rgba(101,216,231,0.22)"),C.addColorStop(1,"rgba(101,216,231,0)"),s.beginPath(),s.moveTo(T[0],l+d);for(let y=0;y<m;y++)s.lineTo(T[y],E[y]);s.lineTo(T[m-1],l+d),s.closePath(),s.fillStyle=C,s.fill(),Yh(s,x,T,"rgba(255,182,72,0.72)",1),Yh(s,E,T,sS,1.6),s.fillStyle=Yr,s.textAlign="right",s.textBaseline="top";const R=p>=10?p.toFixed(0):p>=.1?p.toFixed(2):p.toExponential(1);s.fillText(R,a-6,l),s.fillStyle="rgba(101,216,231,0.75)",s.fillText("mm/s",a-6,l+11),s.textAlign="left",s.fillStyle="rgba(255,182,72,0.78)";const L=t.raw?"0":_>=1?_.toFixed(0):_.toExponential(1);s.fillText(t.raw?"a 0":`${L} m/s²`,a+h+5,l),s.fillStyle=Yr,s.textAlign="center",s.textBaseline="top",s.fillText("0",a,l+d+4),s.fillText(t.raw?on(f/2):`${(f/2).toFixed(0)}`,a+h/2,l+d+4),s.fillText(t.raw?on(f):`${f.toFixed(0)} ms`,a+h,l+d+4);const I=a+h*Math.max(0,Math.min(1,e));s.strokeStyle="rgba(255,255,255,0.36)",s.setLineDash([2,3]),s.beginPath(),s.moveTo(I,l),s.lineTo(I,l+d),s.stroke(),s.setLineDash([]),s.fillStyle=rS,s.beginPath(),s.arc(I,l+d-t.accel[Math.min(m-1,Math.floor(e*m))]/_*d,2,0,Math.PI*2),s.fill()}function lS(i){let t=1/0,e=-1/0,n=1/0,s=-1/0;const r=(a,c,l=1)=>{for(let u=0;u<a.length;u+=l){const h=a[u]*1e3,d=c[u]*1e3;h<t&&(t=h),h>e&&(e=h),d<n&&(n=d),d>s&&(s=d)}};if(r(i.targetX,i.targetY),r(i.trapX,i.trapY,2),r(i.beadX,i.beadY,2),!Number.isFinite(t))return{minX:-10,maxX:10,minY:-10,maxY:10};const o=Math.max(2,(e-t)*.08,(s-n)*.08);return{minX:t-o,maxX:e+o,minY:n-o,maxY:s+o}}function cS(i,t,e=0){const n=hd(i);if(!n)return;const{ctx:s,width:r,height:o}=n,a=16,c=14,l=r-a*2,u=o-a*2-c;if(l<10||u<10)return;if(s.fillStyle="rgba(255,255,255,0.016)",s.fillRect(a,a,l,u),!t){s.fillStyle=ld,s.textAlign="center",s.textBaseline="middle",s.fillText(M("无规划数据"),r/2,o/2);return}const h=lS(t),d=Math.min(l/(h.maxX-h.minX),u/(h.maxY-h.minY)),p=a+l/2,_=a+u/2,g=(h.minX+h.maxX)/2,m=(h.minY+h.maxY)/2,f=S=>p+(S-g)*d,T=S=>_-(S-m)*d,E=Math.max(h.maxX-h.minX,h.maxY-h.minY),x=E>60?20:E>30?10:5;s.strokeStyle="rgba(255,255,255,0.05)",s.lineWidth=1;for(let S=Math.ceil(h.minX/x)*x;S<=h.maxX;S+=x)s.beginPath(),s.moveTo(f(S),T(h.minY)),s.lineTo(f(S),T(h.maxY)),s.stroke();for(let S=Math.ceil(h.minY/x)*x;S<=h.maxY;S+=x)s.beginPath(),s.moveTo(f(h.minX),T(S)),s.lineTo(f(h.maxX),T(S)),s.stroke();const C=t.beadX.length;s.lineWidth=3.4,s.lineCap="round";for(let S=0;S<C;S++){const D=(S+1)%C;if(t.ledR[S]+t.ledG[S]+t.ledB[S]<6)continue;const F=.34;s.strokeStyle=`rgba(${Math.round(t.ledR[S])},${Math.round(t.ledG[S])},${Math.round(t.ledB[S])},${F})`,s.beginPath(),s.moveTo(f(t.beadX[S]*1e3),T(t.beadY[S]*1e3)),s.lineTo(f(t.beadX[D]*1e3),T(t.beadY[D]*1e3)),s.stroke()}const R=Math.floor(e*C),L=Math.max(6,Math.floor(C*.12));s.lineWidth=2.2;for(let S=0;S<L;S++){const D=(R-S+C*2)%C,F=(D+1)%C;t.ledR[D]+t.ledG[D]+t.ledB[D]<6||(s.strokeStyle=`rgb(${Math.round(t.ledR[D])},${Math.round(t.ledG[D])},${Math.round(t.ledB[D])})`,s.beginPath(),s.moveTo(f(t.beadX[D]*1e3),T(t.beadY[D]*1e3)),s.lineTo(f(t.beadX[F]*1e3),T(t.beadY[F]*1e3)),s.stroke())}s.strokeStyle="rgba(170,184,196,0.42)",s.lineWidth=1,s.setLineDash([3,4]),s.beginPath();for(let S=0;S<t.trapX.length;S+=2){const D=f(t.trapX[S]*1e3),F=T(t.trapY[S]*1e3);S===0?s.moveTo(D,F):s.lineTo(D,F)}s.closePath(),s.stroke(),s.setLineDash([]),s.fillStyle="rgba(255,182,72,0.5)";for(const S of t.points)s.fillRect(f(S.xUm/1e3)-.8,T(S.yUm/1e3)-.8,1.6,1.6);if(t.simBeadX&&t.simBeadY){s.strokeStyle="rgba(255,255,255,0.6)",s.lineWidth=.8,s.beginPath();for(let S=0;S<t.simBeadX.length;S+=2){const D=f(t.simBeadX[S]*1e3),F=T(t.simBeadY[S]*1e3);S===0?s.moveTo(D,F):s.lineTo(D,F)}s.stroke()}if(C>0){const S=Math.min(C-1,Math.max(0,Math.floor(e*C))),D=f(t.beadX[S]*1e3),F=T(t.beadY[S]*1e3),z=s.createRadialGradient(D,F,0,D,F,9);z.addColorStop(0,"rgba(255,255,255,0.95)"),z.addColorStop(.3,"rgba(255,214,138,0.7)"),z.addColorStop(1,"rgba(255,182,72,0)"),s.fillStyle=z,s.beginPath(),s.arc(D,F,9,0,Math.PI*2),s.fill()}const I=x,y=I*d,w=o-7;s.strokeStyle="rgba(255,255,255,0.4)",s.lineWidth=1,s.beginPath(),s.moveTo(r-a-y,w),s.lineTo(r-a,w),s.stroke(),s.fillStyle=Yr,s.font=cd,s.textAlign="center",s.textBaseline="bottom",s.fillText(`${I} mm`,r-a-y/2,w-2)}let Zi=null;function hS(){return Zi||(Zi=document.getElementById("toastStack")),Zi||(Zi=K("div",{class:"toast-stack",id:"toastStack"}),document.body.append(Zi)),Zi}function _e(i,t="info",e=2800){const n=hS(),s=t==="ok"?"check":t==="error"?"triangle-alert":"info",r=K("div",{class:`toast is-${t}`,attrs:{role:"status"}},hs(s,14),K("span",{text:i}));for(n.append(r),ii(r);n.children.length>4;)n.firstElementChild?.remove();window.setTimeout(()=>{r.classList.add("is-leaving"),window.setTimeout(()=>r.remove(),260)},e)}const qh=[...Object.keys(ea),"text"],_o={circle:M("圆"),square:M("方"),triangle:M("三角"),hexagon:M("六边"),star:M("五角星"),heart:M("心形"),rose:M("玫瑰线"),lissajous:M("李萨如"),infinity:M("无穷"),text:M("文字")};function Ht(i){const t=document.getElementById(i);if(!t)throw new Error(`missing element #${i}`);return t}class uS{constructor(t,e,n,s){this.host=t,this.devices=e,this.client=n,this.ui=s,this.cfg=t.cfg,this.selectedShape=qh.includes(s.displayShape)?s.displayShape:"circle",this.view=s.displayView,this.speed=s.speed||1,this.log=new iS(Ht("displayLog")),this.metrics=this.createMetrics(),this.scene=new Ox(Ht("displayCanvas"),Ht("displayStage")),this.scene.onStats=m=>this.host.setFps(m),this.levelFill=K("i"),this.levelCaption=K("div",{class:"level-caption"}),this.loading=Ht("displayLoading"),this.loadingText=Ht("displayLoadingText"),this.stageError=Ht("displayStageError"),this.loopFill=Ht("displayLoopFill"),this.clock=Ht("displayClock"),this.paletteStrip=K("div",{class:"palette-strip"}),this.resizeObserver=new ResizeObserver(()=>this.drawCharts(this.phase)),this.resizeObserver.observe(Ht("displayMetrics")),this.resizeObserver.observe(Ht("speedChart").parentElement);const r=this.buildModeSection(),o=this.buildTrapSection(),a=this.buildShapeSection(),c=this.buildColourSection(),l=this.buildMotionSection(),u=this.buildHoloSection(),h=this.buildUlmSection(),d=this.buildConfigSection();Ht("displayControls").append(r.root,o.root,a.root,c.root,l.root,u,h,d),ii(Ht("displayControls")),this.levelSlider=o.level,this.lateralSlider=l.lateral,this.refreshSlider=l.refresh,this.cxSlider=a.cx,this.cySlider=a.cy,this.normalMotion=l.normal,this.motionRoot=l.root,this.rawMotion=r.raw,this.liveX=r.liveX,this.liveY=r.liveY,this.liveSpeed=r.liveSpeed,this.liveAccel=r.liveAccel,this.rawActual=r.rawActual,this.unlimitedToggle=r.toggle,this.spanEl=a.span,this.textRow=a.textRow,this.textField=a.textField,this.shapeGridHandle=a.grid,this.spinButton=o.spin,this.playButton=Ht("displayPlay");const p=Ue(M("规划"),{icon:"scan-line",variant:"primary",onClick:()=>{this.replan(!0)}});this.stickyPlay=Ue(M("播放"),{icon:"play",onClick:()=>{this.togglePlayback()}});const _=Ue(M("停止"),{icon:"square",onClick:()=>{this.stopPlayback()}}),g=Ht("displayRail");g.insertBefore(K("div",{class:"rail-actions"},p,this.stickyPlay,_),g.querySelector(".rail-foot")),this.syncUnlimitedUi(),this.syncPatternUi(),this.bindHud(),this.bindPlayback(),this.syncShapeUi(),this.updateLevelMeter(),this.syncSpeedSelect(),this.applyView(this.view,!1),this.log.add(M("工作区就绪 · 规则来自原 Python 实现"),"ok"),this.log.add(this.devices.isDemo?M("演示硬件已加载（未连接真实设备）"):`${M("已连接 ")}${this.devices.state.label}`,"info"),this.pollTimer=window.setInterval(()=>{this.pollStatus()},700)}host;devices;client;ui;cfg;log;metrics;scene;plan=null;session=null;sessionVersion=-1;selectedShape;view;playing=!1;phase=0;speed;lastFrame=0;raf=0;lastChart=0;planSeq=0;planning=!1;pendingPlan=!1;lastStatus=null;pollTimer=0;pollBusy=!1;fieldCache=new Map;fieldSeq=0;spinArmed=!1;lastDeviceVersion=-1;visible=!1;levelSlider;lateralSlider;refreshSlider;cxSlider;cySlider;liveLevel=255;liveSpeedNow=0;realtime=!1;autoLevitated=!1;liveSending=!1;livePending=!1;liveSaveTimer=0;liveHudAt=0;live=new up(()=>({speedMmS:this.cfg.unlimited.speedMmS,accelMmS2:this.cfg.unlimited.accelMmS2}),t=>this.onLiveMove(t),35);normalMotion;motionRoot;rawMotion;liveX;liveY;liveSpeed;liveAccel;rawActual;unlimitedToggle;spanEl;textRow;textField;shapeGridHandle;levelFill;levelCaption;spinButton;playButton;stickyPlay;loading;loadingText;stageError;loopFill;clock;paletteStrip;resizeObserver;patternSeg=null;patternRadiusSlider=null;patternSpanSlider=null;patternCaption=null;holoStatusEl=null;holoListEl=null;holoFrames=[];lastHolo=null;holoPreviewAt=0;lastFlags=0;buildTrapSection(){const t=this.cfg,e=ce({label:M("悬停强度"),min:20,max:255,step:1,value:t.trap.level,unit:"/255",onInput:_=>{t.trap.level=Math.round(_),this.updateLevelMeter(),this.host.saveConfig()},onChange:_=>{const g=Math.round(_);t.trap.level=g,this.updateLevelMeter(),this.host.saveConfig(),this.session?.state===Re.Hover&&this.session.setLevel(g).catch(m=>this.fail(m)),this.cfg.unlimited.enabled&&(this.liveLevel=g,this.livePending=!0,this.flushLiveTarget(),this.updateLiveUi())}}),n=ce({label:M("绘制强度"),min:0,max:255,step:1,value:t.planner.drawLevel,unit:"/255",hint:M("0 = 沿用悬停强度；255 是满功率。"),onInput:_=>{t.planner.drawLevel=Math.round(_)},onChange:()=>{this.host.saveConfig(),this.schedulePlan()}}),s=K("div",{class:"level-meter"},this.levelFill),r=Or(Object.keys(qr).map(_=>({value:_,label:M(va[_]??_),title:`${M(va[_]??_)} · trap_mode ${qr[_]}`})),t.trap.field,_=>{t.trap.field=_,this.host.saveConfig(),this.syncPatternUi(),this.schedulePlan(!0),this.applyOutputConfig()},"segmented-wrap"),o=K("p",{class:"section-note"}),a=ce({label:M("图案半径"),min:.5,max:20,step:.1,value:t.trap.patternRadiusMm,unit:"mm",hint:M("环形 / 涡旋 / 双环的中心半径，双焦的间距；固件下限 0.5 mm。"),onInput:_=>{t.trap.patternRadiusMm=_},onChange:()=>{this.host.saveConfig(),this.schedulePlan(!0),this.applyOutputConfig()}}),c=ce({label:M("涡旋相位跨度"),min:0,max:255,step:1,value:t.trap.phaseSpan,unit:"/256",hint:M("0 = 一整圈；只在涡旋（mode 4）下有效。"),onInput:_=>{t.trap.phaseSpan=Math.round(_)},onChange:()=>{this.host.saveConfig(),this.schedulePlan(!0),this.applyOutputConfig()}});this.patternSeg=r,this.patternRadiusSlider=a,this.patternSpanSlider=c,this.patternCaption=o;const l=Ue(M("起浮 / 接管"),{icon:"power",variant:"primary",block:!0,onClick:()=>{this.levitate()}}),u=Ue(M("落球"),{icon:"arrow-down",onClick:()=>{this.dropBead()}}),h=Ue(M("Spin 标定"),{icon:"gauge",onClick:()=>{this.onSpin()}}),d=Ue(M("急停"),{icon:"zap",variant:"danger",title:M("立即关场（E-STOP）"),onClick:()=>{this.emergencyStop()}});return{root:Kn({title:M("声场与强度"),eyebrow:"TRAP",actions:K("span",{class:"eyebrow",text:"MOTION v7.5"})},r.root,o,a.root,c.root,e.root,n.root,s,this.levelCaption,K("div",{class:"btn-row"},d),K("div",{class:"btn-row"},l),K("div",{class:"btn-row"},u,h),K("p",{class:"section-note",text:M("先打开陷阱，再把泡沫小球放进声场。Spin 标定把横向强度写进配置。")})),level:e,drawLevel:n,spin:h}}buildShapeSection(){const t=this.cfg,e=Qy(qh,this.selectedShape,h=>this.selectShape(h)),n=tS(t.display.text,{placeholder:M("输入英文、数字或符号"),ariaLabel:M("文字内容"),onCommit:h=>{t.display.text=h.toUpperCase(),this.selectedShape="text",this.ui.displayShape="text",this.shapeGridHandle.setActive("text"),this.syncShapeUi(),this.schedulePlan(!0)}}),s=K("div",{class:"inline-row"},n,Ue(M("绘制"),{variant:"small",onClick:()=>this.textField.blur()})),r=ce({label:M("图形尺寸"),min:2,max:60,step:.5,value:t.display.sizeMm,unit:"mm",onInput:h=>{t.display.sizeMm=h},onChange:()=>{this.host.saveConfig(),this.schedulePlan()}}),o=ce({label:M("文字高度"),min:2,max:30,step:.5,value:t.display.textHeightMm,unit:"mm",onInput:h=>{t.display.textHeightMm=h},onChange:()=>{this.host.saveConfig(),this.selectedShape==="text"&&this.schedulePlan()}}),a=ce({label:M("中心 X"),min:-35,max:35,step:.5,value:t.display.centerXMm,unit:"mm",onInput:h=>{t.display.centerXMm=h,t.unlimited.enabled&&this.applyLiveCenter()},onChange:()=>{this.host.saveConfig(),t.unlimited.enabled||this.schedulePlan()}}),c=ce({label:M("中心 Y"),min:-35,max:35,step:.5,value:t.display.centerYMm,unit:"mm",onInput:h=>{t.display.centerYMm=h,t.unlimited.enabled&&this.applyLiveCenter()},onChange:()=>{this.host.saveConfig(),t.unlimited.enabled||this.schedulePlan()}});a.root.classList.add("center-duplicate"),c.root.classList.add("center-duplicate");const l=K("span",{class:"eyebrow",text:"SHAPE"});return{root:Kn({title:M("图形与摆放"),eyebrow:"SHAPE",actions:l},e.root,s,r.root,o.root,a.root,c.root,K("p",{class:"section-note",text:M("小图形画得更快；图形离阵列轴心越远，陷阱越弱。")})),grid:e,textRow:s,textField:n,span:l,cx:a,cy:c}}buildColourSection(){const t=this.cfg,e=Or([{value:"wheel",label:M("色轮")},{value:"gradient",label:M("渐变")},{value:"solid",label:M("单色")}],t.display.colorScheme,l=>{t.display.colorScheme=l,this.host.saveConfig(),this.schedulePlan()},"seg-wide"),n=K("div",{class:"swatch-row"},Xh("A",t.display.colorA,l=>{t.display.colorA=l,this.host.saveConfig()}),Xh("B",t.display.colorB,l=>{t.display.colorB=l,this.host.saveConfig()})),s=ce({label:M("颜色流动"),min:0,max:1.55,step:.05,value:t.display.hueSpinRevS,unit:"rev/s",onInput:l=>{t.display.hueSpinRevS=l},onChange:()=>this.host.saveConfig()}),r=ce({label:M("亮度"),min:0,max:1,step:.02,value:t.display.brightness,format:l=>`${Math.round(l*100)}`,unit:"%",onInput:l=>{t.display.brightness=l},onChange:()=>{this.host.saveConfig(),this.schedulePlan()}}),o=ce({label:M("慢处调暗"),min:0,max:1,step:.05,value:t.display.evenLines,format:l=>`${Math.round(l*100)}`,unit:"%",hint:M("让拐角与笔画端点不过曝，整条线曝光一致。"),onInput:l=>{t.display.evenLines=l},onChange:()=>{this.host.saveConfig(),this.schedulePlan()}}),a=Ue(M("实时上色"),{icon:"palette",onClick:()=>{this.recolor()}});return{root:Kn({title:M("颜色与光"),eyebrow:"COLOUR"},e.root,n,this.paletteStrip,s.root,r.root,o.root,K("div",{class:"btn-row"},a))}}buildModeSection(){const t=this.cfg,e=Ds({label:M("解除所有限制"),checked:t.unlimited.enabled,hint:M("开启后自动起浮，中心 X/Y、手柄左摇杆与 WASD 直接实时下发，不走规划和播放。"),onChange:u=>{this.setUnlimited(u).catch(h=>this.fail(h))}});e.input.id="unlimitedToggle";const n=K("div",{class:"raw-summary"}),s=ce({label:M("中心 X"),min:-35,max:35,step:.1,value:t.display.centerXMm,unit:"mm",onInput:u=>{t.display.centerXMm=u,this.applyLiveCenter()},onChange:()=>this.host.saveConfig()});s.input.id="liveX";const r=ce({label:M("中心 Y"),min:-35,max:35,step:.1,value:t.display.centerYMm,unit:"mm",onInput:u=>{t.display.centerYMm=u,this.applyLiveCenter()},onChange:()=>this.host.saveConfig()});r.input.id="liveY";const o=ce({label:M("移动速度"),min:.01,max:50,step:.01,value:t.unlimited.speedMmS,unit:"mm/s",hint:M("手柄左摇杆 / WASD 的目标速度；可播放中实时改。"),onInput:u=>{t.unlimited.speedMmS=u,this.updateRawSummary()},onChange:()=>{this.host.saveConfig(),this.updateRawSummary(),this.realtime&&this.updateLiveUi()}});o.input.id="liveSpeed";const a=ce({label:M("加速度"),min:.1,max:500,step:.1,value:t.unlimited.accelMmS2,unit:"mm/s²",hint:M("速度向目标值逼近的加速度；越小越柔和。"),onInput:u=>{t.unlimited.accelMmS2=u,this.updateRawSummary()},onChange:()=>{this.host.saveConfig(),this.updateRawSummary(),this.realtime&&this.updateLiveUi()}});a.input.id="liveAccel";const c=K("div",{class:"raw-group"},s.root,r.root,o.root,a.root,n,K("p",{class:"section-note",text:M("开启即自动打开声场：修改中心 X/Y 会立即下发；Xbox 左摇杆或 WASD 以设定的速度/加速度连续移动。不生成路径、不需要规划或播放。")}));return{root:Kn({title:M("模式"),eyebrow:"MODE"},e.root,c),raw:c,liveX:s,liveY:r,liveSpeed:o,liveAccel:a,rawActual:n,toggle:e}}buildMotionSection(){const t=this.cfg,e=ce({label:M("刷新率"),min:0,max:100,step:.5,value:t.display.refreshHz,unit:"Hz",hint:M("0 = 自动：在模型力用 60% 内取最快循环。"),onInput:l=>{t.display.refreshHz=l},onChange:l=>{t.display.refreshHz=l,this.host.saveConfig(),this.schedulePlan()}}),n=ce({label:M("横向陷阱强度"),min:5,max:3e3,step:1,value:Kr(t),unit:"m/s²",hint:M("255 级时测得的横向加速度；Spin 标定会自动写入。"),onInput:l=>{Kl(t,l)},onChange:()=>{this.host.saveConfig(),this.schedulePlan()}}),s=ce({label:M("jerk 平滑窗口"),min:0,max:30,step:.5,value:t.planner.jerkTimeMs,unit:"ms",onInput:l=>{t.planner.jerkTimeMs=l},onChange:()=>{this.host.saveConfig(),this.schedulePlan()}}),r=ce({label:M("拐角圆角"),min:0,max:6,step:.1,value:t.planner.cornerRadiusMm,unit:"mm",onInput:l=>{t.planner.cornerRadiusMm=l===0?.01:l},onChange:()=>{this.host.saveConfig(),this.schedulePlan()}}),o=Or([{value:"catmull",label:"Catmull-Rom"},{value:"linear",label:M("线性")}],t.planner.interpolation,l=>{t.planner.interpolation=l,this.host.saveConfig()},"seg-wide"),a=K("div",{class:"normal-motion"},e.root,n.root,s.root,r.root,o.root,K("p",{class:"section-note",text:M("规划器做时间最优速度、抗共振滤波与前馈；仿真只给提示，不限制播放。")}));return{root:Kn({title:M("运动与预览"),eyebrow:"MOTION"},a),lateral:n,refresh:e,normal:a}}syncPatternUi(){const t=xi(this.cfg);if(this.patternSeg?.setValue(this.cfg.trap.field),this.patternSpanSlider?.setDisabled(t!==4),this.patternRadiusSlider?.setDisabled(t===0),this.patternCaption){const e=M(va[this.cfg.trap.field]??this.cfg.trap.field),n=this.cfg.trap.phaseSpan===0?M("整圈"):`${this.cfg.trap.phaseSpan}/256`;this.patternCaption.textContent=t===0?`${e}${M(" · 固件 trap_mode 0（无图案偏移）")}`:`${e}${M(" · 固件 trap_mode ")}${t}${M(" · 半径 ")}${this.cfg.trap.patternRadiusMm.toFixed(1)}${M(" mm · 跨度 ")}${n}`}}async applyOutputConfig(){if(this.session)try{await this.session.applyOutputConfig()}catch(t){this.log.add(`${M("声场参数下发失败：")}${String(t)}`,"warn")}}buildHoloSection(){const t=this.cfg,e=K("p",{class:"section-note"});this.holoStatusEl=e;const n=K("div",{class:"holo-list"});this.holoListEl=n;const s=K("select",{class:"mini-select holo-picker",attrs:{"aria-label":M("添加全息关键帧")}});for(const m of[...Object.keys(ea),"text"]){const f=document.createElement("option");f.value=m,f.textContent=_o[m]??m,s.append(f)}const r=Ue(M("添加关键帧"),{variant:"small",onClick:()=>{if(t.holo.shapes.length>=Vs){_e(`${M("两次上传之间最多 ")}${Vs}${M(" 帧")}`,"info");return}t.holo.shapes=[...t.holo.shapes,s.value],this.host.saveConfig(),this.renderHoloList(),this.holoFrames=[]}}),o=Ue(M("清空"),{variant:"small",onClick:()=>{t.holo.shapes=[],this.host.saveConfig(),this.renderHoloList(),this.holoFrames=[]}}),a=ce({label:M("形变时间"),min:50,max:1e4,step:50,value:t.holo.transitionMs,unit:"ms",hint:M("相邻关键帧之间在设备端插值的时长。"),onInput:m=>{t.holo.transitionMs=Math.round(m)},onChange:()=>{this.host.saveConfig(),this.applyHoloConfig()}}),c=ce({label:M("全息帧率"),min:uu,max:du,step:10,value:t.holo.outputRateHz,unit:"Hz",onInput:m=>{t.holo.outputRateHz=Math.round(m)},onChange:()=>{this.host.saveConfig(),this.applyHoloConfig()}}),l=ce({label:M("全息幅度"),min:0,max:128,step:1,value:t.holo.level,unit:"/128",hint:M("线性幅度：128 就是 50% 占空比的满幅度。"),onInput:m=>{t.holo.level=Math.round(m)},onChange:()=>{this.host.saveConfig(),this.applyHoloConfig()}}),u=ce({label:M("循环周期"),min:0,max:2e4,step:100,value:t.holo.loopMs,unit:"ms",hint:M("0 = 由帧数 × 形变时间推导。"),onInput:m=>{t.holo.loopMs=Math.round(m)},onChange:()=>{this.host.saveConfig(),this.applyHoloConfig()}}),h=Ds({label:M("停在最后一帧"),checked:t.holo.holdLast,hint:M("关闭则回卷到第 0 帧继续循环。"),onChange:m=>{t.holo.holdLast=m,this.host.saveConfig(),this.applyHoloConfig()}}),d=Ds({label:M("幅度 γ 校正"),checked:t.holo.gamma,hint:M("把线性幅度经 sin(π·l/256) 反查成占空比，低声压更细腻。"),onChange:m=>{t.holo.gamma=m,this.host.saveConfig(),this.applyHoloConfig()}}),p=Ue(M("上传并开始"),{icon:"layers",variant:"primary",block:!0,onClick:()=>{this.holoRun()}}),_=Ue(M("场图预览"),{icon:"waves",onClick:()=>{this.holoPreviewNow()}}),g=Ue(M("停止形变"),{icon:"square",onClick:()=>{this.holoHalt()}});return this.renderHoloList(),this.updateHoloStatus(),Kn({title:M("全息变形"),eyebrow:"HOLOGRAM",actions:K("span",{class:"eyebrow",text:"0xA0..0xA5"})},K("p",{class:"section-note",text:M("把多个图形上传成 84 路相位关键帧，由设备端按自己的帧时钟插值 —— USB 抖动不会让声场跳变。")}),K("p",{class:"section-note",text:M("40 kHz 在 100 mm 处的焦斑约 20 mm：比这更小的图形会糊成一团。想看清晰的形变，先把「图形尺寸」调到 30 mm 以上。")}),n,K("div",{class:"inline-row"},s,r,o),a.root,c.root,l.root,u.root,h.root,d.root,K("div",{class:"btn-row"},p),K("div",{class:"btn-row"},_,g),e)}renderHoloList(){const t=this.holoListEl;if(!t)return;Qi(t);const e=this.cfg.holo.shapes;if(e.length===0){t.append(K("p",{class:"section-note",text:M("还没有关键帧：先添加至少一帧。")}));return}e.forEach((n,s)=>{const r=K("span",{class:"holo-chip"},K("b",{text:String(s)}),K("span",{text:_o[n]??n}),K("button",{type:"button",class:"chip-x",text:"×",title:`${M("移除第 ")}${s}${M(" 帧")}`,attrs:{"aria-label":`${M("移除第 ")}${s}${M(" 帧")}`}}));r.querySelector("button")?.addEventListener("click",()=>{this.cfg.holo.shapes=this.cfg.holo.shapes.filter((o,a)=>a!==s),this.host.saveConfig(),this.renderHoloList(),this.holoFrames=[]}),t.append(r)})}updateHoloStatus(){const t=this.holoStatusEl;if(!t)return;const e=this.lastHolo;if(!e){t.textContent=this.devices.current.profile.hasHologram?M("全息引擎待命（capability bit11 已就绪）。"):M("当前固件没有全息引擎：请烧录 v7.5+ 固件。");return}const n=`${e.stateName}${M(" · 第 ")}${e.currentKeyframe+1}/${e.keyframeCount}${M(" 帧 · α ")}${(e.alpha*100).toFixed(0)}% · ${e.fps.toFixed(0)}${M(" fps · 服务 ")}${e.serviceAvgUs}/${e.serviceMaxUs}${M(" µs · 丢帧 ")}${e.missedDeadlines}`;t.textContent=n}async applyHoloConfig(){if(!(!this.session||this.session.state!==Re.Hologram))try{await this.session.holoUpdate(this.session.holoConfig(this.holoFrames.length||this.cfg.holo.shapes.length))}catch(t){this.log.add(`${M("全息配置下发失败：")}${String(t)}`,"warn")}}holoFrameList(){return this.cfg.holo.shapes.map(t=>Ip(this.cfg,t,{samples:56}).frame)}async holoRun(){try{if(!this.devices.current.hasHologram){_e(M("当前设备固件没有全息关键帧引擎"),"error");return}if(this.cfg.holo.shapes.length===0){_e(M("先添加至少一个关键帧"),"info");return}this.stopPlaybackLocal();const t=this.ensureSession();this.holoFrames=this.holoFrameList(),await t.holoStart(this.holoFrames,t.holoConfig(this.holoFrames.length)),this.lastHolo=await this.devices.current.holoStatus(),this.updateHoloStatus(),this.log.add(`${M("全息形变接管输出：")}${this.holoFrames.length}${M(" 帧 × ")}${this.cfg.holo.transitionMs} ms`,"ok"),_e(M("全息形变已开始"),"ok"),this.holoPreviewNow()}catch(t){this.fail(t)}}async holoHalt(){try{await this.ensureSession().holoStop(),this.lastHolo=await this.devices.current.holoStatus().catch(()=>null),this.updateHoloStatus(),this.log.add(M("全息形变已停止"),"info")}catch(t){this.fail(t)}}async holoPreviewNow(){if(this.holoFrames.length===0&&(this.holoFrames=this.holoFrameList()),this.holoFrames.length===0){_e(M("先添加关键帧再预览"),"info");return}this.view!=="field"&&this.applyView("field",!1),this.holoPreviewAt=0,await this.holoPreviewFrame()}buildUlmSection(){const t=this.cfg,e=Ds({label:M("ULM 触觉调制"),checked:t.ulm.enabled,hint:M("焦点在路径上宏观移动的同时以触觉频率横向振荡（固件 flag bit7）。"),onChange:c=>{t.ulm.enabled=c,this.host.saveConfig(),this.applyOutputConfig()}}),n=ce({label:M("调制频率"),min:1,max:1e3,step:1,value:t.ulm.frequencyHz,unit:"Hz",hint:M("皮肤最敏感的 100–300 Hz 区间。"),onInput:c=>{t.ulm.frequencyHz=Math.round(c)},onChange:()=>{this.host.saveConfig(),this.applyOutputConfig()}}),s=ce({label:M("振幅"),min:0,max:5e4,step:10,value:t.ulm.amplitudeUm,unit:"µm",hint:M("0 = 由波速与频率推导（A = v / 2πf）。"),onInput:c=>{t.ulm.amplitudeUm=Math.round(c)},onChange:()=>{this.host.saveConfig(),this.applyOutputConfig()}}),r=ce({label:M("波速"),min:0,max:1e4,step:50,value:t.ulm.waveSpeedMmS,unit:"mm/s",hint:M("0 = 固件默认 5000 mm/s；只在振幅为 0 时参与推导。"),onInput:c=>{t.ulm.waveSpeedMmS=Math.round(c)},onChange:()=>{this.host.saveConfig(),this.applyOutputConfig()}}),o=Or([{value:"x",label:M("X 轴")},{value:"y",label:M("Y 轴")},{value:"ring",label:M("环形")}],t.ulm.axis,c=>{t.ulm.axis=c,this.host.saveConfig(),this.applyOutputConfig()}),a=Ds({label:M("单向锯齿"),checked:t.ulm.sawtooth,hint:M("锯齿每秒产生一次从 +A 到 −A 的跳变，用于单向扫掠触感。"),onChange:c=>{t.ulm.sawtooth=c,this.host.saveConfig(),this.applyOutputConfig()}});return Kn({title:M("触觉 ULM"),eyebrow:"ULM",actions:K("span",{class:"eyebrow",text:"MOTION_CONFIG 69..75"})},e.root,n.root,s.root,r.root,o.root,a.root,K("p",{class:"section-note",text:"ULM 与光绘路径同时生效：位模式仍按规划播放，焦点在每个输出帧被横向偏移。先低幅度试手感。"}))}createMetrics(){return this.cfg.unlimited.enabled?new $h(Ht("displayMetrics"),[{key:"x",label:M("中心 X"),unit:"mm",digits:2,accent:!0},{key:"y",label:M("中心 Y"),unit:"mm",digits:2},{key:"speed",label:M("速度"),unit:"mm/s",digits:2},{key:"accel",label:M("加速度"),unit:"mm/s²",digits:1},{key:"level",label:M("电平"),unit:"/255",digits:0},{key:"mode",label:M("输出"),digits:0}]):new $h(Ht("displayMetrics"),[{key:"refresh",label:M("刷新率"),unit:"Hz",digits:1,accent:!0},{key:"speed",label:M("峰值速度"),unit:"mm/s",digits:0},{key:"accel",label:M("峰值加速度"),unit:"m/s²",digits:0},{key:"force",label:M("力用"),unit:"%",digits:0},{key:"lead",label:M("前馈前导"),unit:"mm",digits:2},{key:"points",label:M("设备点"),unit:"pts",digits:0}])}syncUnlimitedUi(){const t=this.cfg.unlimited.enabled;this.normalMotion.hidden=t,this.motionRoot.hidden=t,this.rawMotion.hidden=!t,this.unlimitedToggle.setChecked(t),this.liveX.setValue(this.cfg.display.centerXMm,!0),this.liveY.setValue(this.cfg.display.centerYMm,!0),this.liveSpeed.setValue(this.cfg.unlimited.speedMmS,!0),this.liveAccel.setValue(this.cfg.unlimited.accelMmS2,!0),this.metrics=this.createMetrics(),Ht("displayHudEyebrow").textContent=t?"LIGHT PAINTING · LIVE TARGET":"LIGHT PAINTING · STANDING WAVE",this.updateRawSummary()}updateRawSummary(){if(!this.rawActual)return;const t=this.realtime?this.live.position:{xMm:this.cfg.display.centerXMm,yMm:this.cfg.display.centerYMm};Qi(this.rawActual),this.rawActual.append(K("span",{text:M("实时目标 ")}),K("strong",{text:`X ${$e(t.xMm,2)} / Y ${$e(t.yMm,2)} mm`}),K("span",{text:` · ${$e(this.cfg.unlimited.speedMmS,2)} mm/s · `}),K("strong",{text:`${$e(this.cfg.unlimited.accelMmS2,1)} mm/s²`}))}async setUnlimited(t){if(t!==this.cfg.unlimited.enabled){if(this.playing&&await this.stopPlayback(),t){this.cfg.unlimited.enabled=!0,this.host.saveConfig(),this.syncUnlimitedUi(),this.log.add(M("已解除限制：实时 XY 输出"),"warn"),await this.startRealtime()||(this.cfg.unlimited.enabled=!1,this.host.saveConfig(),this.syncUnlimitedUi(),await this.replan(!0));return}this.cfg.unlimited.enabled=!1,this.host.saveConfig(),await this.stopRealtime(),this.syncUnlimitedUi(),this.log.add(M("已恢复速度规划与动力学校验"),"warn"),this.host.setHint(M("规划模式：时间最优速度、抗共振滤波与仿真校验")),await this.replan(!0)}}async startRealtime(){if(this.realtime)return!0;this.plan=null,this.scene.setPlan(null),this.scene.setLiveTarget(0,0,!1),this.drawCharts(0);try{const t=this.ensureSession();if(t.state===Re.Running&&await t.stopDrawing(),t.state===Re.Idle){const s=await t.levitate();this.autoLevitated=!0,this.log.add(s,"ok")}this.liveLevel=Math.max(1,Math.min(255,Math.round(this.cfg.trap.level))),await t.setLevel(this.liveLevel);const e=this.cfg.display.centerXMm,n=this.cfg.display.centerYMm;return this.realtime=!0,document.body.classList.add("is-realtime"),this.live.start(e,n),this.scene.setLiveTarget(e,n,!0),this.livePending=!0,this.flushLiveTarget(),this.updateLiveUi(!0),this.log.add(`${M("实时输出已启动：X ")}${e.toFixed(2)} / Y ${n.toFixed(2)} mm`,"ok"),_e(M("实时输出：左摇杆 / WASD 移动，中心 X/Y 直接下发"),"ok",3500),!0}catch(t){return this.realtime=!1,this.live.stop(),document.body.classList.remove("is-realtime"),this.scene.setLiveTarget(0,0,!1),this.autoLevitated&&this.session&&this.session.state!==Re.Idle&&(await this.session.drop().catch(()=>{}),this.autoLevitated=!1),this.fail(t),!1}}async stopRealtime(){if(!this.realtime)return;this.realtime=!1,this.live.stop(),this.livePending=!1,window.clearTimeout(this.liveSaveTimer),this.liveSaveTimer=0,document.body.classList.remove("is-realtime"),this.scene.setLiveTarget(0,0,!1),this.host.saveConfig();const t=this.session;this.autoLevitated&&t&&t.state!==Re.Idle&&await t.drop().catch(()=>{}),this.autoLevitated=!1}applyLiveCenter(){const t=this.cfg.display.centerXMm,e=this.cfg.display.centerYMm;if(this.cxSlider.setValue(t,!0),this.cySlider.setValue(e,!0),this.liveX.setValue(t,!0),this.liveY.setValue(e,!0),this.liveX.setValue(t,!0),this.liveY.setValue(e,!0),this.realtime){this.live.setPosition(t,e);return}this.scene.setLiveTarget(t,e,!0),this.updateRawSummary()}onLiveMove(t){if(!this.realtime)return;const e=Math.max(-35,Math.min(35,t.xMm)),n=Math.max(-35,Math.min(35,t.yMm));this.cfg.display.centerXMm=e,this.cfg.display.centerYMm=n,this.cxSlider.setValue(e,!0),this.cySlider.setValue(n,!0),this.liveX.setValue(e,!0),this.liveY.setValue(n,!0),this.liveSpeedNow=Math.hypot(t.vxMmS,t.vyMmS),this.scene.setLiveTarget(e,n,!0),this.livePending=!0,this.flushLiveTarget(),this.scheduleLiveSave();const s=performance.now();s-this.liveHudAt>100&&(this.liveHudAt=s,this.updateLiveUi())}async flushLiveTarget(){if(this.liveSending||!this.realtime)return;const t=this.session;if(!(!t||t.state!==Re.Hover)){this.liveSending=!0;try{for(;this.livePending&&this.realtime&&(this.livePending=!1,this.session?.state===Re.Hover);){const{xMm:e,yMm:n}=this.live.position;await t.liveTarget(e,n,this.liveLevel)}}catch(e){this.fail(e)}finally{this.liveSending=!1}}}scheduleLiveSave(){window.clearTimeout(this.liveSaveTimer),this.liveSaveTimer=window.setTimeout(()=>{this.liveSaveTimer=0,this.host.saveConfig()},500)}updateLiveUi(t=!1){const{xMm:e,yMm:n}=this.live.position,s=this.session?.state===Re.Hover;this.metrics.update({x:e,y:n,speed:this.liveSpeedNow,accel:this.cfg.unlimited.accelMmS2,level:this.liveLevel,mode:s?"LIVE":"IDLE"}),Ht("displayPlanTitle").textContent=M("实时输出");const r=Ht("displayRefreshBadge");r.textContent=s?"LIVE":"IDLE",r.style.borderColor=s?"rgba(101,216,231,.42)":"rgba(255,182,72,.32)",r.style.color=s?"#9be7f0":"#ffc46b",Ht("displayPlanSub").textContent=`X ${$e(e,2)} · Y ${$e(n,2)} mm · ${$e(this.liveSpeedNow,2)} mm/s · a ${$e(this.cfg.unlimited.accelMmS2,1)} mm/s²`,Ht("planChartNote").textContent=M("实时坐标"),this.host.setHint(`${M("实时输出 · X ")}${$e(e,2)} / Y ${$e(n,2)} mm · ${$e(this.liveSpeedNow,2)} mm/s`),t&&(Ht("displayHudEyebrow").textContent="LIGHT PAINTING · LIVE TARGET",go(Ht("displayWarnings"),[],M("实时模式：无规划、无播放；中心坐标直接下发设备"))),this.updateRawSummary(),this.renderReadout()}buildConfigSection(){const t=K("input",{type:"file",accept:"application/json,.json",style:{display:"none"}});t.addEventListener("change",()=>{const r=t.files?.[0];r&&Ld(r).then(o=>{xo(o),_e(M("配置已导入，正在重载…"),"ok"),window.setTimeout(()=>window.location.reload(),450)}).catch(o=>this.fail(o))});const e=Ue(M("导出 JSON"),{icon:"download",onClick:()=>Ud(this.cfg)}),n=Ue(M("导入 JSON"),{icon:"upload",onClick:()=>t.click()}),s=Ue(M("恢复默认"),{icon:"rotate-ccw",variant:"small",onClick:()=>{window.confirm(M("恢复默认配置并重载？当前参数与会话设置会丢失。"))&&(Pd(),window.location.reload())}});return Kn({title:M("配置"),eyebrow:"CONFIG"},K("div",{class:"btn-row"},e,n),K("div",{class:"btn-row"},s),t,K("p",{class:"section-note",text:M("配置保存在浏览器 localStorage，可导出备份；也可以直接导入原 Python 程序的 ~/.umh_display.json。")}))}bindHud(){for(const t of document.querySelectorAll("[data-display-view]"))t.addEventListener("click",()=>{const e=t.dataset.displayView;this.applyView(e,!0)});Ht("displayResetView").addEventListener("click",()=>this.scene.resetView()),Ht("displayClearLog").addEventListener("click",()=>this.log.clear()),this.refreshSlider.setValue(this.cfg.display.refreshHz),this.lateralSlider.setValue(Kr(this.cfg)),this.updateLevelMeter()}bindPlayback(){this.playButton.addEventListener("click",()=>{this.togglePlayback()}),Ht("displaySpeed").addEventListener("change",t=>{this.speed=Number(t.target.value),this.ui.speed=this.speed,this.host.saveUiState()})}syncSpeedSelect(){const t=Ht("displaySpeed");t.value=String(this.speed)}selectShape(t){if(this.selectedShape=t,this.ui.displayShape=t,this.host.saveUiState(),this.shapeGridHandle.setActive(t),this.syncShapeUi(),t==="text"&&(this.textField.focus(),this.textField.select()),this.playing){_e(M("绘制中：停止后可重新规划"),"info");return}this.schedulePlan(!0)}syncShapeUi(){const t=this.selectedShape==="text";this.textRow.hidden=!t,this.spanEl.textContent=t?"TEXT":"SHAPE",this.textField.value=this.cfg.display.text}updateLevelMeter(){const t=this.cfg.trap.level,e=zs(t);this.levelFill.style.width=`${Math.max(2,t/255*100)}%`,this.levelCaption.innerHTML="",this.levelCaption.append(K("span",{text:`${M("声功率 ")}${Math.round(e*100)}%`}),K("span",{text:`duty ${Math.round(t*128/255)}/128`}))}applyView(t,e){this.view=t,this.ui.displayView=t,this.host.saveUiState();for(const n of document.querySelectorAll("[data-display-view]")){const s=n.dataset.displayView===t;n.classList.toggle("is-active",s),n.setAttribute("aria-pressed",String(s))}this.scene.setView(t),t==="field"&&e&&this.requestField()}shapeName(){return this.selectedShape==="text"?`text:${this.cfg.display.text}`:this.selectedShape}schedulePlan(t=!1){if(this.cfg.unlimited.enabled||this.playing)return;if(this.planning){this.pendingPlan=!0;return}const e=t?0:240;this.planTimer!==null&&window.clearTimeout(this.planTimer),this.planTimer=window.setTimeout(()=>{this.planTimer=null,this.replan(!1)},e)}planTimer=null;async replan(t){if(this.cfg.unlimited.enabled)return null;if(this.planning)return this.pendingPlan=!0,this.plan;this.planning=!0,this.pendingPlan=!1;const e=++this.planSeq;Br(this.loading,this.loadingText,!0,this.cfg.unlimited.enabled?M("正在生成原始轨迹…"):M("正在规划：速度 / 滤波 / 前馈…")),this.stageError.hidden=!0;try{const n=await this.client.plan(this.cfg,this.shapeName(),this.devices.current.profile.maxPathPoints);return e!==this.planSeq?null:(this.applyPlan(n),t&&this.log.add(n.raw?`${M("原始轨迹 ")}${n.name}${M(": 一圈 ")}${on(n.metrics.periodMs)} · ${n.points.length}${M(" 点")}`:`${M("规划 ")}${n.name}: ${n.metrics.refreshHz.toFixed(1)} Hz · ${n.points.length}${M(" 点")}`,"ok"),n)}catch(n){return this.stageError.hidden=!1,this.stageError.textContent=`${M("规划失败：")}${n instanceof Error?n.message:String(n)}`,this.log.add(`${M("规划失败：")}${String(n)}`,"error"),null}finally{this.planning=!1,Br(this.loading,this.loadingText,!1),this.pendingPlan&&(this.pendingPlan=!1,this.schedulePlan(!0))}}applyPlan(t){this.plan=t,this.phase=0,this.scene.setPlan(t),this.scene.setProgress(0,!1);const e=Ht("displayRefreshBadge");if(t.raw){const n=t.metrics;this.metrics.update({period:on(n.periodMs),speed:n.vMaxMmS,length:n.lengthMm,loop:on(n.deviceLoopMs),rate:n.playbackRate,points:t.points.length}),e.textContent=M("原始轨迹"),e.style.borderColor="rgba(101,216,231,.42)",e.style.color="#9be7f0",Ht("displayPlanSub").textContent=`${M("一圈 ")}${on(n.periodMs)} · ${t.points.length}${M(" 点 · 平均 ")}${$e(n.vMaxMmS,n.vMaxMmS<1?4:2)} mm/s`,Ht("planChartNote").textContent=`${on(n.periodMs)} · ${t.points.length} pts`,go(Ht("displayWarnings"),t.warnings,M("原始轨迹：无前馈、无速度/加速度约束、无共振滤波、无仿真校验")),this.host.setHint(`${M("原始轨迹 · 一圈 ")}${on(n.periodMs)}${M(" · 速度倍率 ")}${n.playbackRate.toFixed(3)}×`)}else this.metrics.update({refresh:t.metrics.refreshHz,speed:t.metrics.vMaxMmS,accel:t.metrics.aMaxMS2,force:t.metrics.forceUse*100,lead:t.metrics.leadMaxMm,points:t.points.length},t.metrics.forceUse>.85?["force"]:[],t.metrics.forceUse>1?["force"]:[]),e.textContent=t.warnings.some(n=>n.startsWith("LOST"))?"LOST":`${t.metrics.refreshHz.toFixed(1)} Hz`,e.style.borderColor=t.warnings.some(n=>n.startsWith("LOST"))?"rgba(255,93,108,.5)":"",e.style.color=t.warnings.some(n=>n.startsWith("LOST"))?"#ff8d96":"",Ht("displayPlanSub").textContent=`${M("周期 ")}${t.metrics.periodMs.toFixed(0)}${M(" ms · 力用 ")}${Math.round(t.metrics.forceUse*100)}% · 形状误差 ${t.metrics.shapeErrMm.toFixed(2)}${M(" mm · 前导 ")}${t.metrics.leadMaxMm.toFixed(2)} mm`,Ht("planChartNote").textContent=`${t.metrics.periodMs.toFixed(0)} ms · ${t.points.length} pts`,go(Ht("displayWarnings"),t.warnings);Ht("displayPlanTitle").textContent=t.name.startsWith("text:")?`${M("文字 · ")}${t.name.slice(5)}`:`${_o[t.name]??t.name}`,this.renderPalette(t),this.updateRawSummary(),this.renderReadout(),this.drawCharts(0),this.view==="field"&&this.requestField()}renderPalette(t){Qi(this.paletteStrip);for(const[e,n,s]of t.palette)this.paletteStrip.append(K("span",{style:{background:`rgb(${e},${n},${s})`}}))}drawCharts(t){oS(Ht("speedChart"),this.plan,t),cS(Ht("planChart"),this.plan,t)}async requestField(){const t=xi(this.cfg),e=this.plan?.trapModel.heightMm??2.26,n=this.cfg.trap.patternRadiusMm,s=this.cfg.trap.phaseSpan,r=`${t}|${n.toFixed(1)}|${s}|${e.toFixed(2)}|${this.cfg.trap.tableDistanceMm}|${this.cfg.bead.diameterMm}|${this.cfg.bead.densityKgM3}`,o=this.fieldCache.get(r);if(o){this.scene.setField(o),this.scene.setView("field");return}const a=++this.fieldSeq;Br(this.loading,this.loadingText,!0,M("正在计算桌面上方声场…"));try{const c=await this.client.displayField({mode:t,tableDistanceMm:this.cfg.trap.tableDistanceMm,focusOffsetMm:this.cfg.trap.focusOffsetMm,radiusMm:n,phaseSpan:s,heightMm:e,extentMm:60,grid:96,bead:{diameterMm:this.cfg.bead.diameterMm,densityKgM3:this.cfg.bead.densityKgM3}});if(a!==this.fieldSeq)return;this.fieldCache.set(r,c),this.scene.setField(c),this.scene.setView("field")}catch(c){this.log.add(`${M("声场计算失败：")}${String(c)}`,"error")}finally{a===this.fieldSeq&&Br(this.loading,this.loadingText,!1)}}ensureSession(){const t=this.devices.state;return(!this.session||this.sessionVersion!==t.version)&&(this.session=new Pp(t.device,this.cfg),this.sessionVersion=t.version),this.session}async levitate(){try{const t=this.ensureSession(),e=await t.levitate();this.cfg.trap.level=t.level,this.levelSlider.setValue(t.level),this.updateLevelMeter(),this.host.saveConfig(),this.log.add(e,"ok"),_e(e,"ok"),this.renderReadout(),this.cfg.unlimited.enabled&&(this.liveLevel=Math.max(1,Math.min(255,Math.round(t.level))),this.realtime?(await t.setLevel(this.liveLevel),this.livePending=!0,this.flushLiveTarget(),this.updateLiveUi()):await this.startRealtime())}catch(t){this.fail(t)}}async dropBead(){this.stopPlaybackLocal();try{await this.ensureSession().drop(),this.log.add(M("声场关闭，小球落下"),"info"),this.liveSpeedNow=0,this.realtime&&this.updateLiveUi(),this.renderReadout()}catch(t){this.fail(t)}}async emergencyStop(){this.stopPlaybackLocal();try{await this.session?.emergencyStop(),await this.devices.current.clear(),this.log.add(M("E-STOP 已发送：立即关场"),"error"),_e(M("E-STOP：声场立即关闭"),"error"),this.liveSpeedNow=0,this.realtime&&this.updateLiveUi()}catch(t){this.fail(t)}}async recolor(){if(this.cfg.unlimited.enabled){_e("实时模式没有路径颜色；关闭限制后再使用实时上色","info");return}if(this.session?.state===Re.Running&&this.session.plan){const t=this.session.plan,e=await this.client.plan(this.cfg,t.name,t.points.length,t.periodS);await this.session.recolor(e),this.applyPlan(e),this.log.add(M("颜色已实时更新（路径几何不变）"),"ok"),_e(M("颜色已实时更新"),"ok");return}await this.replan(!0)}async togglePlayback(){if(this.cfg.unlimited.enabled){_e(M("实时模式不需要播放：用中心 X/Y、左摇杆或 WASD 直接移动"),"info");return}if(this.playing){await this.stopPlayback();return}try{const t=this.ensureSession();if(t.state===Re.Idle){const n=await t.levitate();this.log.add(n,"ok"),_e(M("陷阱已打开：确保小球在声场里，再播放"),"info")}const e=await this.replan(!1)??this.plan;if(!e)return;await t.play(e),this.playing=!0,this.phase=0,this.lastFrame=performance.now(),this.lastChart=0,this.setPlayIcon(!0),this.updatePlayUi(),this.log.add(e.raw?`${M("开始原始轨迹 ")}${e.name}${M("：一圈 ")}${on(e.metrics.periodMs)}`:`${M("开始绘制 ")}${e.name} @ ${e.metrics.refreshHz.toFixed(1)} Hz`,"ok"),this.animate()}catch(t){this.fail(t)}}async stopPlayback(){this.stopPlaybackLocal();try{this.session?.state===Re.Running&&(await this.session.stopDrawing(),this.log.add(this.plan?.raw?M("原始轨迹已停止，停在当前位置悬停"):M("沿路径减速，停在当前位置悬停"),"info")),this.updatePlayUi(),this.renderReadout()}catch(t){this.fail(t)}}stopPlaybackLocal(){this.playing=!1,cancelAnimationFrame(this.raf),this.phase=0,this.loopFill.style.width="0%",this.clock.textContent="0.0 ms",this.plan&&this.scene.setProgress(0,!1),this.setPlayIcon(!1),this.updatePlayUi()}animate=()=>{if(!this.playing||!this.plan)return;const t=performance.now(),e=Math.min(.06,(t-this.lastFrame)/1e3);this.lastFrame=t,this.phase=(this.phase+e*this.speed/this.plan.periodS)%1,this.scene.setProgress(this.phase,!0),this.loopFill.style.width=`${this.phase*100}%`,this.clock.textContent=on(this.phase*this.plan.periodS*1e3),t-this.lastChart>120&&(this.lastChart=t,this.drawCharts(this.phase)),this.raf=requestAnimationFrame(this.animate)};setPlayIcon(t){Qi(this.playButton),this.playButton.append(hs(t?"pause":"play",15)),ii(this.playButton),this.playButton.setAttribute("aria-label",M(t?"暂停绘制":"播放"))}updatePlayUi(){this.playButton.classList.toggle("is-live",this.playing),this.stickyPlay&&(Qi(this.stickyPlay),this.stickyPlay.append(hs(this.playing?"pause":"play",14),K("span",{text:this.playing?M("暂停"):M("播放")})),ii(this.stickyPlay),this.stickyPlay.classList.toggle("is-live",this.playing))}async onSpin(){if(this.spinArmed){this.spinArmed=!1,this.spinButton.classList.remove("is-armed"),this.spinButton.querySelector("span").textContent=M("标定中…"),this.fell.value=!0;return}const t=this.session;if(!t||t.state!==Re.Hover){_e(M("先起浮小球，再做 Spin 标定"),"error");return}if(window.confirm(M("Spin 标定：小球会在 8 mm 圆上越转越快约 15 秒。跳出场或掉下时点「它甩出了！」，程序会反解 255 级的横向陷阱强度。是否开始？"))){this.fell.value=!1,this.spinArmed=!0,this.spinButton.classList.add("is-armed"),this.spinButton.querySelector("span").textContent=M("它甩出了！"),this.log.add(M("Spin 标定开始：8 mm 圆，指数扫频"),"info");try{const e=await t.spinTest(this.fell,{report:n=>this.host.setHint(`${M("Spin 标定：")}${n.toFixed(1)} Hz`)});if(e===null||!Number.isFinite(e)){_e(M("未观察到甩出（或一开始就掉下）：未保存，可调高横向强度后重试"),"error"),this.log.add(M("Spin 标定无有效折点"),"warn");return}Kl(this.cfg,Math.round(e)),this.lateralSlider.setValue(Math.round(e)),xo(this.cfg),this.log.add(`${M("横向强度 ")}${e.toFixed(0)}${M(" m/s² @255 已保存")}`,"ok"),_e(`${M("横向强度 ")}${e.toFixed(0)}${M(" m/s² 已保存，重新规划")}`,"ok"),await this.replan(!0)}catch(e){this.fail(e)}finally{this.spinArmed=!1,this.spinButton.classList.remove("is-armed"),this.spinButton.querySelector("span").textContent=M("Spin 标定")}}}fell={value:!1};async pollStatus(){if(!(!this.session||this.pollBusy)){this.pollBusy=!0;try{const t=await this.session.dev.motionStatus();this.lastStatus=t,this.lastFlags=await this.session.dev.systemFlags().catch(()=>this.lastFlags);const e=this.session.state===Re.Hologram;if(e&&this.devices.current.hasHologram?(this.lastHolo=await this.devices.current.holoStatus().catch(()=>this.lastHolo),this.updateHoloStatus(),this.visible&&this.view==="field"&&this.holoPreviewFrame()):this.lastHolo&&!e&&(this.lastHolo=null,this.updateHoloStatus()),this.renderReadout(),this.visible){const n=(this.lastFlags&Ma)!==0?M(" · 扳机按下"):"";this.host.setHint(`${this.realtime?M("实时"):M("规划")} · ${t.stateName} · (${(t.xUm/1e3).toFixed(2)}, ${(t.yUm/1e3).toFixed(2)}) mm · ${t.fps.toFixed(0)}${M(" fps · 服务 ")}${t.serviceAvgUs}/${t.serviceMaxUs} µs${n}`)}}catch{}finally{this.pollBusy=!1}}}async holoPreviewFrame(){if(performance.now()-this.holoPreviewAt<500||(this.holoPreviewAt=performance.now(),this.holoFrames.length===0&&(this.holoFrames=this.holoFrameList()),this.holoFrames.length===0))return;const t=this.lastHolo,e=t?Math.min(t.currentKeyframe,this.holoFrames.length-1):0,n=Math.min(e+1,this.holoFrames.length-1),s=Np(this.holoFrames[e],this.holoFrames[n],t?t.alpha:0);this.scene.setField(Bp(s,{heightMm:-this.cfg.trap.focusOffsetMm,extentMm:60,grid:64,tableDistanceMm:this.cfg.trap.tableDistanceMm}))}renderReadout(){const t=this.plan,e=this.lastStatus,n=t?.trapModel,s=(a,c=1)=>a===void 0||!Number.isFinite(a)?"—":$e(a,c),r=[];if(this.realtime){const a=this.live.position;r.push({title:M("实时输出"),meta:this.session?.state===Re.Hover?"LIVE":"IDLE",rows:[{label:M("中心 X"),value:`${s(a.xMm,2)} mm`},{label:M("中心 Y"),value:`${s(a.yMm,2)} mm`},{label:M("当前速度"),value:`${s(this.liveSpeedNow,2)} mm/s`},{label:M("加速度"),value:`${s(this.cfg.unlimited.accelMmS2,1)} mm/s²`},{label:M("目标速度"),value:`${s(this.cfg.unlimited.speedMmS,2)} mm/s`},{label:M("电平"),value:`${this.liveLevel}/255`},{label:M("控制器"),value:M("左摇杆 / WASD · 直接下发"),state:"good"}]})}else if(t?.raw){const a=t.metrics;r.push({title:M("原始轨迹"),meta:"NO LIMITS",rows:[{label:M("一圈用时"),value:on(a.periodMs)},{label:M("基础周期"),value:on(a.deviceLoopMs)},{label:M("速度倍率"),value:`${a.playbackRate.toFixed(3)}×`},{label:M("平均速度"),value:`${s(a.vMaxMmS,a.vMaxMmS<1?4:2)} mm/s`},{label:M("路径总长"),value:`${s(a.lengthMm,1)} mm`},{label:M("点亮长度"),value:`${s(a.litMm,1)} mm`},{label:M("设备点"),value:`${a.points}`},{label:M("路径采样"),value:`${a.pathSamples}`},{label:M("控制器"),value:M("线性插值 · 循环"),state:"good"}]})}else if(t){const a=t.metrics;r.push({title:M("规划"),meta:`${a.refreshHz.toFixed(1)} Hz`,rows:[{label:M("周期"),value:`${s(a.periodMs,0)} ms`},{label:M("TOPP 周期"),value:`${s(a.toppPeriodMs,1)} ms`},{label:M("路径总长"),value:`${s(a.lengthMm,1)} mm`},{label:M("点亮长度"),value:`${s(a.litMm,1)} mm`},{label:M("峰值速度"),value:`${s(a.vMaxMmS,0)} mm/s`},{label:M("点亮平均速度"),value:`${s(a.vLitMeanMmS,0)} mm/s`},{label:M("峰值加速度"),value:`${s(a.aMaxMS2,0)} m/s²`},{label:M("峰值 jerk"),value:`${s(a.jerkMaxMS3/1e3,1)} k m/s³`},{label:M("模型力用"),value:`${s(a.forceUse*100,0)}%`,state:a.forceUse>1?"bad":a.forceUse>.85?"warn":"good"},{label:M("最大前导"),value:`${s(a.leadMaxMm,2)} mm`},{label:M("离轴力保留"),value:`${s(a.offaxisForceMin*100,0)}%`},{label:M("参考误差"),value:`${s(a.refErrMm,3)} mm`}]}),r.push({title:M("仿真验证"),meta:`±${(this.cfg.planner.robustForceError*100).toFixed(0)}${M("% 力")}`,rows:[{label:M("跟踪误差 max"),value:`${s(a.trackErrMm,2)} mm`},{label:M("跟踪误差 RMS"),value:`${s(a.trackRmsMm,2)} mm`},{label:M("形状误差"),value:`${s(a.shapeErrMm,2)} mm`,state:a.shapeErrMm>this.cfg.planner.maxTrackingErrorMm?"warn":"good"},{label:M("形状误差 (worst)"),value:`${s(a.shapeErrWorstMm,2)} mm`},{label:M("稳态偏移"),value:`${s(a.offsetSteadyMm,2)} mm`},{label:M("逃逸半径"),value:`${s(a.offsetLimitMm,1)} mm`},{label:M("设备重构误差"),value:`${s(a.reconErrMm,3)} mm`,state:a.reconErrMm>.15?"warn":"good"},{label:M("每帧步长"),value:`${s(a.frameStepMm,3)} mm`},{label:M("每帧相位步长"),value:`${s(a.phaseStepDeg,2)}°`}]})}n&&r.push({title:M("陷阱模型"),meta:t?.name,rows:[{label:M("小球质量"),value:`${s(n.mass*1e6,3)} mg`},{label:M("峰值力"),value:`${s(n.fMax*1e6,1)} µN`},{label:M("力峰偏移 d_pk"),value:`${s(n.dPk*1e3,2)} mm`},{label:M("逃逸半径"),value:`${s(n.basin*1e3,1)} mm`},{label:M("离轴尺度 r0"),value:`${s(n.offaxisR0*1e3,1)} mm`},{label:M("固有频率"),value:`${s(Math.sqrt(n.fMax*Math.PI/(2*n.dPk)/n.mass)/(2*Math.PI),1)} Hz`},{label:M("悬停高度"),value:`${s(n.heightMm,2)} mm`}]}),r.push({title:M("设备与链路"),meta:this.devices.state.label,rows:e?[{label:M("状态"),value:e.stateName,state:e.running?"good":"dim"},{label:M("陷阱位置"),value:`${(e.xUm/1e3).toFixed(2)}, ${(e.yUm/1e3).toFixed(2)} mm`},{label:M("输出帧率"),value:`${e.fps.toFixed(0)} fps`},{label:M("路径点"),value:`${e.pathPoints}`},{label:M("循环"),value:`${e.loopMs} ms`},{label:M("服务耗时"),value:`${e.serviceAvgUs}/${e.serviceMaxUs} µs`},{label:M("空间合成"),value:`${e.renderAvgUs}/${e.renderMaxUs} µs`},{label:M("FPGA 帧事务"),value:`${e.submitAvgUs}/${e.submitMaxUs} µs`},{label:M("丢帧 / 错误"),value:`${e.missedDeadlines} / ${e.frameErrors}`},{label:M("链路"),value:this.devices.isDemo?M("演示（无硬件）"):this.devices.state.label,state:this.devices.isDemo?"dim":"good"}]:[{label:M("状态"),value:M("未连接/未起浮"),state:"dim"},{label:M("链路"),value:this.devices.isDemo?M("演示（无硬件）"):this.devices.state.label}]});const o=this.lastFlags;if(r.push({title:M("固件能力"),meta:`${this.devices.current.profile.model} · ${this.devices.current.profile.firmware}`,rows:[{label:M("光绘扩展"),value:this.devices.current.profile.hasDisplay?"v7.3 DISPLAY":M("不支持"),state:this.devices.current.profile.hasDisplay?"good":"bad"},{label:M("长路径 1024"),value:this.devices.current.profile.maxPathPoints>255?`${this.devices.current.profile.maxPathPoints}${M(" 点")}`:M("255 点"),state:this.devices.current.profile.maxPathPoints>255?"good":"dim"},{label:M("全息引擎"),value:this.devices.current.profile.hasHologram?"bit11 HOLOGRAM":M("不支持"),state:this.devices.current.profile.hasHologram?"good":"bad"},{label:M("超声枪扳机"),value:(o&Ma)!==0?M("按下（正在发射）"):M("松开"),state:(o&Ma)!==0?"warn":"dim"},{label:M("语音 / USB 音频"),value:(o&nc)!==0?M("录音中"):(o&ic)!==0?M("USB 音频"):M("空闲"),state:(o&(nc|ic))!==0?"good":"dim"}]}),this.lastHolo){const a=this.lastHolo;r.push({title:M("全息引擎"),meta:a.stateName,rows:[{label:M("当前帧"),value:`${a.currentKeyframe+1} / ${a.keyframeCount}`},{label:M("段内进度"),value:`${(a.alpha*100).toFixed(0)} %`},{label:M("提交帧率"),value:`${a.fps.toFixed(0)} / ${a.outputRateHz} Hz`,state:a.fps>=a.outputRateHz*.9?"good":"warn"},{label:M("换算耗时"),value:`${a.serviceAvgUs}/${a.serviceMaxUs} µs`},{label:M("提交事务"),value:`${a.submitAvgUs}/${a.submitMaxUs} µs`},{label:M("已提交 / 跳过"),value:`${a.frames} / ${a.skipped}`},{label:M("丢帧 / 错误"),value:`${a.missedDeadlines} / ${a.frameErrors}`,state:a.frameErrors>0?"bad":"good"}]})}eS(Ht("displayReadout"),r)}fail(t){const e=t instanceof Error?t.message:String(t);this.log.add(e,"error"),_e(e,"error",4200),this.host.setHint(e)}onDeviceChanged(){const t=this.devices.state;t.version!==this.lastDeviceVersion&&(this.lastDeviceVersion=t.version,this.session=null,this.sessionVersion=-1,this.lastStatus=null,this.stopPlaybackLocal(),this.log.add(this.devices.isDemo?`${M("硬件已断开或未连接：使用演示设备（")}${t.error||M("演示模式")}）`:`${M("已连接 ")}${t.label} · ${t.device.profile.firmware}`,this.devices.isDemo?"warn":"ok"),this.pollStatusSoon(),this.cfg.unlimited.enabled?(this.realtime=!1,this.live.stop(),document.body.classList.remove("is-realtime"),this.startRealtime()):this.replan(!1))}pollStatusSoon(){window.setTimeout(()=>{this.pollStatus()},150)}activate(){this.visible=!0,this.scene.setVisible(!0),this.scene.resize(),this.drawCharts(this.phase)}deactivate(){this.visible=!1,this.stopPlaybackLocal(),this.scene.setVisible(!1);const t=this.session;t&&t.state!==Re.Idle&&t.drop().then(()=>this.log.add(M("工作区隐藏：光绘声场已关闭"),"info")).catch(()=>{})}async start(){this.lastDeviceVersion=this.devices.state.version,this.cfg.unlimited.enabled?await this.startRealtime():await this.replan(!1),this.drawCharts(0),this.updatePlayUi()}isFieldActive(){return this.playing||this.session!==null&&this.session.state!==Re.Idle}setFpsListener(){this.scene.onStats=t=>this.host.setFps(t)}dispose(){window.clearInterval(this.pollTimer),this.resizeObserver.disconnect(),cancelAnimationFrame(this.raf),this.live.stop(),this.scene.dispose(),this.session?.emergencyStop()}}const jh=i=>new Promise(t=>window.setTimeout(t,i)),vo=()=>new Promise(i=>requestAnimationFrame(()=>i()));function dS(){try{const i=localStorage.getItem(Zh);if(i){const t=JSON.parse(i);return{displayShape:typeof t.displayShape=="string"?t.displayShape:"circle",displayView:t.displayView==="plan"||t.displayView==="field"?t.displayView:"scene",speed:[1e4,1e3,100,10,1,.5,.25].includes(Number(t.speed))?Number(t.speed):1}}}catch{}return{displayShape:"circle",displayView:"scene",speed:1}}class fS{cfg;devices=new Df;client=new Nf;ui;display;lastLinkVersion=-1;saveUi=Bf(()=>{try{localStorage.setItem(Zh,JSON.stringify(this.ui))}catch{}},160);constructor(){this.cfg=Cd(),this.ui=dS()}async boot(){const t=document.getElementById("boot"),e=document.getElementById("bootText"),n=document.getElementById("bootBar"),s=(r,o)=>{n&&(n.style.width=`${r}%`),e&&(e.textContent=o)};try{ii(document),s(8,M("读取配置与界面状态")),await vo(),s(22,M("装配光绘工作区")),this.display=new uS(this,this.devices,this.client,this.ui),ii(document),await vo(),s(38,M("预热声场模型（Gor′kov 势）"));const r=this.client.warm();await Promise.race([r,jh(8e3)]),s(58,M("规划初始图形")),await this.display.start(),s(94,M("就绪")),await vo(),this.display.activate(),this.bindShell(),this.devices.subscribe(o=>this.onLink(o)),this.onLink(this.devices.state),this.setHint(this.cfg.unlimited.enabled?M("实时输出：左摇杆 / WASD 连续移动 · 中心 X/Y 直接下发"):M("规划在 Web Worker 中运行 · 拖动三维视图可旋转")),await jh(260),t?.classList.add("is-done"),window.setTimeout(()=>t?.remove(),700)}catch(r){console.error(r),e&&(e.textContent=`${M("启动失败：")}${r instanceof Error?r.message:String(r)}`),n&&(n.style.width="100%"),_e(`${M("启动失败：")}${r instanceof Error?r.message:String(r)}`,"error",8e3)}}get config(){return this.cfg}setFps(t){const e=document.getElementById("statusFps");e&&(e.textContent=`${Math.max(0,Math.round(t))} fps`)}setHint(t){const e=document.getElementById("statusHint");e&&(e.textContent=t)}notifyLink(t){this.onLink(t)}saveConfig(){xo(this.cfg)}saveUiState(){this.saveUi()}bindShell(){document.getElementById("connectBtn")?.addEventListener("click",()=>{this.toggleConnection()});const e=document.getElementById("helpDialog");document.getElementById("helpBtn")?.addEventListener("click",()=>{e&&!e.open&&e.showModal()}),document.querySelectorAll("[data-close-help]").forEach(n=>n.addEventListener("click",()=>e?.close())),e?.addEventListener("click",n=>{n.target===e&&e.close()});for(const n of document.querySelectorAll("[data-open-rail]"))n.addEventListener("click",()=>document.getElementById("displayRail")?.classList.add("is-open"));for(const n of document.querySelectorAll("[data-close-rail]"))n.addEventListener("click",()=>n.closest(".rail")?.classList.remove("is-open"));for(const n of document.querySelectorAll("[data-open-inspector]"))n.addEventListener("click",()=>document.getElementById("displayInspector")?.classList.add("is-open"));for(const n of document.querySelectorAll("[data-close-inspector]"))n.addEventListener("click",()=>n.closest(".inspector")?.classList.remove("is-open"));document.addEventListener("keydown",n=>{const s=n.target;s instanceof HTMLElement&&["INPUT","TEXTAREA","SELECT"].includes(s.tagName)||document.querySelector("dialog[open]")||(n.key==="?"||n.key==="h"&&!n.ctrlKey&&!n.metaKey?e&&!e.open&&e.showModal():n.key==="Escape"&&document.querySelectorAll(".rail.is-open, .inspector.is-open").forEach(r=>r.classList.remove("is-open")))}),window.addEventListener("beforeunload",n=>{this.devices.isDemo||(n.preventDefault(),n.returnValue=""),this.saveUi()}),window.addEventListener("pagehide",()=>{this.saveUi()})}onLink(t){const e=document.getElementById("linkChip"),n=document.getElementById("linkLabel"),s=document.getElementById("connectLabel"),r=document.getElementById("statusMode");if(e&&(e.dataset.state=t.busy?"busy":t.mode==="demo"?"demo":"connected"),n&&(n.textContent=t.busy?M("正在连接…"):t.mode==="demo"?M("演示模式"):M("已连接")),s&&(s.textContent=t.mode==="demo"?M("连接设备"):M("断开设备")),r){r.classList.toggle("is-connected",t.mode==="serial");const o=r.querySelector("span");o&&(o.textContent=t.mode==="serial"?`${M("真实设备 · ")}${t.label}`:M("演示模式"))}t.version!==this.lastLinkVersion&&(this.lastLinkVersion=t.version,this.display?.onDeviceChanged(),t.mode==="serial"?(_e(`${M("已连接 ")}${t.device.profile.model} · ${t.device.profile.firmware}`,"ok"),this.setHint(M("设备已连接 · Web Serial 2 Mbaud"))):t.error&&(_e(t.error,"error",4500),this.devices.clearError(),this.setHint(M("演示模式：可规划、预览与学习，不起浮真实硬件"))))}async toggleConnection(){if(this.devices.state.busy)return;if(this.devices.isDemo){try{await this.devices.connect()}catch(e){_e(`${M("连接失败：")}${e instanceof Error?e.message:String(e)}`,"error",6e3)}return}this.display.isFieldActive()&&!window.confirm(M("声场正在运行。断开设备后阵列会保持最后一帧，可能需要先在设备上急停。确定断开？"))||await this.devices.disconnect()}async dispose(){this.display?.dispose(),this.client.dispose(),await this.devices.dispose()}}function pS(){return new fS}Md();const ud=pS();ii(document);ud.boot();window.__UMH_DISPLAY__=ud;

// Pass the live UI kernels into the optional WebMCP adapter without loading it for other visitors.
if (typeof document.modelContext?.registerTool === 'function') {
  void import('../webmcp.mjs?v=b59f2fa7').then(({ registerActions }) => registerActions({ beadMassKg: Ad })).catch(() => {});
}
