import renderGameGuideHtml from '../game-guide.js';
import renderUiIconHtml from '../game-icon.js';
import { entriesOf, escapeHtml } from '../../lib/format.js';
export default function renderUndercoverPairLabHtml({ page, site } = {}) {
  let c, upl_base, upl_views;
  let output = '';
  c = site.data?.undercover_pair_lab?.[page.lang];
  upl_base = '/games/undercover-pair-lab/';
  output += `<div class="upl" data-upl data-icon-url="${site.game_icon_path ?? '/games/shared/game-icons.svg'}">
  <header class="upl-title">
    <h1>${escapeHtml(c?.title)}</h1>
  </header>
  <fieldset class="upl-mode" data-upl-mode disabled>
    <legend class="kt-visually-hidden">${escapeHtml(c?.mode)}</legend>
    <input type="radio" name="upl-mode" id="upl-mode-play" value="play" checked>
    <label for="upl-mode-play">${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'gamepad-2',
      },
    )}${escapeHtml(c?.play)}</label>
    <input type="radio" name="upl-mode" id="upl-mode-deck" value="deck">
    <label for="upl-mode-deck">${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'images',
      },
    )}${escapeHtml(c?.deck)}</label>
  </fieldset>
  <div data-upl-error hidden></div>`;
  upl_views = 'play,deck'.split(',').filter(Boolean);
  const items1 = entriesOf(upl_views);
  for (const view of items1) {
    output += `
  <section class="upl-workspace" id="upl-${view ?? ''}" data-upl-view="${view ?? ''}"${view === 'deck' ? ` hidden` : ''}>
    <form class="upl-options" data-upl-form="${view ?? ''}" aria-labelledby="upl-${view ?? ''}-options">
      <h2 id="upl-${view ?? ''}-options">${view === 'play' ? `${escapeHtml(c?.game_setup)}` : `${escapeHtml(c?.deck_setup)}`}</h2>
      ${
        view === 'play'
          ? `
      <div class="upl-option-row">
        <div>
          <label class="kt-label" for="upl-players">${escapeHtml(c?.players)}</label>
          <input class="kt-field" id="upl-players" name="players" type="number" min="4" max="12" value="6" required>
        </div>
        <div>
          <label class="kt-label" for="upl-undercovers">${escapeHtml(c?.undercovers)}</label>
          <select class="kt-field" id="upl-undercovers" name="undercovers">
            <option value="1">1</option><option value="2">2</option>
          </select>
        </div>
      </div>
      `
          : ''
      }
      <div>
        <label class="kt-label" for="upl-${view ?? ''}-category">${escapeHtml(c?.topic)}</label>
        <select class="kt-field" id="upl-${view ?? ''}-category" name="category">
          <option value="all">${escapeHtml(c?.all)}</option>
        </select>
      </div>
      <div>
        <label class="kt-label" for="upl-${view ?? ''}-difficulty">${escapeHtml(c?.difficulty)}</label>
        <select class="kt-field" id="upl-${view ?? ''}-difficulty" name="difficulty">
          <option value="mixed">${escapeHtml(c?.mixed)}</option>
          <option value="easy">${escapeHtml(c?.easy)}</option>
          <option value="medium">${escapeHtml(c?.medium)}</option>
          <option value="hard">${escapeHtml(c?.hard)}</option>
        </select>
      </div>
      ${
        view === 'deck'
          ? `
      <div>
        <label class="kt-label" for="upl-rounds">${escapeHtml(c?.rounds)}</label>
        <input class="kt-field" id="upl-rounds" name="rounds" type="number" min="1" value="12" required aria-describedby="upl-capacity">
        <p class="upl-note" id="upl-capacity"></p>
      </div>
      <div>
        <label class="kt-label" for="upl-seed">${escapeHtml(c?.seed)}</label>
        <div class="upl-seed">
          <input class="kt-field" id="upl-seed" name="seed" type="text" pattern="[A-Za-z0-9_\\-]{1,48}" maxlength="48" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="upl-seed-help" data-format="${escapeHtml(c?.seed_format)}">
          <button class="kt-button upl-icon-button" type="button" id="upl-new-seed" title="${escapeHtml(c?.new_seed)}" aria-label="${escapeHtml(c?.new_seed)}">${renderUiIconHtml(
            {
              site,
            },
            {
              name: 'refresh-cw',
            },
          )}</button>
        </div>
        <p class="upl-note" id="upl-seed-help">${escapeHtml(c?.seed_help)}</p>
      </div>
      `
          : ''
      }
      <button class="kt-button kt-button--primary upl-submit" type="submit" disabled>
        ${
          view === 'play'
            ? `${renderUiIconHtml(
                {
                  site,
                },
                {
                  name: 'arrow-left-right',
                },
              )}${escapeHtml(c?.start)}`
            : `${renderUiIconHtml(
                {
                  site,
                },
                {
                  name: 'images',
                },
              )}${escapeHtml(c?.build)}`
        }
      </button>
    </form>
    ${
      view === 'play'
        ? `
      <div class="upl-stage" id="upl-stage" data-stage="ready">
        <div class="upl-private">
          <img class="upl-card-art" width="216" height="192" alt="" src="${String(upl_base ?? '') + 'card-back.svg'}">
          <h2>${escapeHtml(c?.ready)}</h2>
          <p>${escapeHtml(c?.ready_message)}</p>
        </div>
      </div>
    `
        : `
      <div class="upl-deck" aria-labelledby="upl-deck-title">
        <div class="upl-deck-head">
          <h2 id="upl-deck-title">${escapeHtml(c?.empty_deck)}</h2>
          <div class="upl-downloads" id="upl-downloads" hidden>
            <button class="kt-button" type="button" id="upl-json">${renderUiIconHtml(
              {
                site,
              },
              {
                name: 'download',
              },
            )}${escapeHtml(c?.download_json)}</button>
            <button class="kt-button" type="button" id="upl-csv">${renderUiIconHtml(
              {
                site,
              },
              {
                name: 'download',
              },
            )}${escapeHtml(c?.download_csv)}</button>
          </div>
        </div>
        <div class="upl-deck-empty" id="upl-deck-empty">
          <img class="upl-card-art" width="216" height="192" alt="" src="${String(upl_base ?? '') + 'card-back.svg'}">
          <a href="${String(upl_base ?? '') + 'sample-deck.json'}" download>${escapeHtml(c?.sample)}</a>
        </div>
        <ol class="upl-pairs" id="upl-pairs" role="list" hidden></ol>
      </div>
    `
    }
  </section>
  `;
  }
  output += `
  <div id="upl-status" class="kt-visually-hidden" role="status" aria-atomic="true"></div>
  <div class="upl-resources" data-upl-resources>
    ${renderGameGuideHtml({
      page,
      site,
    })}
    <details class="upl-integration">
      <summary>${escapeHtml(c?.game_integration)}</summary>
      <p>${escapeHtml(c?.integration_text)}</p>
      <ul>
        <li><a href="${String(upl_base ?? '') + 'sample-deck.json'}" type="application/json" download>${escapeHtml(c?.sample)}</a></li>
        <li><a href="${String(upl_base ?? '') + 'pairs.json'}" type="application/json" download>${escapeHtml(c?.data)}</a></li>
        <li><a href="${String(upl_base ?? '') + 'sps-dc.pdf'}" type="application/pdf">${escapeHtml(c?.paper)}</a></li>
      </ul>
    </details>
  </div>
  <script type="application/json" id="upl-copy">${JSON.stringify(c?.runtime ?? null) ?? ''}</script>
</div>
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "name": ${JSON.stringify(c?.title ?? null) ?? ''},
  "url": ${JSON.stringify(new URL(page.url ?? '', site.url).href) ?? ''},
  "description": ${JSON.stringify(page.description ?? null) ?? ''},
  "inLanguage": ${JSON.stringify(page.lang ?? null) ?? ''},
  "applicationCategory": "GameApplication",
  "operatingSystem": "Web browser",
  "isAccessibleForFree": true
}
</script>
`;
  return output;
}
