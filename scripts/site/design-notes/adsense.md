# Google AdSense 自动广告

网站通过[共用页头片段](../../../src/render/ads.js)声明 [站点配置](../../../src/data/site.yml) 中的 AdSense 发布商。`adsense_auto_ads: true` 时，符合条件的页面在 `<head>` 异步加载一次 Google 官方脚本。没有手动广告单元、预留位置或单独放置的广告样式。新增内容页沿用共享页头；发布器也会给独立构建工具接上同一片段。历史 `ads:` 标记不再控制验证或投放。

重定向、错误、离线、RSS 订阅导航、离线评测运行器、[隐私政策](/privacy/)、持有麦克风采集与 USB 设备控制权的 [CAUPA Demo](/tools/caupa-demo/) 和持有屏幕与麦克风录制的[录屏工作区](/tools/screen-recorder/)不加载广告。[无限电台](/tools/infinite-radio/)的双语沉浸播放页也不加载广告，避免遮挡唯一的首屏播放键或演奏画面。其他内容页使用共享加载器，位置和投放排除规则在后台设置，不维护站点级广告位清单。

## 投放与同意设置

- 在 [AdSense 后台](https://adsense.google.com/adsense/) 确认「网站」显示 `Ready`，授权的 `ads.txt` 可访问。在「隐私权和消息」配置[隐私政策网址](https://support.google.com/adsense/answer/10961370?hl=zh-Hans)并发布适用的 [Google 认证 CMP](https://support.google.com/adsense/answer/13554116?hl=zh-Hans)。实测欧洲经济区、英国和瑞士的接受、拒绝及撤回流程。
- AdSense 在本站来源执行。后台排除某条路径不隔离其他页面可访问的同源存储。此次不迁移或清除工具的本地数据；若将来需要为工具的密钥、图像或文档提供隔离，应在不加载广告的独立来源处理这些数据，并安排旧存储迁移。
- 正式发布由站点配置决定是否加载。`npm run dev` 默认关闭广告，预览用的生产构建可设置 `KANNMU_PREVIEW=1`。若需让线上网页完全停止加载广告脚本，可将 `adsense_auto_ads` 改为 `false` 后重新部署。通常在后台关闭投放即可，不需改网页。

## 在后台调整投放

进入「广告 → 按网站 → kannmu.com 旁的修改」，开启「自动广告」。用预览选择广告格式和投放量：

- **排除区域**：取消 Google 建议的页内位置，例如工具控件区或游戏操作区。这不会关闭锚定或插页式等重叠广告；此类格式到「重叠式广告格式」单独开关。
- **排除网页**：排除整页或某个路径及其子页。英语和中文拥有不同路径时检查两边。具体匹配规则见 [Google 的网页排除说明](https://support.google.com/adsense/answer/9262311?hl=zh-Hans)。
- 点击「应用到网站 → 立即应用 → 保存」。Google 会从未排除的位置中选择，并不保证每次都在指定像素位置或每个候选点展示。见 [自动广告设置说明](https://support.google.com/adsense/answer/9261307?hl=zh-Hans)。

## 验证构建

CI 使用 `python -B scripts/site/release/check-auto-ads.py <构建目录>` 扫描全部 HTML，检查脚本唯一性、发布商、例外和废弃的手动标记。检查启用构建的脚本执行时，应在浏览器拦截 Google 脚本，不请求实际广告或产生广告展示。
