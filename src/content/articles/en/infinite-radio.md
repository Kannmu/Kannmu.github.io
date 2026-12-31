---
title: "How to find the same station again in Infinite Radio"
lang: "en"
date: "2026-12-31"
permalink: "/en/infinite-radio/"
translation_key: "infinite-radio"
project_page: "/tools/infinite-radio/"
original_post: "/zh/2026/12/31/infinite-radio/"
---

You hit **Random station** a few times, and one opening sticks with you. How do you get back to it? Not through the browser history, and not through the URL. Infinite Radio has no account and no song library; each performance is computed on the spot. So "hear it again" has to become a different gesture.

## The seed is a key, not a song title

The page hashes the seed text by Unicode code points into numbers and feeds them through `mixUint32` as the decoder's random source. It is not a recording lookup and not a prompt. Same seed, same exported model, same device and browser runtime: you get the same opening back. On another machine, or after a model update, that no longer holds.

So the only way to keep an opening is to save the seed up front. Tap the pencil key, **Enter seed**; the field shows the seed the current station is running on. Copy it. Next time, paste it in and press **Play from the start** in the same setup, and you hear those first seconds again. The page will not keep it for you. It goes into neither the URL nor localStorage, and a reload wipes it. That is a deliberate trade: if it runs locally and never uploads your seed, it should not quietly leave a listening log on your machine either.

One common mix-up: **Pause** then play resumes where you stopped. It does not rewind. To reach the opening you need the seed.

## How a performance gets computed

The model is Continuo: about 25.9 million parameters, eight layers, width 512. One trunk inference does exactly one thing — predict the next note. Out comes an event: seconds since the first note, voice, MIDI pitch, velocity, duration. The seven voices are drums, upright bass, jazz guitar, grand piano, electric piano, cello, alto sax. The seed picks the lineup, key and section shape, which then drift with performance time. No waveform is generated; only play events, and a sample player turns them into sound.

Inference runs in the browser. The model plus its dedicated WebAssembly SIMD kernel are roughly 26 MB. A Worker fetches both in parallel, verifies sizes and hashes, compiles the kernel, and writes the weights into resident WASM memory. Nothing is requested from a remote server mid-performance. That is also why the first station takes a moment: the startup bar counts real bytes read — the model and kernel weigh 80%, the first four seconds of music 15%, and the last 5% covers recordings, images and the audio context.

Sound is a separate problem. 568 MP3 clips are split into 60 slices by voice and root note, around 192 KiB each, fetched only when a voice first needs that pitch range; decoded PCM keeps the latest 48 MiB. The player pulls 12 notes per batch, buffers at least four musical seconds, then preschedules them against the Web Audio clock with independent note-off.

## Two views, one performance

The view key toggles between **Instrument stage** and **Note waterfall**. The stage shows only the voices this stream has used so far and rearranges when the lineup changes. The waterfall draws notes that already have a scheduled time, up to four seconds ahead. It does not perform or pad in fake notes; if the stream is short, cells stay empty.

Switching views does not open a new performance stream or reload the model. It routes the same timestamped events to a different renderer. Tap a track to widen that voice, tap again or press Esc to restore it.

## When it stalls, and what happens

If inference falls behind playback, the tool waits: fills one four-second window, then resumes. No padding, no sneaky reseed. You should not hear a performance patched up to keep going. Station changes are a different path — they reset phase and cache in place and reuse the loaded weights and kernel, which is why clicking through stations is much faster than the first load.

The waterfall helps when you are trying to name an opening: a bar landing is the moment a note sounds, so you can compare the first few seconds against it instead of describing "that chord" from memory.

## Limits

It needs HTTPS or localhost, Web Crypto, module Workers, WASM SIMD and Web Audio; older browsers simply do not open it. The model covers seven instruments, the sax is an approximate fingering, and out-of-range keys fold in the display rather than extending the keyboard. Seed reproduction also only guarantees the same play events for the same export and runtime, not a sample-identical waveform.

If you want to carry an opening away, write the seed line down somewhere. All the tool can give you is the same key for the same door.

![infinite-radio in use](/img/articles/infinite-radio/screenshot.webp)
