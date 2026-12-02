---
layout: page
title: Does a PyInstaller EXE run faster?
description: A ThinkPad benchmark compares an empty loop and NumPy matrix operations in Python 3.11 and a packaged EXE.
lang: en
note_summary: true
original_post: /zh/2024/08/16/Python-Efficiency/
date: 2024-08-16
permalink: /en/python-efficiency/
ads: false
---

{% include site-content/note-original.md %}

On a ThinkPad T495 with a Ryzen 5 PRO 3500U, the PyInstaller EXE averaged **3.58% less time** for a million empty loop iterations and **4.14% less time** for the NumPy test. Each result averages five runs of the same Python 3.11 code.

The NumPy test times the creation of two 1,000 × 1,000 random matrices, their multiplication, the inverse, and a sum. Both timers start inside the test functions, so the results compare the work after startup, not the time from launching the program to its first output.

[See the test code and output]({{ '/zh/2024/08/16/Python-Efficiency/#测试代码' | relative_url }}){: hreflang="zh-CN"}
