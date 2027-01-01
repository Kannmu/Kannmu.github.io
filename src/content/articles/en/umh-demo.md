---
title: "UMH Demo: Set the focus position in simulation"
lang: "en"
date: "2026-12-31"
permalink: "/en/umh-demo/"
translation_key: "umh-demo"
project_page: "/tools/umh-demo/"
original_post: "/zh/2026/12/31/umh-demo/"
---

UMH Demo lets you set the focus of an ultrasound array in the browser. The focus is the point where you want the ultrasound to concentrate. This example uses **单点定位** (Single point focus) to show which control sets X, Y, and Z. You can follow the steps in simulation without attaching a controller. The app shows Chinese control labels, so the steps give those labels alongside their English meanings.

## Open Single point focus

On the home screen, click **进入演示模式** (enter simulator mode). Under **超声触觉** (Ultrasonic haptics), open **单点定位** (Single point focus). The page shows a dot on the **触觉板** (touchpad) and controls for **X**, **Y**, and **Z 高度** (Z height). In simulator mode the browser simulates a controller, so you can see the coordinates and simulated readings without any hardware. For these steps you only need to change the position settings. Leave **开始输出** (start output) untouched.

## Set the position on the pad and change the height separately

The touchpad shows a view from directly above. X runs across the pad and Y runs up and down it. The dot shows the position you have set on that plane. Set X and Y to 0, then drag from the centre of the pad towards the right along the horizontal line. The two numbers below the pad show X and Y in that order, in millimetres. If you stay on the centre line, X increases while Y stays near zero. **Z 高度** keeps its current value. If you want to move only X and keep Y fixed, use the **X** slider.

Now move just the **Z 高度** slider. The height reading changes, but the dot and the X and Y readings stay where they were. The view from above shows the position on the plane, and the slider sets the height separately. To check a three-dimensional position, find X and Y on the pad and then read the height.

## Check the coordinates before using the hardware

The dot marks the position you are asking the controller to use. You can read it to check the coordinates you have entered. To find out whether the array forms a focus there, or how large an area around that point you can feel, you need to measure it with the real hardware in the medium you are working in. In simulation, the browser shows the coordinates you set and generates the device status and telemetry locally. The screen does not show the actual area affected.

To send the same position to a real array, open the page over HTTPS or from localhost in a desktop browser that supports Web Serial, such as Chrome or Edge. Attach the controller, click **连接 UMH 控制器** (connect UMH controller) on the home screen, and choose its serial port in the browser prompt. Return to **单点定位**, set X, Y, and **Z 高度** to the values you want to check, then click **开始输出** (start output). Click **停止** (stop) when finished. If the connection fails, check the USB cable and whether the ST-Link debugger is using the serial port. You can return to simulator mode if you just want to check the controls.
