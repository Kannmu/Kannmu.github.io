---
title: "无限城的门洞为什么接得上"
lang: "zh-CN"
date: "2026-12-31"
permalink: "/zh/2026/12/31/infinite-castle/"
translation_key: "infinite-castle"
project_page: "/games/infinite-castle/zh/"
---

[打开灯庭种子](/games/infinite-castle/zh/?seed=lantern-court)，找一扇能走过去的门。先看普通光照下门洞的形状，再暂停，从渲染视图切到「面接口」。诊断看的是相邻构件贴合的那一面。那里接的是带顶走道还是楼梯，标记会不同。

这两种视图用的是同一个场景交点，切换并不会重生成城堡。要是在已载入区域的边上看，记得把「邻居还没载入」和「两边真没对上」分开，图例给它们留了不同的标记。
