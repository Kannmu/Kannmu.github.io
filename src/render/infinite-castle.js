import renderLocaleSwitchHtml from './locale-switch.js';
import renderUiIconHtml from './ui-icon.js';
import { entriesOf, escapeHtml } from '../lib/format.js';
export default function renderInfiniteCastleHtml({ page, site } = {}) {
  let debug, games_path, guide_path, t;
  let output = '';
  t = site.data?.infinite_castle?.[page.lang];
  debug = t?.words?.debug;
  games_path = '/games/';
  if (page.lang === 'zh-CN') {
    games_path = '/zh/games/';
  }
  guide_path = String(page.url ?? '') + 'guide/';
  output += `<main id="castle" data-session="title" data-mode="walk" data-touch="false" data-locked="false" aria-label="${escapeHtml(page.title)}">
  <div id="scene">
    <canvas id="city" tabindex="-1" aria-label="${escapeHtml(t?.canvas)}">${escapeHtml(t?.canvas)}</canvas>
  </div>

  <div id="title-screen">
    <div class="castle-frame" aria-hidden="true"></div>
    <header class="castle-header">
      <nav class="castle-nav" aria-label="${escapeHtml(t?.navigation)}">
        <a class="castle-action castle-brand" href="${games_path ?? ''}">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><path d="M12 1.5 22.5 12 12 22.5 1.5 12 12 1.5Z" stroke="currentColor"/><path d="M9 7v10M15.5 7 11 12l4.5 5" stroke="currentColor" stroke-width="1.5"/></svg>
          <span>${escapeHtml(t?.games)}</span>
        </a>
        <div class="castle-links">
          <button id="panorama" class="castle-action castle-icon" type="button" aria-label="${escapeHtml(t?.words?.pause_view)}" title="${escapeHtml(t?.words?.pause_view)}" hidden>
            ${renderUiIconHtml(
              {
                site,
              },
              {
                name: 'pause',
                class: 'panorama-pause',
              },
            )}
            ${renderUiIconHtml(
              {
                site,
              },
              {
                name: 'play',
                class: 'panorama-play',
              },
            )}
          </button>
          <a class="castle-action castle-guide" id="manual" href="${guide_path ?? ''}" data-guide-link>
            ${renderUiIconHtml(
              {
                site,
              },
              {
                name: 'book-open',
              },
            )}<span>${escapeHtml(t?.controls)}</span>
          </a>
          ${renderLocaleSwitchHtml(
            {
              page,
              site,
            },
            {
              class: 'castle-action castle-locale',
            },
          )}
        </div>
      </nav>
    </header>

    <div class="castle-title">
      <h1 class="castle-name">${escapeHtml(t?.title_lead)}${t?.title_tail ? ` <span>${escapeHtml(t?.title_tail)}</span>` : ''}</h1>
      <form id="seed-form" class="castle-entry" action="${page.url ?? ''}" method="get" aria-label="${escapeHtml(t?.enter)}">
        <button id="enter" type="submit" class="castle-action castle-primary">
          <span>${escapeHtml(t?.enter)}</span>${renderUiIconHtml(
            {
              site,
            },
            {
              name: 'arrow-up-right',
            },
          )}
        </button>
        <div class="castle-seed">
          <label for="seed">${escapeHtml(t?.seed)}</label>
          <div class="castle-seed-row">
            <input id="seed" name="seed" type="text" dir="auto" maxlength="48" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go">
            <button id="shuffle" class="castle-action castle-icon" type="button" aria-label="${escapeHtml(t?.shuffle)}" title="${escapeHtml(t?.shuffle)}">${renderUiIconHtml(
              {
                site,
              },
              {
                name: 'refresh-cw',
              },
            )}</button>
          </div>
        </div>
      </form>
      <p id="status" class="castle-status" role="status"></p>
      <noscript><p class="castle-status">${escapeHtml(t?.javascript)}</p></noscript>
    </div>
  </div>

  <div id="state-hud">
    <div class="castle-telemetry">
    <dl class="castle-readout">
      <div><dt>${escapeHtml(t?.words?.altitude)}</dt><dd id="altitude">— m</dd></div>
      <div><dt>${escapeHtml(t?.words?.position)}</dt><dd id="position">X — / Z —</dd></div>
    </dl>
    <details id="performance" class="castle-performance">
      <summary aria-keyshortcuts="P">— FPS</summary>
      <pre aria-label="${escapeHtml(t?.words?.performance?.name)}"><code></code></pre>
    </details>
    <div id="inspect-legend" class="castle-inspect-legend" data-mode="lit" hidden></div>
    </div>
    <div class="castle-hud-actions">
      <button id="toggle-mode" class="castle-action castle-mode" type="button" aria-label="${escapeHtml(t?.mode_switch_name)}" aria-pressed="false" aria-keyshortcuts="V M">
        ${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'focus',
            class: 'castle-mode-walk',
          },
        )}${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'plane',
            class: 'castle-mode-fly',
          },
        )}<span id="mode-label">${escapeHtml(t?.words?.walk)}</span>
      </button>
      <button id="debug-toggle" class="castle-action castle-icon" type="button" aria-label="${escapeHtml(debug?.title)}" title="${escapeHtml(debug?.title)}" aria-expanded="false" aria-controls="debug-panel" aria-keyshortcuts="G">
        ${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'code',
          },
        )}
      </button>
      <button id="fullscreen" class="castle-action castle-icon" type="button" aria-label="${escapeHtml(t?.fullscreen)}" title="${escapeHtml(t?.fullscreen)}">
        <svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/></svg>
      </button>
      <button id="pause" class="castle-action castle-icon" type="button" aria-label="${escapeHtml(t?.pause)}" title="${escapeHtml(t?.pause)}" aria-haspopup="dialog" aria-controls="pause-menu">
        <svg class="ui-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M7 5h3v14H7zm7 0h3v14h-3z"/></svg>
      </button>
    </div>
    <aside id="debug-panel" aria-labelledby="debug-title" hidden>
      <h2 id="debug-title">${escapeHtml(debug?.title)}</h2>
      <div class="castle-debug-actions">
        <button id="debug-sample" class="castle-action" type="button" aria-keyshortcuts="O">${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'focus',
          },
        )}${escapeHtml(debug?.sample)}</button>
        <button id="debug-copy" class="castle-action" type="button" disabled>${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'copy',
          },
        )}${escapeHtml(debug?.copy)}</button>
        <button id="debug-capture" class="castle-action" type="button">${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'download',
          },
        )}${escapeHtml(debug?.capture?.save)}</button>
        <button id="capture-cancel" class="castle-action" type="button" hidden>${escapeHtml(debug?.capture?.cancel)}</button>
      </div>
      <progress id="capture-progress" aria-label="${escapeHtml(debug?.capture?.progress)}" hidden></progress>
      <p id="capture-status" role="status"></p>
      <p id="debug-status" role="status"></p>
      <div class="castle-debug-export" hidden>
        <label for="debug-report">${escapeHtml(debug?.report)}</label>
        <textarea id="debug-report" name="debug-report" dir="ltr" rows="5" readonly hidden spellcheck="false" autocapitalize="none"></textarea>
      </div>
      <details id="debug-model" open>
        <summary>${escapeHtml(debug?.sections?.sample)}</summary>
        <div class="castle-debug-detail"></div>
      </details>
      <details id="debug-world">
        <summary>${escapeHtml(debug?.sections?.world)}</summary>
        <div class="castle-debug-detail"></div>
      </details>
      <details id="debug-render">
        <summary>${escapeHtml(debug?.sections?.render)}</summary>
        <div class="castle-debug-detail"></div>
      </details>
    </aside>
    <div class="castle-reticle" aria-hidden="true"></div>
    <p id="notice" class="castle-notice" role="status"></p>
    <div id="stick" aria-hidden="true"><span></span></div>
    <div class="castle-touch" role="group" aria-label="${escapeHtml(t?.touch)}">
      <button id="sprint" type="button" class="castle-action">${escapeHtml(t?.run)}</button>
      <button id="crouch" type="button" class="castle-action">${escapeHtml(t?.crouch)}</button>
      <button id="jump" type="button" class="castle-action">${escapeHtml(t?.jump)}</button>
      <button id="rise" type="button" class="castle-action">${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'arrow-up-to-line',
        },
      )}${escapeHtml(t?.rise)}</button>
      <button id="sink" type="button" class="castle-action">${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'arrow-down-to-line',
        },
      )}${escapeHtml(t?.sink)}</button>
    </div>
  </div>

  <dialog id="pause-menu" class="castle-dialog" aria-labelledby="pause-title">
    <h1 id="pause-title">${escapeHtml(t?.paused)}</h1>
    <div class="castle-dialog-actions">
      <button id="resume" class="castle-action castle-primary" type="button" autofocus>${escapeHtml(t?.resume)}</button>
      <div class="castle-inspection">
        <label for="inspect">${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'focus',
          },
        )}${escapeHtml(t?.inspect)}</label>
        <select id="inspect" name="inspect" class="castle-action">
          `;
  const items1 = entriesOf(t?.inspect_views);
  for (const view of items1) {
    output += `<option value="${escapeHtml(view?.[0])}">${escapeHtml(view?.[1])}</option>`;
  }
  output += `
          `;
  const items2 = entriesOf(t?.inspect_groups);
  for (const group of items2) {
    output += `
            <optgroup label="${escapeHtml(group?.[1]?.label)}">
              `;
    const items3 = entriesOf(group?.[1]?.views);
    for (const view of items3) {
      output += `<option value="${escapeHtml(view?.[0])}">${escapeHtml(view?.[1])}</option>`;
    }
    output += `
            </optgroup>
          `;
  }
  output += `
        </select>
        <div id="inspect-legend-paused" class="castle-inspect-legend" data-mode="lit" hidden></div>
      </div>
      <a class="castle-action" id="manual-pause" href="${guide_path ?? ''}" data-guide-link>${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'book-open',
        },
      )}${escapeHtml(t?.controls)}</a>
      <button id="return-title" class="castle-action" type="button">${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'arrow-left',
        },
      )}${escapeHtml(t?.return_title)}</button>
    </div>
  </dialog>
</main>
<script type="application/json" id="words">${JSON.stringify(t?.words ?? null) ?? ''}</script>
`;
  return output;
}
