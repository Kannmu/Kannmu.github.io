---
layout: page
title: 'OpenMonitor: Windows CPU, GPU, and memory in your terminal'
description: Monitor CPU, GPU, video memory, RAM, Wi-Fi, and supported Bluetooth battery levels from a Windows terminal.
lang: en
translation_key: openmonitor
original_post: /zh/2024/03/01/OpenMonitor/
date: 2024-03-01
permalink: /en/openmonitor/
ads: false
---

{% include site-content/note-original.md %}

I wrote OpenMonitor in Python so I could watch my CPU, memory, and GPU on a second screen without opening a window for each one. It can also show Wi-Fi signal strength and battery levels for supported Bluetooth devices.

[Download for Windows](https://github.com/Kannmu/OpenMonitor/releases) · [View the source](https://github.com/Kannmu/OpenMonitor/)

## Run on Windows

Download `OpenMonitor.exe` from GitHub Releases and open it in a terminal. The default view fits on one line; add `-t` for a table. Press `Ctrl+C` to stop.

```powershell
.\OpenMonitor.exe
.\OpenMonitor.exe -t
```

## Run from Python source

Open PowerShell in the [repository](https://github.com/Kannmu/OpenMonitor/) folder:

```powershell
python -m pip install psutil py-cpuinfo GPUtil pywifi prettytable colorama
python Codes/OpenMonitor.py -t
```

## What it shows

| Metric | Readout |
| --- | --- |
| CPU and memory | CPU usage, speed, and model; used and total RAM |
| GPU and video memory | GPU usage and used and total VRAM, via GPUtil |
| Wi-Fi | Network name and signal strength |
| Bluetooth | Paired devices that report their battery level to Windows |

The program collects system, Wi-Fi, and Bluetooth data separately. Bluetooth readings use Windows PowerShell. See the [collection code](https://github.com/Kannmu/OpenMonitor/blob/main/Codes/InfoObtain.py) and [display code](https://github.com/Kannmu/OpenMonitor/blob/main/Codes/Print.py).

Related: [Does a PyInstaller EXE run faster?]({{ '/en/python-efficiency/' | relative_url }})
