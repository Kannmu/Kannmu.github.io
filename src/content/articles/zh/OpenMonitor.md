---
categories: [TchBlog]
redirect_from: /2024/03/01/OpenMonitor/
title: OpenMonitor：Windows 命令行 CPU、GPU 和内存监控
description: OpenMonitor 是开源 Windows 终端监控工具。查看 CPU、GPU、显存、内存、Wi-Fi 与蓝牙电量，支持单行和表格两种模式。
lang: zh-CN
translation_key: openmonitor
last_modified_at: 2026-11-29
ads: true
author: Linhan Fan
tags:
- Project
- Python
- Tool
- Open Source
date: '2024-03-01'
permalink: /zh/2024/03/01/OpenMonitor/
---

**OpenMonitor** 是我用 Python 写的 Windows 命令行监控器。我想在副屏上同时看 CPU、内存和 GPU，而不必为每个指标开一个窗口。它还可以读取 Wi-Fi 信号和受支持的蓝牙设备电量。

[下载 Windows 版本](https://github.com/Kannmu/OpenMonitor/releases) · [查看源码](https://github.com/Kannmu/OpenMonitor/) · <a href="/en/openmonitor/" id="openmonitor---english" lang="en">Read in English</a>

## 在 Windows 上运行

从 GitHub Releases 下载 `OpenMonitor.exe`，在终端里运行。默认单行模式，适合在副屏留出空间；加 `-t` 切到表格，方便逐项对照。按 `Ctrl+C` 停止。

```powershell
.\OpenMonitor.exe
.\OpenMonitor.exe -t
```

## 从 Python 源码运行

下载 [OpenMonitor 仓库](https://github.com/Kannmu/OpenMonitor/)，在仓库目录打开 PowerShell。安装依赖后运行 `Codes` 中的入口：

```powershell
python -m pip install psutil py-cpuinfo GPUtil pywifi prettytable colorama
python Codes/OpenMonitor.py -t
```

## 终端里能看到什么

| 指标 | 展示内容 |
| --- | --- |
| CPU 和内存 | CPU 占用、频率、型号，内存占用和总容量 |
| GPU 和显存 | GPU 占用、显存占用和总容量，由 GPUtil 读取 |
| Wi-Fi | Wi-Fi 名称和信号强度 |
| 蓝牙 | 已配对且向 Windows 报告电量的设备 |

源码将系统统计、Wi-Fi 和蓝牙数据分开采集；蓝牙查询走 Windows PowerShell。查看[采集代码](https://github.com/Kannmu/OpenMonitor/blob/main/Codes/InfoObtain.py)和[输出实现](https://github.com/Kannmu/OpenMonitor/blob/main/Codes/Print.py)。

相关笔记：[Python 脚本与 PyInstaller EXE 性能实测](/zh/2024/08/16/Python-Efficiency/)。
