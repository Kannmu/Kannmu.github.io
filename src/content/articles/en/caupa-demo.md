---
title: "Why two CAUPA pressure views can look equally bright"
lang: "en"
date: "2026-12-31"
permalink: "/en/caupa-demo/"
translation_key: "caupa-demo"
project_page: "/tools/caupa-demo/"
original_post: "/zh/2026/12/31/caupa-demo/"
---

Leave the array unconnected. In the simulation, drag the crosshair to one side and compare the pressure pattern with the one at the center. Look for where the bright patch moves and whether other patches appear. The brightest color in each view is tied to that view’s peak, not to a fixed sound pressure level.

## The crosshair and the field are different things

The crosshair marks the requested focus. The field calculation adds contributions from the emitters with their phases, so waves can reinforce in one place and cancel in another. The shader samples this result on a grid. A bright patch shows pressure magnitude in the model. It cannot tell you whether a bead would stay there, and the bead animation is not a measurement of motion.
