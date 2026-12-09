const numberWithUnit = /^([+-]?(?:\d*\.\d+|\d+)(?:e[+-]?\d+)?)(%|deg|grad|rad|turn)?$/i;
const trimCss = text => text.replace(/^[ \t\f\n\r]+|(?<![ \t\f\n\r])[ \t\f\n\r]+$/g, '');
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const wrapHue = degrees => ((degrees % 360) + 360) % 360;
const byte = value => Math.round(clamp(value, 0, 255));

function readNumber(text) {
  const match = numberWithUnit.exec(text);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? { value, unit: match[2]?.toLowerCase() ?? '' } : null;
}

function channels(body) {
  if (body.includes(',')) {
    const values = body.split(',', 5).map(trimCss);
    return values.length === 3 || values.length === 4 ? { values, legacy: true } : null;
  }
  const [first, alpha, extra] = body.split('/', 3);
  const values = trimCss(first).split(/[ \t\f\n\r]+/, 4);
  if (extra !== undefined || values.length !== 3) return null;
  if (alpha !== undefined) values.push(trimCss(alpha));
  return { values, legacy: false };
}

function fraction(token, allowNumber) {
  if (!token) return NaN;
  const { value, unit } = token;
  if (unit === '%' && value >= 0 && value <= 100) return value / 100;
  return allowNumber && !unit && value >= 0 && value <= 1 ? value : NaN;
}

function hslToRgb(h, s, l) {
  const amplitude = s * Math.min(l, 1 - l);
  const channel = n => {
    const k = (n + h / 30) % 12;
    return byte(255 * (l - amplitude * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [channel(0), channel(8), channel(4)];
}

// Whole CSS numeric colors only; no named colors, variables, or silent range clipping.
export function parseColor(value) {
  const text = String(value ?? '').trim();
  const hex = /^#([\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.exec(text);
  if (hex) {
    const digits = hex[1].length < 5 ? hex[1].replace(/./g, digit => digit.repeat(2)) : hex[1];
    const [r, g, b, alpha = 255] = digits.match(/../g).map(pair => parseInt(pair, 16));
    return { r, g, b, a: alpha / 255 };
  }
  const func = /^(rgb|rgba|hsl|hsla)\(([\s\S]*)\)$/i.exec(text);
  if (!func) return null;
  const args = channels(func[2]);
  if (!args) return null;
  const numbers = args.values.map(readNumber);
  if (numbers.some(token => !token)) return null;
  const a = numbers.length === 4 ? fraction(numbers[3], true) : 1;
  if (!Number.isFinite(a)) return null;
  const [first, second, third] = numbers;
  let r, g, b;
  if (func[1].toLowerCase().startsWith('rgb')) {
    if (args.legacy && (first.unit !== second.unit || first.unit !== third.unit)) return null;
    const rgb = [first, second, third].map(({ value, unit }) => {
      if (!unit && value >= 0 && value <= 255) return byte(value);
      if (unit === '%' && value >= 0 && value <= 100) return byte(value / 100 * 255);
      return NaN;
    });
    if (rgb.some(Number.isNaN)) return null;
    [r, g, b] = rgb;
  } else {
    const multiplier = { '': 1, deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 }[first.unit];
    const hue = first.value * multiplier;
    const s = fraction(second, false), l = fraction(third, false);
    if (![hue, s, l].every(Number.isFinite)) return null;
    [r, g, b] = hslToRgb(wrapHue(hue), s, l);
  }
  return { r, g, b, a };
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b);
  const d = hi - lo, l = (hi + lo) / 2;
  if (!d) return [0, 0, l * 100];
  const hue = hi === r ? (g - b) / d : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [wrapHue(hue * 60), d / (1 - Math.abs(2 * l - 1)) * 100, l * 100];
}

export function colorFormats(color) {
  const { r, g, b, a = 1 } = color;
  const rgb = [r, g, b].map(byte);
  const alpha = clamp(a, 0, 1);
  const hexBytes = alpha === 1 ? rgb : [...rgb, byte(alpha * 255)];
  const [h, s, l] = rgbToHsl(...rgb).map(n => Number(n.toFixed(2)));
  return {
    hex: '#' + hexBytes.map(n => n.toString(16).padStart(2, '0')).join(''),
    rgb: alpha === 1 ? `rgb(${rgb.join(', ')})` : `rgba(${rgb.join(', ')}, ${alpha})`,
    hsl: alpha === 1 ? `hsl(${h}, ${s}%, ${l}%)` : `hsla(${h}, ${s}%, ${l}%, ${alpha})`,
  };
}

export function tuneColor(color, brightness = 0, alpha = color.a ?? 1) {
  const ratio = Number.isFinite(brightness) ? clamp(brightness, -1, 1) : 0;
  const adjust = channel => byte(ratio < 0 ? channel * (1 + ratio) : channel + (255 - channel) * ratio);
  return {
    r: adjust(color.r), g: adjust(color.g), b: adjust(color.b),
    a: clamp(Number.isFinite(alpha) ? alpha : color.a ?? 1, 0, 1),
  };
}
