const suffixes = ['', 'K', 'M', 'B', 'T'];
const formatters = new Map();

// Round from decimal digits so even an arbitrarily large BigInt never passes through Number.
function rounded(significand, places, decimals) {
  const kept = places + decimals;
  const digits = significand.slice(0, kept).padEnd(kept, '0');
  return (Number(digits) + Number((significand[kept] ?? '0') >= '5')) / 10 ** decimals;
}

export function formatNumber(value, { locale = 'en', decimals = 2 } = {}) {
  if (locale !== 'en' && locale !== 'zh-CN') throw new RangeError('Use en or zh-CN');
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 4) throw new RangeError('Use 0–4 decimal places');
  if (typeof value !== 'bigint' && typeof value !== 'number') throw new TypeError('Expected a number or bigint');
  if (typeof value === 'number' && !Number.isFinite(value)) return '—';
  const key = `${locale}:${decimals}`;
  if (!formatters.has(key)) formatters.set(key, new Intl.NumberFormat(locale, { maximumFractionDigits: decimals }));
  const display = formatters.get(key);
  if (value === 0 || value === 0n) return display.format(0);

  const sign = value < 0 ? '-' : '';
  const abs = value < 0 ? -value : value;
  let digits, exponent;
  if (typeof abs === 'bigint') {
    digits = abs.toString();
    exponent = digits.length - 1;
  } else {
    const [mantissa, exp] = abs.toExponential().split('e');
    digits = mantissa.replace('.', '');
    exponent = Number(exp);
  }
  if (exponent < 3 && exponent >= -decimals) {
    const small = display.format(abs);
    if (small !== display.format(1000)) return sign + small;
    return sign + '1K';
  }
  if (exponent >= 3 && exponent < 15) {
    const bucket = Math.floor(exponent / 3);
    const n = rounded(digits, exponent % 3 + 1, decimals);
    if (n < 1000) return sign + display.format(n) + suffixes[bucket];
    if (bucket < 4) return sign + '1' + suffixes[bucket + 1];
  }
  let n = rounded(digits, 1, decimals);
  if (n === 10) { n = 1; exponent++; }
  return `${sign}${display.format(n)}e${exponent}`;
}
