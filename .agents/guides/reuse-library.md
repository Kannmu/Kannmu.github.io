# 站点复用库：先查，再实现

复用库是[可查询目录](../../scripts/site/reuse/catalog.json)和其中指向的源码，不是第二份实现。它覆盖 Jekyll 布局与模板、设计资产、浏览器功能、纯算法、游戏输入和构建工具。目录仅供仓库开发使用，不加载到网页，也不随站点发布。页面专属业务、生成产物和第三方供应代码不是通用源模块。

## 查询

从仓库根目录运行（Node.js 22+，无需安装依赖）：

```sh
node scripts/site/reuse/reuse.mjs list
node scripts/site/reuse/reuse.mjs find 剪贴板
node scripts/site/reuse/reuse.mjs find 搜索 normalize --json
node scripts/site/reuse/reuse.mjs show tool-guide
node scripts/site/reuse/reuse.mjs check
```

`find` 同时匹配所有搜索词，忽略大小写和全半角；可用中英文能力名、函数名、文件名。`--json` 返回结构化结果，未命中返回 `[]`。结果给出正式入口（`source`）、最小用法及边界（`usage`）、调用示例（`examples`）和验收入口（`tests`）。未命中不代表没有实现：换同义词，再搜索仓库源码与工具、游戏、训练场的维护指南。原生 HTML/CSS/JS 已经完整提供的能力，直接用平台能力，不包一层无价值的工具函数。

## 接入、修改或入库

1. **先查接口和语义。** 如果能力已经存在，直接引入正式入口，不复制粘贴。少一个可复用的变体时，在同一实现中加小而明确的选项；不要因为代码看起来相似，就把不同的隐私、权限、输入、语言、缓存或性能约束塞进同一个模块。
2. **缺少通用能力时一起入库。** 在当前改动中提取稳定接口、接入当前场景；发现相同的旧实现时，在验证兼容后同步替换。纯算法不依赖 DOM、网络和业务状态；UI 组件传入内容、语义主题变量和必要选项。业务规则、翻译内容、数据源与运行环境约束仍归业务调用方。尽量用原生能力，不新增框架或默认下载全部模块。
3. **按运行位置放置。** Jekyll 布局与 include 放 [布局目录](../../docs/_layouts/)与[模板目录](../../docs/_includes/)；跨栏目的浏览器模块放 [站点 JS](../../docs/js/)，工具共享资产放[工具共享目录](../../docs/tools/shared/)，游戏共享实现放[游戏共享目录](../../docs/games/shared/)，站点构建或验证代码按职责放[站点脚本](../../scripts/site/)。从现有入口加共享依赖时，核对内容指纹、部署 MIME、预缓存、离线和源/生成物关系，保留已有 URL 契约。
4. **登记一次。** 在[目录](../../scripts/site/reuse/catalog.json)按 `id` 排序登记或更新一条：稳定的 kebab-case `id`、`kind`（`layout` / `component` / `style` / `browser` / `algorithm` / `build`）、`summary`、中英文 `keywords`、`source`、`usage`、`examples`、`tests`。路径填写相对于仓库根目录的文件，而不是网站 URL；一个源码文件只属一个条目。接口变更请同步更新现有调用方、用法和验收，不新增版本号或第二份实现。
5. **验收。** 运行 `node scripts/site/reuse/reuse.mjs check` 和 `node --test scripts/site/reuse/*.test.mjs`；按条目运行相关测试。迁移共享页面组件时，按影响范围检查中英文、静态输出、键盘/触屏、窄屏、主题及离线。CI 检查目录格式、重复源码所有权、引用路径与受管目录的漏登记；不能证明任意两个实现是否语义等价，开发前查询仍是必做步骤。

审计时优先提取已经有多个同语义调用方的实现。生成 bundle 只改构建源并复现生成；纯业务 UI、设计上有意不同或兼容契约不同的实现不要为了减少行数而合并。发现待迁移项时，记录真实调用方、行为差异和需要补齐的回归，而不是留一份闲置的“公用版”。
