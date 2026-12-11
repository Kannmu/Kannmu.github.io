import { standaloneSVGSource } from '../../../shared/svg-render.mjs';
import { detectTable } from '../../../shared/table-format.mjs';
import { parseColor } from '../../../shared/color-values.mjs';
import { parseHttpUrl } from '../../../shared/url-tools.mjs';

export const types = {
  text: ['Text', '文本', 'pen-line'], url: ['Link', '链接', 'link'], table: ['Table', '表格', 'chart'],
  code: ['Code', '代码', 'code'], color: ['Color', '颜色', 'palette'],
  svg: ['SVG', 'SVG', 'image'],
  image: ['Image', '图片', 'images'], file: ['File', '文件', 'file'],
};
export const textTypes = ['text', 'url', 'table', 'code', 'color', 'svg'];
export const originalIsText = item => textTypes.includes(item.originalType);
export const textLimit = 4 * 1024 * 1024;
export const binaryLimit = 64 * 1024 * 1024;
export const noteLimit = 1000;
export const undoMillis = 5000;
export const sourceText = item => item.editedText ?? item.originalText ?? '';
export const itemType = item => {
  if (item.asText) return 'text';
  return ['text', 'code'].includes(item.originalType) && (isStandaloneSVG(item.originalText ?? '') ||
    item.editedText != null && isStandaloneSVG(item.editedText)) ? 'svg' : item.originalType;
};
export const rowText = table => table?.rows.map(row => row.join('\t')).join('\n') ?? '';
export const urlLines = value => value.trim().split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean);

export function codeLanguage(text) {
  const fenced = text.trim().match(/^(?:`{3,}|~{3,})\s*([\w#+.-]+)?[^\S\n]*\r?\n/);
  if (fenced) return fenced[1] || 'Code';
  try {
    const value = JSON.parse(text);
    if (value && typeof value === 'object') return 'JSON';
  } catch { /* A snippet can be any language. */ }
  if (/^\s*(?:def\s+\w+\(|from\s+\S+\s+import\s)/m.test(text)) return 'Python';
  if (/^\s*(?:SELECT\s+.+\s+FROM\s+|CREATE\s+TABLE\s+)/im.test(text)) return 'SQL';
  if (/^\s*(?:<!doctype html\b|<([a-z][\w:-]*)\b[^>]*>[\s\S]*<\/\1\s*>)/i.test(text)) return 'HTML';
  if (/^\s*(?:(?:export\s+)?(?:const|let|var)\s+[$\w]+\s*=|(?:async\s+)?function\s+\w+\s*\(|import\s+(?:.+\s+from\s+)?['"])/m.test(text)) return 'JavaScript';
  if (/^\s*class\s+\w+[^\n{]*\{/m.test(text) || /^\s*#include\s+[<"]/m.test(text)) return 'Code';
  return '';
}

export const isStandaloneSVG = text => Boolean(standaloneSVGSource(text));

export function detectText(text, htmlTable = null) {
  const value = text.trim();
  if (isStandaloneSVG(value)) return { originalType: 'svg' };
  if (htmlTable) return { originalType: 'table', originalTable: htmlTable };
  if (!value) return { originalType: 'text' };
  if (parseColor(value)) return { originalType: 'color' };
  if (urlLines(value).every(line => parseHttpUrl(line))) return { originalType: 'url' };
  if (codeLanguage(value)) return { originalType: 'code' };
  const table = detectTable(text);
  if (table) return { originalType: 'table', originalTable: { rows: table.rows, headers: true, format: table.delimiter === '\t' ? 'tsv' : 'csv' } };
  return { originalType: 'text' };
}

export const searchTerms = query => normalizeSearch(query).trim().split(/\s+/u).filter(Boolean);
export const normalizeSearch = value => value.normalize('NFKC').toLowerCase();
export const searchFields = item => [item.originalText, item.editedText, item.name, item.note, rowText(item.table ?? item.originalTable)].filter(Boolean);
export const searchIndex = item => normalizeSearch(searchFields(item).join('\n'));
export const matchesTerms = (index, terms) => terms.every(term => index.includes(term));

export function dateSection(time, now) {
  const date = new Date(time);
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(midnight);
  yesterday.setDate(yesterday.getDate() - 1);
  const week = new Date(midnight);
  week.setDate(week.getDate() - (week.getDay() + 6) % 7);
  if (date >= midnight) return 'today';
  if (date >= yesterday) return 'yesterday';
  if (date >= week) return 'week';
  if (date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth()) return 'month';
  return `${date.getFullYear()}-${date.getMonth() + 1}`;
}

export function sortItems(items, sort) {
  const key = sort === 'recent' ? 'lastUsedAt' : 'createdAt';
  const byTime = (a, b) => b[key] - a[key] || b.createdAt - a.createdAt || (b.sequence ?? 0) - (a.sequence ?? 0) || a.id.localeCompare(b.id);
  return [...items].sort(sort === 'size' ? (a, b) => b.size - a.size || byTime(a, b) : byTime);
}

export function formatBytes(bytes, locale) {
  const exponent = bytes ? Math.min(3, Math.max(0, Math.floor(Math.log(bytes) / Math.log(1024)))) : 0;
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: exponent ? 1 : 0 });
  return `${number.format(bytes / 1024 ** exponent)} ${['B', 'KB', 'MB', 'GB'][exponent]}`;
}

export function downloadName(name) {
  return String(name || 'stash-item').replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g, '_').replace(/^[. ]+|[. ]+$/g, '').slice(0, 170).replace(/[\ud800-\udfff]/gu, '_') || 'stash-item';
}

export function editableTarget(target) {
  return Boolean(target?.closest?.('input:not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable]:not([contenteditable=false])'));
}
