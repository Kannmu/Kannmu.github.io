# Undercover Pair Lab / 卧底词对工坊

通用要求见[游戏开发与发布](../../../scripts/games/README.md)。玩法源码的唯一维护位置是 `local/games/undercover-pair-lab/src/`；`public/games/undercover-pair-lab/` 是发布输出，不在其中直接开发。游戏只属于 Game 清单和 `/games/` 路由，不登记为 Tool。

## 修改游戏

在本地源码工程编辑 `src/app.mjs`、`src/engine.mjs`、`src/style.css` 和 `src/card-back.svg`。通用 CSV 序列化复用 `public/games/shared/csv-export.mjs`，不可复制成业务副本。确定性引擎回归和发布页面冒烟测试分别运行：

```sh
node --test scripts/games/undercover-pair-lab/undercover-pair-lab.test.mjs
python -B scripts/games/undercover-pair-lab/undercover-pair-lab-smoke.py <built-site-url>
```

本地工程没有第三方依赖；其说明与 `package.json` 位于 `local/games/undercover-pair-lab/`。源码同步测试需要 `KANNMU_LOCAL_ROOT` 指向主工作树的 `local/`。

## 同步词库、论文并发布

先在 SPS-DC 工程生成词库并编译论文，再从站点根目录运行：

```powershell
$env:KANNMU_LOCAL_ROOT = 'D:\path\to\KannmuSite\local'
node scripts/games/undercover-pair-lab/undercover-pair-release.mjs 'D:\path\to\SPS-DC'
node --test scripts/games/undercover-pair-lab/undercover-pair-lab.test.mjs
```

发布器从 `local/games/undercover-pair-lab/src/` 读取代码，向 `public/games/undercover-pair-lab/` 写入发布副本、双语词库、12 轮示例和论文。`engine.mjs` 的站点共享 CSV 导入路径由发布器映射到 `/games/shared/`；不要手动编辑生成副本。
