# 自动化与运维

- **托管与加速：** 我的项目托管在 GitHub Pages 以及 Cloudflare Worker 上，并且使用 Cloudflare 来提供免费 CDN。
- **全自动化与提交合并：** 所有功能尽可能自动化自动更新和实现，尽可能不需要我操作任何内容。多个 tools 的更新行为尽可能合并成一次 GitHub 提交和 Push，尽量避免我的 GitHub 被每个网页更新的提交充满。
- **GitHub 部署检查：** 可以使用本机的 `gh` (github cli) 工具来检查我的这个静态网页 pages 部署上去之后的编译问题并进行修复。
- **Cloudflare 监控与优化：** 可以使用本机的 `cf` (cloudflare cli) 工具来查看我的网页情况，访问情况，并且优化 CDN 等等设置。

发布时遵循[Git 工作流](git-workflow.md)。涉及索引、目录或公开机器接口的改动，按[发布验证](agent-discovery.md#发布验证)检查站点产物。

Cloudflare Pages 缓存规则、线上复查和 504/499 排查见[边缘运维说明](../../scripts/integrations/cloudflare-site/README.md)。
