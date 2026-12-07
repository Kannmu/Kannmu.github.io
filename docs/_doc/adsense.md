# Google AdSense 自动广告

网站通过[共用页头片段](../_includes/ads.html)声明 [站点配置](../_config.yml) 中的 AdSense 发布商。生产构建且 `adsense_auto_ads: true` 时，符合条件的页面在 `<head>` 异步加载一次 Google 官方脚本。没有手动广告单元、预留位置或单独放置的广告样式。新增内容页沿用共享页头；发布器也会给独立构建工具接上同一片段。历史 `ads:` 标记不再控制验证或投放。

重定向、错误、离线、RSS 订阅导航、离线评测运行器及[隐私政策](/privacy/)不加载广告。Image Studio 和 ZenMux Balance 当前经手凭证，也不加载广告。其余内容页的位置和排除规则在后台设置，不维护站点级广告位清单。

## 启用前

1. **先隔离浏览器里的私密数据。** AdSense 脚本会以 `kannmu.top` 的来源执行；排除某条路径不隔离其他页面可访问的同源存储。当前 Image Studio 和 ZenMux Balance 的已部署版本在 `localStorage` 保存 API 密钥，Image Studio 还在 IndexedDB 保存提示词和图像。另有工具在浏览器保存文档、音频等内容。不要在迁移方案确定前把 `adsense_auto_ads` 改为 `true`。优先为处理私密数据的工具使用独立且不加载广告的来源；给用户提供保留已有数据的迁移方式，核对旧来源的残留记录和旧版缓存/标签页是否还能写入。不要静默清除用户的整个站点存储。
2. 在 [AdSense 后台](https://adsense.google.com/adsense/) 确认「网站」显示 `Ready`，授权的 `ads.txt` 可访问。在「隐私权和消息」配置[隐私政策网址](https://support.google.com/adsense/answer/10961370?hl=zh-Hans)并发布适用的 [Google 认证 CMP](https://support.google.com/adsense/answer/13554116?hl=zh-Hans)。上线前实测欧洲经济区、英国和瑞士的接受、拒绝及撤回流程。
3. 隔离和同意流程验证通过后，把 `adsense_auto_ads` 设为 `true` 并以 `JEKYLL_ENV=production` 构建和部署。确认线上各类页面返回正确的脚本和发布商；本地开发构建仍不加载 Google 脚本。

## 在后台调整投放

进入「广告 → 按网站 → kannmu.top 旁的修改」，开启「自动广告」。用预览选择广告格式和投放量：

- **排除区域**：取消 Google 建议的页内位置，例如工具控件区或游戏操作区。这不会关闭锚定或插页式等重叠广告；此类格式到「重叠式广告格式」单独开关。
- **排除网页**：排除整页或某个路径及其子页。英语和中文拥有不同路径时检查两边。具体匹配规则见 [Google 的网页排除说明](https://support.google.com/adsense/answer/9262311?hl=zh-Hans)。
- 点击「应用到网站 → 立即应用 → 保存」。Google 会从未排除的位置中选择，并不保证每次都在指定像素位置或每个候选点展示。见 [自动广告设置说明](https://support.google.com/adsense/answer/9261307?hl=zh-Hans)。

## 验证构建

CI 使用 `python -B scripts/site/release/check-auto-ads.py <构建目录>` 扫描全部 HTML，检查脚本唯一性、发布商、例外和废弃的手动标记。不向线上投放地验证启用构建时，在系统临时目录建一个内容为 `adsense_auto_ads: true` 的额外 YAML 文件，以 `JEKYLL_ENV=production bundle exec jekyll build --config _config.yml,<额外 YAML>` 构建到系统临时目录，再将同一额外 YAML 通过 `--config` 传给校验器。浏览器测试拦截 Google 脚本，不请求实际广告或产生广告展示。
