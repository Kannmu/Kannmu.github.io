// Local-only, full-frame JPEG scoring inputs. Kept separate from original-size previews.
export const DEFAULT_SIDE = 192;
export const DEFAULT_PADDING = Object.freeze([124, 116, 104]);
const MAX_EDGE = 16_384, MAX_PIXELS = 160_000_000, MAX_BYTES = 128 * 1024 * 1024;
const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

export function fitGeometry(width, height, side = DEFAULT_SIDE) {
  const longest = Math.max(width, height);
  if (!Number.isSafeInteger(side) || side < 1 || side > 1024 || !Number.isSafeInteger(width) || !Number.isSafeInteger(height)
      || Math.min(width, height) < 1 || longest > Math.floor(Number.MAX_SAFE_INTEGER / (side + 1))) throw new RangeError('Invalid photo geometry');
  const fit = dim => Math.max(1, Math.floor((dim * side + Math.floor(longest / 2)) / longest));
  const w = fit(width), h = fit(height);
  return { x: Math.floor((side-w)/2), y: Math.floor((side-h)/2), w, h };
}

function checkSize(w, h) {
  if (!(w >= 1 && h >= 1 && Math.max(w, h) <= MAX_EDGE && w * h <= MAX_PIXELS)) throw new Error('size');
}

function exifOrientation(bytes) {
  if (bytes.length < 6 || new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0) !== 0x45786966 || bytes[4] || bytes[5]) return undefined;
  if (bytes.length < 14) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset + 6, bytes.byteLength - 6);
  const order = view.getUint16(0);
  if (order !== 0x4949 && order !== 0x4d4d) return null;
  const le = order === 0x4949;
  if (view.getUint16(2, le) !== 42) return null;
  const dir = view.getUint32(4, le);
  if (dir < 8 || dir + 2 > view.byteLength) return null;
  const n = view.getUint16(dir, le);
  if (dir + 2 + n * 12 > view.byteLength) return null;
  let orientation;
  for (let i=0, p=dir+2; i<n; i++, p+=12) {
    if (view.getUint16(p, le) !== 274) continue;
    if (view.getUint16(p + 2, le) !== 3 || view.getUint32(p + 4, le) !== 1) return null;
    const o = view.getUint16(p + 8, le);
    if (o < 1 || o > 8 || (orientation !== undefined && orientation !== o)) return null;
    orientation = o;
  }
  return orientation;
}

function jpegHeader(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width, height, marker, precision, components, orientation, exifUnsupported = false;
  for (let p = 2; p < bytes.length;) {
    if (bytes[p++] !== 0xff) break;
    while (bytes[p] === 0xff) p++;
    const m = bytes[p++];
    if (m === 0xda) {
      if (!width || !height) throw new Error('decode');
      checkSize(width, height);
      return { type: 'jpeg', width, height, marker, precision, components, orientation: orientation ?? 1, exifUnsupported };
    }
    if (m === 0xd9 || p+2 > view.byteLength) break;
    const len = view.getUint16(p);
    if (len < 2) throw new Error('decode');
    if (p + len > view.byteLength) break;
    if (SOF.has(m) && len >= 8) {
      marker = m; precision = bytes[p+2]; height = view.getUint16(p+3); width = view.getUint16(p+5); components = bytes[p+7];
    } else if (m === 0xe1) {
      const o = exifOrientation(bytes.subarray(p+2,p+len));
      if (o === null || (o && orientation && o !== orientation)) exifUnsupported = true;
      if (o) orientation ??= o;
    }
    p += len;
  }
  return null;  // Ambiguous or incomplete header; retry with a larger prefix.
}

export async function inspectPhoto(blob) {
  if (blob.size > MAX_BYTES) throw new Error('size');
  for (const limit of [16*1024, 1024*1024]) {
    const bytes = new Uint8Array(await blob.slice(0,limit).arrayBuffer());
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = bytes.length;
    if (n >= 2 && v.getUint16(0) === 0xffd8) {
      const h = jpegHeader(bytes);
      if (h) return h;
      if (n < limit || limit === 1024*1024) throw new Error('decode');
      continue;
    }
    if (n >= 24 && v.getUint32(0) === 0x89504e47 && v.getUint32(4) === 0x0d0a1a0a && v.getUint32(12) === 0x49484452) {
      checkSize(v.getUint32(16), v.getUint32(20)); return {type:'png'};
    }
    if (n >= 30 && v.getUint32(0) === 0x52494646 && v.getUint32(8) === 0x57454250) {
      const tag=v.getUint32(12), u24=i=>v.getUint16(i,true)+65536*v.getUint8(i+2);
      if (tag === 0x56503858) {
        if (v.getUint8(20)&2) throw new Error('animated');
        checkSize(u24(24)+1,u24(27)+1); return {type:'webp'};
      }
      if (tag === 0x56503820) {
        checkSize(v.getUint16(26,true)&16383,v.getUint16(28,true)&16383); return {type:'webp'};
      }
      if (tag === 0x5650384c && v.getUint8(20) === 0x2f) {
        const bits=v.getUint32(21,true); checkSize((bits&16383)+1,((bits>>>14)&16383)+1); return {type:'webp'};
      }
    }
    throw new Error('type');
  }
  throw new Error('decode');
}

function canvasFor(w,h) {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w,h);
  if (typeof document === 'undefined') throw new Error('Canvas unavailable');
  const canvas = document.createElement('canvas'); canvas.width=w; canvas.height=h; return canvas;
}

function context(canvas, read=false) {
  const ctx=canvas.getContext('2d',{alpha:false,colorSpace:'srgb',willReadFrequently:read});
  if (!ctx) throw new Error('sRGB Canvas unavailable');
  return ctx;
}

function orientedSize(w,h,o) { return o >= 5 ? [h,w] : [w,h]; }

export function webCodecsTarget(header, side = DEFAULT_SIDE) {
  if (header.type !== 'jpeg' || header.exifUnsupported || header.precision !== 8 || ![1,3].includes(header.components)
      || ![0xc0,0xc1,0xc2].includes(header.marker)) return null;
  const fit = fitGeometry(...orientedSize(header.width,header.height,header.orientation),side);
  const [desiredWidth,desiredHeight] = orientedSize(fit.w,fit.h,header.orientation);
  // Chromium may choose its minimum DCT size (1/8) even when it would be undersized.
  // Require that 1/8 already covers the fit and that the desired area stays below the 2/8 band;
  // this also keeps extremely thin/short sources on the platform's ordinary full decode.
  if (Math.min(header.width,header.height) < 8 || Math.ceil(header.width/8) < desiredWidth
      || Math.ceil(header.height/8) < desiredHeight || 16*desiredWidth*desiredHeight >= header.width*header.height) return null;
  return { desiredWidth,desiredHeight };
}

export function exifMatrix(o, w, h) {
  switch (o) {
    case 1:return [1,0,0,1,0,0];
    case 2:return [-1,0,0,1,w,0];
    case 3:return [-1,0,0,-1,w,h];
    case 4:return [1,0,0,-1,0,h];
    case 5:return [0,1,1,0,0,0];
    case 6:return [0,1,-1,0,h,0];
    case 7:return [0,-1,-1,0,h,w];
    case 8:return [0,-1,1,0,0,w];
    default: throw new Error('Invalid EXIF orientation');
  }
}

function localAsset(url) {
  const value = new URL(url, import.meta.url);
  if (value.origin !== globalThis.location?.origin || !['https:','http:'].includes(value.protocol)) throw new Error('Codec assets must be same-origin');
  return value;
}

/** For sequential single-photo calls inside the existing scoring worker. */
export function createPracticalPreprocessor({ side=DEFAULT_SIDE, padding=DEFAULT_PADDING, mode='native-webcodecs',
    canvasQuality='high', codecModule = './codec/jpeg-dct.mjs', makeCanvas=canvasFor } = {}) {
  fitGeometry(1,1,side);
  if (!Array.isArray(padding) || padding.length !== 3 || padding.some(x => !Number.isInteger(x) || x < 0 || x > 255)
      || !['medium','high'].includes(canvasQuality) || !['native-full','native-hints','native-webcodecs','wasm-dct'].includes(mode)) throw new TypeError('Invalid preprocessing options');
  const background = `rgb(${padding.join(' ')})`;
  let output, stage, codec, supportedWebCodecs, running = false;
  const nativeOptions = {imageOrientation:'from-image',colorSpaceConversion:'default'};
  async function nativeFull(blob) { return createImageBitmap(blob,nativeOptions); }
  function localCodec() {
    // Never instantiate the heavier fallback if only using the native modes.
    codec ??= import(localAsset(codecModule).href).then(({default: create}) =>
      create({locateFile: filename => localAsset(new URL(filename, localAsset(codecModule))).href})).catch(() => null);
    return codec;
  }

  function drawRaw(ctx, im, orient, fit) {
    const [dw,dh] = orientedSize(fit.w,fit.h,orient);
    // dw/dh are the desired dimensions in the *unoriented* coordinate system.
    ctx.save();
    try {
      ctx.translate(fit.x,fit.y);
      ctx.transform(...exifMatrix(orient,dw,dh));
      ctx.drawImage(im,0,0,dw,dh);
    } finally {ctx.restore();}
  }

  return async function preprocess(blob, { details = false } = {}) {
    if (running) throw new Error('process one image at a time');
    running = true;
    let bitmap, frame, imageDecoder, opaque, codecMS = 0, transportMS = 0, acceptedFallback = null, scaleDenominator = null;
    try {
      const start = performance.now();
      const header = await inspectPhoto(blob);
      const afterHeader = performance.now();
      const jpeg = header.type === 'jpeg';
      const dimensions = jpeg && !header.exifUnsupported ? orientedSize(header.width,header.height,header.orientation) : null;
      let fit = dimensions && fitGeometry(...dimensions,side);
      let used = mode, decodedW, decodedH;
      if (mode === 'wasm-dct' && jpeg && dimensions && header.precision === 8 && [1,3].includes(header.components)) {
        const dec = await localCodec();
        if (dec) {
          const began = performance.now();
          const encoded = new Uint8Array(await blob.arrayBuffer());
          const ptr = dec._malloc(encoded.length);
          transportMS = performance.now() - began;
          if (ptr) {
            try {
              dec.HEAPU8.set(encoded,ptr);
              const t = performance.now();
              const status = dec._cull_decode(ptr,encoded.length,side);
              codecMS = performance.now() - t;
              if (status === 0) {
                [decodedW,decodedH] = [dec._cull_width(),dec._cull_height()];
                scaleDenominator = dec._cull_divisor();
                if (!decodedW || !decodedH) throw new Error('decode');
                stage ??= makeCanvas(decodedW,decodedH);
                if (stage.width !== decodedW) stage.width = decodedW;
                if (stage.height !== decodedH) stage.height = decodedH;
                const target = context(stage);
                const data = new Uint8ClampedArray(dec.HEAPU8.buffer,dec._cull_pixels(),decodedW*decodedH*4);
                target.putImageData(new ImageData(data,decodedW,decodedH,{colorSpace:'srgb'}),0,0);
              } else {
                acceptedFallback = status === 2 ? 'wasm-colorspace-or-icc-unsupported' : 'wasm-decode-rejected';
              }
            } finally { dec._cull_clear(); dec._free(ptr); }
          } else acceptedFallback = 'wasm-input-allocation';
        } else acceptedFallback = 'wasm-unavailable';
      } else if (mode === 'wasm-dct') acceptedFallback = 'format-or-header-not-eligible-for-wasm';
      if (mode === 'native-hints' && fit) {
        // Blob resize dimensions are in the orientation-corrected output coordinate space.
        try {
          bitmap = await createImageBitmap(blob,{...nativeOptions,resizeWidth:fit.w,resizeHeight:fit.h,resizeQuality:canvasQuality});
          if (bitmap.width !== fit.w || bitmap.height !== fit.h) {
            bitmap.close(); bitmap = undefined; acceptedFallback = 'native-hint-shape';
          }
        } catch { acceptedFallback = 'native-hint-unavailable'; }
      }
      if (mode === 'native-webcodecs') {
        const target = webCodecsTarget(header,side);
        if (target) {
          supportedWebCodecs ??= typeof globalThis.ImageDecoder?.isTypeSupported === 'function'
            && ImageDecoder.isTypeSupported('image/jpeg').catch(() => false);
          if (await supportedWebCodecs) {
            try {
              // WebCodecs desired dimensions refer to the unrotated output. The frame carries the orientation.
              imageDecoder = new ImageDecoder({ type: 'image/jpeg', data: blob.stream(), ...target,
                colorSpaceConversion:'default', preferAnimation:false });
              const result = await imageDecoder.decode({frameIndex:0,completeFramesOnly:true});
              frame=result.image;
              if (!result.complete || frame.codedWidth < target.desiredWidth || frame.codedHeight < target.desiredHeight)
                throw new Error('Empty, incomplete or undersized frame');
              if (header.orientation !== 1) {
                const [rotate,flip] = [[0,false],[0,false],[0,true],[180,false],[180,true],
                  [90,true],[90,false],[270,true],[270,false]][header.orientation];
                if (frame.rotation !== rotate || frame.flip !== flip) throw new Error('Unexpected VideoFrame orientation');
              }
            } catch {
              frame?.close(); frame = undefined;
              imageDecoder?.close(); imageDecoder = undefined;
              acceptedFallback = 'webcodecs-unavailable-or-orientation';
            }
          } else acceptedFallback = 'webcodecs-unavailable';
        } else acceptedFallback = jpeg ? 'small-jpeg-or-unsupported-header' : 'non-jpeg';
      }
      if (!bitmap && !frame && !scaleDenominator) {
        bitmap = await nativeFull(blob);
        used = 'native-full';
        fit = fitGeometry(bitmap.width,bitmap.height,side);
      }
      if (frame) { decodedW=frame.codedWidth; decodedH=frame.codedHeight; checkSize(decodedW,decodedH); }
      if (bitmap) {
        decodedW = bitmap.width; decodedH = bitmap.height;
        checkSize(decodedW,decodedH);
        if (!jpeg) {
          // White before filtering transparent inputs, in the same sRGB space.
          opaque = makeCanvas(decodedW,decodedH);
          const source = context(opaque);
          source.fillStyle='#fff'; source.fillRect(0,0,decodedW,decodedH); source.drawImage(bitmap,0,0);
        }
      }
      const afterDecode = performance.now();
      output ??= context(makeCanvas(side,side),true);
      output.fillStyle=background; output.fillRect(0,0,side,side);
      output.imageSmoothingEnabled=true; output.imageSmoothingQuality=canvasQuality;
      if (scaleDenominator) drawRaw(output,stage,header.orientation,fit);
      else output.drawImage(opaque??bitmap??frame,fit.x,fit.y,fit.w,fit.h);
      const rgba=output.getImageData(0,0,side,side).data, rgb=new Uint8Array(side*side*3);
      for (let i=0,j=0; i<rgba.length; i+=4) {rgb[j++]=rgba[i];rgb[j++]=rgba[i+1];rgb[j++]=rgba[i+2];}
      if (!details) return rgb;
      return { rgb, used, acceptedFallback, fit, scaleDenominator, originalDimensions:dimensions??[decodedW,decodedH],
        decodedDimensions:[decodedW,decodedH], orientation: header.orientation??null, marker: header.marker??null,
        milliseconds:{header:afterHeader-start,decodeAndStage:afterDecode-afterHeader,copyIn:transportMS,codec:codecMS,
          drawAndPack:performance.now()-afterDecode,total:performance.now()-start} };
    } finally {
      bitmap?.close();
      frame?.close();
      imageDecoder?.close();
      if (opaque) opaque.width=opaque.height=1;
      if (stage && (stage.width > 1024 || stage.height > 1024)) stage.width=stage.height=1;
      running = false;
    }
  };
}
