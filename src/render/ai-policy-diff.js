import renderToolGuideHtml from './tool-guide.js';
import { entriesOf, escapeHtml, fallback, formatDate, sizeOf } from '../lib/format.js';
export default function renderAiPolicyDiffHtml({ page, site } = {}) {
  let base,
    data_url,
    diff_id,
    doc,
    feed,
    fragment,
    icons,
    line_label,
    locale,
    new_count,
    old_count,
    other_locale,
    previous_scheme,
    provider,
    sign,
    source_scheme,
    source_url,
    summary,
    summary_method,
    title,
    ui;
  let output = '';
  feed = site.data?.ai_policy_diff;
  ui = site.data?.ai_policy_diff_ui?.[page.lang];
  base = '/tools/ai-policy-diff/';
  data_url = String(base ?? '') + 'data.json';
  icons = site.tool_icon_path;
  locale = 'en';
  other_locale = 'zh';
  if (page.lang === 'zh-CN') {
    locale = 'zh';
    other_locale = 'en';
  }
  output += `<div class="pd" data-pd data-pd-results="${escapeHtml(ui?.results)}" data-pd-removed="${escapeHtml(ui?.deleted_line)}" data-pd-added="${escapeHtml(ui?.inserted_line)}">
  <header class="pd-heading">
    <div>
      <p class="pd-kicker"><svg aria-hidden="true"><use href="${icons ?? ''}#pen-line"></use></svg>${ui?.monitor ?? ''}</p>
      <h1>${escapeHtml(page.title)}</h1>
      ${renderToolGuideHtml({
        page,
        site,
      })}
    </div>
    ${
      feed?.snapshotAt
        ? `
      <div class="pd-scan">
        <span>${ui?.latest_snapshot ?? ''}</span>
        <time datetime="${escapeHtml(feed?.snapshotAt)}">${String(String(feed?.snapshotAt ?? '').replaceAll('T', ' ') ?? '').replaceAll('Z', ' UTC') ?? ''}</time>
        ${feed?.cadenceHours ? `<small>${String(ui?.cadence ?? '').replaceAll('%hours%', feed?.cadenceHours) ?? ''}</small>` : ''}
      </div>
    `
        : ''
    }
  </header>

  <dl class="pd-metrics">
    <div><dt>${ui?.changes ?? ''}</dt><dd>${fallback(sizeOf(feed?.events), 0) ?? ''}</dd></div>
    <div><dt><a href="#sources">${ui?.documents ?? ''}</a></dt><dd>${fallback(sizeOf(feed?.documents), 0) ?? ''}</dd></div>
    <div><dt>${ui?.providers ?? ''}</dt><dd>${fallback(sizeOf(feed?.providers), 0) ?? ''}</dd></div>
  </dl>

  <section class="pd-section" id="timeline" aria-labelledby="pd-timeline-heading">
    <div class="pd-section-head">
      <h2 id="pd-timeline-heading">${ui?.timeline ?? ''}</h2>
      <p>${ui?.newest ?? ''}</p>
    </div>
    `;
  if (sizeOf(feed?.events) > 0) {
    output += `
      <form class="pd-filter" role="search" aria-label="${ui?.filter ?? ''}" data-pd-filter hidden>
        <label>
          <span>${ui?.search ?? ''}</span>
          <span class="pd-search"><svg aria-hidden="true"><use href="${icons ?? ''}#search"></use></svg><input type="search" class="kt-field" name="q" placeholder="${escapeHtml(ui?.placeholder)}" maxlength="160" autocomplete="off"></span>
        </label>
        <label>
          <span>${ui?.provider ?? ''}</span>
          <select class="kt-field" name="provider">
            <option value="">${ui?.all_providers ?? ''}</option>
            `;
    const items1 = entriesOf(feed?.providers);
    for (const provider of items1) {
      output += `<option value="${escapeHtml(provider?.id)}">${escapeHtml(provider?.name)}</option>`;
    }
    output += `
          </select>
        </label>
        <label>
          <span>${ui?.category ?? ''}</span>
          <select class="kt-field" name="category">
            <option value="">${ui?.all_categories ?? ''}</option>
            `;
    const items2 = entriesOf(ui?.categories);
    for (const category of items2) {
      output += `<option value="${category?.[0] ?? ''}">${category?.[1] ?? ''}</option>`;
    }
    output += `
          </select>
        </label>
        <label>
          <span>${ui?.event_type ?? ''}</span>
          <select class="kt-field" name="kind">
            <option value="">${ui?.all_types ?? ''}</option>
            `;
    const items3 = entriesOf(ui?.kinds);
    for (const kind of items3) {
      output += `<option value="${kind?.[0] ?? ''}">${kind?.[1] ?? ''}</option>`;
    }
    output += `
          </select>
        </label>
        <button class="kt-button pd-clear" type="reset" aria-label="${ui?.reset ?? ''}" title="${ui?.reset ?? ''}" disabled><svg aria-hidden="true"><use href="${icons ?? ''}#x"></use></svg></button>
      </form>
      <p class="pd-results" role="status" data-pd-status hidden></p>
      <p class="pd-empty" data-pd-empty hidden>${ui?.no_matches ?? ''}</p>
      <ol class="pd-timeline" role="list" data-pd-timeline>
        `;
    const items4 = entriesOf(feed?.events);
    for (const [index4, event] of items4.entries()) {
      const loop4 = {
        index0: index4,
        index: index4 + 1,
        first: index4 === 0,
        last: index4 === items4.length - 1,
      };
      doc = (feed?.documents ?? []).filter((item) => item?.id === event?.documentId)?.[0];
      provider = (feed?.providers ?? []).filter((item) => item?.id === event?.providerId)?.[0];
      title = fallback(fallback(doc?.title?.[locale], doc?.title?.[other_locale]), event?.documentId);
      summary = fallback(event?.summary?.[locale], event?.summary?.[other_locale]);
      summary_method = ui?.summaries?.[event?.summaryMethod];
      source_url = fallback(event?.sourceUrl, doc?.url);
      source_scheme = String(
        String(source_url ?? '')
          .split('://')
          .filter(Boolean)?.[0] ?? '',
      ).toLowerCase();
      previous_scheme = String(
        String(event?.previousSourceUrl ?? '')
          .split('://')
          .filter(Boolean)?.[0] ?? '',
      ).toLowerCase();
      fragment = String(encodeURIComponent(event?.id ?? '') ?? '').replaceAll('+', '%20');
      diff_id = 'pd-diff-' + String(loop4?.index ?? '');
      output += `<li class="pd-entry" id="${escapeHtml(event?.id)}" tabindex="-1" data-pd-event data-provider="${escapeHtml(event?.providerId)}" data-category="${escapeHtml(event?.category)}" data-kind="${escapeHtml(event?.kind)}" data-pd-other="${escapeHtml(doc?.title?.[other_locale])} ${escapeHtml(event?.summary?.[other_locale])}">
            <time class="pd-time" datetime="${escapeHtml(event?.observedAt)}">
              <span>${formatDate(event?.observedAt, '%Y-%m-%d')}</span>
              ${event?.kind === 'observed' ? `<small>${formatDate(event?.observedAt, '%H:%M %Z')}</small>` : ''}
            </time>
            <article class="pd-event" aria-labelledby="pd-title-${loop4?.index ?? ''}">
              <div class="pd-event-top">
                <p class="pd-tags"><strong>${escapeHtml(fallback(provider?.name, event?.providerId))}</strong><span>${ui?.categories?.[event?.category] ?? ''}</span><span class="pd-kind">${ui?.kinds?.[event?.kind] ?? ''}</span></p>
                <a class="pd-permalink" href="#${escapeHtml(fragment)}" title="${ui?.permalink ?? ''}" aria-label="${ui?.permalink ?? ''}: ${escapeHtml(title)}" data-pd-permalink><svg aria-hidden="true"><use href="${icons ?? ''}#link"></use></svg></a>
              </div>
              <h3 id="pd-title-${loop4?.index ?? ''}">${escapeHtml(title)}</h3>
              ${summary ? `<p class="pd-summary">${escapeHtml(summary)}</p>` : ''}
              <div class="pd-evidence">
                ${
                  source_scheme === 'https' || source_scheme === 'http'
                    ? `
                  <a href="${escapeHtml(source_url)}" aria-label="${ui?.current_source ?? ''}: ${escapeHtml(title)}">${ui?.current_source ?? ''}<svg aria-hidden="true"><use href="${icons ?? ''}#arrow-up-right"></use></svg></a>
                `
                    : ''
                }
                ${
                  event?.previousSourceUrl !== source_url
                    ? `
                  ${
                    previous_scheme === 'https' || previous_scheme === 'http'
                      ? `
                    <a href="${escapeHtml(event?.previousSourceUrl)}" aria-label="${ui?.previous_source ?? ''}: ${escapeHtml(title)}">${ui?.previous_source ?? ''}<svg aria-hidden="true"><use href="${icons ?? ''}#arrow-up-right"></use></svg></a>
                  `
                      : ''
                  }
                `
                    : ''
                }
                ${summary_method && summary ? `<span>${summary_method ?? ''}</span>` : ''}
              </div>
              `;
      if (sizeOf(event?.hunks) > 0) {
        output += `
                <details class="pd-diff" data-pd-diff${loop4.first ? ` open` : ''}>
                  <summary>
                    <svg aria-hidden="true"><use href="${icons ?? ''}#chevron-down"></use></svg>
                    <span>${ui?.diff ?? ''}</span>
                    <span class="pd-counts">
                      <span class="pd-plus"><span class="kt-visually-hidden">${ui?.added ?? ''}: </span><span aria-hidden="true">+</span>${fallback(event?.counts?.added, 0) ?? ''}</span>
                      <span class="pd-minus"><span class="kt-visually-hidden">${ui?.removed ?? ''}: </span><span aria-hidden="true">&minus;</span>${fallback(event?.counts?.removed, 0) ?? ''}</span>
                    </span>
                  </summary>
                  <div class="pd-modes" role="group" aria-label="${ui?.diff_mode ?? ''}" data-pd-modes hidden>
                    <button type="button" data-pd-mode="unified" aria-pressed="true" aria-controls="${diff_id ?? ''}">${ui?.unified ?? ''}</button>
                    <button type="button" data-pd-mode="split" aria-pressed="false" aria-controls="${diff_id ?? ''}">${ui?.split ?? ''}</button>
                  </div>
                  <div class="pd-diff-scroll" id="${diff_id ?? ''}" role="region" aria-label="${ui?.diff ?? ''}: ${escapeHtml(title)}" tabindex="0">
                    <table class="pd-table" data-pd-unified>
                      <caption class="kt-visually-hidden">${ui?.unified ?? ''}: ${escapeHtml(title)}</caption>
                      <colgroup><col class="pd-number-col"><col class="pd-number-col"><col class="pd-sign-col"><col></colgroup>
                      <thead><tr><th scope="col" data-pd-before>${ui?.before ?? ''}</th><th scope="col" data-pd-after>${ui?.after ?? ''}</th><th scope="col" colspan="2" class="pd-text-head">${ui?.text ?? ''}</th></tr></thead>
                      `;
        const items5 = entriesOf(event?.hunks);
        for (const hunk of items5) {
          old_count = sizeOf((hunk?.lines ?? []).filter((line) => line?.type !== 'add'));
          new_count = sizeOf((hunk?.lines ?? []).filter((line) => line?.type !== 'remove'));
          output += `<tbody data-pd-hunk>
                          <tr><th class="pd-hunk" scope="rowgroup" colspan="4" data-pd-range>@@ -${hunk?.oldStart ?? ''},${old_count ?? ''} +${hunk?.newStart ?? ''},${new_count ?? ''} @@</th></tr>
                          `;
          const items6 = entriesOf(hunk?.lines);
          for (const line of items6) {
            sign = '';
            line_label = '';
            if (line?.type === 'add') {
              sign = '+';
              line_label = ui?.inserted_line;
            } else if (line?.type === 'remove') {
              sign = '&minus;';
              line_label = ui?.deleted_line;
            }
            output += `<tr class="pd-line--${escapeHtml(line?.type)}" data-pd-line="${escapeHtml(line?.type)}">
                              <td class="pd-number" data-pd-old>${line?.oldNumber ?? ''}</td>
                              <td class="pd-number" data-pd-new>${line?.newNumber ?? ''}</td>
                              <td class="pd-sign" aria-hidden="true">${sign ?? ''}</td>
                              <td class="pd-line-text">${line_label !== '' ? `<span class="kt-visually-hidden">${line_label ?? ''}: </span>` : ''}<pre><code data-pd-text>${escapeHtml(line?.text)}</code></pre></td>
                            </tr>
                          `;
          }
          output += `
                        </tbody>
                      `;
        }
        output += `
                    </table>
                    <div data-pd-split hidden></div>
                  </div>
                </details>
              `;
      }
      output += `
            </article>
          </li>
        `;
    }
    output += `
      </ol>
    `;
  } else {
    output += `
      <p class="pd-empty">${ui?.no_events ?? ''}</p>
    `;
  }
  output += `
  </section>

  <section class="pd-section pd-sources" id="sources" aria-labelledby="pd-sources-heading">
    <div class="pd-section-head">
      <h2 id="pd-sources-heading">${ui?.documents ?? ''}</h2>
      <nav aria-label="${ui?.machine ?? ''}">
        <a href="${data_url ?? ''}">data.json</a>
        <a href="${String(base ?? '') + 'llms.txt'}">llms.txt</a>
      </nav>
    </div>
    `;
  if (sizeOf(feed?.documents) > 0) {
    output += `
      <ul class="pd-source-list" role="list">
        `;
    const items7 = entriesOf(feed?.documents);
    for (const doc of items7) {
      provider = (feed?.providers ?? []).filter((item) => item?.id === doc?.providerId)?.[0];
      title = fallback(fallback(doc?.title?.[locale], doc?.title?.[other_locale]), doc?.id);
      source_scheme = String(
        String(doc?.url ?? '')
          .split('://')
          .filter(Boolean)?.[0] ?? '',
      ).toLowerCase();
      output += `<li>
            <div>
              ${
                source_scheme === 'https' || source_scheme === 'http'
                  ? `<a class="pd-source-title" href="${escapeHtml(doc?.url)}">${escapeHtml(title)}<svg aria-hidden="true"><use href="${icons ?? ''}#arrow-up-right"></use></svg></a>
              `
                  : `<strong class="pd-source-title">${escapeHtml(title)}</strong>`
              }
              <p>${escapeHtml(fallback(provider?.name, doc?.providerId))} &middot; ${ui?.categories?.[doc?.category] ?? ''}</p>
            </div>
            ${
              doc?.snapshotAt && doc?.sha256
                ? `
              <details class="pd-checksum"><summary>${ui?.source_snapshot ?? ''} <time datetime="${escapeHtml(doc?.snapshotAt)}">${formatDate(doc?.snapshotAt, '%Y-%m-%d')}</time></summary><p>SHA-256 <code>${escapeHtml(doc?.sha256)}</code></p></details>
            `
                : doc?.snapshotAt
                  ? `
              <p class="pd-checksum">${ui?.source_snapshot ?? ''} <time datetime="${escapeHtml(doc?.snapshotAt)}">${formatDate(doc?.snapshotAt, '%Y-%m-%d')}</time></p>
            `
                  : ''
            }
          </li>
        `;
    }
    output += `
      </ul>
    `;
  } else {
    output += `
      <p class="pd-empty">${ui?.no_documents ?? ''}</p>
    `;
  }
  output += `
  </section>
</div>
<script type="application/ld+json">{
  "@context": "https://schema.org",
  "@type": "Dataset",
  "name": ${JSON.stringify(page.title ?? null) ?? ''},
  "description": ${JSON.stringify(page.description ?? null) ?? ''},
  "url": ${JSON.stringify(new URL(page.url ?? '', site.url).href) ?? ''},
  "inLanguage": ${JSON.stringify(page.lang ?? null) ?? ''},
  ${feed?.snapshotAt ? `"dateModified": ${JSON.stringify(feed?.snapshotAt ?? null) ?? ''},` : ''}
  "isAccessibleForFree": true,
  "distribution": [{"@type":"DataDownload","encodingFormat":"application/json","contentUrl":${JSON.stringify(new URL(data_url ?? '', site.url).href) ?? ''}}]
}</script>
`;
  return output;
}
