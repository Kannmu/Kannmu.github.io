---
title: "How to find the same station again in Infinite Radio"
lang: "en"
date: "2026-12-31"
permalink: "/en/infinite-radio/"
translation_key: "infinite-radio"
project_page: "/tools/infinite-radio/"
original_post: "/zh/2026/12/31/infinite-radio/"
---

The station you just found has an opening you want to hear again. Open **Enter seed** and copy the text somewhere. Confirm **Play from the start** with that same seed. Compare the opening on the same browser and model, rather than the middle of the performance where you left off.

## What the seed sets

The browser turns the text into a number that initializes the model’s random choices. It does not look up a recording by that name. The model generates events with a time, instrument, pitch, velocity and duration, and the player gives them sound with instrument samples. The address does not contain the seed, and the page does not save it across reloads.

You can switch to **Note waterfall** during the replay. It shows up to four seconds of scheduled notes and does not ask the model to start a new performance.
