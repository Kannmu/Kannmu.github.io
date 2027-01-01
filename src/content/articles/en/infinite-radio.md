---
title: "Infinite Radio: replaying an opening from its seed"
lang: "en"
date: "2026-12-31"
permalink: "/en/infinite-radio/"
translation_key: "infinite-radio"
project_page: "/tools/infinite-radio/"
original_post: "/zh/2026/12/31/infinite-radio/"
---

Infinite Radio generates notes in your browser and plays them using instrument recordings. **Random station** starts a performance with a new seed. If you want to hear an opening again, save the seed for that performance. The steps below use one station change to show how to get back to the opening. The rest of the article explains how the model, player, and two views work together.

## Save the seed and play from the start

Click **Play** in the center of the start screen, shown in the screenshot at the end of the article. Once the first performance starts, look at the left side of the bottom bar. The circular arrow is **Random station**, and the pencil is **Enter seed**. Click **Enter seed** to see the current seed in the text field. Copy it somewhere you can find it again, then close the dialog. Click **Random station** to hear a new performance. Open **Enter seed** again, replace the text in the field with the seed you saved, and click **Play from the start**. With the same exported model, device, and browser runtime, the opening is generated again from the same note events.

If you only want to stop for a while, click **Pause**. **Play** then carries on from where you stopped. The seed stays out of the URL and `localStorage`, so the page loses it on reload. Infinite Radio has no account or song library to look through, and it never sends the seed to a server. You can still enter the seed on another device or after a model update, though the performance may change.

## How the model picks the next note

A seed is a piece of text that sets the starting state for random choices. The program hashes the text by Unicode code point and uses `mixUint32` to drive the decoder’s random source. The program uses the numbers to generate music without reading the text as a prompt or looking up a recording. The seed shapes the lineup, key, and sections, which change gradually as the performance goes on.

The Continuo model has about 25.9 million parameters, eight layers, and a width of 512. Each run of the main model predicts one note. It produces an event with the time since the first note in seconds, the voice, MIDI pitch, velocity, and duration. The seven voices, in order, are drums, double bass, jazz guitar, grand piano, electric piano, cello, and alto saxophone. The sample player uses those events to play recordings at the specified time and pitch.

## What the player loads before the first note

The model and its dedicated WebAssembly SIMD kernel are about 26.2 MB before transfer compression. A browser Worker fetches both in parallel, and checks the sizes and hashes. If the kernel arrives first, the Worker can compile it while the model is still downloading. It keeps the model weights in WebAssembly memory for later use. The browser can still fetch recordings and artwork as needed during playback. All model inference runs on your device.

On the first play, bytes read from the model and kernel count for 80% of the progress bar. Generating the first four seconds of music counts for 15%. Getting the recordings, artwork, and audio context ready accounts for the last 5%. The sound bank contains 568 MP3 clips packed into 60 parts by instrument voice and root note. Clips for the same root note stay together, and each part contains one instrument voice. Once a part reaches 192 KiB, packing starts a new part at the next root note. When a voice first needs a pitch range, the browser fetches that part and keeps up to 48 MiB of recently used decoded audio (PCM).

The player pulls 12 notes per batch, collects at least four seconds of music, and uses the Web Audio clock to schedule notes ahead of time. Each note can release independently. If the model falls behind, the player waits until it has another four seconds buffered, then resumes with the same seed and leaves the music unchanged. The ring around the play button shows progress during buffering or a station change. Changing station resets the generator’s phase and performance cache while reusing the downloaded weights and kernel, so it takes less time than the first load.

## Compare the opening in Note waterfall

Before entering the saved seed again, click **Note waterfall** to the right of the play button. Then use **Play from the start** and watch which bars land together in the first few seconds. The waterfall shows up to four seconds ahead and draws only notes that already have a playback time. If the next notes have yet to be scheduled, that space stays empty. A bar turns orange as it reaches the keys or drum pads and the note sounds. Click a lane to widen it, then click it again or press `Esc` to restore its width.

Click **Instrument stage**, the cube icon, to go back to the band. The stage shows the instruments needed for this performance and rearranges them as new parts are ready. Both views use the same events and playback times, so switching leaves the station and model running.

Open the page over HTTPS or on localhost in a browser with Web Crypto, module Workers, WebAssembly SIMD, and Web Audio. If playback fails to start, check your connection and audio permissions, then click **Play** to try again. The model covers the seven voices listed above. The saxophone fingering on the stage is approximate. Pitches outside a miniature keyboard’s range fold by octaves on screen and keep their original pitch in the audio. The seed reproduces the performance events with the same model export and runtime. It does not guarantee identical audio samples.

![The Infinite Radio start screen in Chinese, with a central Play button and the initial download size below it](/img/articles/infinite-radio/screenshot.webp)
