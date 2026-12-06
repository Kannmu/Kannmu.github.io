import { choice, publicSnapshot, snapshotQuery, text } from '../shared/data-query.mjs';
import { createCopyFeedback } from '../shared/copy-feedback.mjs';

const PAGE_SIZE = 20;
const locale = 'zh-CN';
const subjectsZh = {
  Agriculture: '农业', 'Auxiliary sciences of history': '辅助历史学',
  'Bibliography. Library science. Information resources': '书目学、图书馆学与信息资源', Education: '教育',
  'Fine Arts': '美术', 'General Works': '综合类', 'Geography. Anthropology. Recreation': '地理、人类学与休闲',
  'History (General) and history of Europe': '历史与欧洲史', 'History America': '美洲史',
  'Language and Literature': '语言文学', Law: '法律', Medicine: '医学', 'Military Science': '军事科学',
  'Music and books on Music': '音乐', 'Naval Science': '海军科学', 'Philosophy. Psychology. Religion': '哲学、心理学与宗教',
  'Political science': '政治学', Science: '科学', 'Social Sciences': '社会科学', Technology: '技术与工程',
};
const languageCodes = {
  Afrikaans: 'af', Albanian: 'sq', Arabic: 'ar', Armenian: 'hy', Azerbaijani: 'az', Basque: 'eu', Belarusian: 'be',
  Bengali: 'bn', Bosnian: 'bs', Bulgarian: 'bg', Catalan: 'ca', Chinese: 'zh', Croatian: 'hr', Czech: 'cs', Danish: 'da',
  Dutch: 'nl', English: 'en', Esperanto: 'eo', Estonian: 'et', Finnish: 'fi', French: 'fr', Galician: 'gl', Georgian: 'ka',
  German: 'de', Greek: 'el', Hebrew: 'he', Hindi: 'hi', Hungarian: 'hu', Icelandic: 'is', Indonesian: 'id', Irish: 'ga',
  Italian: 'it', Japanese: 'ja', Kazakh: 'kk', Korean: 'ko', Kurdish: 'ku', Latvian: 'lv', Lithuanian: 'lt', Macedonian: 'mk',
  Malay: 'ms', Mongolian: 'mn', Norwegian: 'no', 'Norwegian Bokmål': 'nb', 'Norwegian Nynorsk': 'nn', Persian: 'fa', Polish: 'pl',
  Portuguese: 'pt', Romanian: 'ro', Russian: 'ru', Serbian: 'sr', Slovak: 'sk', Slovenian: 'sl', Spanish: 'es', Swedish: 'sv',
  Thai: 'th', Turkish: 'tr', Ukrainian: 'uk', Urdu: 'ur', Uzbek: 'uz', Vietnamese: 'vi', Welsh: 'cy',
  Amharic: 'am', Aragonese: 'an', Avestan: 'ae', Chuvash: 'cv', Guarani: 'gn', Gujarati: 'gu', Haitian: 'ht', Hausa: 'ha',
  Kirghiz: 'ky', Latin: 'la', 'Malay (macrolanguage)': 'ms', Maori: 'mi', 'Modern Greek (1453-)': 'el',
  'Nepali (macrolanguage)': 'ne', 'Northern Sami': 'se', 'Occitan (post 1500)': 'oc', Pushto: 'ps', Quechua: 'qu',
  Romansh: 'rm', Sanskrit: 'sa', 'Scottish Gaelic': 'gd', 'Serbo-Croatian': 'sh', Sinhala: 'si', 'Southern Sotho': 'st',
  'Swahili (macrolanguage)': 'sw', Tagalog: 'tl', Tamil: 'ta', Tatar: 'tt', Turkmen: 'tk', Uighur: 'ug',
  Venda: 've', Walloon: 'wa', Xhosa: 'xh', Yoruba: 'yo', Zulu: 'zu',
};

function normalized(value) {
  return value.normalize('NFKD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1').toLowerCase().trim();
}
function issnKey(value) {
  return value.replace(/[\p{Pd}\s]/gu, '').toUpperCase();
}
export function indexJournals(records) {
  return records.map(row => ({
    row, titles: [normalized(row.title), normalized(row.alternate_title)],
    issns: [row.online_issn, row.print_issn].filter(Boolean).map(issnKey),
    subjects: [...new Set(row.subjects.map(subject => subject.split(':')[0]))],
  }));
}
export function findJournals(index, {q = '', subject = '', language = '', apc = ''} = {}) {
  const query = normalized(q);
  const issn = issnKey(query);
  const matchesISSN = /^\d{7}[\dX]$/.test(issn);
  return index.filter(({row, titles, issns, subjects}) => (
    (!query || titles.some(title => title.includes(query)) || (matchesISSN && issns.includes(issn))) &&
    (!subject || subjects.includes(subject)) && (!language || row.languages.includes(language)) && (!apc || row.apc_status === apc)
  )).map(item => item.row);
}

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function link(href, ...label) {
  const node = el('a');
  node.href = href;
  node.append(...label);
  return node;
}
function isHttpLink(value) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function mount(root) {
  const $ = selector => root.querySelector(selector);
  const readSnapshot = publicSnapshot(new URL('./data.json', import.meta.url), (data) => {
    if (data.schema_version !== 1 || data.tool_id !== 'oa-journal-finder' || !Array.isArray(data.records) || !data.records.length || data.records.length > 50_000) throw new Error('Invalid directory');
    return { data, index: indexJournals(data.records) };
  });
  snapshotQuery({
    name: 'kannmu_oa_journal_finder_search', description: 'Find DOAJ-indexed open-access journals by title, ISSN, subject, language or APC status.',
    params: { query: text(180, 'Journal title or ISSN.'), subject: text(100, 'Exact DOAJ subject name.'), language: text(80, 'Exact language name in English.'),
      apc: choice(['none', 'priced', 'unknown']) },
    fields: { id: 100, title: 180, online_issn: 12, print_issn: 12, publisher: 150, country: 80, apc_status: 15, journalUrl: 220, subjects: 200, languages: 80 },
    select: async ({ query, subject, language, apc }, signal) => {
      const { index } = await readSnapshot(signal);
      return findJournals(index, { q: query, subject, language, apc });
    },
    row: (row) => ({ ...row, country: row.publisher_country, journalUrl: isHttpLink(row.journal_url) ? row.journal_url : null,
      subjects: row.subjects.join('; '), languages: row.languages.join(', ') }),
  });
  const zh = document.documentElement.lang === locale;
  const tr = (en, cn) => zh ? cn : en;
  const number = new Intl.NumberFormat(zh ? locale : 'en');
  const collator = new Intl.Collator(zh ? locale : 'en');
  const langNames = zh && typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames([locale], {type: 'language'}) : null;
  const languageName = value => Object.hasOwn(languageCodes, value) && langNames ? langNames.of(languageCodes[value]) : value;
  const subjectName = value => zh && Object.hasOwn(subjectsZh, value) ? subjectsZh[value] : value;
  const apcLabels = {none: tr('No APC', '无 APC'), priced: tr('APC price listed', '已列 APC 金额'), unknown: tr('APC price unknown', 'APC 金额未知')};
  const form = $('[data-filters]');
  const search = form.elements.namedItem('q');
  const status = $('[data-status]');
  const open = $('[data-open]');
  const previous = $('[data-prev]');
  const next = $('[data-next]');
  const rows = $('[data-rows]');
  const copyStatus = el('span', null, 'research-fine');
  copyStatus.setAttribute('role', 'status');
  const copyField = Object.assign(el('input', null, 'kt-field'), { readOnly: true, hidden: true, dir: 'ltr' });
  copyField.setAttribute('aria-label', tr('ISSN to copy', '要复制的 ISSN'));
  status.after(copyStatus, copyField);
  const copyFeedback = createCopyFeedback({
    status: copyStatus,
    field: copyField,
    copied: value => `${tr('Copied', '已复制')} ${value}`,
    manual: tr('Select and copy this ISSN.', '请选择并复制此 ISSN。'),
  });
  let page = 1;
  let filtered = [];
  let loading = false;
  let index;

  function rowLink(issns) {
    const url = new URL(zh ? '../journal-apc-compare/zh/' : '../journal-apc-compare/', import.meta.url);
    url.searchParams.set('q', issns[0]);
    return url;
  }
  function renderRow(row) {
    const record = el('tr');
    const title = el('th');
    title.scope = 'row';
    title.append(link(`https://doaj.org/toc/${row.id}`, el('bdi', row.title)));
    const publisher = el('div', null, 'research-fine');
    publisher.append(el('bdi', [row.publisher, row.publisher_country].filter(Boolean).join(' · ')));
    if (isHttpLink(row.journal_url)) {
      if (publisher.textContent) publisher.append(' · ');
      publisher.append(link(row.journal_url, tr('Journal site', '期刊网站')));
    }
    title.append(publisher);
    const issns = [...new Set([row.online_issn, row.print_issn].filter(Boolean))];
    const issnCell = el('td');
    for (const value of issns) {
      const line = el('div');
      const copy = el('button', null, 'kt-button');
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', new URL('../shared/icons.svg#copy', import.meta.url).href);
      svg.setAttribute('aria-hidden', 'true');
      svg.append(use);
      copy.append(svg);
      copy.type = 'button';
      copy.title = `${tr('Copy ISSN', '复制 ISSN')} ${value}`;
      copy.setAttribute('aria-label', copy.title);
      copy.dataset.copyIssn = value;
      line.append(el('bdi', value), ' ', copy);
      issnCell.append(line);
    }
    const subjects = row.subjects.map(path => {
      const [subject, ...rest] = path.split(':');
      return [subjectName(subject), ...rest].join(':');
    });
    const apc = el('td');
    apc.append(link(rowLink(issns), apcLabels[row.apc_status]));
    record.append(title, issnCell, el('td', subjects.join('; ')), el('td', row.languages.map(languageName).join(', ')), apc);
    return record;
  }

  function render() {
    copyFeedback.reset();
    const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const start = (page - 1) * PAGE_SIZE;
    const end = Math.min(start + PAGE_SIZE, filtered.length);
    rows.replaceChildren(...filtered.slice(start, end).map(renderRow));
    $('[data-table]').hidden = !filtered.length;
    $('[data-pager]').hidden = pages <= 1;
    previous.disabled = page <= 1;
    next.disabled = page >= pages;
    $('[data-page]').textContent = `${number.format(page)} / ${number.format(pages)}`;
    status.textContent = filtered.length
      ? tr(`${number.format(start + 1)}–${number.format(end)} of ${number.format(filtered.length)} journals`, `${number.format(filtered.length)} 本期刊，第 ${number.format(start + 1)}–${number.format(end)} 条`)
      : tr('No journals match these filters.', '没有符合条件的期刊。');
  }

  function updateUrl(q) {
    const url = new URL(window.location.href);
    if (q) url.searchParams.set('q', q); else url.searchParams.delete('q');
    if (url.href !== window.location.href) window.history.replaceState(null, '', url);
    const languageLink = document.querySelector('[data-tool-language]');
    if (languageLink) {
      const alternate = new URL(languageLink.href);
      if (q) alternate.searchParams.set('q', q); else alternate.searchParams.delete('q');
      languageLink.href = alternate.href;
    }
  }

  function filter() {
    const values = Object.fromEntries(new FormData(form));
    updateUrl(values.q.trim());
    filtered = findJournals(index, values);
    page = 1;
    render();
  }

  function fill(name, values, label) {
    const select = form.elements.namedItem(name);
    const options = [...new Set(values)].map(value => new Option(label(value), value));
    options.sort((a, b) => collator.compare(a.text, b.text));
    select.append(...options);
  }

  async function load(focus = false) {
    if (loading || index) return;
    loading = true;
    open.disabled = true;
    status.hidden = false;
    status.textContent = tr('Loading the journal directory…', '正在加载期刊目录…');
    try {
      const prepared = await readSnapshot();
      const { data } = prepared;
      index = prepared.index;
      fill('subject', index.flatMap(item => item.subjects), subjectName);
      fill('language', data.records.flatMap(row => row.languages), languageName);
      filter();
      form.hidden = false;
      $('[data-launch]').hidden = true;
      $('[data-preview]').hidden = true;
      if (focus) search.focus();
    } catch (error) {
      index = null;
      status.textContent = tr('The full directory did not load. Try again.', '完整目录未能加载，请重试。');
      console.error(error);
    } finally {
      open.disabled = false;
      loading = false;
    }
  }

  form.addEventListener('input', filter);
  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('reset', () => setTimeout(filter, 0));
  function navigate(offset) {
    page += offset;
    render();
    $('#jf-heading').focus();
  }
  previous.addEventListener('click', () => navigate(-1));
  next.addEventListener('click', () => navigate(1));
  rows.addEventListener('click', event => {
    const button = event.target.closest('button[data-copy-issn]');
    if (button) copyFeedback.copy(button.dataset.copyIssn);
  });
  open.addEventListener('click', () => load(true));
  $('[data-launch]').hidden = false;
  search.value = (new URLSearchParams(window.location.search).get('q') || '').trim().slice(0, 180);
  if (search.value) load();
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('[data-journal-finder]');
  if (root) mount(root);
}
