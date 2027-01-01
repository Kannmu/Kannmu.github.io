# Evaluation Dataset Audit / 评测数据集核查

## 核对数据集的访问条件和行数

在[工具页](https://kannmu.com/tools/evaluation-dataset-audit/zh/)用「搜索表格」找到评测集。先看仓库声明的许可证和访问门槛，再到「各同名拆分的行数」查要跑的拆分。表中的行数会跨配置合计。只跑一个配置时，点表中的评测集名称，再到 Hugging Face 的数据集查看器里核对那一份的行数。对于有访问门槛的仓库，工具不查询行数，表中用横线表示「无数据」。下载数据或运行训练要使用其他工具。

## 维护

公共采集器和数据校验见[研究工具刷新指南](../../../scripts/tools/ai-radar/README.md)。发布前在仓库根目录执行 `node --test scripts/tools/ai-radar/scholar.test.mjs`。构建后检查中英文入口与机器可读数据链接。
