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

在「造物」里选「云冠」，先推一下「姿态」滑块，再转到侧面看轮廓。树形跟着变了。接着切一次光线：形状一点没动，但这株树在画面里亮的地方换了位置。这两个动作改的根本不是同一层东西，后面关于「保存什么」的麻烦，从这一步就能看出来。

<img src="/img/articles/GenPlant/screenshot.webp" alt="GenPlant 工作台界面" loading="lazy">

## 一个滑块，几层不同的东西

云冠是一种造型，不是某棵真树的扫描。它由生成器在浏览器里按种子信息和形态参数建模，再交给 Three.js 画出来。「姿态」这类滑块改的是形态参数，落在种子那一层；光线、风这些属于场景，跟种子无关。同一颗种子换个光照，看起来会像另一株。

工作台里能看到这几层叠在一起的效果，一点击「导出 GLB」，它们就被分开了。

## 想把树拿到别的软件：GLB

点「导出 GLB」，拿到的是一个带三维几何的模型文件。另一个软件能打开它、转它、用它自己的光线去照它；但那个软件看不到你的「姿态」滑块，也复现不了你刚才切的那束光。GLB 带走的是当前这一刻算出来的结果。

这让我想起之前看随机生成的植物：造型对了，换到别处仍是一堆顶点。

![随机生成的植物](/img/Tch/GenPlant/random-plants.webp)

## 想回来继续改：模板和种子

要回工作台接着调，用「保存模板」，它保留的是一份还能编辑的设计。

如果只是想把某株树传给另一个浏览器、丢给朋友，或者贴进笔记里，打开「植物种子」面板，复制那串编码后的种子，对方粘贴回来就能重建。种子不是一堆顶点，而是生成器构造模型的输入，体积小，也不依赖任何几何缓存，代价是重建必须依赖同一个生成器。

可以让对方先粘贴种子，再把视角转到和你一样的侧面，比较树冠的轮廓，而不是直接对照画面里的明暗。换了灯光以后，模型可以还是同一株，画面却不必和原来一模一样。如果就是要把当前造型交给不用这个生成器的人，直接给模型文件。

![种子生成的结果](/img/Tch/GenPlant/seed-results.webp)

## 三种留存方式，别混为一谈

- 种子：输入，小、可复制粘贴，重建靠生成器。
- 模板：能回到工作台继续改的设计。
- GLB：给外部软件的几何结果，换了场景就只认它自己。

我的取舍是：留在 GenPlant 里迭代就用种子和模板，一旦要离开浏览器，就导出 GLB，并且接受那边的光由那边说了算。GenPlant 还在往前走，下一步该做的不是让 GLB 带上滑块，而是让种子在版本变化时别把旧树改坏。

[GenPlant 源码](https://github.com/Kannmu/GenPlant)
