---
title: "CAUPA Demo: Move the tweezers focus and read relative pressure"
lang: "en"
date: "2026-12-31"
permalink: "/en/caupa-demo/"
translation_key: "caupa-demo"
project_page: "/tools/caupa-demo/"
original_post: "/zh/2026/12/31/caupa-demo/"
---

CAUPA Demo simulates an ultrasonic array with 84 emitters in the browser. This article uses **Acoustic tweezers** to show how the pressure changes when you move the target from above the centre of the array to one side. The steps use the simulator with no board connected. The field view requires a browser with WebGPU support.

## Move the target 20 mm to one side

Open the page and choose **Acoustic tweezers** from the **Experiment** menu at the top. The initial simulation uses a 40 kHz carrier and one upward-facing board. The target starts at `[0, 0, 45]` mm, or 45 mm above the centre of the transmitting face. Leave the view set to **3D**. The pale yellow region shows the pressure calculated by the model. Drag with the left mouse button to rotate the view, use the wheel to zoom around the cursor, or click the X, Y, or Z axis to look along it. Click the same axis again for the opposite view. Press Home to reset the camera.

Look at the pressure pattern with the target centred, then move it to one side. You can grab the crosshair directly or press G in the viewport to select **Move focus (G)** and drag the X handle. To set the target to `[20, 0, 45]` mm exactly, open **Controls** and enter 20 in `X / mm`, leaving Y at 0 and Z at 45. With the viewport focused, you can also use the arrow keys to move in XY and Page Up and Page Down to change the height. Each keypress moves the target 1 mm, or 0.1 mm with Shift held down. The coordinates in the viewport show where you have set the target.

Keep the view and display settings the same for both positions. First look at the most prominent area of high pressure, called the main lobe. See whether it follows the target and whether it gets wider. Then look for other bright spots beside it and near the edge of the view. These are sidelobes. Waves from the emitters can also add together away from the target. Changing the target can shift the sidelobes or change how strong they are relative to the main lobe.

## Read the colour scale

In **Display**, set **Field** to **Pressure / dB** and check the legend. In a 3D volume or an XY, XZ, or YZ slice selected under **View**, the program sets the highest pressure in that sample to 0 dB. Other points are coloured according to how their pressure compares with that peak. The brightest point can therefore be 0 dB both before and after you move the target. The modelled peak usually falls as the target moves away from the centre toward the edge of the aperture, but the top of the scale still reads 0 dB.

Use the legend within a single volume or slice to compare the main lobe with a sidelobe. Changing the target or switching to a slice also changes the reference for the scale. The XYZ readout gives the target coordinates, and the dB legend gives relative values. Neither shows how much the absolute peak changed between the two views.

## Compare the pressure pattern with the bead position

The crosshair marks the position you ask the model to focus on. At each grid point, the GPU adds the waves from all the emitters using their phases. The model treats each emitter as a point source that sends sound in a particular direction. It models reflections using mirror sources for an ideal rigid plane and subtracts the stored phase trim from the drive phase. The waves reinforce one another in some places and cancel in others. The view shows relative pressure, an estimate of the potential, and how that potential changes across a slice. Calibrated sound pressure levels and actual radiation force require separate measurements.

The bead drawn in the view follows the target using a damped spring model. It helps you see where the target is moving. The animation does not calculate the bead's motion from the potential gradient. The dark pressure core and the minimum of the estimated potential can also be in different places. In the project README's example, the default alternating-vortex model has an on-axis potential minimum about 41.9 mm above the transmitting face, while the target is set to 45 mm. A bright ring around the crosshair helps you locate the area of higher pressure. Its position alone does not show where a bead would come to rest.

## Change the array settings or the path

Use the simulator to compare the shape of the field after changing the aperture, adjusting phases, or masking failed channels. Here the aperture is the area covered by the active emitters. You can also edit a path and click **Preview**, which sends no run command to a board. In experiments that play a sequence stored on the board, some edits to path nodes require **Hot swap** to update the running sequence, or a restart.

To find out whether a real array can hold a 1.5 to 2 mm foam bead steady, check the same settings on a controlled bench. To check a hot swap, watch whether the bead stays in place and whether the board drops any frames. Use the main lobe and sidelobe positions from the simulation to choose which areas to examine on the bench.
