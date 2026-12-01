# AdSense 手动广告位

所有广告均由站点选定位置。验证标签和 `ads.txt` 不会加载或展示广告。

## 上线前一次性配置

1. 在 [AdSense 后台](https://adsense.google.com/adsense/) 的「按网站」中编辑 `kannmu.top`，关闭 **自动广告**，选择「应用到网站 → 立即应用 → 保存」。结束任何会开启自动广告的实验。保持「广告尺寸优化」关闭，以保留设计中预留的移动端高度。见 [自动广告设置](https://support.google.com/adsense/answer/9305577?hl=zh-Hans) 和 [广告尺寸优化](https://support.google.com/adsense/answer/9139818?hl=zh-Hans)。
2. 确认「网站」显示 `Ready`。在「隐私权和消息」发布 [Google 认证 CMP](https://support.google.com/adsense/answer/13554116?hl=zh-Hans)，验证欧洲经济区、英国和瑞士的接受、拒绝及撤回流程。CMP 管理同意；本站不自行模拟同意结果。
3. 「按广告单元 → 展示广告」创建两个**自适应展示广告单元**：`Kannmu Tool End`、`Kannmu Article End`。分别将生成代码的 `data-ad-slot` 填入 [站点配置](../_config.yml) 的 `adsense_slots.tool_end`、`adsense_slots.article_end`，保持为带引号的数字字符串。不要把 Google 代码粘进其他页面或全站页头。
4. 广告库会在本站页面的来源下运行。同源工具不得持久化存储 API 密钥等私密数据；上线前应将这类工具和已有数据迁移到不加载广告的独立来源，或停止持久化并清理旧记录。只给工具页面关广告不能隔离浏览器存储。
5. 开关 `adsense_serving_enabled` 默认关闭。上述检查通过、填入真实 ID 后再打开并部署。临时停止所有广告只需关闭此开关并重新部署；停用单个页面只需删除其广告登记。

## 添加或预览一个位置

- 在 [手动投放清单](../_data/manual_ads.json) 注册精确的规范路径，每个路径对应一个组件位置。`tool_end` 在独立工具正文和方法说明之后，`article_end` 在文章正文之后、评论之前。仅此两处能输出广告。中文页面需单独登记。`ads: false` 和 `noindex: true` 始终不投放。旧 `ads: true` 没有启用权限。
- 本地预览时显式设置 `JEKYLL_ENV=ads-preview`。只有已登记页面渲染静态占位，不加载广告脚本，也不需要正式 ID。普通开发构建不渲染占位。正式投放要求构建环境为 `JEKYLL_ENV=production`、总开关开启且广告单元 ID 有效；Google 脚本只会在正式域名、广告位接近视窗且有空间时加载。每页至多请求一次。
- 外框跟随站点主题，广告内保持 Google 原样。按实际内容栏宽度选择 320 × 50、468 × 60 或 728 × 90；窄于 320 px 不请求。广告填充前和未填充时保持文末槽位尺寸，不增加悬浮、刷新或覆盖控件。无填充、被拦截时不显示空广告边框或广告标记。
- 首页、作品集、工具目录、PhoLo、CalcFlow、LiveCrop、Reading Friction、Image Studio、ZenMux Balance 和游戏操作页不加入首批名单。
