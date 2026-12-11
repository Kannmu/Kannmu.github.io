---
categories: [TchBlog]
redirect_from: /2023/06/14/USB-HUB/
title: USB 2.0 扩展坞
subtitle: USB 2.0 HUB
description: 记录一款紧凑型 USB 2.0 扩展坞的完整设计过程，包括 FE1.1s 芯片方案、Type-C 接口、电路与 PCB 布局、外壳结构、焊接装配和实物验证。
author: Kannmu
header-img: /img/Backgrounds/Bg (7).jpg
tags:
- Hardware
- 硬件
- USB
lang: zh-CN
date: '2023-06-14'
permalink: /zh/2023/06/14/USB-HUB/
---

<!-- <iframe frameborder="no" border="0" marginwidth="0" marginheight="0" width=330 height=86 src="https://music.163.com/outchain/player?type=2&id=1300718937&auto=1&height=66"></iframe> -->

## Intro

最近添了新手柄和新键盘，电脑的USB口不够用了。USB2.0对于键鼠手柄这种传输完全够用了。想着做个尽可能小尽可能紧凑的2.0的扩展坞。

先来展示一下最终效果（3D渲染）：

![Hub_1.png](https://p.sda1.dev/19/fa703ce3567be445d90dd2d8efaf46ff/Hub_1.png)

![Hub_0.png](https://p.sda1.dev/19/903d81cc0a9857391c8eff5875e0e5c1/Hub_0.png)

实物如下：

<table>
    <tr>
        <td><center><img src = "https://p.sda1.dev/19/407ceb27f4409aa215024e89c930b7bd/Hub_Real_0.jpg" alt="USB 2.0 扩展坞实物正面" height="300"/></center></td>
        <td><center><img src = "https://p.sda1.dev/19/3d00c688d7ec398b62b1cd94730cae59/Hub_Real_1.jpg" alt="USB 2.0 扩展坞接口侧面" height="300"/></center></td>
        <td><center><img src = "https://p.sda1.dev/19/ffb47244a07198f91893d7e24af9256c/Hub_Real_2.jpg" alt="USB 2.0 扩展坞外壳细节" height="300"/></center></td>
    </tr>
</table>

莫名联想到这个哈哈哈哈：

![Hammer.png](https://p.sda1.dev/19/8e18d42c7045b43c6fb70b9c16e17acd/Hammer.png)

## 方案 Method

主要的扩展坞芯片选型为SL2.1A，非常常用的一个国产一拖四2.0扩展芯片。外围电路也足够简单。

把扩展出来其中一路USB2.0再接一个CH340N来集成一个USB-TTL模块，方便以后外接单片机通信。

最终输出3个USB接口和1个TTL串口。

## 原理图 Schematic

选择用USBA的公口直接插在电脑侧面。

### 信号输入和电源处理

![Hub_Schematic_0.png](https://p.sda1.dev/19/ecc82049da76ceba9d10139d3ecff446/Hub_Schematic_0.png)

使用一个自恢复保险丝F1来保护电脑的USB接口不被烧毁。

### 扩展USB接口电路

![Hub_Schematic_1.png](https://p.sda1.dev/19/ffe0cdced887405ada3d205939200380/Hub_Schematic_1.png)

### SL2.1A外围电路：

![Hub_Schematic_2.png](https://p.sda1.dev/19/ffb23a5e2709f783a57b4b3adad668e2/Hub_Schematic_2.png)

### CH340N的外围电路

![Hub_Schematic_3.png](https://p.sda1.dev/19/9b7d3a29f6112d2c30d482f4921c98ea/Hub_Schematic_3.png)

## PCB

使用沉板的USB母口来尽可能控制板子的体积。并且可以使扩展出来的USB口和电脑原始的USB口的高度位置几乎一致。

<table>
    <tr>
        <td><center><img src = "https://p.sda1.dev/19/5eb249eb17f827a6c2b27f3d321c3d96/Hub_PCB_0.png" alt="USB 扩展坞 PCB 正面布局" width="300"/></center></td>
        <td><center><img src = "https://p.sda1.dev/19/0f8b33d4129a239cc6689d32118325a2/Hub_PCB_1.png" alt="USB 扩展坞 PCB 背面布局" width="300"/></center></td>
    </tr>
</table>

预留两个M2的孔来为后续外壳安装提供条件。
