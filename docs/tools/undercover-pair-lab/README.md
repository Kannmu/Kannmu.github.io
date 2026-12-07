# Undercover Pair Lab / 卧底词对工坊

通用要求见[工具开发与发布](../../../scripts/tools/README.md)。游戏目录通过 `tool_id: undercover-pair-lab` 复用本工具入口。词库字段和嵌入方法见[引用与接口说明](llms.txt)。

## 同步词库与论文

先在 SPS-DC 仓库生成词库并编译论文，再从站点根目录运行：

```sh
node scripts/tools/undercover-pair-lab/undercover-pair-release.mjs "<SPS-DC 项目目录>"
node --test scripts/tools/undercover-pair-lab/undercover-pair-lab.test.mjs
```

脚本将同一份双语词库、12 轮示例和编译后的 PDF 发布到本工具目录。Jekyll 同步渲染中英文页面、工具目录和游戏目录。
