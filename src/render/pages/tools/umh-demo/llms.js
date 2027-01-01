export default function renderPagesToolsUmhDemoLlmsTxt({ site } = {}) {
  return `# UMH Demo

> Set an ultrasonic focus in the browser or connect a controller to try it on hardware.

- [Tool](${new URL('/tools/umh-demo/', site.url).href})

Choose 进入演示模式 (enter simulator mode) and open 单点定位 (Single point focus) under 超声触觉 (Ultrasonic haptics). Drag on the 触觉板 (touchpad) to set X and Y, or use Z 高度 (Z height) to set the height. The dot shows the requested position. Any telemetry shown in simulator mode is generated locally by the browser.

To use real hardware, open the tool over HTTPS or from localhost in a browser with Web Serial support. Attach the controller, click 连接 UMH 控制器 (connect UMH controller), and choose its port in the browser prompt.

No site dataset is published for this tool.
`;
}
