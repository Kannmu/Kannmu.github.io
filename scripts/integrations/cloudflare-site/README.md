# Cloudflare Pages 缓存与事故排查

生产主机 `kannmu.com` 由 Cloudflare Pages 项目 `kannmu-github-io` 提供；GitHub Pages 是独立的静态发布，不执行 `functions/`。`mcp.kannmu.com` 是独立 Worker，主域的 `/mcp` 是 Pages Function。不要把 Pages 侧超时当作连接 GitHub Pages 或自管源站超时来处理。

## 规则与验证

- [`zone-rules.json`](zone-rules.json) 记录本站管理的 Cloudflare zone Rulesets。`master` 发布 Pages 代码，但**不会**写入 zone Rulesets。修改时先读取有关 phase 的现有 entrypoint，按 `ref` 更新本站规则，保留其他规则和顺序。先发布响应头，再启用新的缓存规则。
- 普通公共 HTML 的浏览器缓存仍需再验证；Pages 中间件另给 CDN 5 分钟新鲜期、10 分钟后台再验证窗口和最多 1 小时的错误容忍。规则不设强制最低 TTL、不缓存错误响应；仅已有的边缘对象才可能在故障时继续供应，冷缓存无法兜底。zone 的 [Always Online](https://developers.cloudflare.com/cache/how-to/always-online/) 关闭，因为它会忽略这两种 stale 指令，也不遵守缓存绕过规则；本站不再依赖 Cloudflare 的 Internet Archive 快照兜底，浏览器自带的站点离线功能不变。
- Cloudflare 默认缓存键不依赖 `Vary: Accept`。规则显式跳过含 Markdown、JSON 或离线文档媒体类型的请求，即使质量参数为零或浏览器最终选了 HTML；协商响应仍 `no-store`。HTML 缓存也不接纳查询、Cookie、Authorization 或 Range 请求。MCP、`/site-locale` 和 Service Worker 继续走原有动态/再验证路径；不限制机器人或修改 WebMCP 发现策略。
- 静态资源 TTL 见 [`public/_headers`](../../../public/_headers)。只有构建检查确认带指纹的资源才能设一年 `immutable`；热门的稳定 URL 单独设短期边缘缓存。`kannmu_public_contact_links` 只在主域关闭 Cloudflare 邮箱混淆，因为联系方式本来就是公开的 `mailto:`，应可无脚本使用；不需要让保留的 `/cdn-cgi/l/email-protection` 路径返回业务页面。
- 生产部署成功后运行 `python -B scripts/integrations/cloudflare-site/smoke.py`，检查普通页面、同 URL 的格式隔离、图标、静态资源以及两个 MCP 地址。若发现错误格式或旧内容，先禁用对应规则并按 URL 清理受影响对象，不要直接清空全站缓存。

## 504、499 与带宽

对比发布前后同长度的时间窗，按主机、状态码、请求方法、路径及缓存状态看 504/499 比例和绝对数。只看带宽会混淆回源负载与重复下载。12 月 12 日和 15 日的主要 504 组是 Pages 缓存未命中且采样未记录上游 HTTP 状态（`originResponseStatus=0`）；这不是自管源站负载或 Pages 内部故障的确证。若再现，记录 UTC、路径、`CF-Ray`、机房和部署 ID，对比静态文件、协商页面和 Pages Function，并用 Pages 实时日志定位活跃故障。

12 月 24 日带宽最高的三个旧 Skyrim `scene.spz` 路径现已不发布。若新尖峰重现，按路径和状态（特别是 `200`/`206`）查询 `edgeResponseBytes` 和缓存再验证；先确认是否是正常的大文件下载，再考虑调整策略。

MCP 的历史 499 主要是 POST；免费版 HTTP 采样没有可用的历史延迟字段，无法把单次 499 归因到某个 RPC。脚本区分 `ping`、工具枚举、小目录检索和大快照检索，并记录两端 TTFB 与总时间。重现时用同一 RPC、网络位置和客户端超时设置对比，结合 Pages 或 Worker 实时日志；不要把探针耗时当作线上延迟分布。
