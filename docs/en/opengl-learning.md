---
layout: page
title: My first OpenGL scene
description: Build a small 3D rocket scene with OpenGL, Assimp, camera controls, and Blinn–Phong lighting.
lang: en
note_summary: true
original_post: /zh/2023/12/15/OpenGL-Learning/
date: 2023-12-15
permalink: /en/opengl-learning/
ads: false
---

{% include site-content/note-original.md %}

A Blender rocket is the starting point for this OpenGL exercise. Assimp imports the model; shaders transform and light the geometry. The project adds keyboard and mouse camera controls, textures, and Blinn–Phong lighting.

The original explains what the model, view, and projection matrices each do and includes the C++ and shader code. [LearnOpenGL’s code](https://github.com/JoeyDeVries/LearnOpenGL) is among the references.
