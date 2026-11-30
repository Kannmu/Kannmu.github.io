/* The server-rendered snapshot is usable before and without a live lookup. */
(function () {
  const list = document.querySelector('[data-publist]');
  const status = document.querySelector('[data-sync-state]');
  const refresh = document.querySelector('[data-refresh-publications]');
  if (!list || !status || !refresh) return;

  const endpoint = 'https://api.crossref.org/works';
  const orcidId = list.dataset.orcid;
  const snapshot = document.getElementById('publication-snapshot')?.dateTime || '';
  const cacheKey = 'kannmu:academic:v4';
  const ttl = 12 * 60 * 60 * 1000;
  let busy = false;
  const rows = () => [...list.querySelectorAll('.pub[data-doi]')];
  const metric = (name, value) => {
    document.querySelectorAll(`[data-metric="${name}"]`).forEach((node) => { node.textContent = value; });
  };
  const zh = document.documentElement.lang === 'zh-CN';
  const messages = (chinese, english) => { status.textContent = zh ? chinese : english; };
  const normalizeDoi = (doi) => String(doi || '').trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').toLowerCase();
  const doiHref = (doi) => 'https://doi.org/' + doi.split('/').map(encodeURIComponent).join('/');
  const validCount = (count) => Number.isSafeInteger(count) && count >= 0;
  const published = new Set(rows().map((row) => row.dataset.doi).map(normalizeDoi).filter(Boolean));
  // A work shown after a partial refresh still belongs in the next complete cache.
  const rendered = new Set(published);

  const addWorks = (works) => {
    const fragment = document.createDocumentFragment();
    for (const work of works) {
      const doi = normalizeDoi(work.doi);
      if (!doi.startsWith('10.') || rendered.has(doi) || !work.title) continue;
      rendered.add(doi);
      const row = list.querySelector('template').content.firstElementChild.cloneNode(true);
      row.dataset.doi = doi;
      row.dataset.year = work.year;
      row.dataset.type = work.type;
      row.querySelector('.pub__year').textContent = work.year;
      row.querySelector('.pub__venue .j').textContent = work.venue || 'ORCID';
      row.querySelectorAll('a').forEach((link) => { link.href = doiHref(doi); });
      row.querySelector('.pub__title a').textContent = work.title;
      fragment.append(row);
    }
    list.prepend(fragment);
  };

  const apply = (data) => {
    addWorks(data.works);
    let total = 0;
    const current = rows();
    for (const row of current) {
      const slot = row.querySelector('[data-citation]');
      if (!slot) continue;
      const count = data.counts[normalizeDoi(row.dataset.doi)];
      if (validCount(count)) {
        slot.dataset.citation = count;
        slot.querySelectorAll('[data-citation-value]').forEach((node) => { node.textContent = count; });
        slot.hidden = false;
      }
      const displayed = Number(slot.dataset.citation);
      if (!slot.hidden && validCount(displayed)) total += displayed;
    }
    metric('works', current.length);
    metric('citations', total);
    list.dispatchEvent(new Event('publicationsupdated'));
    if (data.complete) messages('已检查最新数据。', 'Checked for updates.');
    else if (data.works.length || Object.keys(data.counts).length) {
      messages('已更新部分数据。', 'Some results were updated.');
    } else {
      messages('暂时无法检查更新，请重试。', 'Could not check for updates. Try again.');
    }
  };

  const readCached = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(cacheKey));
      if (saved?.complete && saved.snapshot === snapshot && saved.at > Date.now() - ttl &&
          Array.isArray(saved.works) && saved.counts && typeof saved.counts === 'object') return saved;
    } catch { /* Storage is optional. */ }
    return null;
  };

  const fetchWorks = async (getJson) => {
    if (!orcidId) return [];
    const { group } = await getJson(`https://pub.orcid.org/v3.0/${encodeURIComponent(orcidId)}/works`);
    const extras = new Map();
    for (const entry of group || []) {
      for (const work of entry['work-summary'] || []) {
        const id = (work['external-ids']?.['external-id'] || []).find((value) =>
          value['external-id-type'] === 'doi' && value['external-id-relationship'] !== 'part-of');
        const doi = normalizeDoi(id?.['external-id-value']);
        const title = work.title?.title?.value;
        if (!doi.startsWith('10.') || !title || work.type === 'other' || published.has(doi) || extras.has(doi)) continue;
        extras.set(doi, {
          doi, title, year: work['publication-date']?.year?.value || '',
          venue: work['journal-title']?.value || '',
          type: work.type?.startsWith('conference-') ? 'conference' : work.type === 'journal-article' ? 'journal' : ''
        });
      }
    }
    return [...extras.values()].sort((a, b) => b.year.localeCompare(a.year));
  };

  const fetchCounts = async (dois, getJson) => {
    const counts = Object.create(null);
    // Crossref ORs repeated DOI filters. Limit the size of each query URL.
    for (let start = 0; start < dois.length; start += 25) {
      const batch = new Set(dois.slice(start, start + 25));
      const url = new URL(endpoint);
      url.search = new URLSearchParams({
        filter: [...batch].map((doi) => `doi:${doi}`).join(','),
        select: 'DOI,is-referenced-by-count', rows: String(batch.size)
      });
      try {
        const { message } = await getJson(url);
        for (const item of message?.items || []) {
          const doi = normalizeDoi(item.DOI);
          const count = item['is-referenced-by-count'];
          if (batch.has(doi) && validCount(count)) counts[doi] = count;
        }
      } catch { /* Keep the value already rendered for each missing DOI. */ }
    }
    return counts;
  };

  refresh.addEventListener('click', async () => {
    if (busy) return;
    const cached = readCached();
    if (cached) { apply(cached); return; }

    busy = true;
    refresh.setAttribute('aria-disabled', 'true');
    list.setAttribute('aria-busy', 'true');
    messages('正在检查更新…', 'Checking for updates…');
    try {
      const { fetchJson } = await import(refresh.dataset.jsonModule || './fetch-json.mjs');
      const getJson = (url) => fetchJson(url, {
        credentials: 'omit', headers: { Accept: 'application/json' }
      });
      const works = await fetchWorks(getJson).catch(() => null);
      const dois = [...new Set([...rendered, ...(works || []).map((work) => work.doi)])];
      const counts = await fetchCounts(dois, getJson);
      const data = { snapshot, at: Date.now(), counts, works: works || [],
        complete: works !== null && Object.keys(counts).length === dois.length };
      apply(data);
      if (data.complete) {
        try { localStorage.setItem(cacheKey, JSON.stringify(data)); } catch { /* Storage is optional. */ }
      }
    } catch {
      messages('暂时无法检查更新，请重试。', 'Could not check for updates. Try again.');
    } finally {
      list.removeAttribute('aria-busy');
      refresh.removeAttribute('aria-disabled');
      busy = false;
    }
  });
  refresh.hidden = false;
})();
