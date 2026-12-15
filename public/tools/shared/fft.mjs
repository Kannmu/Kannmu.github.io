// Forward DFT, complex input, no normalization or windowing. Inputs are not mutated.
export function fft(real, imag) {
  const n = real.length;
  if (!n || n & (n - 1) || (imag && imag.length !== n)) throw RangeError('FFT size');
  const re = Float64Array.from(real),
    im = imag ? Float64Array.from(imag) : new Float64Array(n);
  for (let i = 1, j = 0; i < n; i++) {
    let k = n >> 1;
    while (j & k) {
      j ^= k;
      k >>= 1;
    }
    j ^= k;
    if (j > i) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let h = 1; h < n; h *= 2) {
    for (let k = 0; k < h; k++) {
      const c = Math.cos((Math.PI * k) / h),
        s = -Math.sin((Math.PI * k) / h);
      for (let i = k; i < n; i += 2 * h) {
        const j = i + h,
          a = re[j] * c - im[j] * s,
          b = re[j] * s + im[j] * c;
        re[j] = re[i] - a;
        im[j] = im[i] - b;
        re[i] += a;
        im[i] += b;
      }
    }
  }
  return { re, im };
}
