---
title: "Read the note waterfall in Infinite Jazz"
lang: "en"
date: "2026-12-31"
permalink: "/en/infinite-jazz/"
translation_key: "infinite-jazz"
project_page: "/tools/infinite-jazz/"
original_post: "/zh/2026/12/31/infinite-jazz/"
---

The piano enters after a few seconds, and the first question is what it actually played. By ear, it's hard to tell which note in the chord landed first or which one is still being held. The **Note waterfall** in Infinite Jazz is built for exactly that: it lays the music out flat into horizontal lanes, one instrument per row, with notes as bars falling down onto the keys.

![infinite-jazz running view](/img/articles/infinite-jazz/screenshot.webp)

## Find the piano lane first

Open the tool and switch to **Note waterfall**. At the start you may only see one or two lanes. That's normal — a lane exists only for an instrument that has already played in this session. Don't judge the lineup yet; listen a little longer and piano, bass, and drums will show up one by one.

Once the piano is there, click its lane header to widen it. The bars get easier to read. Widening only changes the view, not the audio: every other lane keeps scrolling and the mix is unchanged. Click again to narrow it back when you want the whole picture.

## Reading a single bar

Within one lane, pick a noticeably long bar first, then look at the shorter ones around it.

Bar length is duration: long bars are notes that are held, short bars taper off quickly. Shade tracks velocity, so harder hits look darker. Horizontal position is pitch and lines up with the keys below, so you can read a cluster of bars at the same instant and see whether it's a single note or a chord — those bars hit the keyboard together.

Two bars can also drop one after the other with a small gap between them. That gap is a short note, not a sustained one. Such phrasing is far more visible in the waterfall than it is in the mix, which is the main reason I use it as a practice aid.

## Only scheduled notes show up

The waterfall looks at most four seconds ahead into the scheduled music. Four seconds isn't a delay: it's how much future is known right now. Notes further out haven't been decided yet.

If playback is waiting for the next batch of notes, the lane shows empty space. It doesn't fill the gap with fake bars. I'd rather see a blank moment than an invented note that quietly rewrites what I remember hearing — when a passage gets dense, it matters that every bar on screen is something the model really scheduled.

## Some lanes never arrive

Besides the slow start, there's a second reason a lane stays missing: an instrument that never appears at all. This jazz model has seven voice slots, but cello is masked out before sampling and the interface skips the same slot, so it never shows an empty lane that could never fill. A missing cello is by design, not a loading failure. Saxophone is still the last lane.

The rest of the tool reuses Infinite Radio's stage and playback setup, pulling the model, recordings, and instrument index from there on demand. There's nothing extra to download — open the page and listen.

## What I use it for

Two things, mostly. One is watching the piano lane and breaking a phrase I like into three layers: duration, velocity, and pitch. The other is reading the screen as a rough score, to tell whether the piano is comping or soloing. Four seconds isn't a long window, but it's enough to see how a motif lands. If you'd rather just listen, close the waterfall and leave the music running.
