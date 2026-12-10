import renderLocaleSwitchHtml from './locale-switch.js';
import renderUiIconHtml from './ui-icon.js';
import { entriesOf, escapeHtml } from '../lib/format.js';
export default function renderStrataCourtsHtml({ page, site } = {}) {
  let chip_label, game, games_path, guide_path, sections, t;
  let output = '';
  game = site.data?.[page.game_id];
  t = game?.[page.lang];
  chip_label = 1;
  if (page.lang === 'zh-CN') {
    chip_label = 2;
  }
  games_path = '/games/';
  if (page.lang === 'zh-CN') {
    games_path = '/zh/games/';
  }
  guide_path = String(page.url ?? '') + 'guide/';
  output += `<main id="game" class="stage" data-state="loading" data-session="title" data-locked="false" data-touch="false" aria-label="${escapeHtml(t?.title)}">
  <div class="game-scene">
  <canvas id="city" tabindex="-1" aria-label="${escapeHtml(t?.canvas)}">${escapeHtml(t?.canvas)}</canvas>

  <div id="start-screen" class="title-screen">
    <nav class="site-links" aria-label="${escapeHtml(t?.title)}">
      <a class="action glass" href="${games_path ?? ''}">${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'arrow-left',
        },
      )}${escapeHtml(t?.games)}</a>
      <a class="action glass" href="${guide_path ?? ''}" data-guide-link>${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'book-open',
        },
      )}${escapeHtml(t?.controls)}</a>
      ${renderLocaleSwitchHtml(
        {
          page,
          site,
        },
        {
          class: 'action glass locale',
        },
      )}
    </nav>
    <div class="title-panel">
      <h1 id="game-name" class="brand">${escapeHtml(t?.title)}</h1>
      <div class="start-actions">
        <button class="enter-scene" id="start-game" type="button" aria-label="${escapeHtml(t?.start)}" disabled></button>
        <div class="notice">
          <p id="status" role="status">${escapeHtml(t?.status?.loading)}</p>
          <button class="action glass" id="retry" type="button" hidden>${renderUiIconHtml(
            {
              site,
            },
            {
              name: 'refresh-cw',
            },
          )}${escapeHtml(t?.status?.retry)}</button>
          <noscript><p>${escapeHtml(t?.javascript)}</p></noscript>
        </div>
      </div>
    </div>
  </div>

  <div id="stick" class="stick" aria-hidden="true"><span></span></div>
  <div id="play-hud" class="hud" inert>
    <div class="hud-actions">
      <button class="action glass" id="toggle-map" type="button" aria-label="${escapeHtml(t?.map)}" title="${escapeHtml(t?.map)}" aria-controls="stage-atlas" aria-expanded="false" aria-keyshortcuts="M">
        ${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'map',
          },
        )}
      </button>
      <button class="action glass" id="pause-game" type="button" aria-label="${escapeHtml(t?.pause)}" title="${escapeHtml(t?.pause)}" aria-keyshortcuts="Escape" aria-haspopup="dialog" aria-controls="pause-menu">
        ${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'pause',
          },
        )}
      </button>
    </div>

    <div class="hud-left">
      <dl class="render-perf glass" id="render-perf" aria-label="${escapeHtml(t?.performance?.title)}">
        <dt>FPS</dt><dd id="render-fps">&ndash;</dd>
        <dt>${escapeHtml(t?.performance?.modules)}</dt><dd id="render-modules">&ndash;</dd>
        <dt>${escapeHtml(t?.performance?.calls)}</dt><dd id="render-calls">&ndash;</dd>
      </dl>
      <aside id="stage-atlas" class="atlas glass" aria-labelledby="atlas-name" hidden>
        <div class="atlas-head">
          <h2 id="atlas-name">${escapeHtml(t?.map)}</h2>
          <div class="bearing">
            <span class="sr-only">${escapeHtml(t?.compass)}:</span>
            <span id="bearing-value"></span>
          </div>
        </div>
        <canvas id="map" width="150" height="150" role="img" aria-label="${escapeHtml(t?.mapCanvas)}" aria-describedby="plan-description">${escapeHtml(t?.mapCanvas)}</canvas>
        <p class="sr-only" id="plan-description">${escapeHtml(t?.mapDescription)}</p>
        <dl class="location"><dt class="sr-only">${escapeHtml(t?.altitude)}</dt><dd id="altitude"></dd></dl>
      </aside>
    </div>
    <div class="inspect-strip">
      <pre id="game-debug" class="game-debug glass" hidden>&ndash;</pre>
      <div id="inspect-live" class="inspect-live glass" hidden></div>
    </div>

    <p id="control-hint" class="control-hint" role="status"></p>
    <div class="touch-actions walk-actions" role="group" aria-label="${escapeHtml(t?.ground)}">
      <button class="action glass" id="sprint" type="button" aria-pressed="false">${escapeHtml(t?.sprint)}</button>
      <button class="action glass" id="crouch" type="button" aria-pressed="false">${escapeHtml(t?.crouch)}</button>
    </div>
  </div>

  <dialog id="pause-menu" aria-labelledby="pause-title" closedby="none">
    <header class="pause-head">
      <h1 id="pause-title">${escapeHtml(t?.paused)}</h1>
      <button class="action primary" id="resume-game" type="button" autofocus>
        ${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'play',
          },
        )}${escapeHtml(t?.resume)}
      </button>
    </header>
    <div class="pause-body">
    <div class="pause-actions">
      <a class="action glass" id="manual" href="${guide_path ?? ''}" data-guide-link>${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'book-open',
        },
      )}${escapeHtml(t?.controls)}</a>
      <a class="action glass" href="${games_path ?? ''}">${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'arrow-left',
        },
      )}${escapeHtml(t?.games)}</a>
      ${renderLocaleSwitchHtml(
        {
          page,
          site,
        },
        {
          class: 'action glass locale',
        },
      )}
    </div>
        <details id="seed-options" class="seed-options">
          <summary class="action glass">${escapeHtml(t?.seedOptions)}${renderUiIconHtml(
            {
              site,
            },
            {
              name: 'chevron-down',
            },
          )}</summary>
          <form id="seed-form" class="seed-form glass" method="get" action="${page.url ?? ''}">
            <label for="seed">${escapeHtml(t?.seedLabel)}</label>
            <div class="seed-row">
              <input type="text" id="seed" name="seed" maxlength="48" spellcheck="false" autocapitalize="off" dir="auto">
              <button type="submit" class="action primary">${escapeHtml(t?.open)}</button>
            </div>
          </form>
        </details>
    <div class="plan-setting">
      <label for="map-layer">${escapeHtml(t?.mapLayer)}</label>
      <select id="map-layer"><option value="">${escapeHtml(t?.planFollow)}</option></select>
    </div>
    <div class="inspect-mode">
      <label for="inspect-sdf">${escapeHtml(t?.inspect?.label)}</label>
      <select id="inspect-sdf" aria-describedby="inspect-legend">`;
  const items1 = entriesOf(game?.renderViews);
  for (const group of items1) {
    if (group?.modes) {
      output += `
            <optgroup label="${escapeHtml(t?.inspect?.groups?.[group?.group])}">`;
      const items2 = entriesOf(group?.modes);
      for (const mode of items2) {
        output += `
                <option value="${mode?.key ?? ''}" data-mode="${mode?.id ?? ''}">${escapeHtml(mode?.name?.[page.lang])}</option>`;
      }
      output += `
            </optgroup>`;
    } else {
      output += `
            <option value="${group?.key ?? ''}" data-mode="${group?.id ?? ''}">${escapeHtml(group?.name?.[page.lang])}</option>`;
    }
  }
  output += `
      </select>
      <div id="inspect-legend" hidden></div>
    </div>
    <label class="inspect-setting"><input type="checkbox" id="soundscape"> ${escapeHtml(t?.soundscape)}</label>
    <label class="inspect-setting" for="diagnostics-toggle">
      <input type="checkbox" id="diagnostics-toggle" aria-controls="game-diagnostics">
      <span id="diagnostics-label">${escapeHtml(t?.diagnostics?.title)}</span>
    </label>
    <section id="game-diagnostics" class="diagnostics" aria-labelledby="diagnostics-label" hidden>
      <div class="diagnostics-actions">
        <button id="diagnostics-probe" class="action glass" type="button" disabled>${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'focus',
          },
        )}${escapeHtml(t?.diagnostics?.sample)}</button>
        <button id="diagnostics-export" class="action glass" type="button" disabled>${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'download',
          },
        )}${escapeHtml(t?.diagnostics?.export)}</button>
      </div>
      <p id="diagnostics-status" role="status"></p>
      `;
  sections = 'model,columns,world,render'.split(',').filter(Boolean);
  const items3 = entriesOf(sections);
  for (const [index3, name] of items3.entries()) {
    const loop3 = {
      index0: index3,
      index: index3 + 1,
      first: index3 === 0,
      last: index3 === items3.length - 1,
    };
    output += `
        <details id="diagnostics-${name ?? ''}"${loop3.first ? ` open` : ''}>
          <summary>${escapeHtml(t?.diagnostics?.sections?.[name])}</summary>
          <div class="diagnostics-content"></div>
        </details>`;
  }
  output += `
    </section>
    </div>
  </dialog>`;
  const items4 = entriesOf(game?.renderViews);
  for (const group of items4) {
    const items5 = entriesOf(group?.modes);
    for (const mode of items5) {
      output += `
      <template id="legend-${mode?.key ?? ''}">
        <figure class="inspect-key">
          <figcaption>${escapeHtml(mode?.name?.[page.lang])}</figcaption>${mode?.note ? `<p>${escapeHtml(mode?.note?.[page.lang])}</p>` : ''}`;
      if (mode?.ramp) {
        output += `
            <div class="inspect-ramp" aria-hidden="true" style="--low:${mode?.ramp?.[0] ?? ''};--mid:${mode?.ramp?.[1] ?? ''};--high:${mode?.ramp?.[2] ?? ''}"></div>
            <ul class="inspect-ticks" role="list">`;
        const items6 = entriesOf(mode?.ticks);
        for (const tick of items6) {
          output += `<li>${escapeHtml(tick)}</li>`;
        }
        output += `</ul>`;
      }
      if (mode?.chips) {
        output += `
            <ul class="inspect-chips" role="list">`;
        const items7 = entriesOf(mode?.chips);
        for (const chip of items7) {
          output += `<li><span class="inspect-swatch" aria-hidden="true" style="--chip:${chip?.[0] ?? ''}"></span>${escapeHtml(chip?.[chip_label])}</li>`;
        }
        output += `
            </ul>`;
      }
      output += `
        </figure>
      </template>`;
    }
  }
  output += `
  </div>
</main>
<script type="application/json" id="words">${JSON.stringify(t ?? null) ?? ''}</script>
`;
  return output;
}
