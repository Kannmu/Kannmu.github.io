# 东南大学电瓶车充电查询

英文入口 `/tools/seu-charging/`，另有 `/zh/`（简体中文）、`/ru/`（俄语）、`/ar/`（阿拉伯语，RTL）。四个入口都使用 `standalone-tool` 布局，语言切换保留当前箱号与内存读数，不产生新的数据请求。页面没有照片，发布目录的 `data.json` 是数据来源索引，不保存占用读数。

## 2026-11-30 数据源核验（北京时间）

| 时间与来源 | 实测 |
|---|---|
| 12:23 左右，[社区公开 API](https://chargers.dpdns.org/docs) | 从 `https://kannmu.top` 同源上下文跨域读取校区目录和 3 份状态；均为 HTTP 200，源时间 12:20:52。九龙湖 10 点 / 960 插座，四牌楼 2 点 / 80 插座，丁家桥 8 点 / 240 插座。 |
| 12:31:34，[现地 34 号箱二维码](https://wx.jwnzn.com/njjwn/parseck.action?ck=3c4930da5b00&pid=27) | 普通浏览器可以打开，不登录、不付费、不操作任何插座。页面显示橘园北侧、1–7 与 9–10 号占用、8 号空闲。响应为 HTML，无 CORS 响应头，从 `https://kannmu.top` 发起的浏览器读取被拦截。 |
| 12:31:37，同一地点社区快照 | 源时间前进到 12:30:52，橘园北侧的 `34#` 逐路状态与二维码页 10/10 一致；社区 JSON 为状态码，不含各路剩余秒数。 |

[学生项目](https://github.com/Golevka2001/Where-Are-Available-Chargers)代码库已归档、公共服务继续运行。[2025 年运营服务中标公告](https://www.ccgp.gov.cn/cggg/zygg/zbgg/202504/t20250411_24428075.htm)列出南京金维鸟智能系统股份有限公司、五年服务；现场二维码是 `wx.jwnzn.com`。官方入口见[云游东南上线公告](https://mp.weixin.qq.com/s/bVlcY7VKswOgqgXWV4-Tjg)。

## 看板交互

- 用同一充电箱内的空闲数来匹配 1–4 个插座，不把不同箱的空位相加。推荐项在当前筛选结果中选择空闲数最多的匹配箱；旧读数会相应标记。
- 点位名可用四种语言搜索，支持阿拉伯数字字形和全角箱号；已翻译的点位也显示现场中文名，便于对照标识。
- 收藏仅存本机。分享链接包含校区、点位、箱号和按需选择的插座数；不含收藏。原二维码只在已核实的 34 号箱中显示。
- 复制复用[通用反馈组件](../../../docs/tools/shared/copy-feedback.mjs)：成功提示 2.4 秒后恢复，失败时显示可选择的只读链接。换语言、校区或所选箱会使旧的复制反馈失效；同一个箱的读数更新不会清除反馈。

## 数据流程

- 用公开 `/api/campuses` 维护受支持校区，用 `/api/get_status/{campusId}` 中的 `status.stations[].chargers[].sockets[]` 更新当前页。每个地点/箱号从返回的数据发现，不猜 QR 参数；看板一次只查一个校区。
- 浏览器直接发 `GET`，不发送凭证或 Referer。每校区至少间隔 120 秒，总体至少间隔 12 秒；同源标签页共享本地限频时间，有 Web Locks 时串行化请求。没有帐号、Worker、代理、服务端任务或充电/支付操作。
- 自动刷新默认关闭，隐藏页面不轮询，错误时关闭自动刷新；收到 429 时所有校区至少暂停 15 分钟，尊重可读取的更长 `Retry-After`。读取超时 12 秒。6 分钟及以上标为旧读数；失败保留本标签页上一份读数；本地存储只写入限频时间与收藏。
- 第一屏索引为校区与来源。分享定位支持 `?campus=jiulonghu&station=橘园北侧&box=34%23`。增加原始 QR 入口只使用现场实测或运营方正式目录提供的链接。逐口倒计时需要运营方提供明确开放的状态字段或接口。

## 本地验证

```sh
node --test scripts/tools/seu-charging/core.test.mjs
node scripts/tools/cli.mjs check
python -B scripts/tools/seu-charging/browser-smoke.py http://127.0.0.1:4000
```

浏览器测试要求用 Jekyll 构建站点、服务器将 `.mjs` 以 JavaScript MIME 类型提供，并安装 Playwright 与 Chromium。可以通过 `--channel msedge` 使用已安装的 Edge；测试模拟公共接口，不给运营方或社区接口增加流量。
