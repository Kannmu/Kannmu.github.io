---
categories: [TchBlog]
redirect_from: /2025/10/26/GenPlant/
lang: zh-CN
translation_key: genplant-note
title: 种子、模板和 GLB：GenPlant 的一株树怎么留下来
description: 用云冠做一次对照，看看植物种子、模板和 GLB 分别留住了什么。
author: Kannmu
header-img: /img/Tch/GenPlant/genplant-interface.webp
tags:
- Project
- JavaScript
- Three.js
- Open Source
date: '2025-10-26'
permalink: /zh/2025/10/26/GenPlant/
project_page: /tools/genplant/zh/
---

在「造物」里选「云冠」。推一下「姿态」，转到侧面看轮廓，再切一次光线。前一次改了树形，后一次改的是这株树在场景里怎么被照亮。到另一个软件里看模型，光线也可能不一样。

## 想留下的是树形，还是还能调的那株树？

需要把树放进别的软件，就点「导出 GLB」。这个文件带走三维几何，不会把「姿态」等滑块一同搬过去。想回工作台继续改，用「保存模板」。

「植物种子」面板可以复制和粘贴编码后的种子。种子不是一堆顶点，而是生成器用来构造模型的输入。生成器在浏览器里按种子信息和形态参数建模，再由 Three.js 画出结果。云冠是一种造型，不是某棵真树的扫描。

[GenPlant 源码](https://github.com/Kannmu/GenPlant)
