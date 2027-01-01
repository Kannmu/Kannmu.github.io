# What this is made of

Pocket Avatar stands on the work of others. All of it may be used commercially (for the optional brain and the voices in other languages see the notes under the table).

| Part | From | Licence | Changed? |
|---|---|---|---|
| Face model for new photos (`photo/m/look*`, `act*`, `face*`, `soft*`, `hear*`, `motion*`; `photo/py`) | [ampixa-talkinghead](https://huggingface.co/suryatmodulus/talkinghead), derived from [Ditto](https://huggingface.co/digital-avatar/ditto-talkinghead), [LivePortrait](https://github.com/KwaiVGI/LivePortrait) and S2G-MDDiffusion | Apache 2.0, MIT | stored in a form all browsers run, partly with 8 bit weights; the drawing is calculated by our own WebGPU program; the Python is adapted |
| Lip closing (`photo/m/mouth*`) | [callable-lipsync](https://www.npmjs.com/package/callable-lipsync) by Callable | Apache 2.0 | repacked |
| Enlarging (`photo/m/crisp*`) | [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN), realesr-general-x4v3 | BSD 3-Clause | repacked |
| Person outline (`photo/m/cut.tflite`), face finder | [MediaPipe](https://github.com/google-ai-edge/mediapipe) by Google | Apache 2.0 | no; the usage report to Google is taken out when this project is built |
| Cutting somebody out (`photo/m/outline-*.onnx`) | [Longpipe](https://huggingface.co/Longpipe/longpipe) by Sam Bhattacharyya, XL portrait | MIT, code and weights | repacked |
| Where the joints are (`photo/m/bones.task`) | [MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) by Google | Apache 2.0 | no |
| Ready voices (`speech/`) | [nano-edge-tts](https://huggingface.co/drmhse/nano-edge-tts-standalone) by drmhse with the voices of [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) by hexgrad | Apache 2.0 | stored in half precision; some voices have other names |
| Voices in 30 more languages (`speech/world/`) | [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) by Supertone Inc. | OpenRAIL-M: commercial use allowed, with use restrictions, see below | stored as 8 bit numbers, the voices and the table of signs packed |
| Reading rules, word lists | [misaki](https://github.com/hexgrad/misaki) by hexgrad, [g2p_en](https://github.com/Kyubyong/g2p) by Kyubyong Park | Apache 2.0 | rules written anew in JavaScript |
| Tokenizer, tagger | spaCy en_core_web_sm, Explosion AI | MIT | converted |
| Copy of your own voice | [Pocket TTS](https://github.com/kyutai-labs/pocket-tts) by Kyutai, as [ONNX by vidalmaxime](https://huggingface.co/maxime/pocket-tts-18m-onnx), loaded from there | CC BY 4.0 | one file packed again so that the copy sounds closer (`speech/speak-*.onnx`) |
| Brain for the device, only if the visitor downloads it | [LFM2.5-VL-450M](https://huggingface.co/onnx-community/LFM2.5-VL-450M-ONNX) and [LFM3-VL-2B](https://huggingface.co/onnx-community/LFM3-VL-2B-ONNX) by Liquid AI, as ONNX by onnx-community, loaded from there | LFM Open License v1.0, see below | no |
| Runs that brain | [transformers.js](https://github.com/huggingface/transformers.js) by Hugging Face | Apache 2.0 | no |
| Listening | [TinyASR](https://huggingface.co/TelegramMessenger/TinyASR) by Telegram, trained on YODAS v3 (CC BY 3.0), and [Silero VAD](https://github.com/snakers4/silero-vad), loaded from there | Apache 2.0, MIT | no |
| Base of the example app | [gnm-live-face](https://github.com/chengboonrong/gnm-live-face) by Chris Cheng | MIT | changed |
| Sounds to lips for the simple mouth | [HeadAudio, TalkingHead](https://github.com/met4citizen/TalkingHead) by Mika Suominen | MIT | no |
| Runs the networks | [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) by Microsoft | MIT | its memory limit can be set (`scripts/ort.mjs`) |
| Python in the browser | [Pyodide](https://github.com/pyodide/pyodide) 0.29.0, NumPy, OpenCV | MPL 2.0, BSD 3-Clause, Apache 2.0 | no |
| MP4 files | [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) by Vanilagy | MIT | no |
| Pronunciations (`words.txt`) | CMU Pronouncing Dictionary, Carnegie Mellon University | BSD 2-Clause | changed |

**The brain for the device is optional and has its own terms.** The LFM Open License v1.0 is free, also for business, for everybody whose yearly revenue is under 10 million US dollars; above that ask Liquid AI, or connect another language model (`openAI`, `server`, or your own function). Nothing of it is in this repository.

**Voices in other languages.** Supertonic 3 is under the OpenRAIL-M licence, copied in [`speech/world/LICENSE`](https://huggingface.co/darlow/pocket-avatar/blob/main/speech/world/LICENSE). If you use these voices or pass them on, the use restrictions in its Attachment A apply to you and to those you pass them on to. Among other things: nothing unlawful, no imitating people without their consent, no deception, no harming or harassing of others. The English voices are not affected.

**Voices.** The use of Pocket TTS must be lawful. Not allowed, among other things: copying a voice without the clear and lawful consent of its owner, and deception, such as passing off made speech as a real recording.

**Faces.** The makers of the face model ask you not to use it to impersonate real people or to make anyone appear to say things they did not say.

**What our own networks learnt from.** Pictures of invented people and characters: [SFHQ-T2I](https://github.com/SelfishGene/SFHQ-T2I-dataset) (MIT; only those made with FLUX.1 schnell and SDXL) and an AI image generator, moved by ampixa-talkinghead. None of these pictures are included.

# Licence texts

The Apache License 2.0 is in [LICENSE](LICENSE). The MPL 2.0 is at https://mozilla.org/MPL/2.0/ and CC BY 4.0 at https://creativecommons.org/licenses/by/4.0/legalcode.

```text
----- MIT License -----
gnm-live-face: Copyright (c) 2026 Chris Cheng
HeadAudio, TalkingHead: Copyright (c) 2023-2025 Mika Suominen
ONNX Runtime: Copyright (c) Microsoft Corporation
Longpipe, code and model weights: Copyright (c) 2026 Sam Bhattacharyya

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

----- BSD 3-Clause License (Real-ESRGAN) -----
BSD 3-Clause License

Copyright (c) 2021, Xintao Wang
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

----- MediaPipe Selfie Segmenter by Google, photo/m/cut.tflite, unchanged (Apache License 2.0, text in photo/LICENSE.txt) -----
```
