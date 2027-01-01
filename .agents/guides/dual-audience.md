# 双受众原则（人类 + AI Agent）

每个页面和工具都必须把 **人类** 与 **AI Agent** 视为一等用户，并由单一事实来源支持（绝不维护彼此分叉的业务逻辑）。遵循以下四层契约：

## 1. 可读层（静态 HTML 与 Markdown）

- 在语义化静态 HTML 中呈现核心事实、摘要、方法论和主要表格，使非 JavaScript Agent 与人类在首次加载时都能获得完整价值。
- `<tbody>` 只包含真实数据行；空状态和筛选状态消息放在表格外部（例如兄弟节点 `role="status"`）。
- 提供清晰的双语路由（`/` 和 `/zh/`）、`hreflang`、简洁无赘词的文本、明确的 UTC 时间戳和上游引用。
- 对交互工具的非 JavaScript 回退页面，说明工具确切能力、输入/输出格式和机器可读链接；不能只显示“Turn on JavaScript”。

## 2. 可查询层（结构化数据与分层 `llms.txt`）

- 每个数据驱动的工具都必须发布有版本的机器可读产物（`data.json` 或 `.csv`/`.jsonl`），并提供本地 `llms.txt`，说明：schema version、UTC snapshot time、record count、上游来源及许可证、支持的 URL 查询参数，以及明确区分 `0`/`none`（已核实为空）与 `null`/`unknown`（未知）的语义。
- 在[工具清单](../../src/data/site/tools.json)中登记工具的 `machine` 元数据（`summary`、`context`、`data`），令[根 `llms.txt`](../../docs/llms.txt)、工具目录 JSON 与 `<link rel="alternate">` 保持同步。
- 保护 Agent 上下文窗口：若 `data.json` 超过约 200 条记录或约 100 KB，同时发布精简的 `summary.json`（聚合值、枚举、热门项目），并在 `llms.txt` 中注明完整筛选应通过代码或 WebMCP 进行。

## 3. 可操作层（客户端 WebMCP）

- 任何包含确定性客户端逻辑（查找、筛选、计算、格式化、验证或转换）的工具，都应在提供人类界面的同时，通过 WebMCP 暴露其核心纯函数。
- 通过[统一注册器](../../public/js/webmcp.mjs)暴露工具，优先使用 `window.toolManager`，不支持时回退 `document.modelContext`，不使用 `navigator.modelContext`。调用方不直接访问浏览器注册 API；需要检测时用 `hasWebMCP()`。独立构建的应用应将现有 UI 函数交给可选的站点适配器，不在应用 bundle 内按浏览器 API 名称设门槛。使用 `AbortController`（`signal`）管理动态生命周期。
- 为 `inputSchema` 与 `outputSchema` 声明准确的 JSON Schema。省略 `outputSchema` 时，兼容层仅约束结果为对象（允许任意字段，不改变返回值），已知结构应显式声明。为返回数组设置上限（支持 `limit`/`offset` 或 top-N 参数），避免撑满 Agent 上下文。
- 纯查询/计算工具必须无副作用，用 `registerWebMCP`。会修改状态的工具须明确标注其效果（如 `effectHint: 'consequential'`）；修改持久化状态、触发下载或调用外部付费 API 时仍须要求人类在 UI 中明确确认。

## 4. 可发现与许可层（协议与验证）

- `robots.txt` 应允许合规 AI 爬虫，并显式设置 `Content-Signal` 指令（`search=yes, ai-input=yes`）；避免使用会阻止 Agent 获取内容的 CDN/爬虫规则。
- 当一个领域有超过 3 个相关工具时，将完整的多工具工作流打包为标准 `SKILL.md` bundle，并登记到 [`/.well-known/agent-skills/index.json`](../../public/.well-known/agent-skills/index.json)。
- 发布前始终更新 UTC `updated_at` 元数据，并通过 `agent-discovery` 与 site-check 测试。参见[工具更新时间维护](../../scripts/tools/README.md#目录与更新时间)和[发布验证命令](agent-discovery.md#发布验证)。
