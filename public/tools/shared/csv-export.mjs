const CRLF = '\r\n';

// Quoting preserves the CSV structure; it does not stop spreadsheet formulas.
export function quotedCsvField(value) {
  return `"${String(value ?? '').replaceAll('"', '""')}"`;
}

export function csvField(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? quotedCsvField(text) : text;
}

// Apply only to text meant for a spreadsheet, not typed numbers. The options
// preserve established export contracts for fullwidth signs and leading controls.
export function protectCsvText(text, { fullwidth = false, controlsAfterWhitespace = false } = {}) {
  const signs = fullwidth ? /^\s*[=+\-@＝＋－＠]/u : /^\s*[=+\-@]/u;
  const controls = controlsAfterWhitespace ? /^\s*[\t\r\n]/u : /^[\t\r\n]/u;
  return signs.test(text) || controls.test(text) ? `'${text}` : text;
}

export function serializeCsv(rows, { field = csvField, bom = false, finalNewline = false } = {}) {
  const records = rows.map(row => row.map(field).join(','));
  return (bom ? '\uFEFF' : '') + records.join(CRLF) + (finalNewline && records.length ? CRLF : '');
}
