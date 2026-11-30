# LiveCrop quad warper

## Interface

- [Geometry](../../../docs/tools/livecrop/quad.mjs): `FULL_QUAD`, `validQuad(quad)`, `quadHomography(quad)`, `outputSize(quad, sourceWidth, sourceHeight, ratio = 0)`. A quad has eight numbers for output TL, TR, BR and BL, in clockwise order in the decoded source. Coordinates are normalized **image edges**, not pixel centers. Cyclic shifts rotate the result; for 90 degrees clockwise, start at the old BL. The homography is a row-major 3x3 matrix mapping a destination `[u, v, 1]` column vector to source coordinates after dividing by the third component. A positive aspect ratio is output width divided by height; zero uses the longer opposed source edges. The result fits the natural dimensions, to integer-pixel precision, with a desktop maximum of 16,384 pixels per side and 50 MP, or 4,096 pixels per side on iOS/iPadOS.
- [Warper](../../../docs/tools/livecrop/quad-warp.mjs): `await warpQuad(source, quad, width, height, {preferGPU: true})` returns an independent `{canvas, backend}`. `canvas` is an `HTMLCanvasElement` on the page or `OffscreenCanvas` in a worker; `backend` is `webgpu` or `cpu` (no WebGL2 tier). Keep the oriented, decoded source alive until the promise resolves. [The existing photo loader](../../../docs/tools/shared/local-photo.mjs) remains responsible for EXIF orientation; `warpQuad` preserves transparency.

## Runtime

WebGPU requires a secure origin (HTTPS or loopback), a compatible adapter/device and canvas context. The renderer checks source and target dimensions against the actual device limit, limits the source-plus-target pixel budget, and falls back on device loss or GPU errors. The smaller preview targets can reuse the device, shader, sampler, scratch canvas, and an immutable `ImageBitmap` texture where possible. Large or forced-CPU integer crops and quarter-turns use native Canvas 2D copies; CPU perspective uses tiled inverse projection with bilinear sampling. Both perspective backends use pixel centers, the same crop/downsample plan, edge clamping and premultiplied alpha. No output pixels are explicitly read back by the WebGPU path; the renderer copies to a normal 2D canvas for caller ownership and export.

Use the oriented, low-resolution thumbnail and small target dimensions for interactive preview. Coalesce fast pointer moves, retain at most one in-flight preview per caller and discard stale results. Export should pass the decoded original and `outputSize` dimensions. Jobs are serialized in a single realm to bound peak memory. The CPU fallback yields between output tiles during longer renders.

## Verification

Hardware QA: Windows, Chrome 158.0.8127.38 headless on an HTTP loopback origin, i5-13600K and NVIDIA RTX 3050 Ti Laptop GPU. The requested WebGPU device reported non-fallback NVIDIA Ampere and `maxTextureDimension2D = 16384`. Full-frame and quarter-turn samples matched exactly, and the other fixtures differed by at most 2/255 in premultiplied RGB and 1/255 in alpha. Fixtures covered a fractional quad, PNG transparency and re-encoding, source downsampling, cropped texture uploads, EXIF orientation and concurrent CPU/GPU calls. The forced-CPU 4,100 x 1,070 tiled transform matched the analytic horizontal gradient to within one 8-bit level across sampled tile boundaries. An artificially low device dimension caused CPU fallback; destroying that device triggered a CPU call during cooldown and WebGPU recovered with the next device. A second run with `--disable-gpu --disable-software-rasterizer` had no adapter and passed on CPU only.

| Warm API latency | Samples per backend | WebGPU p50 / p95 | CPU p50 / p95 |
| --- | ---: | ---: | ---: |
| 640 x 420 | 16 | 1.9 / 4.8 ms | 11.3 / 11.9 ms |
| 1,920 x 1,320 | 8 | 6.5 / 10.0 ms | 96.6 / 98.2 ms |

Measurements alternate CPU and WebGPU after three warmups per backend, using an already available canvas source and the same projective geometry. GPU times include input upload, draw, the copy to the returned 2D canvas and submission wait; CPU times include source pixel read and output writes. Neither measures photo decoding, output readback/encoding, the UI, or inference.

```powershell
node --test scripts/tools/livecrop/quad-warp.test.mjs
# Install or point NODE_PATH to a local playwright-core installation first.
$env:NODE_PATH = (Resolve-Path '.tooling/node_modules').Path
$env:REQUIRE_GPU = '1'
node scripts/tools/livecrop/quad-warp.browser.cjs
```

`CHROME_PATH` can select a different Chrome installation. Omit `REQUIRE_GPU` to run the browser checks on a CPU-only system.
