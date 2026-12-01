---
layout: page
title: Recognizing spoken keywords offline
description: Compare traditional audio features with mel spectrograms and ResNet-18 for custom voice keywords.
lang: en
note_summary: true
original_post: /zh/2023/08/27/VoiceRecognition/
date: 2023-08-27
permalink: /en/voice-keyword-recognition/
ads: false
---

{% include site-content/note-original.md %}

The project needs to recognize uncommon spoken keywords without an internet connection. It first tries a support-vector machine using [PyAudioAnalysis](https://github.com/tyiannak/pyAudioAnalysis).

The second approach turns short recordings into mel spectrograms: pictures of how the sound’s frequencies change over time. The post shows how those images become inputs to a ResNet-18 classifier.
