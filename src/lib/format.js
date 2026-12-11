export const entriesOf = value => Array.isArray(value) ? value : Object.entries(value ?? {});
export const sizeOf = value => typeof value === 'string' ? value.length : Object.keys(value ?? {}).length;
export const fallback = (value, alternative) => value == null || value === false || value === '' || (Array.isArray(value) && !value.length) ? alternative : value;
const entities = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'};
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => entities[c]);
export const truncate = (value, length) => String(value ?? '').length > length ? String(value).slice(0, length - 3) + '...' : String(value ?? '');
export function sliceFrom(value, start, length) {
  const list = value ?? '';
  const offset = start < 0 ? Math.max(0, list.length + start) : start;
  return list.slice(offset, offset + length);
}
export function ordered(values, key) {
  return [...(values ?? [])].sort((a, b) => {
    const left = key ? a[key] : a, right = key ? b[key] : b;
    return left < right ? -1 : left > right ? 1 : 0;
  });
}
export function byYear(posts) {
  const years = Map.groupBy(posts, post => String(new Date(post.date).getUTCFullYear()));
  return Array.from(years, ([name, items]) => ({name, items}));
}
export function formatDate(value, format) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return value;
  const iso = date.toISOString();
  const fields = {'%Y':iso.slice(0,4), '%m':iso.slice(5,7), '%d':iso.slice(8,10), '%-m':date.getUTCMonth()+1,
    '%-d':date.getUTCDate(), '%b':date.toLocaleString('en-US',{month:'short',timeZone:'UTC'}),
    '%H':iso.slice(11,13), '%M':iso.slice(14,16), '%Z':'UTC', '%s':Math.floor(date.valueOf()/1000)};
  return format.replace(/%-?[YmdbHMZs]/g, token => fields[token]);
}
