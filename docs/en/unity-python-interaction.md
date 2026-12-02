---
layout: page
title: Calling Python from Unity C#
description: Start Python from Unity, pass commands over UDP, and read results from the process output.
lang: en
note_summary: true
original_post: /zh/2023/06/10/Unity-Python-Interaction/
date: 2023-06-10
permalink: /en/unity-python-interaction/
ads: false
---

{% include site-content/note-original.md %}

For a voice interaction project, Unity runs the interface and Python handles signal processing. C# launches Python in an Anaconda environment, sends commands over UDP, and reads the process output for results. The original has the C# and Python code, including process startup and shutdown.
