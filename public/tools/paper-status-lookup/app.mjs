import { publicSnapshot, snapshotQuery, text as textParam } from '../shared/data-query.mjs';

const FIELDS = ['title', 'journal_index', 'update_type_index', 'notice_date',
  'paper_doi', 'paper_pmid', 'notice_doi', 'notice_pmid'];
const DOI = /^10\.[0-9]{4,}(?:\.[0-9]+)*\/[^\s\x00-\x1f\x7f]+$/;
const PAGE_SIZE = 25;
const TYPES_ZH = ['撤稿', '更正', '关注声明', '恢复发表'];

function decode(value) {
  try { return decodeURIComponent(value); } catch { return value; }
}

// Query terms contain only letters, marks and numbers. A term cannot cross
// punctuation, so matching never needs to tokenize and rejoin every title.
function titleKey(value) {
  return value.normalize('NFKC').toLowerCase();
}

function words(value) {
  return titleKey(value).match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

export function parseQuery(input) {
  const value = input.trim();
  if (!value) return null;
  const resolver = value.match(/^(?:https?:\/\/)?(?:dx\.)?doi\.org\/([^?#]+)(?:[?#].*)?$/i);
  const candidate = (resolver ? decode(resolver[1]) : value.replace(/^doi\s*:\s*/i, ''))
    .replace(/[A-Z]/g, character => character.toLowerCase());
  if (DOI.test(candidate)) return { field: 4, value: candidate };
  const pubmed = value.match(/^(?:https?:\/\/)?pubmed\.ncbi\.nlm\.nih\.gov\/([0-9]+)\/?(?:[?#].*)?$/i)
    ?? value.match(/^(?:https?:\/\/)?(?:www\.)?ncbi\.nlm\.nih\.gov\/pubmed\/([0-9]+)\/?(?:[?#].*)?$/i)
    ?? value.match(/^(?:PMID\s*:?\s*)?([0-9]+)$/i);
  if (pubmed && Number.isSafeInteger(Number(pubmed[1])) && Number(pubmed[1]) > 0) {
    return { field: 5, value: Number(pubmed[1]) };
  }
  if (/^(?:https?:\/\/|(?:dx\.)?doi\.org\/|10\.[0-9]{4,}(?:\.[0-9]+)*\/|pubmed\.ncbi\.nlm\.nih\.gov\/|doi\s*:|pmid\s*:)/i.test(value)) return null;
  const terms = [...new Set(words(value))];
  return terms.length ? { field: 0, value: terms } : null;
}

export function searchRecords(records, query, titleKeys) {
  if (!query) return [];
  if (query.field !== 0) return records.filter(row => row[query.field] === query.value);
  return records.filter((row, index) => {
    const title = titleKeys ? titleKeys[index] : titleKey(row[0]);
    return query.value.every(term => title.includes(term));
  });
}

function init(root) {
  const zh = document.documentElement.lang === 'zh-CN';
  const select = key => root.querySelector(`[data-paper-${key}]`);
  const form = select('form');
  const input = form.elements.namedItem('query');
  const message = select('status-message');
  const results = select('results');
  const resultsHeading = results.querySelector('h2');
  const rows = select('rows');
  const pagination = select('pagination');
  const previous = select('prev');
  const next = select('next');
  const examples = select('preview');
  const format = new Intl.NumberFormat(document.documentElement.lang);
  let snapshot, matches = [], page = 0, currentSearch = 0;

  const load = publicSnapshot(new URL('./data.json', import.meta.url), (data) => {
    if (data.schema_version !== 1 || data.tool_id !== 'paper-status-lookup' ||
        !Array.isArray(data.records) || data.record_count !== data.records.length || data.records.length > 250_000 ||
        !Array.isArray(data.journals) || !Array.isArray(data.update_types) ||
        !Array.isArray(data.record_fields) || data.record_fields.length !== FIELDS.length ||
        !FIELDS.every((field, index) => data.record_fields[index] === field)) {
      throw new Error('Unexpected snapshot format');
    }
    return data;
  });
  let readForPage;
  let titleKeys;
  function findNotices(data, query) {
    if (query.field === 0) titleKeys ??= data.records.map(row => titleKey(row[0]));
    return searchRecords(data.records, query, titleKeys);
  }
  snapshotQuery({
    name: 'kannmu_paper_status_lookup_search', description: 'Search public Retraction Watch records for retractions, corrections and other publication notices by DOI, PMID or title.',
    params: { query: { ...textParam(320), minLength: 1 } }, required: ['query'],
    fields: { title: 290, journal: 160, noticeType: 35, noticeDate: 16, paperDoi: 170, paperPmid: 'integer', noticeDoi: 170, noticePmid: 'integer' },
    select: async ({ query: raw }, signal) => {
      const query = parseQuery(raw);
      if (!query) throw new TypeError('Enter a paper DOI, PMID or title keyword.');
      const data = await load(signal);
      return findNotices(data, query).map(([title, journal, kind, noticeDate, paperDoi, paperPmid, noticeDoi, noticePmid]) =>
        ({ title, journal: data.journals[journal], noticeType: data.update_types[kind], noticeDate, paperDoi, paperPmid, noticeDoi, noticePmid }));
    },
  });

  function text(value, error = false) {
    message.hidden = false;
    message.textContent = value;
    message.dataset.tone = error ? 'error' : '';
  }

  function cell(row, value) {
    const td = row.insertCell();
    td.textContent = value;
    return td;
  }

  function link(url, label, ariaLabel) {
    const element = document.createElement('a');
    element.href = url;
    element.textContent = label;
    if (ariaLabel) element.setAttribute('aria-label', ariaLabel);
    return element;
  }

  function draw() {
    const start = page * PAGE_SIZE;
    const last = Math.min(matches.length, start + PAGE_SIZE);
    const fragment = document.createDocumentFragment();
    for (const [title, journal, kind, when, doi, pmid, noticeDoi, noticePmid] of matches.slice(start, last)) {
      const row = document.createElement('tr');
      const paper = document.createElement('th');
      paper.scope = 'row';
      const details = document.createElement('span');
      details.className = 'research-fine';
      const identifiers = [doi && `DOI: ${doi}`, pmid && `PMID: ${pmid}`].filter(Boolean);
      details.textContent = [snapshot.journals[journal], ...identifiers].join(' · ');
      paper.append(title, document.createElement('br'), details);
      row.append(paper);
      const notice = cell(row, '');
      const type = document.createElement('strong');
      type.textContent = zh ? TYPES_ZH[kind] : snapshot.update_types[kind];
      notice.append(type, document.createElement('br'));
      if (when) {
        const time = document.createElement('time');
        time.dateTime = when;
        time.textContent = when;
        notice.append(time);
      } else notice.append(zh ? '无日期' : 'No date');
      if (noticeDoi || noticePmid) {
        const fine = document.createElement('span');
        fine.className = 'research-fine';
        fine.textContent = zh ? ' · 原始通知 ' : ' · Original notice ';
        notice.append(fine);
      }
      if (noticeDoi) {
        // Keep the DOI path separators, but percent-encode reserved characters in the suffix.
        const path = noticeDoi.split('/').map(encodeURIComponent).join('/');
        notice.append(link(`https://doi.org/${path}`, 'DOI', zh ? '通过 DOI 查看原始通知' : 'Open the original notice via DOI'));
      }
      if (noticeDoi && noticePmid) notice.append(' · ');
      if (noticePmid) notice.append(link(`https://pubmed.ncbi.nlm.nih.gov/${noticePmid}/`, 'PubMed',
        zh ? '在 PubMed 查看通知记录' : 'Open the notice record in PubMed'));
      if (!noticeDoi && !noticePmid) {
        const noLink = document.createElement('span');
        noLink.className = 'research-fine';
        noLink.textContent = zh ? ' · 无通知链接' : ' · No notice link';
        notice.append(noLink);
      }
      fragment.append(row);
    }
    rows.replaceChildren(fragment);
    results.hidden = false;
    pagination.hidden = matches.length <= PAGE_SIZE;
    previous.disabled = page === 0;
    next.disabled = last === matches.length;
    const total = format.format(matches.length);
    const range = `${format.format(start + 1)}–${format.format(last)}`;
    text(zh ? `共 ${total} 条通知，显示第 ${range} 条。` : `${total} ${matches.length === 1 ? 'notice' : 'notices'} · Showing ${range}`);
  }

  async function submit(event) {
    event.preventDefault();
    const searchId = ++currentSearch;
    const query = parseQuery(input.value);
    results.hidden = true;
    examples.hidden = false;
    if (!query) {
      text(zh ? '请输入论文 DOI、PMID 或标题关键词。' : 'Enter a paper DOI, PMID, or a title keyword.');
      return;
    }
    if (!snapshot) text(zh ? '正在加载快照…' : 'Loading snapshot…');
    try {
      readForPage ??= load().catch((error) => { readForPage = undefined; throw error; });
      snapshot = await readForPage;
      if (searchId !== currentSearch) return;
      matches = findNotices(snapshot, query);
      page = 0;
      examples.hidden = true;
      if (matches.length) draw();
      else text(zh ? '这份快照里没有匹配的通知。可以试试原论文的 DOI、PMID 或更少的标题关键词。' : 'This snapshot has no matching notices. Try the original paper’s DOI, PMID, or fewer words from its title.');
    } catch {
      if (searchId === currentSearch) text(zh ? '无法加载通知数据。请再次点击「查询」。' : 'Could not load the notice data. Click Search to try again.', true);
    }
  }

  function navigate(offset) {
    const target = page + offset;
    if (target < 0 || target * PAGE_SIZE >= matches.length) return;
    page = target;
    draw();
    resultsHeading.focus();
  }

  form.addEventListener('submit', submit);
  previous.addEventListener('click', () => navigate(-1));
  next.addEventListener('click', () => navigate(1));
  form.hidden = false;
}

if (typeof document !== 'undefined') document.querySelectorAll('[data-paper-status]').forEach(init);
