# Kannmu TTS

本地普通话朗读。只下载同源资源，正文不会发往网络，也不调用系统语音或付费服务。英文文章不显示朗读按钮：这个模型没有英语语音。

```html
<script type="module" src="/js/tts/tts.mjs"></script>
```

模块加载后可用 `window.kannmuTTS`。在点击等用户操作中开始播放，以满足浏览器的声音策略：

```js
const tts = window.kannmuTTS;
button.onclick = async () => {
  const job = tts.speak('你好，欢迎阅读。', { rate: 1.2 });
  console.log(await job.started);  // { status: 'playing' }，或未能开始的状态
  console.log(await job.finished); // { status: 'completed' }，或提前结束的状态
};
```

- `available`：当前浏览器具备所需的 Web Audio、Worker 和 WASM 接口；不代表已获准出声。
- `ready()`：可选预载，返回 Promise，加载失败时拒绝并允许重试。不调用则在首次有效、可播放的 `speak` 时加载。单独引入脚本只请求入口 JS。
- `speak(text, { rate = 1, signal } = {})`：读含汉字的纯文本，`rate` 为 `0.5–2`，`signal` 可传 `AbortSignal`。新朗读替换旧朗读。返回 `{ started, finished, stop() }`；`job.stop()` 只停止该次朗读。
- `pause()` / `resume()`：暂停或继续当前朗读（保留句内位置），播放开始后可用，返回 `Promise<boolean>`。`stop()` 结束当前朗读；离开页面时也会停止。
- `started` / `finished` 的其他状态：`stopped`（取消或替换）、`blocked`（浏览器阻止音频，先与页面交互再试）、`unsupported`、`no_speech`、`error`。`playing` 只表示首段已排入播放，不表示全文已合成。
- WebMCP `speak({text})` 接受不超过 300 字符的中文，返回首段的 `{ status }`，不会等全文播完；会替换当前朗读，浏览器仍可阻止出声。

按句和自然停顿拆分长文本，Worker 合成，只预取下一段。两份模型合计 99,481 B，另有 29,181 B 的 WASM；均不预加载、不加入离线壳。站点入口传入部署指纹，供 Worker 和资源 URL 一起更新。回归：`node --test tests/tts.test.mjs tests/webmcp-compat.test.mjs`。

## 上游来源与许可证（待确认，勿发布）

- [绿豆 TTS（di404/lvdou-tts）](https://github.com/di404/lvdou-tts/tree/e3b40f9075ad9162e907e6a09a2c59a308616543)：`models/lvdou-89kb.lvd`、`web/lvdou.wasm`；芝麻前端用绿豆同一次提交搭配的 `web/g2p.wasm`、`web/models/g2p.zg2u`。
- [芝麻 TTS（di404/zhima-tts）](https://github.com/di404/zhima-tts/tree/e02c58585c92ed020e3da7895532a058c0b9c0e6)：`g2p.zg2u` 与此提交的 `models/zhima-g2p-10kb.zg2u` 一致。
- 两个上游的所用提交均未声明许可证。绿豆 README 说明其训练使用标贝 BZNSYP，语料仅限非商业用途。当前仅为本地验证；对外分发（包括部署到 kannmu.com）前须确认代码、WASM 与模型权重的分发授权，以及语料条件对模型用途的约束。
