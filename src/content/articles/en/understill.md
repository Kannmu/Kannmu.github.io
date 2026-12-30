---
title: "Why a loop in Understill can lead to a different room"
lang: "en"
date: "2026-12-31"
permalink: "/en/understill/"
translation_key: "understill"
project_page: "/games/understill/"
original_post: "/zh/2026/12/31/understill/"
---

Retracing your steps in Understill brings you back to the room you left. Taking four adjoining passages around a square can bring you back to the same place on a flat map but to a different room in the game. The address keeps track of a third number that the flat map leaves out.

## What the passages count

Think of the starting room as having three zeroes in its address. Take the north, east, south and west connections in that order. North and south cancel on one axis, and east and west cancel on the other. But an east or west crossing also adds or subtracts your current north or south coordinate. The third number ends at −1. Reverse the loop and it ends at 1 instead. Go north and straight back south and all three numbers return to zero.

These directions describe the room grid, not the direction your camera faces after a bend. The passages turn on the way through. If you want to check a single crossing, turn around inside the next room and take the passage you just came from.
