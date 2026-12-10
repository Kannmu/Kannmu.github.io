import renderSiteContentArticleDateHtml from './article-date.js';
import renderSiteContentArticleTopicKeysHtml from './article-topic-keys.js';
import renderSiteContentArticleTopicLabelHtml from './article-topic-label.js';
import renderSiteContentArticleTopicSearchHtml from './article-topic-search.js';
import renderSiteContentIconHtml from './icon.js';
import renderUiIconHtml from '../ui-icon.js';
import { byYear, entriesOf, escapeHtml, fallback, formatDate, ordered, sizeOf } from '../../lib/format.js';
export default function renderSiteContentArchiveHtml({ page, site } = {}) {
  let all_posts,
    archive_feed,
    archive_lang,
    archive_position,
    archive_topics,
    archive_zh,
    article_topics,
    chip,
    display_note,
    edition_label,
    edition_url,
    english_editions,
    english_note,
    frequent_chips,
    minor_chips,
    note_blurb,
    row_keys,
    row_topics,
    search_copy,
    topic_count,
    topic_entries,
    topic_keys,
    topic_query,
    year_groups;
  let output = '';
  archive_lang = 'en';
  if (page.lang === 'zh-CN') {
    archive_lang = 'zh';
  }
  archive_zh = false;
  if (archive_lang === 'zh') {
    archive_zh = true;
  }
  all_posts = (site.posts ?? []).filter((entry) => entry?.noindex !== true);
  english_editions = ((site.pages ?? []).filter((item) => item?.lang === 'en') ?? []).filter(
    (entry) => entry?.noindex !== true,
  );
  year_groups = byYear(all_posts);
  topic_entries = '';
  const items1 = entriesOf(all_posts);
  for (const article of items1) {
    article_topics = '';
    article_topics += `${renderSiteContentArticleTopicKeysHtml(
      {
        site,
      },
      {
        tags: article?.tags,
      },
    )}`;
    topic_entries += `${
      [
        ...new Set(
          String(article_topics ?? '')
            .split('|')
            .filter(Boolean),
        ),
      ].join('|') ?? ''
    }|`;
  }
  topic_keys = (
    String(topic_entries ?? '')
      .split('|')
      .filter(Boolean) ?? []
  ).filter((item) => item != null);
  archive_topics = ordered([...new Set(topic_keys)]);
  output += `<section class="sp-station" id="sp-arc-index" data-sp-station="arc-index" data-sp-floor="01" aria-labelledby="archive-title">
  <div class="sp-layer" data-sp-lay="grid2">
    <header class="sp-panel ar-mast">
      <h1 class="ar-display" id="archive-title">${archive_zh ? `文章<em>归档</em>` : `Article <em>archive</em>`}</h1>
      <p class="sp-lede sp-lede--cjk">${archive_zh ? `人机交互、编程、硬件与研究笔记。` : `Notes on human–computer interaction, coding, and hardware.`}</p>
      <div class="sp-rule ar-rule" aria-hidden="true"></div>
      <p class="sp-meta ar-mast__meta">
        <span><b>${sizeOf(all_posts) ?? ''}</b> ${archive_zh ? `篇文章` : sizeOf(all_posts) === 1 ? `article` : `articles`}</span>
        ${sizeOf(year_groups) > 1 ? `<span>${year_groups?.at(-1)?.name ?? ''}–${year_groups?.[0]?.name ?? ''}</span>` : ''}
      </p>
      `;
  if (site.RSS) {
    output += `
      `;
    archive_feed = site.data?.feeds?.[page.lang];
    output += `
      <a class="sp-link ar-feed" href="${archive_feed?.preview ?? ''}">${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'rss',
        },
      )}${archive_zh ? `RSS 订阅` : `RSS feed`}</a>
      `;
  }
  output += `
      ${sizeOf(all_posts) === 0 ? `<p class="ar-empty">${archive_zh ? `暂无文章。` : `No articles yet.`}</p>` : ''}
    </header>

    `;
  if (sizeOf(all_posts) > 0) {
    output += `
    <section class="sp-panel ar-cloud" aria-labelledby="arc-filter-title" data-arc-controls hidden
             data-topic-aliases="${escapeHtml(JSON.stringify(site.data?.article_topics?.aliases ?? null))}"
             data-one="${archive_zh ? `篇文章` : `article`}" data-many="${archive_zh ? `篇文章` : `articles`}"
             data-no-results="${archive_zh ? `没有找到匹配的文章。` : `No matching articles.`}">
      <h2 class="sp-label ar-kicker" id="arc-filter-title">${archive_zh ? `搜索和筛选` : `Search &amp; filter`}</h2>
      <div class="ar-search" role="search">
        <label for="ar-q">${renderSiteContentIconHtml(
          {},
          {
            name: 'search',
            size: 16,
          },
        )} ${archive_zh ? `搜索文章` : `Search articles`}</label>
        <input id="ar-q" type="search" inputmode="search" autocomplete="off" maxlength="120" placeholder="${archive_zh ? `标题或主题` : `Title or topic`}">
      </div>`;
    frequent_chips = '';
    minor_chips = '';
    const items2 = entriesOf(archive_topics);
    for (const topic of items2) {
      if (topic === '') {
        continue;
      }
      topic_count = sizeOf((topic_keys ?? []).filter((key) => key === topic));
      chip = '';
      chip += `<button class="sp-chip ar-chip" type="button" data-arc-filter="${escapeHtml(topic)}" aria-pressed="false">${renderSiteContentArticleTopicLabelHtml(
        {
          site,
        },
        {
          topic: topic,
          lang: archive_lang,
        },
      )}${topic_count > 1 ? `<sup aria-hidden="true">${topic_count ?? ''}</sup>` : ''}</button>`;
      if (topic_count === 1) {
        minor_chips = String(minor_chips ?? '') + String(chip ?? '');
      } else {
        frequent_chips = String(frequent_chips ?? '') + String(chip ?? '');
      }
    }
    output += `<div class="ar-chips" role="group" aria-label="${archive_zh ? `按主题筛选` : `Filter by topic`}">
        <button class="sp-chip ar-chip" type="button" data-arc-filter="*" aria-pressed="true">${archive_zh ? `所有主题` : `All topics`}</button>
        ${frequent_chips ?? ''}
      </div>
      ${
        minor_chips !== ''
          ? `
      <details class="ar-more-topics" data-arc-more>
        <summary>${archive_zh ? `更多主题` : `More topics`}<span class="ar-active-topic" data-arc-active-topic hidden></span></summary>
        <div class="ar-chips" role="group" aria-label="${archive_zh ? `更多主题` : `More topics`}">${minor_chips ?? ''}</div>
      </details>
      `
          : ''
      }
      <p class="sp-meta" role="status" aria-atomic="true" data-arc-status>${sizeOf(all_posts) ?? ''} ${archive_zh ? `篇文章` : sizeOf(all_posts) === 1 ? `article` : `articles`}</p>
      <div class="ar-empty" data-arc-empty hidden>
        <button class="sp-chip ar-chip" type="button" data-arc-reset>${archive_zh ? `清除搜索和筛选` : `Clear search and filters`}</button>
      </div>
    </section>
    `;
  }
  output += `

    `;
  if (sizeOf(year_groups) > 0) {
    output += `
    <nav class="sp-panel ar-years" aria-labelledby="arc-years-title" data-arc-years>
      <h2 class="sp-label ar-kicker" id="arc-years-title">${archive_zh ? `按年份` : `By year`}</h2>
      <div class="ar-years__list">`;
    const items3 = entriesOf(year_groups);
    for (const group of items3) {
      output += `<a class="ar-year" href="#sp-arc-${group?.name ?? ''}" data-arc-year-link="${group?.name ?? ''}">
          <span class="ar-year__num">${group?.name ?? ''}</span>
          <span class="ar-year__n" data-arc-year-label>${sizeOf(group?.items) ?? ''} ${archive_zh ? `篇文章` : sizeOf(group?.items) === 1 ? `article` : `articles`}</span>
          <span class="ar-year__go" aria-hidden="true">↓</span>
        </a>`;
    }
    output += `</div>
    </nav>
    `;
  }
  output += `
  </div>
</section>`;
  archive_position = 0;
  const items4 = entriesOf(year_groups);
  for (const [index4, group] of items4.entries()) {
    const loop4 = {
      index0: index4,
      index: index4 + 1,
      first: index4 === 0,
      last: index4 === items4.length - 1,
    };
    output += `<section class="sp-station" id="sp-arc-${group?.name ?? ''}" data-sp-station="arc-${group?.name ?? ''}"
         data-sp-floor="0${Number(loop4?.index ?? 0) + Number(1)}" aria-labelledby="arc-year-${group?.name ?? ''}" data-arc-station="${group?.name ?? ''}" tabindex="-1">
  <div class="sp-layer" data-sp-lay="year">
    <header class="sp-panel ar-yhead">
      <h2 class="ar-yhead__num" id="arc-year-${group?.name ?? ''}">${group?.name ?? ''}</h2>
      <p class="ar-yhead__meta" data-arc-year-label>${sizeOf(group?.items) ?? ''} ${archive_zh ? `篇文章` : sizeOf(group?.items) === 1 ? `article` : `articles`}</p>
    </header>
    <ul class="sp-panel ar-postcol" role="list">`;
    const items5 = entriesOf(group?.items);
    for (const post of items5) {
      archive_position = Number(archive_position ?? 0) + Number(1);
      english_note = (english_editions ?? []).filter((item) => item?.original_post === post?.url)?.[0];
      display_note = post;
      if (english_note && archive_zh === false) {
        display_note = english_note;
      }
      edition_url = display_note?.url;
      if (display_note?.lang === 'en' && display_note?.translation_key) {
        edition_url = String(edition_url ?? '') + '?lang=en';
      }
      note_blurb = String(fallback(display_note?.description, display_note?.subtitle) ?? '').replace(
        /<[^>]*>/g,
        '',
      );
      row_keys = '';
      row_keys += `${renderSiteContentArticleTopicKeysHtml(
        {
          site,
        },
        {
          tags: post?.tags,
        },
      )}`;
      row_topics = [
        ...new Set(
          String(row_keys ?? '')
            .split('|')
            .filter(Boolean),
        ),
      ];
      topic_query = '';
      topic_query += `${renderSiteContentArticleTopicSearchHtml(
        {
          site,
        },
        {
          tags: post?.tags,
        },
      )}`;
      search_copy = '';
      search_copy += `${post?.title ?? ''} ${post?.subtitle ?? ''} ${post?.description ?? ''} ${english_note?.title ?? ''} ${english_note?.subtitle ?? ''} ${english_note?.description ?? ''} ${(post?.tags ?? []).join(' ') ?? ''} ${topic_query ?? ''}`;
      edition_label = '';
      if (display_note?.note_summary) {
        if (archive_zh) {
          edition_label = '英文摘要';
        } else {
          edition_label = 'English summary';
        }
      } else if (display_note?.lang !== page.lang) {
        if (archive_zh) {
          edition_label = '英文原文';
        } else {
          edition_label = 'Chinese original';
        }
      }
      output += `<li class="ar-row" data-arc-row data-tags="${escapeHtml((row_topics ?? []).join('|'))}" data-arc-search="${escapeHtml(String(search_copy ?? '').replace(/<[^>]*>/g, ''))}"${archive_position > 8 ? ` data-arc-defer` : ''}>
          <a class="ar-row__link" href="${edition_url ?? ''}" hreflang="${escapeHtml(display_note?.lang)}" aria-labelledby="ar-title-${archive_position ?? ''}${edition_label !== '' ? ` ar-edition-${archive_position ?? ''}` : ''}">
            <time datetime="${formatDate(post?.date, '%Y-%m-%d')}">${renderSiteContentArticleDateHtml(
              {
                page,
              },
              {
                date: post?.date,
                short: true,
              },
            )}</time>
            <span class="ar-row__body">
              <span class="ar-row__title" id="ar-title-${archive_position ?? ''}" lang="${escapeHtml(display_note?.lang)}">${escapeHtml(display_note?.title)}</span>
              ${note_blurb !== '' ? `<span class="ar-row__sub" lang="${escapeHtml(display_note?.lang)}">${escapeHtml(note_blurb)}</span>` : ''}
              `;
      if (sizeOf(row_topics) > 0 || edition_label !== '') {
        output += `
              <span class="ar-row__meta">`;
        if (sizeOf(row_topics) > 0) {
          output += `<span class="ar-row__tags">`;
          const items6 = entriesOf(row_topics);
          for (const [index6, topic] of items6.entries()) {
            const loop6 = {
              index0: index6,
              index: index6 + 1,
              first: index6 === 0,
              last: index6 === items6.length - 1,
            };
            output += `${renderSiteContentArticleTopicLabelHtml(
              {
                site,
              },
              {
                topic: topic,
                lang: archive_lang,
              },
            )}${!loop6.last ? `, ` : ''}`;
          }
          output += `</span>`;
        }
        output += `${edition_label !== '' ? `<span class="ar-row__rt" id="ar-edition-${archive_position ?? ''}">${edition_label ?? ''}</span>` : ''}</span>
              `;
      }
      output += `
            </span>
            <span class="ar-row__go" aria-hidden="true">↗</span>
          </a>
        </li>`;
    }
    output += `</ul>
  </div>
</section>`;
  }
  output += `${sizeOf(all_posts) > 0 ? `<script type="module" src="/js/article-archive.mjs?v=${site.asset_versions?.article_archive_js ?? ''}"></script>` : ''}
`;
  return output;
}
