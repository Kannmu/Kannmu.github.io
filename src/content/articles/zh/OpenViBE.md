---
categories: [TchBlog]
redirect_from: /2023/12/16/OpenViBE/
title: OpenViBE 基础
subtitle: OpenViBE Fundamental
description: 面向脑机接口初学者的 OpenViBE 基础笔记，梳理 Designer 场景、信号流、采集服务器、常用处理模块以及 EEG 与 SSVEP 实验的基本工作方式。
author: Kannmu
header-img: /img/Backgrounds/Bg(18).jpg
tags:
- BCI
- 脑机接口
- SSVEP
- EEG
- 技术博客
lang: zh-CN
date: '2023-12-16'
permalink: /zh/2023/12/16/OpenViBE/
---

## 前言

最近在进行一些脑机接口的项目，继承前辈们使用 OpenViBE 这个工具，但是发现在中文互联网上这个工具的相关资料几乎为零，想要进行学习也比较难搞。所以这里记录一下我最近的学习过程，以及 OpenViBE 的一些基本理念与使用方法。希望可以帮到其他在学习这些内容的人。

OpenViBE 的官网在[**这里**](http://openvibe.inria.fr/)。

下载安装非常简单，这里就不赘述了。

## 基本概念

OpenViBE 为进行脑电与脑机接口相关应用的一款开源软件，主要使用一些流程框图似的可视化编程模块来进行使用。并拆解 数据采集 与 数据处理 为```Acquisition Server```和```Designer```两个软件，中间通过TCP协议传输数据。

> **PS：**目前 OpenViBE的 最新版本为3.5.0，需要注意的是，如果你想找到官方的 SSVEP 示例场景文件，则只能下载 2.2.0 版本及以前的软件。由于图形库依赖老旧停止更新的问题，OpenViBE 在3.0版本以后删除了 SSVEP 相关的两个示例场景。

首先介绍一些关键名词：

1. **```Scenario```：**场景，OpenViBE 的工程文件，可以保存成如XML等多种格式，用来保存设计好的各种流程。
2. **```Box```：**算法模块，为 OpenViBE 中的流程最小单位，可以通过拖拽与连线来设计一些处理流程。
3. **```Signal```：**数据类型，保存了脑电原始数据，连续浮点数型。可以是通过放大器实时采集到的数据，也可以是从现有的数据文件中读取的数据流。
4. **```Stimulation```：**一种标签、标记、代码变量，OpenViBE 使用 Stimulation 型的变量来指示于控制程序流程。Stimulation一般为一串字符串或十六进制数。例如：```OVTK_StimulationId_EndOfFile```代表了一个文件读取到了结尾。```OVTK_StimulationId_Label_00```代表分类第0类标签。更多代码于对应关系在[**这里可以找到**](http://openvibe.inria.fr/stimulation-codes/)

## 界面功能

![OpenViBE_Interface.png](https://p.sda1.dev/19/4fd44997027fcf4beb2f9e45dc5a7061/OpenViBE_Interface.png)

<center style="font-size:14px;color:#C0C0C0;">OpenViBE 界面布局</center>

OpenViBE 的界面如上图所示，大致可以分为三个区域。

场景区Scenario与模块库Boxes都很直观好理解，就不多讲了。

唯一需要注意的地方是在Button功能区这里，如下位置：

![OpenViBE_Interface_Button.png](https://p.sda1.dev/19/bd9a4f534bde262267fe0ef5d26857e8/OpenViBE_Interface_Button.png)

Y
场景运行控制按钮</center>

正常的运行Run按钮按下后，会让整个场景按照实际时间流速来运行，在进行实时数据采集时这是非常必要的。

但是有时候我们会在场景中进行模型训练 (如CSP、SVM或者LDA、MLP等)，这个时候数据是来自已经采集好的文件。如果这时仍使用普通的运行Run按钮的话，训练过程将变得非常非常非常缓慢。

这时应该选择右侧的尽可能快按钮 (Run as fast as possible)，这时的运行速度将是正常速度的Max FF Factor倍 (算力允许的范围内，最大100倍)。场景运行后可以在界面的右下角看到系统计算负荷。

## 常用模块组件

所有的模块 Box 的使用说明可以在[**这里**](http://openvibe.inria.fr/documentation/3.5.0/Doc_BoxAlgorithms.html)找到。这里我介绍一些最常用的模块的使用方法。

### 实时采集脑电信号

[**Acquisition client**](http://openvibe.inria.fr/documentation/3.5.0/Doc_BoxAlgorithm_AcquisitionClient.html)这个Box的作用为客户端来接收采集软件```Acquisition Server```获取到的数据。

![OpenViBE_Data.png](https://p.sda1.dev/19/fbfbe08f1011187ce2cb788ab437e1c3/OpenViBE_Data.png)

<center style="font-size:14px;color:#C0C0C0;">Box output data types</center>

在OpenViBE中，每种数据类型使用了一个固定的颜色来表示。如上图所示，粉色输出便代表输出的数据格式为```Signal```类型。

![OpenViBE_Acqserver.png](https://p.sda1.dev/19/906dedfd3516343e9f1dd00ba0fc9560/OpenViBE_Acqserver.png)

<center style="font-size:14px;color:#C0C0C0;">Acquisition client 配置</center>

**参数：**

**Acquisition server hostname** : ```Acquisition client```接收数据地址，默认为本机```localhost```

**Acquisition server port** : ```Acquisition client```接收数据的端口，默认为```1024```端口

### 读取文件数据

OpenViBE 提供了多个读取文件的Box，可以支持多种格式数据读取。

主要使用的两种Reader如下图所示：

![OpenViBE_FileReader.png](https://p.sda1.dev/19/897732edb34703e7e8444dadb23e30ad/OpenViBE_FileReader.png)

[**Generic stream reader**](http://openvibe.inria.fr/documentation/3.5.0/Doc_BoxAlgorithm_GenericStreamReader.html)负责读取OpenViBE的专有脑电数据格式```.ov```格式的文件，并输出Signal流和Simulation流。

[**CSV File Reader**](http://openvibe.inria.fr/documentation/3.5.0/Doc_BoxAlgorithm_CSVFileReader.html)负责读取CSV表格中的数据，并输出Signal流和Simulation流。

**PS：**这两个Reader读取数据的速度也会受上文所说的普通Run按钮和尽可能快按钮的影响。

**参数：**

两个Reader都只有一个文件路径参数，选择需要读取的文件即可。

### 写入文件数据

OpenViBE 同样也提供了多个写入数据到文件的Box。

常用的也是[**Generic stream writer**](http://openvibe.inria.fr/documentation/3.5.0/Doc_BoxAlgorithm_GenericStreamWriter.html)与[**CSV File Writer**](http://openvibe.inria.fr/documentation/3.5.0/Doc_BoxAlgorithm_CSVFileWriter.html)

![OpenViBE_FileWriter.png](https://p.sda1.dev/19/29269ab74e87538079743c5b371b87e1/OpenViBE_FileWriter.png)

**参数：**

除了写入文件的路径外，```Generic stream writer```还包含一个```use compression```参数，用来控制启用数据压缩功能。默认关闭。

### 数据发送

由于OpenViBE的局限性，仅能使用内置了的算法功能。若要对信号进行实时的复杂自定义处理的话，可以将数据通过TCP协议发送到其他软件如Python中进行处理。

这里主要就只有一个[**TCP Writer**](http://openvibe.inria.fr/documentation/3.5.0/Doc_BoxAlgorithm_TCPWriter.html)这个box，功能非常简单，将接收到的数据发送到对应的TCP端口上。具体的通信协议和数据格式可以见[**这里**](http://openvibe.inria.fr/documentation/3.3.0/Doc_BoxAlgorithm_TCPWriter.html)

![OpenViBE_TCPBox.png](https://p.sda1.dev/19/1b5628b1407b7b11ac07c95563ca19e6/OpenViBE_TCPBox.png)

参数：

**Port** : 发送数据的端口号，可以在```0 - 65535```的整数中选择。

可以通过如下操作来设置需要发送的数据类型。注意：一个```TCP Writer```和一个端口号只能发送一个类型的一个数据。需要同时发送多组数据需要使用多个```TCP Writer```，切设定为不同的端口号。在接收端同时接收多个端口发送过来的数据。

![OpenViBE_TCPWriter.png](https://p.sda1.dev/19/71e5e518e8c32d25c5816850e8ce5ba2/OpenViBE_TCPWriter.png)

<center style="font-size:14px;color:#C0C0C0;">TCP Writer 配置 input</center>

经过测定，这个box会对```0.0.0.0```IP发送数据，意味着所有IP的**Port**端口都可以接收到这个数据

一个示例的场景如下：

![OpenViBE_TCP_Demo.png](https://p.sda1.dev/19/a0c358357f221f8a81a6c4801ea10058/OpenViBE_TCP_Demo.png)

<center style="font-size:14px;color:#C0C0C0;">TCP Writer 示例场景</center>

经过```Acquisition client```获取到的实时脑电数据，经过```Reference Channel```选取参考通道和```Channel Selector```选择想到的通道这两个Box后，使用```TCP Writer```发送出去，并同时使用```Signal display```这个box来实时绘制出信号波形。

### 拼接、合并数据

对于采集到的数据，有时候会有将两个文件串联合并成一个文件的需求 (训练模型时等)，这时就需要创建一个合并场景来进行数据的合并了。

这里其实也只需要一个Box，那就是[**Signal Concatenation**](http://openvibe.inria.fr/documentation/3.5.0/Doc_BoxAlgorithm_SignalConcatenation.html)

![OpenViBE_SignalConcatenation.png](https://p.sda1.dev/19/13238f25551425a809350663ae83c312/OpenViBE_SignalConcatenation.png)

<center style="font-size:14px;color:#C0C0C0;">Signal Concatenation 配置</center>

参数：

**Time out before assuming end-of-file (in sce)** : 字面意思，设置值判断读取到文件末尾所延时的时间。默认为5。一般来说这个参数影响不大，如果遇到了和这个参数相关的特殊情况，可以参考[**这篇post里**](http://openvibe.inria.fr/forum/viewtopic.php?f=13&t=4918&p=8336&hilit=Time+out+before+assuming#p8336)所提到的解释。

一个经典的使用场景示例如下：

![OpenViBE_SignalConcatenation_demo.png](https://p.sda1.dev/19/311702a13d32cdcd02dc568dda75655b/OpenViBE_SignalConcatenation_demo.png)

<center style="font-size:14px;color:#C0C0C0;">Signal Concatenation 使用示例</center>

按顺序从左到右读取两个```.ov```文件中的内容，并拼接在一起，结果输出到一个Writer box里进行保存。

注意这里的 ```Player Controller``` 是用来控制整个场景结束的，在 ```Signal Concatenation``` 完成数据合并后，会在第三个输出引脚发送一个 ```OVTK_StimulationId_EndOfFile``` 的 ```Stimulation``` 。这个时候就需要一个```Player Controller``` 来接收这个 ```Stimulation``` ，并执行结束场景的指令。

```Player Controller```的配置如下图。

![OpenViBE_Player.png](https://p.sda1.dev/19/f8b73b7aa0c7fe5bab1f53ad499e9758/OpenViBE_Player.png)

<center style="font-size:14px;color:#C0C0C0;">Player Controller 配置界面</center>

## One More Thing

其实 OpenViBE 为每个box都单独制作了一个教学使用的场景，同时还有BCI的一些常用范式，也有参考场景。这些文件都位于OpenViBE的安装目录下的```/share/openvibe/scenarios/```文件夹下

![OpenViBE_Share.png](https://p.sda1.dev/19/4a3d405ed558ce65269ff74b8c4c419e/OpenViBE_Share.png)

<center style="font-size:14px;color:#C0C0C0;">教学与参考示例场景目录</center>

照着这些示例场景里的用法，很快就能学会基本的OpenViBE使用方法了。

## 资源/参考

[OpenViBE 官网](http://openvibe.inria.fr/)

[OpenViBE 论坛](http://openvibe.inria.fr/forum/index.php)

[OpenViBE 文档](http://openvibe.inria.fr/documentation-index/)
