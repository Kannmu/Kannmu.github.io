---
title: "Screen Recorder: Record a demo with narration"
lang: "en"
date: "2026-12-31"
permalink: "/en/screen-recorder/"
translation_key: "screen-recorder"
project_page: "/tools/screen-recorder/"
original_post: "/zh/2026/12/31/screen-recorder/"
---

Here is how to make a screen demo of about 30 seconds with [Screen Recorder](/tools/screen-recorder/). Start with a short take that includes only your narration. If you also need sound from a browser tab, there are two places to turn on audio sharing. You can play the finished video on the page before downloading it.

## Make a short test recording

Open the tool in a desktop browser that supports screen sharing and recording. The page needs to be on HTTPS or localhost. The screenshot shows the Chinese interface before recording: the source and sound controls are on the left, and the video appears on the right after you stop.

![The Screen Recorder setup in Chinese, with recording controls on the left and the video area on the right](/img/articles/screen-recorder/screenshot.webp)

Under **What to record**, leave **Choose in the browser** selected. Turn on **Microphone** and leave **Shared audio** off. Click **Start recording**, then pick a browser tab, an app window, or your entire screen in the browser’s sharing prompt. Allow microphone access if the browser asks. Record a few seconds, say a sentence, and click **Stop**.

When the player appears, watch from the start and check that you can see the action and hear your voice. During recording, **Show live preview** lets you see the shared picture and plays no sound. If the test has no narration, check the microphone permission. If you have more than one microphone, you can also choose another device under **More settings** in **Microphone input** and try again.

While recording the demo, use **Pause** if you need time to switch to the next part or arrange a window, then click **Resume** when you are ready. The clock stops while paused, and that time is left out of the video. When you are done, click **Stop**, check the playback, and click **Download video**.

## Include sound from the tab

If the demo includes something the tab plays, turn on **Shared audio** before starting. After you select the tab, look for the browser’s own **Share audio** checkbox and turn it on if offered. Your browser and operating system decide which sources can provide audio. Some app windows do not share sound, and you may get no audible sound from a muted tab. If the page says it received no shared audio, try a different source or pick the tab again and check the browser’s audio option.

You can choose **Microphone** and **Shared audio** independently. When the browser supplies both, the tool mixes them into one track in the video. The recorder does not send its mix to your speakers while recording. You cannot adjust the two sources separately in the downloaded track. Make a short test with both sources playing, then stop and listen to check whether the background sound is covering your voice.

## Resolution, file format, and download

Under **More settings**, **Resolution limit** and **Frame rate** set the upper limits the tool requests from the browser. If the source is smaller than the preset, the tool leaves it at its original size. The browser may be unable to apply every limit. When the video is ready, check the actual dimensions and frame rate shown below the player. With **File format** set to **Auto**, the recorder tries MP4 first and then tries WebM if MP4 is unavailable. For WebM, it keeps the recorded media chunks as they are. If there is room in the file header, it adds the duration so the player can show it and let you seek through the recording.

The video is held in the open page. No video or audio is uploaded. Download before reloading or leaving. The recorder stops at about 500 MB. If the system ends sharing during a recording, the tool tries to keep what it has captured, though you still need to download it before reloading. The browser can remember general recording settings. The tool does not save device IDs, media, or sharing permissions.

Scripts and agents can use the read-only `plan_screen_recording` tool to estimate recording settings. A person still needs to choose the source, grant permission, start recording, and download the file in the browser.
