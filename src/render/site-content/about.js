import renderSiteContentAboutCopyHtml from './about-copy.js';
import renderSiteContentArticleDateHtml from './article-date.js';
import renderSiteContentIconHtml from './icon.js';
import renderToolPathHtml from '../tool-path.js';
import { entriesOf, escapeHtml, fallback, formatDate, ordered, sizeOf } from '../../lib/format.js';
export default function renderSiteContentAboutHtml({ page, site } = {}) {
  let P,
    about_lang,
    about_zh,
    author_list,
    bibtex,
    built_href,
    built_id,
    built_tool,
    entry_type,
    first_author_count,
    metrics,
    publication_note,
    pubs,
    pubs_sorted,
    rel_pub,
    rel_venue,
    topic,
    total_cites,
    venue_key;
  let output = '';
  P = site.data?.profile;
  about_zh = false;
  about_lang = 'en';
  if (page.lang === 'zh-CN') {
    about_zh = true;
    about_lang = 'zh';
  }
  pubs = site.data?.publications;
  pubs_sorted = [...(ordered(pubs, 'date') ?? [])].reverse();
  metrics = site.data?.metrics;
  total_cites = 0;
  first_author_count = 0;
  const items1 = entriesOf(pubs);
  for (const p of items1) {
    total_cites = Number(total_cites ?? 0) + Number(p?.citation_count ?? 0);
    if (p?.author_role === 'first' || p?.author_role === 'cofirst') {
      first_author_count = Number(first_author_count ?? 0) + Number(1);
    }
  }
  output += `<!-- ======================================================================
     Masthead
     ====================================================================== -->
<section class="about-hero">
  <div class="shell about-hero__inner">
    <div>
      <p class="hero__eyebrow" style="margin-bottom:26px">
        <span class="dot" aria-hidden="true"></span>
        <span data-zh>学术主页</span>
        <span data-en>Research profile</span>
      </p>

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

      <p class="about-hero__role">
        <span data-zh>${P?.role?.zh ?? ''}</span>
        <span data-en>${P?.role?.en ?? ''}</span>
        <br>
        <span data-zh>${P?.affiliation?.zh ?? ''}，导师：<a href="${P?.advisor?.url ?? ''}" target="_blank" rel="noopener">${P?.advisor?.zh ?? ''}</a></span>
        <span data-en>${P?.affiliation?.en ?? ''}. Advisor: <a href="${P?.advisor?.url ?? ''}" target="_blank" rel="noopener">${P?.advisor?.en ?? ''}</a></span>
      </p>
    </div>

    <figure class="about-portrait">
      <picture>
        <source type="image/webp" srcset="/img/Kannmu-Avatar.webp">
        <img src="/img/Kannmu-Avatar.jpg"
             alt="${about_zh ? `范林涵的照片` : `Portrait of Linhan Fan`}" width="320" height="401" loading="eager" decoding="async" fetchpriority="high">
      </picture>
      <figcaption>
        <span data-zh>涵无 · 拍照的那天在山里</span>
        <span data-en>Kannmu · somewhere above the treeline</span>
      </figcaption>
    </figure>
  </div>

  <div class="shell">
    <div class="about-links">`;
  const items2 = entriesOf(P?.links);
  for (const link of items2) {
    output += `<a href="${link?.url ?? ''}" ${!(link?.url ?? []).includes('mailto') ? `target="_blank" rel="noopener"` : ''}>
        ${
          link?.key === 'scholar' || link?.key === 'orcid' || link?.key === 'github'
            ? `${renderSiteContentIconHtml(
                {},
                {
                  name: link?.key,
                  size: 16,
                },
              )}`
            : ''
        }${
          link?.key === 'email'
            ? `${renderSiteContentIconHtml(
                {},
                {
                  name: 'mail',
                  size: 16,
                },
              )} ${about_zh ? `邮箱` : `Email`}`
            : link?.key === 'zhihu' && about_zh === false
              ? `Zhihu`
              : `${escapeHtml(link?.label)}`
        }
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

    <!-- Sticky index -->
    <nav class="about-index" aria-label="${about_zh ? `页面章节` : `On this page`}">`;
  const items3 = entriesOf(P?.sections);
  for (const s of items3) {
    output += `<a href="#${s?.id ?? ''}" data-target="${s?.id ?? ''}">
        <i aria-hidden="true"></i>
        <span data-zh>${s?.zh ?? ''}</span><span data-en>${s?.en ?? ''}</span>
      </a>`;
  }
  output += `</nav>

    <div class="about-main">

      <!-- 01 · Overview ------------------------------------------------- -->
      <section id="overview" tabindex="-1">
        <div class="sec-head">
          <p class="sec-label"><b>01</b> <span data-zh>概述</span><span data-en>Overview</span></p>
          <h2 class="sec-title">
            <span data-zh>人机交互研究概览</span>
            <span data-en>Research overview</span>
          </h2>
        </div>

        <div class="statement">`;
  const items4 = entriesOf(P?.statement);
  for (const para of items4) {
    output += `<p data-zh>${para?.zh ?? ''}</p>
          <p data-en>${para?.en ?? ''}</p>`;
  }
  output += `</div>
      </section>

      <!-- 02 · Research -------------------------------------------------- -->
      <section id="research" tabindex="-1">
        <div class="sec-head">
          <p class="sec-label"><b>02</b> <span data-zh>研究主题</span><span data-en>Research topics</span></p>
          <h2 class="sec-title">
            <span data-zh>研究主题</span>
            <span data-en>Research topics</span>
          </h2>
          <p class="sec-lede">
            <span data-zh>部分主题链接到我担任第一作者或共同第一作者的代表性论文。</span>
            <span data-en>Some topics link to selected papers where I’m first or co-first author.</span>
          </p>
        </div>

        <div class="area-list">`;
  const items5 = entriesOf(P?.research);
  for (const area of items5) {
    output += `<article class="area">
            <div class="area__no">${area?.index ?? ''}</div>
            <div>
              <h3>
                <span data-zh>${area?.title?.zh ?? ''}</span>
                <span data-en>${area?.title?.en ?? ''}</span>
                <span class="area__tag" aria-hidden="true">${escapeHtml(area?.tag?.[about_lang])}</span>
              </h3>
              <p data-zh>${area?.summary?.zh ?? ''}</p>
              <p data-en>${area?.summary?.en ?? ''}</p>
              <div class="area__foot">`;
    const items6 = entriesOf(area?.keywords?.[about_lang]);
    for (const kw of items6) {
      output += `<span class="chip">${escapeHtml(kw)}</span>`;
    }
    const items7 = entriesOf(area?.related);
    for (const rel of items7) {
      rel_pub = (pubs ?? []).filter((item) => item?.id === rel)?.[0];
      if (!rel_pub?.doi) {
        continue;
      }
      if (rel_pub?.author_role === 'first' || rel_pub?.author_role === 'cofirst') {
        rel_venue = fallback(rel_pub?.venue_short, rel_pub?.venue);
        output += `<a class="chip chip--teal" lang="en" href="https://doi.org/${escapeHtml(rel_pub?.doi)}"
                  aria-label="${escapeHtml(rel_venue)}: ${escapeHtml(rel_pub?.title)}" title="${escapeHtml(rel_pub?.title)}"><span aria-hidden="true">↗</span> ${escapeHtml(rel_venue)}</a>`;
      }
    }
    output += `</div>
            </div>
          </article>`;
  }
  output += `</div>

        <div class="cv-col about-research-block" id="projects">
          <h3><span data-zh>科研项目</span><span data-en>Research projects</span></h3>
          <div class="tl">`;
  const items8 = entriesOf(P?.projects);
  for (const project of items8) {
    output += `<article class="tl__item${project?.current ? ` is-current` : ''}">
              <div class="tl__top">
                <h4><span data-zh>${escapeHtml(project?.title?.zh)}</span><span data-en>${escapeHtml(project?.title?.en)}</span></h4>
                <span class="tl__period">
                  <span data-zh>${escapeHtml(project?.period)}</span><span data-en>${escapeHtml(project?.period_en)}</span>
                </span>
              </div>
              <p class="tl__detail">
                <strong><span data-zh>${escapeHtml(project?.funding?.zh)}</span><span data-en>${escapeHtml(project?.funding?.en)}</span></strong><br>
                <span data-zh>${escapeHtml(project?.detail?.zh)}</span><span data-en>${escapeHtml(project?.detail?.en)}</span>
              </p>
            </article>`;
  }
  output += `</div>
        </div>

        <!-- Tools and open-source projects -->
        <div class="about-research-block">
          <p class="sec-label" style="margin-bottom:18px">
            <b>▸</b> <span data-zh>研究工具与开源项目</span><span data-en>Tools &amp; open-source projects</span>
          </p>
          <div class="built-grid">`;
  const items9 = entriesOf(P?.built);
  for (const item of items9) {
    built_href = item?.href;
    if (about_zh && item?.href_zh) {
      built_href = item?.href_zh;
    } else if ((item?.href ?? []).includes('/tools/')) {
      built_id = String(item?.href ?? '')
        .split('/')
        .filter(Boolean)
        ?.at(-1);
      built_tool = (site.data?.tools?.tools ?? []).filter((item) => item?.id === built_id)?.[0];
      if (built_tool) {
        built_href = '';
        built_href += `${renderToolPathHtml(
          {
            site,
          },
          {
            tool: built_tool,
            lang: page.lang,
          },
        )}`;
      }
    }
    if (built_href) {
      if (!(item?.href ?? []).includes('http')) {
        built_href = built_href;
      }
      output += `<a class="built" href="${escapeHtml(built_href)}"${(item?.href ?? []).includes('http') ? ` target="_blank" rel="noopener"` : ''}>
            `;
    } else {
      output += `
              <article class="built">
            `;
    }
    output += `
              <h4>
                <span data-zh>${item?.title?.zh ?? ''}</span><span data-en>${item?.title?.en ?? ''}</span>
                ${built_href ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>` : ''}
              </h4>
              <p data-zh>${item?.detail?.zh ?? ''}</p>
              <p data-en>${item?.detail?.en ?? ''}</p>
            ${built_href ? `</a>` : `</article>`}`;
  }
  output += `</div>
        </div>
      </section>

      <!-- 03 · News ----------------------------------------------------- -->
      <section id="news" tabindex="-1">
        <div class="sec-head">
          <p class="sec-label"><b>03</b> <span data-zh>最近动态</span><span data-en>News</span></p>
          <h2 class="sec-title">
            <span data-zh>论文与会议动态</span>
            <span data-en>Papers &amp; conference activity</span>
          </h2>
        </div>

        <div class="news-list">`;
  const items10 = entriesOf(P?.news);
  for (const n of items10) {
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
      <section id="publications" tabindex="-1">
        <div class="sec-head">
          <p class="sec-label"><b>04</b> <span data-zh>论文</span><span data-en>Publications</span></p>
          <h2 class="sec-title" id="sp-about-publications">
            <span data-zh>论文与引用</span>
            <span data-en>Publications &amp; citations</span>
          </h2>
          <p class="sec-lede">
            <span data-zh>共 <strong data-metric="works">${sizeOf(pubs) ?? ''}</strong> 篇论文，其中第一或共同第一作者 <strong>${first_author_count ?? ''}</strong> 篇。Crossref 引用共 <strong data-metric="citations">${total_cites ?? ''}</strong> 次。</span>
            <span data-en><strong data-metric="works">${sizeOf(pubs) ?? ''}</strong> publications, including <strong>${first_author_count ?? ''}</strong> as first or co-first author. <strong data-metric="citations">${total_cites ?? ''}</strong> Crossref citations.</span>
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
              <span data-zh>全部</span><span data-en>All</span>
            </button>
            <button class="pub-filter" data-filter="first" aria-pressed="false">
              <span data-zh>第一 / 共同第一作者</span><span data-en>First / co-first author</span>
            </button>
            <button class="pub-filter" data-filter="journal" aria-pressed="false"><span data-zh>期刊</span><span data-en>Journals</span></button>
            <button class="pub-filter" data-filter="conference" aria-pressed="false"><span data-zh>会议</span><span data-en>Conferences</span></button>
            <button class="pub-filter" data-filter="gaze" aria-pressed="false"><span data-zh>眼动</span><span data-en>Eye tracking</span></button>
            <button class="pub-filter" data-filter="bci" aria-pressed="false"><span data-zh>脑机接口</span><span data-en>Brain–computer interfaces</span></button>
          </div>
          <p class="micro" style="margin:0" role="status" aria-atomic="true">
            <span data-pub-count>${sizeOf(pubs) ?? ''}</span>
            <span data-zh> 篇</span><span data-en> entries</span>
          </p>
        </div>

        <div class="pub-list" data-publist data-orcid="${escapeHtml(P?.identifiers?.orcid)}">
          <template>
            <article class="pub" data-role="coauthor">
              <div class="pub__year"></div>
              <div class="pub__main">
                <h3 class="pub__title"><a target="_blank" rel="noopener"></a></h3>
                <div class="pub__venue">
                  <span class="j"></span>
                  <span data-citation hidden>
                    <span data-zh>Crossref 引用 <b data-citation-value></b> 次</span>
                    <span data-en><b data-citation-value></b> Crossref citations</span>
                  </span>
                </div>
                <p class="pub__badges">
                  <span class="chip chip--teal"><span data-zh>ORCID 新收录</span><span data-en>New on ORCID</span></span>
                </p>
              </div>
            </article>
          </template>`;
  const items11 = entriesOf(pubs_sorted);
  for (const p of items11) {
    output += `<article class="pub" id="${p?.id ?? ''}"
            data-year="${p?.year ?? ''}"
            data-type="${p?.type ?? ''}"
            data-role="${p?.author_role ?? ''}"
            data-topics="${escapeHtml((p?.topics ?? []).join('|'))}"
            data-doi="${escapeHtml(p?.doi)}">

            <div class="pub__year">${p?.year ?? ''}</div>

            <div class="pub__main">
              <h3 class="pub__title">
                <a lang="en" hreflang="en" href="https://doi.org/${escapeHtml(p?.doi)}" target="_blank" rel="noopener">${escapeHtml(p?.title)}</a>
              </h3>

              <p class="pub__authors">`;
    author_list = String(p?.authors ?? '')
      .split(' ; ')
      .filter(Boolean);
    const items12 = entriesOf(author_list);
    for (const [index12, a] of items12.entries()) {
      const loop12 = {
        index0: index12,
        index: index12 + 1,
        first: index12 === 0,
        last: index12 === items12.length - 1,
      };
      output += `${a === p?.self_name ? `<b>${escapeHtml(a)}</b>` : `${escapeHtml(a)}`}${!loop12.last ? `, ` : ''}`;
    }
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
        output += `<span class="chip chip--accent"><span data-zh>第一作者</span><span data-en>First author</span></span>`;
        break;
      case 'cofirst':
        output += `<span class="chip chip--accent"><span data-zh>共同第一作者</span><span data-en>Co-first author</span></span>`;
    }
    output += `${p?.type === 'conference' ? `<span class="chip chip--teal"><span data-zh>会议</span><span data-en>Conference</span></span>` : ''}`;
    const items13 = entriesOf(p?.topics).slice(0, 3);
    for (const t of items13) {
      topic = P?.publication_topics?.[t];
      output += `${topic ? `<span class="chip">${escapeHtml(topic?.[about_lang])}</span>` : ''}`;
    }
    output += `</div>

              <div class="pub__actions">
                <a class="pub-act" href="https://doi.org/${escapeHtml(p?.doi)}" target="_blank" rel="noopener">DOI ↗</a>
                <a class="pub-act" href="https://scholar.google.com/scholar?q=${encodeURIComponent(p?.title ?? '') ?? ''}" target="_blank" rel="noopener">Google Scholar</a>
                <button class="pub-act pub-act--ghost" type="button" disabled
                  data-copy="#cite-${p?.id ?? ''}"
                  data-copied="${about_zh ? `已复制 BibTeX` : `BibTeX copied`}">${about_zh ? `复制 BibTeX` : `Copy BibTeX`}</button>
              </div>`;
    publication_note = p?.note;
    if (!about_zh) {
      publication_note = P?.publication_notes_en?.[p?.id];
    }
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
    entry_type = '';
    entry_type += `${p?.type === 'conference' ? `inproceedings` : `article`}`;
    venue_key = '';
    venue_key += `${p?.type === 'conference' ? `booktitle` : `journal`}`;
    bibtex = '';
    bibtex += `@${entry_type ?? ''}{ ${p?.id ?? ''},
  title     = { ${p?.title ?? ''} },
  author    = { ${String(p?.authors ?? '').replaceAll(' ; ', ' and ') ?? ''} },
  ${venue_key ?? ''} = { ${p?.venue ?? ''} },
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
          <span data-zh>这个筛选下暂无条目。</span><span data-en>No matching publications.</span>
        </p>

      </section>

      <!-- 05 · CV ------------------------------------------------------- -->
      <section id="cv" tabindex="-1">
        <div class="sec-head">
          <p class="sec-label"><b>05</b> <span data-zh>履历</span><span data-en>Curriculum Vitae</span></p>
          <h2 class="sec-title">
            <span data-zh>教育与经历</span>
            <span data-en>Education &amp; experience</span>
          </h2>
        </div>

        <div class="cv-grid">
          <div class="cv-col">
            <h3><span data-zh>教育</span><span data-en>Education</span></h3>
            <div class="tl">`;
  const items14 = entriesOf(P?.education);
  for (const e of items14) {
    output += `<div class="tl__item ${e?.current ? `is-current` : ''}">
                <div class="tl__top">
                  <h4><span data-zh>${e?.institution?.zh ?? ''}</span><span data-en>${e?.institution?.en ?? ''}</span></h4>
                  <span class="tl__period">
                    <span data-zh>${e?.period ?? ''}</span><span data-en>${e?.period_en ?? ''}</span>
                  </span>
                </div>
                <p class="tl__detail">
                  <span data-zh>${e?.detail?.zh ?? ''}</span><span data-en>${e?.detail?.en ?? ''}</span>
                </p>
                <span class="tl__loc">
                  <span data-zh>${e?.location?.zh ?? ''}</span><span data-en>${e?.location?.en ?? ''}</span>
                </span>
              </div>`;
  }
  output += `</div>
          </div>

          <div class="cv-col">
            <h3><span data-zh>经历</span><span data-en>Experience</span></h3>
            <div class="tl">`;
  const items15 = entriesOf(P?.experience);
  for (const x of items15) {
    output += `<div class="tl__item ${x?.current ? `is-current` : ''}">
                <div class="tl__top">
                  <h4>
                    <span data-zh>${x?.role?.zh ?? ''}</span><span data-en>${x?.role?.en ?? ''}</span>
                  </h4>
                  <span class="tl__period">
                    <span data-zh>${x?.period ?? ''}</span><span data-en>${x?.period_en ?? ''}</span>
                  </span>
                </div>
                <p class="tl__detail">
                  <strong><span data-zh>${x?.organization?.zh ?? ''}</span><span data-en>${x?.organization?.en ?? ''}</span></strong><br>
                  <span data-zh>${x?.detail?.zh ?? ''}</span><span data-en>${x?.detail?.en ?? ''}</span>
                </p>
              </div>`;
  }
  output += `</div>
          </div>
        </div>
      </section>

      <!-- 06 · Honors --------------------------------------------------- -->
      <section id="awards" tabindex="-1">
        <div class="sec-head">
          <p class="sec-label"><b>06</b> <span data-zh>荣誉</span><span data-en>Honors</span></p>
          <h2 class="sec-title">
            <span data-zh>获奖与荣誉</span>
            <span data-en>Awards &amp; honors</span>
          </h2>
        </div>

        <div class="award-list">`;
  const items16 = entriesOf(P?.awards);
  for (const a of items16) {
    output += `<div class="award">
            <span class="award__year">${a?.year ?? ''}</span>
            <p class="award__title">
              <span data-zh>${a?.title?.zh ?? ''}</span><span data-en>${a?.title?.en ?? ''}</span>
            </p>
          </div>`;
  }
  output += `</div>
      </section>

      <!-- 07 · Toolkit -------------------------------------------------- -->
      <section id="skills" tabindex="-1">
        <div class="sec-head">
          <p class="sec-label"><b>07</b> <span data-zh>技能</span><span data-en>Toolkit</span></p>
          <h2 class="sec-title">
            <span data-zh>工程与研究技能</span>
            <span data-en>What I build with</span>
          </h2>
        </div>

        <div class="skill-groups">`;
  const items17 = entriesOf(P?.skills);
  for (const group of items17) {
    output += `<div class="skill-group">
            <h4>
              <span data-zh>${group?.label?.zh ?? ''}</span><span data-en>${group?.label?.en ?? ''}</span>
            </h4>
            <div class="skill-tags">`;
    const items18 = entriesOf(group?.items);
    for (const item of items18) {
      output += `<span>${item ?? ''}</span>`;
    }
    output += `</div>
          </div>`;
  }
  output += `</div>

        <div class="aside-note">
          <p class="sec-label" style="margin-bottom:14px">
            <b>▸</b> <span data-zh>其他</span><span data-en>Elsewhere</span>
          </p>
          <p data-zh>${P?.beyond?.zh ?? ''}</p>
          <p data-en>${P?.beyond?.en ?? ''}</p>
        </div>
      </section>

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
        <p class="sec-label" style="color:rgba(255,255,255,.42);margin-bottom:16px">
          <b>08</b> <span data-zh>联系</span><span data-en>Contact</span>
        </p>
        <h2 id="contact" tabindex="-1">
          <span data-zh>联系合作</span>
          <span data-en>Work with me</span>
        </h2>
        <p data-zh>${P?.contact?.zh ?? ''}</p>
        <p data-en>${P?.contact?.en ?? ''}</p>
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
        <a href="https://orcid.org/${P?.identifiers?.orcid ?? ''}" target="_blank" rel="noopener">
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
