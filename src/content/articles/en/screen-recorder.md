---
title: "Record a screen demo without losing the sound"
lang: "en"
date: "2026-12-31"
permalink: "/en/screen-recorder/"
translation_key: "screen-recorder"
project_page: "/tools/screen-recorder/"
original_post: "/zh/2026/12/31/screen-recorder/"
---

The failure usually shows up after the recording ends: you open the file, the screen moves, and the narration is gone. Or the reverse — the tab's background audio got captured and buried your voice. This screen recorder exists for that class of mistake. Instead of one big "record everything" button, it keeps the picture source and each audio source separate so you can check them one at a time.

## A walkthrough in real time

Open the page and decide which sounds this demo actually needs. Narration only? Turn on **Microphone**, leave **Shared audio** off, and start. The browser opens its picker; choose a tab, an app window, or the whole display.

Record a few seconds and talk. When it's time to move to the next example, hit pause, rearrange the window, then resume. Paused time doesn't tick the timer, so the result is a set of clean segments rather than one long file with dead air you have to cut later.

Play back a sentence before you stop. If the voice didn't land, re-recording now costs far less than discovering it after download. Once it sounds right, download.

![screen-recorder running](/img/articles/screen-recorder/screenshot.webp)

## Silent output, and where it leaked

**Shared audio** only asks the browser for sound from whatever source you picked. It isn't a master switch. For a tab with audio, the browser's picker often carries its own separate "share audio" checkbox — that has to be ticked there too. Some sources simply have no audio track, like certain system windows or muted tabs, and the recorder cannot synthesize a track the browser never shared.

Microphone and shared audio are two independent inputs. When both arrive, the tool mixes them into a single recorded stream, so the file has one coherent soundtrack. The mix is written only to the recording and never played back through your speakers, so there's no feedback loop. Since the two are merged irreversibly, those few test seconds are the moment to check the balance and make sure background sound doesn't sit on top of your voice.

## Ceilings and where the file lives

The resolution and frame rate fields are upper bounds. A small source is not stretched up to match a preset; better a small sharp picture than a big blurry one.

MP4 is preferred, with automatic fallback to WebM when the browser doesn't offer it. WebM chunks are kept as recorded, never re-encoded. Duration metadata is written only when the existing header has room, so the seek bar behaves without anyone touching the media data.

Recordings stay in the open page. Nothing is uploaded to an account, so download before you reload; a refresh loses the file. Collections wrap up at roughly 500 MB to keep the tab from choking. General settings may be remembered locally, but device IDs, media, and screen permissions are not stored.

## Where it stops

It depends on browser screen capture, so it needs a desktop browser on HTTPS or localhost. What can be shared — picture and audio alike — is the browser's call; the controls are preferences. If the system revokes the share mid-recording, the page tries to save what it has, but that isn't a guarantee across refreshes.

There's also a read-only planning interface for scripts and agents to compute settings. Starting a capture, granting permission, and downloading still require a person, and that boundary is deliberate.
