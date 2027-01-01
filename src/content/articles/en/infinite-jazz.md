---
title: "Infinite Jazz: reading the piano part in Note waterfall"
lang: "en"
date: "2026-12-31"
permalink: "/en/infinite-jazz/"
translation_key: "infinite-jazz"
project_page: "/tools/infinite-jazz/"
original_post: "/zh/2026/12/31/infinite-jazz/"
---

Infinite Jazz generates jazz in your browser. **Note waterfall** puts the instrument parts side by side and draws falling bars that show when each note starts and how long it lasts. The grand piano is the example here. You can follow one lane to see how individual notes and chords line up with what you hear.

![The Infinite Jazz start screen in Chinese, with the Play button in the center and the download size below it](/img/articles/infinite-jazz/screenshot.webp)

## Open the waterfall and widen the piano lane

The screenshot shows the page before playback. Click **Play** in the center and wait for the model and the first few seconds of music to be ready. The model and its computing kernel are about 11.1 MB on first load. Infinite Jazz shares the stage, player, and instrument index with Infinite Radio. Artwork and recordings load as needed. The browser selects the jazz model, and there is nothing to install or download by hand.

Once the music starts, **Instrument stage** adds instruments as their parts are prepared, so it may start with one or two. Click **Note waterfall**, the piano roll icon to the right of **Pause**, to see the lanes side by side. The waterfall has six lanes from the start. Some stay empty until their instruments play. Find the lane marked with a grand piano at the bottom and click anywhere on it to widen it. Watch the lane as bars appear. If the piano lane stays empty, you can click **Random station** to try another performance. While the piano lane is wider, the other lanes keep scrolling and their instruments keep playing. Click the same lane again or press `Esc` to restore its width.

## Read bar length, shade, and position

Pick a long bar in the piano lane and compare it with the shorter bars around it. The longer the bar, the longer the note lasts. Before a bar reaches the keys, it is less transparent at higher velocity. Velocity measures how hard the note was played. When the note starts, the bar and its key turn orange.

The position across the lane lines up with a key on the small keyboard below. Notes outside that keyboard’s range are folded into it by octaves. If bars at different keys reach the bottom together, you can see which notes start together in the chord. If one bar ends before the next reaches the bottom, the space between them shows the break between the two notes. Looking at where the piano drops in chords and where it plays a string of melody notes can help you tell accompaniment from a solo.

## Upcoming notes and empty lanes

The waterfall shows up to four seconds of notes that already have a playback time. That is how far ahead you can see. Each note sounds when its bar reaches the keyboard. If the next batch of notes is still being prepared, the space stays empty.

The model keeps seven voice numbers and skips the cello when it generates notes. The interface skips that lane too, so there are six lanes, with alto saxophone on the far right. When you are done watching the piano, click **Instrument stage**, the cube icon, to return to the band. The performance keeps going as you switch views.
