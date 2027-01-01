---
title: "核对 BoolQ 验证集的行数"
lang: zh-CN
date: 2026-12-31
permalink: /zh/2026/12/31/evaluation-dataset-audit/
translation_key: evaluation-dataset-audit-article
project_page: /tools/evaluation-dataset-audit/zh/
---

估算一次评测要用多少 API 额度、标注时间或运行时间，可以先数清脚本会读多少条样本。[评测数据集核查](/tools/evaluation-dataset-audit/zh/)把选定的 Hugging Face 数据集的许可证、访问门槛和行数放在一张表里。下面用 BoolQ 说明怎样找到验证集的行数，以及这个数和数据集卡片上的总数有什么关系。

![评测数据集核查页，图中 BoolQ 的查看器总行数为 12,697，下方可以搜索表格](/img/articles/evaluation-dataset-audit/screenshot.webp)

## 查 BoolQ 的 `validation` 行数

在图表下方的「搜索表格」里输入 `BoolQ`，找到 BoolQ 那一行。「查看器行数」显示 Dataset Viewer 提供的总行数。要查验证集，往右看「各同名拆分的行数」。拆分是数据集里供训练、验证或测试等用途的一组样本。2026 年 11 月 29 日 UTC 的快照显示，BoolQ 有 `train` 和 `validation` 两个拆分，分别是 9,427 行和 3,270 行。相加得到 12,697，也就是图上的数。

点表里「评测集」列的 BoolQ，可以打开 Hugging Face 的数据集卡片。卡片介绍的是整个数据集，共 15,942 条样本。12,697 是这份快照中查看器提供的两个拆分的合计。如果评测脚本只读取 `google/boolq` 的 `validation`，就按 3,270 条估算。

<div data-article-experience></div>

## 一个数据集有多个配置时

配置是同一数据集下可单独加载的版本或子集。BoolQ 在这份快照里只有一个配置，所以表中的 `validation: 3,270` 就是要查的验证集行数。如果两个配置各有一个叫 `validation` 的拆分，「各同名拆分的行数」会把两份加起来。如果只跑一个配置，这个合计可能比实际读取的样本多。

可以点表中的评测集名称打开 Hugging Face 页面，再到 Dataset Viewer 选中和脚本相同的配置及拆分，核对那一份的行数。配置名和拆分名可以明确写进评测脚本或配置文件，免得库的默认值变了之后加载到另一份数据。

## 行数缺失时先看访问门槛

「声明的许可证」和「访问门槛」都来自 Hugging Face Hub 的仓库信息。许可证说明仓库声明的使用条款；访问门槛说明读取数据前是否要取得访问权限。工具只为无门槛的仓库向 Dataset Viewer 匿名查询行数。有访问门槛的仓库仍会列出这两项。行数栏用横线表示「无数据」，JSON 中对应的是 `null`。零行表示来源确认没有样本；无数据表示这个数还不知道。做预算时，别把它当成零，也别拿整张数据集卡片上的总数补到某个拆分里。

页面给出的是仓库信息和已查到的行数。下载数据和运行训练要在别处完成；标签是否准确、样本质量如何、这组题是否适合评测你的模型，都需要单独检查。定下要跑的那一份后，把配置名、拆分名、行数和页面的「数据更新」日期记在评测记录里。以后数据重新拆分或改了配置，可以对照这些信息查数是从哪里变的。
