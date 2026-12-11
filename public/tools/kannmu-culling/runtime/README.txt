Kannmu Culling inference runtime
================================

ONNX Runtime Web 1.31.1 (Microsoft; MIT). The CPU-only files in ort/
are unmodified from package/dist/ in the official npm distribution:

  https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.31.1.tgz
  npm integrity: sha512-5GeH+bWQ+HxM10z7erGlsWqryrwMbSvm/1tkIsKTT48g0fI19VXVVC435t4t7VsPdSQeS7NmuZPXrQ73k82URw==
  upstream release: https://github.com/microsoft/onnxruntime/releases/tag/v1.31.1

SHA-256 (hex, original distribution bytes):

  c21d9c326d453a4a61398270c804d5979e118540597cb0c07f7b3d64e6098234  ort.wasm.min.mjs
  30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3  ort-wasm-simd-threaded.mjs
  4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d  ort-wasm-simd-threaded.wasm

The matching LICENSE.txt (upstream LICENSE) and ThirdPartyNotices.txt are from the upstream v1.31.1
source release (mirrored at https://cdn.jsdelivr.net/gh/microsoft/onnxruntime@v1.31.1/).
They cover the runtime, not the independently released photo-scoring model.

No CDN or npm install is used by the page. Only the WASM execution provider
is packaged; no GPU provider is loaded. Despite the upstream filename, the
site sets numThreads to 1 and disables ORT's proxy worker. It needs a secure
context and browser WASM SIMD, but no cross-origin isolation. Runtime assets
are lazy: previews/thumbs do not load them. The 14,848,852-byte WASM download
is bounded and SHA-256 verified before handing its bytes to ORT; this trades
off streaming compilation for same-origin-only fetching and safe retry
before runtime initialization. Failed downloads clear the in-memory load
promise. The normal worker is recreated for another ranking attempt.

Model manifest (model.json beside model.mjs, separate from this runtime):

  schema: 2
  format: kannmu-culling-pixel-v1
  arch: mobile
  version: release ID, 1–64 ASCII letters/digits/dot/underscore/hyphen,
           starting with a letter or digit
  viewSide: integer model input side, 32–512; mobile's exported default is 224
  bytes: exact ONNX artifact length (1–16,777,216 bytes)
  sha256: lowercase 64-digit hex digest of the ONNX artifact
  artifact: culling-<first 12 hex digits of sha256>.onnx
  calibration: { slope: finite number > 0, intercept: finite number }

Additional publisher metadata is allowed. The artifact is one self-contained
opset-17 ONNX file, with one input rgb_u8_nhwc of shape [1,viewSide,viewSide,3]
(uint8) and one output logit of shape [1] (float32). The model graph owns RGB
normalization. In the browser, the oriented sRGB whole frame is downscaled
without cropping or enlarging, alpha is composited on white, and the frame is
floor-centred in padding [124,116,104]. Browser decoding and resampling use
Canvas and are not byte-exact with Pillow; numerical scorer parity should
compare identical prepared tensors. Scores use 100*sigmoid(slope*logit +
intercept); ordering uses the raw logit.

For training-export parity, set CULLING_PARITY to a JSON file of Python reference
outputs: {modelSha256, fixtures:[{id,rgbBase64,rgbSha256,logit,score},...]}.
The scorer tests read the current site manifest and its one named artifact.
The buffer in rgbBase64 is the already letterboxed uint8 NHWC input, with
no image headers. Reference tensors and training checkpoints do not belong
in this directory or in Git.
