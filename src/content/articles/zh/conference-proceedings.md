---
title: "找 CHI 2025 的一篇文章，从哪卷开始"
lang: "zh-CN"
date: "2026-12-31"
permalink: "/zh/2026/12/31/conference-proceedings/"
translation_key: "conference-proceedings"
project_page: "/tools/conference-proceedings/zh/"
---

有人发来一条文献，末尾写着 *CHI '25: Proceedings of the 2025 CHI Conference on Human Factors in Computing Systems*，你想知道这篇在 DBLP 里落在哪一卷，顺手确认一下是不是同行常引的那本篇。直接去 DBLP 搜标题当然也能找到，但要先弄清楚一件事：一届 CHI 不止一卷。

## 一届会议，好几本论文集

这一点经常把人绊住。CHI 放在 ACM 的数字图书馆里，主研究论文是「Proceedings」那一卷，附在后面的 Extended Abstracts 是另一卷，还有 workshops、companion 之类的分册，各有各的卷名，各有各的页码。如果你的引文写的是 Extended Abstracts，跑去主卷的目录里翻，翻到底也找不到。

所以找文献的顺序不是先找文章，是先定卷。这个工具把这一步单独拎了出来。

## 选定系列和年份

打开页面，在「搜索」里填会议简称，CHI 就行。嫌搜出来的太杂，就用「会议系列」筛成 CHI，再在「出版年」里选 2025。表格剩下来的就是 DBLP 记在 CHI 名下、2025 年出版的几卷。

一行对应一卷，不是一届会议。主卷那行写着 *Proceedings of the 2025 CHI Conference on Human Factors in Computing Systems*。拿它和引文末尾的卷名对一下，名字对上了，说明这篇论文如果属于 CHI 2025 主卷，它就在这一卷里。对不上，多半是附卷，换一行查。

记得会议名、但拿不准是哪年出的论文？点「历届目录」，会跳到 DBLP 上 CHI 的卷列表，按年份把各卷的名字一次列出来，用不着在搜索框里反复试。

## 点开目录，翻卷内条目

确定是主卷之后，点「目录」，看到的是这一卷收录的条目清单——论文标题、作者、页码，跟 DBLP 上的目录一致。按标题找过去，确认一下就是你要的那篇。

如果想看看单条记录长什么样，页面还留了一个「论文样本」入口，点进去是 DBLP 上某一条记录的原始页面。用来核对作者顺序、DOI 或者页码时比在目录里扫一遍快。

![conference-proceedings 运行画面](/img/articles/conference-proceedings/screenshot.webp)

## 1,249 这个数字怎么读

快照里 CHI 2025 主卷这一行显示 1,249。

这个数字有两个口径要说清楚。第一，它数的是 DBLP 归到这一卷名下的目录条目，一条目一计数，并不是会议接收的研究论文数。同届的其他卷——Extended Abstracts、workshops——没有算进来。第二，DBLP 的目录里混着 panel、keynote、doctoral consortium 这类非研究论文的条目，一并计在内。所以 1,249 既不是录用率的分母，也不能拿去和会议官方公布的论文数对比。

我放这个数，是为了让你对「这一卷有多厚」有个直观的量级，以及确认快照覆盖到了这一卷。真要引用统计，回会议官方材料去查。

## 它能做和不能做的

数据来自 DBLP 的一次快照，卷名、年份、条目对应关系都照搬 DBLP。快照有刷新周期，刚开完的会议可能还没进目录，这时候页面上就找不到那一年的卷，回 DBLP 直接看更稳。

工具本身不判断一篇论文质量如何，也不提供摘要和 PDF，只做一件事：帮你定位「这篇论文落在哪一卷」，再顺手确认卷内确实有它。定位到卷之后下载、引用仍走 ACM 数字图书馆或 DBLP 里的链接。如果引文卷名写错了，比如把 Companion 写成 Proceedings，这个工具至少能在你翻错卷之前提醒一句。
