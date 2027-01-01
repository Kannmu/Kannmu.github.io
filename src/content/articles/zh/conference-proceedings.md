---
title: "在 DBLP 查找 CHI 2025 论文集"
lang: "zh-CN"
date: "2026-12-31"
permalink: "/zh/2026/12/31/conference-proceedings/"
translation_key: "conference-proceedings"
project_page: "/tools/conference-proceedings/zh/"
---

这篇用 CHI 2025 做例子，介绍怎样在[学术会议论文集查找](/tools/conference-proceedings/zh/)里找到一卷，再打开 DBLP 的目录核对论文。如果引文末尾写着 *CHI '25: Proceedings of the 2025 CHI Conference on Human Factors in Computing Systems*，可以先用这段卷名找到主卷。

## 按会议系列和出版年找卷

在 ACM 数字图书馆里，CHI 的研究论文主卷和 Extended Abstracts 分开出版。Extended Abstracts 有自己的卷名和页码，收有短篇文章、海报和近期研究成果等。其他会议也可能另出 Companion 或研讨会卷。所以即使会议名和年份都对，还要对照引文里的卷名。

打开工具，在「搜索」里输入 `CHI`。把「会议系列」选为 CHI，「出版年」选为 2025，「研究方向」保留「全部方向」。每行对应一卷。这份快照中，主卷的标题以 *Proceedings of the 2025 CHI Conference on Human Factors in Computing Systems* 开头，另一行的标题里有 *Extended Abstracts*。用引文里的卷名选出对应的那一行。

如果只记得会议名，可以先把「出版年」留在「全部年份」，再点任意一条 CHI 结果里的「历届目录」。DBLP 会列出 CHI 各年的卷名，可以直接在那里找。

<div data-article-experience></div>

## 打开目录核对文章

在主卷那一行点「目录」。这个链接打开 DBLP 的卷内条目列表，可以用浏览器的页面查找搜论文标题，再核对作者和页码等书目信息。「论文样本」旁边的标题会直接打开同卷的一条 DBLP 记录，可以在那里看作者顺序和已登记的 DOI 或页码。「卷记录」打开的是整卷的书目信息。

下图是还没有筛选 CHI 的页面，用它可以找到搜索框、年份筛选和每行的几个链接。

![论文集查找页面，表格上方是筛选项，卷名下方是目录、卷记录和论文样本](/img/articles/conference-proceedings/screenshot.webp)

如果主卷的目录里没有要找的标题，先核对引文是否写了 Extended Abstracts 或 Companion，再打开对应卷的目录。有些引文会把附卷写成主卷，可以用找到的条目核对卷名。要读摘要、下载 PDF 或取得引用信息，可以从 DBLP 的记录继续打开 ACM 数字图书馆等出版页面。工具页只索引书目和链接，论文内容和质量需要另行查看。

## 主卷收录的 1,249 条记录

这份快照里，CHI 2025 主卷的「收录条目」是 1,249。工具按 DBLP 的记录去重，只数出现在这一卷目录中、同时被 DBLP 归到这卷的 `Inproceedings` 条目。Extended Abstracts 有单独的一行，另行出版的研讨会卷也不会算进主卷。如果 DBLP 用同样的方式收录圆桌讨论、主题演讲或博士生论坛等条目，这些也会计入。

可以用 1,249 看主卷大致收了多少条书目。要查研究论文录用数或录用率，请用主办方公布的同一类别的录用数和投稿数。工具使用定期刷新的 DBLP 快照，近期出版的卷可能还没收录。遇到这种情况，可以打开「历届目录」直接查 DBLP。
