import profileControls from '../../lib/profile-controls.js?raw';
import panelKey from '../panel-key.js';
import renderSiteContentAboutCopyHtml from './about-copy.js';
import renderSiteContentArticleDateHtml from './article-date.js';
import renderSiteContentIconHtml from './icon.js';
import renderToolPathHtml from '../tool-path.js';
import { entriesOf, escapeHtml, fallback, formatDate, ordered } from '../../lib/format.js';
export default function renderSiteContentAboutHtml({ page, site } = {}) {
  let output = '';
  const P = site.data.profile;
  const about_zh = page.lang === 'zh-CN';
  const about_lang = about_zh ? 'zh' : 'en';
  const sectionKey = (id, icon) => panelKey({site}, {icon, controls:id, label:escapeHtml(P.sections.find(section => section.id === id)[about_lang])});
  const { publications: pubs, metrics } = site.data;
  const byId = new Map(pubs.map(p => [p.id, p]));
  const firstAuthor = p => p.author_role === 'first' || p.author_role === 'cofirst';
  const totalCites = pubs.reduce((sum, p) => sum + Number(p.citation_count ?? 0), 0);
  const firstAuthorCount = pubs.filter(firstAuthor).length;
  output += `<!-- ======================================================================
     Masthead
     ====================================================================== -->
<section class="about-hero">
  <div class="shell about-hero__inner">
    <div>
      <h1 id="linhan-fan">
        ${
          about_zh
            ? `
        ${escapeHtml(P?.name?.zh)}
        <span class="about-hero__zh" lang="en">${escapeHtml(P?.name?.en)}</span>
        `
            : `
        Linhan <em>Fan</em>
        <span class="about-hero__zh">${escapeHtml(P?.handle)}</span>
        `
        }
      </h1>
    </div>

    <figure class="about-portrait">
      <picture>
        <source type="image/webp" srcset="/img/Kannmu-Avatar.webp">
        <img src="/img/Kannmu-Avatar.jpg"
             alt="${about_zh ? `范林涵的照片` : `Portrait of Linhan Fan`}" width="320" height="401" loading="eager" decoding="async" fetchpriority="high">
      </picture>
    </figure>
  </div>

  <div class="shell">
    <div class="about-links">`;
  for (const link of entriesOf(P?.links)) {
    const icon = link.icon ?? 'external-link';
    output += `<a class="about-profile-link" aria-label="${escapeHtml(link.label)}" title="${escapeHtml(link.label)}" href="${escapeHtml(link.url)}" ${!(link?.url ?? '').startsWith('mailto:') ? `target="_blank" rel="noopener noreferrer"` : ''}>
        ${renderSiteContentIconHtml({}, { name: icon, size: 18 })}<span class="sr-only">${escapeHtml(link.label)}</span>
      </a>`;
  }
  output += `</div>
  </div>
</section>

<!-- ======================================================================
     Body
     ====================================================================== -->
<div class="band band--paper">
  <div class="shell about-body">

    <div class="about-main">
      <div class="profile-keys" hidden>
        ${sectionKey('overview','user')}
        ${sectionKey('research','focus')}
        ${sectionKey('news','rss')}
        ${sectionKey('publications','book-open')}
        ${sectionKey('cv','calendar')}
        ${sectionKey('awards','circle-check')}
        ${sectionKey('skills','code')}
      </div>

      <!-- 01 · Overview ------------------------------------------------- -->
      <section id="overview" class="profile-panel">
        <div class="sec-head">
          <h2 class="sec-title">
            ${about_zh ? '人机交互研究概览' : 'Research overview'}
          </h2>
        </div>

        <p class="profile-role">
          ${escapeHtml(P.role[about_lang])}<br>
          ${escapeHtml(P.affiliation[about_lang])}${about_zh ? '，导师：' : '. Advisor: '}<a href="${escapeHtml(P.advisor.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(P.advisor[about_lang])}</a>
        </p>
        <div class="statement">`;
  for (const para of entriesOf(P?.statement)) {
    output += `<p>${para?.[about_lang] ?? ''}</p>`;
  }
  output += `</div>
      </section>

      <!-- 02 · Research -------------------------------------------------- -->
      <section id="research" class="profile-panel">
        <div class="sec-head">
          <h2 class="sec-title">
            ${about_zh ? '研究主题' : 'Research topics'}
          </h2>
          <p class="sec-lede">
            ${about_zh ? '部分主题链接到我担任第一作者或共同第一作者的代表性论文。' : 'Some topics link to selected papers where I’m first or co-first author.'}
          </p>
        </div>

        <div class="area-list">`;
  for (const area of entriesOf(P?.research)) {
    output += `<article class="area">
            <div class="area__no">${area?.index ?? ''}</div>
            <div>
              <h3>
                ${area?.title?.[about_lang] ?? ''}
                <span class="area__tag" aria-hidden="true">${escapeHtml(area?.tag?.[about_lang])}</span>
              </h3>
              <p>${area?.summary?.[about_lang] ?? ''}</p>
              <div class="area__foot">`;
    for (const kw of entriesOf(area?.keywords?.[about_lang])) {
      output += `<span class="chip">${escapeHtml(kw)}</span>`;
    }
    for (const rel of entriesOf(area?.related)) {
      const rel_pub = byId.get(rel);
      if (!rel_pub?.doi) {
        continue;
      }
      if (firstAuthor(rel_pub)) {
        const rel_venue = fallback(rel_pub?.venue_short, rel_pub?.venue);
        output += `<a class="chip chip--teal" lang="en" target="_blank" rel="noopener noreferrer" href="https://doi.org/${escapeHtml(rel_pub?.doi)}"
                  aria-label="${escapeHtml(rel_venue)}: ${escapeHtml(rel_pub?.title)}" title="${escapeHtml(rel_pub?.title)}"><span aria-hidden="true">↗</span> ${escapeHtml(rel_venue)}</a>`;
      }
    }
    output += `</div>
            </div>
          </article>`;
  }
  output += `</div>

        <div class="cv-col about-research-block" id="projects">
          <h3>${about_zh ? '科研项目' : 'Research projects'}</h3>
          <div class="tl">`;
  for (const project of entriesOf(P?.projects)) {
    output += `<article class="tl__item${project?.current ? ` is-current` : ''}">
              <div class="tl__top">
                <h4>${escapeHtml(project?.title?.[about_lang])}</h4>
                <span class="tl__period">
                  ${escapeHtml(about_zh ? project.period : project.period_en)}
                </span>
              </div>
              <p class="tl__detail">
                <strong>${escapeHtml(project?.funding?.[about_lang])}</strong><br>
                ${escapeHtml(project?.detail?.[about_lang])}
              </p>
            </article>`;
  }
  output += `</div>
        </div>

        <!-- Tools and open-source projects -->
        <div class="about-research-block">
          <p class="sec-label" style="margin-bottom:18px">
            <b>▸</b> ${about_zh ? '研究工具与开源项目' : 'Tools &amp; open-source projects'}
          </p>
          <div class="built-grid">`;
  for (const item of entriesOf(P?.built)) {
    let built_href = item.href;
    if (about_zh && item.href_zh) {
      built_href = item.href_zh;
    } else if (item.href?.includes('/tools/')) {
      const id = item.href.split('/').filter(Boolean).at(-1);
      const tool = site.data.tools.tools.find(tool => tool.id === id);
      if (tool) built_href = renderToolPathHtml({ site }, { tool, lang: page.lang });
    }
    if (built_href) {
      output += `<a class="built" href="${escapeHtml(built_href)}"${/^https?:\/\//.test(built_href) ? ` target="_blank" rel="noopener noreferrer"` : ''}>
            `;
    } else {
      output += `
              <article class="built">
            `;
    }
    output += `
              <h4>
                ${item?.title?.[about_lang] ?? ''}
                ${built_href ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>` : ''}
              </h4>
              <p>${item?.detail?.[about_lang] ?? ''}</p>
            ${built_href ? `</a>` : `</article>`}`;
  }
  output += `</div>
        </div>
      </section>

      <!-- 03 · News ----------------------------------------------------- -->
      <section id="news" class="profile-panel">
        <div class="sec-head">
          <h2 class="sec-title">
            ${about_zh ? '论文与会议动态' : 'Papers &amp; conference activity'}
          </h2>
        </div>

        <div class="news-list">`;
  for (const n of entriesOf(P?.news)) {
    output += `<div class="news-item">
            <time datetime="${formatDate(n?.date, '%Y-%m-%d')}">${renderSiteContentArticleDateHtml(
              {
                page,
              },
              {
                date: n?.date,
              },
            )}</time>
            <p>${n?.[about_lang] ?? ''}</p>
          </div>`;
  }
  output += `</div>
      </section>

      <!-- 04 · Publications --------------------------------------------- -->
      <section id="publications" class="profile-panel">
        <div class="sec-head">
          <h2 class="sec-title" id="sp-about-publications">
            ${about_zh ? '论文与引用' : 'Publications &amp; citations'}
          </h2>
          <p class="sec-lede">
            ${about_zh ? `共 <strong data-metric="works">${pubs.length}</strong> 篇论文，其中第一或共同第一作者 <strong>${firstAuthorCount}</strong> 篇。Crossref 引用共 <strong data-metric="citations">${totalCites}</strong> 次。` : `<strong data-metric="works">${pubs.length}</strong> publications, including <strong>${firstAuthorCount}</strong> as first or co-first author. <strong data-metric="citations">${totalCites}</strong> Crossref citations.`}
          </p>
          <p class="pub-sync-note">
            ${
              metrics?.updated
                ? `
            <span>${about_zh ? `数据日期：` : `Snapshot date:`}</span>
            <time id="publication-snapshot" datetime="${new Date(metrics?.updated).toISOString() ?? ''}">${renderSiteContentArticleDateHtml(
              {
                page,
              },
              {
                date: metrics?.updated,
              },
            )}</time>`
                : ''
            }
            <button type="button" class="pub-act" data-refresh-publications aria-describedby="publication-refresh-status" hidden
              data-json-module="/js/fetch-json.mjs?v=${site.asset_versions?.fetch_json_js ?? ''}">${about_zh ? `检查更新` : `Check for updates`}</button>
             <span id="publication-refresh-status" data-sync-state role="status"></span>
          </p>
        </div>

        <div class="pub-toolbar">
          <div class="pub-filters" role="group" aria-label="${about_zh ? `筛选论文` : `Filter publications`}">
            <button class="pub-filter" data-filter="all" aria-pressed="true">
              ${about_zh ? '全部' : 'All'}
            </button>
            <button class="pub-filter" data-filter="first" aria-pressed="false">
              ${about_zh ? '第一 / 共同第一作者' : 'First / co-first author'}
            </button>
            <button class="pub-filter" data-filter="journal" aria-pressed="false">${about_zh ? '期刊' : 'Journals'}</button>
            <button class="pub-filter" data-filter="conference" aria-pressed="false">${about_zh ? '会议' : 'Conferences'}</button>
            <button class="pub-filter" data-filter="gaze" aria-pressed="false">${about_zh ? '眼动' : 'Eye tracking'}</button>
            <button class="pub-filter" data-filter="bci" aria-pressed="false">${about_zh ? '脑机接口' : 'Brain–computer interfaces'}</button>
          </div>
          <p class="micro" style="margin:0" role="status" aria-atomic="true">
            <span data-pub-count>${pubs.length}</span>
            ${about_zh ? ' 篇' : ' entries'}
          </p>
        </div>

        <div class="pub-list" data-publist data-orcid="${escapeHtml(P?.identifiers?.orcid)}">
          <template>
            <article class="pub" data-role="coauthor">
              <div class="pub__year"></div>
              <div class="pub__main">
                <h3 class="pub__title"><a target="_blank" rel="noopener noreferrer"></a></h3>
                <div class="pub__venue">
                  <span class="j"></span>
                  <span data-citation hidden>
                    ${about_zh ? 'Crossref 引用 <b data-citation-value></b> 次' : '<b data-citation-value></b> Crossref citations'}
                  </span>
                </div>
                <p class="pub__badges">
                  <span class="chip chip--teal">${about_zh ? 'ORCID 新收录' : 'New on ORCID'}</span>
                </p>
              </div>
            </article>
          </template>`;
  for (const p of ordered(pubs, 'date').reverse()) {
    output += `<article class="pub" id="${p?.id ?? ''}"
            data-year="${p?.year ?? ''}"
            data-type="${p?.type ?? ''}"
            data-role="${p?.author_role ?? ''}"
            data-topics="${escapeHtml((p?.topics ?? []).join('|'))}"
            data-doi="${escapeHtml(p?.doi)}">

            <div class="pub__year">${p?.year ?? ''}</div>

            <div class="pub__main">
              <h3 class="pub__title">
                <a lang="en" hreflang="en" href="https://doi.org/${escapeHtml(p?.doi)}" target="_blank" rel="noopener noreferrer">${escapeHtml(p?.title)}</a>
              </h3>

              <p class="pub__authors">`;
    const author_list = String(p?.authors ?? '')
      .split(' ; ')
      .filter(Boolean);
    output += author_list.map(name => name === p.self_name ? `<b>${escapeHtml(name)}</b>` : escapeHtml(name)).join(', ');
    output += `</p>

              <div class="pub__venue">
                <span class="j" lang="en">${escapeHtml(p?.venue)}</span>${p?.volume ? `<span class="sep" aria-hidden="true"></span><span>${about_zh ? `第 ${escapeHtml(p?.volume)} 卷${p?.issue ? `第 ${escapeHtml(p?.issue)} 期` : ''}` : `Vol. ${escapeHtml(p?.volume)}${p?.issue ? ` (${escapeHtml(p?.issue)})` : ''}`}</span>` : ''}${p?.article_no ? `<span class="sep" aria-hidden="true"></span><span>${about_zh ? `文章编号 ${escapeHtml(p?.article_no)}` : `Article ${escapeHtml(p?.article_no)}`}</span>` : p?.pages ? `<span class="sep" aria-hidden="true"></span><span>${about_zh ? `第 ${escapeHtml(p?.pages)} 页` : `pp. ${escapeHtml(p?.pages)}`}</span>` : ''}<span class="sep" aria-hidden="true"></span><span lang="en">${escapeHtml(p?.publisher)}</span>
                <span data-citation${p?.citation_count != null ? `="${p?.citation_count ?? ''}"` : ` hidden`}>
                  ${about_zh ? `Crossref 引用 <b data-citation-value>${p?.citation_count ?? ''}</b> 次` : `<b data-citation-value>${p?.citation_count ?? ''}</b> Crossref citations`}
                </span>
              </div>

              <div class="pub__badges">`;
    switch (p?.author_role) {
      case 'first':
        output += `<span class="chip chip--accent">${about_zh ? '第一作者' : 'First author'}</span>`;
        break;
      case 'cofirst':
        output += `<span class="chip chip--accent">${about_zh ? '共同第一作者' : 'Co-first author'}</span>`;
    }
    output += `${p?.type === 'conference' ? `<span class="chip chip--teal">${about_zh ? '会议' : 'Conference'}</span>` : ''}`;
    for (const t of entriesOf(p?.topics).slice(0, 3)) {
      const topic = P?.publication_topics?.[t];
      output += `${topic ? `<span class="chip">${escapeHtml(topic?.[about_lang])}</span>` : ''}`;
    }
    output += `</div>

              <div class="pub__actions">
                <a class="pub-act" href="https://doi.org/${escapeHtml(p?.doi)}" target="_blank" rel="noopener noreferrer">DOI ↗</a>
                <a class="pub-act" href="https://scholar.google.com/scholar?q=${encodeURIComponent(p?.title ?? '') ?? ''}" target="_blank" rel="noopener noreferrer">Google Scholar</a>
                <button class="pub-act pub-act--ghost" type="button" disabled
                  data-copy="#cite-${p?.id ?? ''}"
                  data-copied="${about_zh ? `已复制 BibTeX` : `BibTeX copied`}">${about_zh ? `复制 BibTeX` : `Copy BibTeX`}</button>
              </div>`;
    const publication_note = about_zh ? p.note : P.publication_notes_en?.[p.id];
    output += `${
      publication_note
        ? `
              <p class="micro" style="margin-top:12px;letter-spacing:.04em;text-transform:none">${escapeHtml(publication_note)}</p>`
        : ''
    }${
      p?.abstract_zh || p?.abstract_en
        ? `
              <details class="pub-disclosure" id="abstract-${p?.id ?? ''}">
                <summary class="pub-act">${about_zh ? `摘要` : `Abstract`}</summary>${
                  about_zh && p?.abstract_zh
                    ? `
                <p lang="zh-CN">${escapeHtml(p?.abstract_zh)}</p>`
                    : p?.abstract_en
                      ? `
                <p lang="en">${escapeHtml(p?.abstract_en)}</p>`
                      : `
                <p lang="zh-CN">${escapeHtml(p?.abstract_zh)}</p>`
                }
              </details>`
        : ''
    }`;
    const conference = p.type === 'conference';
    const bibtex = `@${conference ? 'inproceedings' : 'article'}{ ${p?.id ?? ''},
  title     = { ${p?.title ?? ''} },
  author    = { ${String(p?.authors ?? '').replaceAll(' ; ', ' and ') ?? ''} },
  ${conference ? 'booktitle' : 'journal'} = { ${p?.venue ?? ''} },
  year      = { ${p?.year ?? ''} },${
    p?.volume
      ? `
  volume    = { ${p?.volume ?? ''} },`
      : ''
  }${
    p?.issue
      ? `
  number    = { ${p?.issue ?? ''} },`
      : ''
  }${
    p?.pages
      ? `
  pages     = { ${p?.pages ?? ''} },`
      : ''
  }
  publisher = { ${p?.publisher ?? ''} },
  doi       = { ${p?.doi ?? ''} }
}`;
    output += `<pre class="pub__cite" id="cite-${p?.id ?? ''}" hidden>${escapeHtml(bibtex)}</pre>
            </div>
          </article>`;
  }
  output += `</div>

        <p class="arc-empty" data-pub-empty hidden>
          ${about_zh ? '这个筛选下暂无条目。' : 'No matching publications.'}
        </p>

      </section>

      <!-- 05 · CV ------------------------------------------------------- -->
      <section id="cv" class="profile-panel">
        <div class="sec-head">
          <h2 class="sec-title">
            ${about_zh ? '教育与经历' : 'Education &amp; experience'}
          </h2>
        </div>

        <div class="cv-grid">
          <div class="cv-col">
            <h3>${about_zh ? '教育' : 'Education'}</h3>
            <div class="tl">`;
  for (const e of entriesOf(P?.education)) {
    output += `<div class="tl__item ${e?.current ? `is-current` : ''}">
                <div class="tl__top">
                  <h4>${e?.institution?.[about_lang] ?? ''}</h4>
                  <span class="tl__period">
                    ${about_zh ? e?.period ?? '' : e?.period_en ?? ''}
                  </span>
                </div>
                <p class="tl__detail">
                  ${e?.detail?.[about_lang] ?? ''}
                </p>
                <span class="tl__loc">
                  ${e?.location?.[about_lang] ?? ''}
                </span>
              </div>`;
  }
  output += `</div>
          </div>

          <div class="cv-col">
            <h3>${about_zh ? '经历' : 'Experience'}</h3>
            <div class="tl">`;
  for (const x of entriesOf(P?.experience)) {
    output += `<div class="tl__item ${x?.current ? `is-current` : ''}">
                <div class="tl__top">
                  <h4>
                    ${x?.role?.[about_lang] ?? ''}
                  </h4>
                  <span class="tl__period">
                    ${about_zh ? x?.period ?? '' : x?.period_en ?? ''}
                  </span>
                </div>
                <p class="tl__detail">
                  <strong>${x?.organization?.[about_lang] ?? ''}</strong><br>
                  ${x?.detail?.[about_lang] ?? ''}
                </p>
              </div>`;
  }
  output += `</div>
          </div>
        </div>
      </section>

      <!-- 06 · Honors --------------------------------------------------- -->
      <section id="awards" class="profile-panel">
        <div class="sec-head">
          <h2 class="sec-title">
            ${about_zh ? '获奖与荣誉' : 'Awards &amp; honors'}
          </h2>
        </div>

        <div class="award-list">`;
  for (const a of entriesOf(P?.awards)) {
    output += `<div class="award">
            <span class="award__year">${a?.year ?? ''}</span>
            <p class="award__title">
              ${a?.title?.[about_lang] ?? ''}
            </p>
          </div>`;
  }
  output += `</div>
      </section>

      <!-- 07 · Toolkit -------------------------------------------------- -->
      <section id="skills" class="profile-panel">
        <div class="sec-head">
          <h2 class="sec-title">
            ${about_zh ? '工程与研究技能' : 'What I build with'}
          </h2>
        </div>

        <div class="skill-groups">`;
  for (const group of entriesOf(P?.skills)) {
    output += `<div class="skill-group">
            <h4>
              ${group?.label?.[about_lang] ?? ''}
            </h4>
            <div class="skill-tags">`;
    for (const item of entriesOf(group?.items)) {
      output += `<span>${item ?? ''}</span>`;
    }
    output += `</div>
          </div>`;
  }
  output += `</div>

        <div class="aside-note">
          <p class="sec-label" style="margin-bottom:14px">
            <b>▸</b> ${about_zh ? '其他' : 'Elsewhere'}
          </p>
          <p>${P?.beyond?.[about_lang] ?? ''}</p>
        </div>
      </section>

      <script data-cfasync="false">${profileControls}</script>
    </div>
  </div>
</div>

<!-- ======================================================================
     Contact
     ====================================================================== -->
<section id="sp-about-contact" class="band band--ink band--tight" aria-labelledby="contact">
  <div class="shell">
    <div class="contact-block">
      <div>

        <h2 id="contact" tabindex="-1">
          ${about_zh ? '联系合作' : 'Work with me'}
        </h2>


      </div>
      <div class="contact-mails">
        <a href="mailto:${P?.contact?.email ?? ''}">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm9 7.2L4.4 7h15.2L12 12.2z"/></svg>
          ${P?.contact?.email ?? ''}
        </a>
        <a href="mailto:${P?.contact?.email_academic ?? ''}">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M12 3 1 9l11 6 9-4.91V17h2V9L12 3zM5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82z"/></svg>
          ${P?.contact?.email_academic ?? ''}
        </a>
        <a href="https://orcid.org/${P?.identifiers?.orcid ?? ''}" target="_blank" rel="noopener noreferrer">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM9.6 6.6a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2zM8.4 10h1.5v8H8.4v-8zm3 0h3.2c2.6 0 4.4 1.7 4.4 4 0 2.4-1.8 4-4.4 4h-3.2v-8zm1.5 1.4v5.2h1.6c1.9 0 3-.8 3-2.6 0-1.7-1.1-2.6-3-2.6h-1.6z"/></svg>
          ORCID ${P?.identifiers?.orcid ?? ''}
        </a>
      </div>
    </div>
  </div>
</section>

${renderSiteContentAboutCopyHtml({})}
`;
  return output;
}
