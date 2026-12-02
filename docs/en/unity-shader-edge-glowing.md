---
layout: page
title: Add a glow to 2D UI edges in Unity
description: A Unity shader finds the edge of a transparent sprite and layers a glow around it.
lang: en
note_summary: true
original_post: /zh/2023/06/05/UnityShader-Edge-Glowing/
date: 2023-06-05
permalink: /en/unity-shader-edge-glowing/
ads: false
---

{% include site-content/note-original.md %}

To make a 2D UI element glow, the shader looks at the transparency of nearby pixels. That reveals the edge, where it blends in a glow color. The original shows how to prepare the textures, tune the effect, animate it, and use the complete shader.
