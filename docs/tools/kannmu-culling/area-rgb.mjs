// Deterministic area resampling of a bounded RGBA canvas. A separate box
// pass matches the training view more closely than letting each browser
// choose its own filter for a large downscale straight to the model size.
function spans(length, side) {
  const width = length / side;
  return Array.from({ length: side }, (_, index) => {
    const left = index * width;
    const right = index === side - 1 ? length : (index + 1) * width;
    const first = Math.floor(left), last = Math.min(length - 1, Math.ceil(right) - 1);
    return { first, last, head: Math.min(first + 1, right) - left, tail: last === first ? 0 : right - last };
  });
}

function byte(value) {
  const base = Math.floor(value);
  // cvRound-style ties-to-even for exact .5 averages.
  return Math.abs(value - base - .5) < 1e-10 && base % 2 === 0 ? base : Math.round(value);
}

export function areaRGB(side) {
  const rgb = new Uint8Array(side * side * 3);
  const stride = side * 3;
  let cacheWidth, cacheHeight, horizontal, vertical;
  let strip = new Float64Array(0);
  return (rgba, width, height) => {
    if (width !== cacheWidth) { horizontal = spans(width, side); cacheWidth = width; }
    if (height !== cacheHeight) { vertical = spans(height, side); cacheHeight = height; }
    if (strip.length < height * stride) strip = new Float64Array(height * stride);
    const scaleX = side / width, scaleY = side / height;
    for (let y = 0, out = 0; y < height; y++) {
      const row = y * width * 4;
      for (let x = 0; x < side; x++) {
        const { first, last, head, tail } = horizontal[x];
        let at = row + 4 * first;
        let r = rgba[at] * head, g = rgba[at + 1] * head, b = rgba[at + 2] * head;
        const end = row + 4 * last;
        for (at += 4; at < end; at += 4) { r += rgba[at]; g += rgba[at + 1]; b += rgba[at + 2]; }
        if (tail) { r += rgba[end] * tail; g += rgba[end + 1] * tail; b += rgba[end + 2] * tail; }
        strip[out++] = r * scaleX; strip[out++] = g * scaleX; strip[out++] = b * scaleX;
      }
    }
    for (let y = 0, out = 0; y < side; y++) {
      const { first, last, head, tail } = vertical[y];
      for (let x = 0; x < stride; x++) {
        let value = strip[first * stride + x] * head;
        for (let row = (first + 1) * stride + x, end = last * stride + x; row < end; row += stride) value += strip[row];
        if (tail) value += strip[last * stride + x] * tail;
        rgb[out++] = byte(value * scaleY);
      }
    }
    return rgb;
  };
}
