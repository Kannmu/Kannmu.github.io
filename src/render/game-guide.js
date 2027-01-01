import presence from './site-content/kuro.js';
import renderGameIconHtml from './game-icon.js';
import { entriesOf, escapeHtml } from '../lib/format.js';

export default function renderGameGuideHtml({page,site}={},props={}) {
  const id=props.game_id ?? page.game_id;
  const guide=props.guide ?? site.data?.game_guides?.[id];
  const lang=props.lang ?? page.lang ?? 'en';
  const content=guide?.[lang];
  if(!content) return '';
  const title=lang==='zh-CN'?'玩法':'How to play';
  const steps=entriesOf(content.steps);
  return `<details class="game-guide" data-game-guide="${escapeHtml(id)}">
  <summary aria-label="${escapeHtml(title)}" title="${escapeHtml(title)}">${renderGameIconHtml({site},{name:'book-open'})}</summary>
  <div class="game-guide-body">
    ${page.layout==='page'?'':presence('help',lang==='zh-CN')}
    <p>${escapeHtml(content.intro)}</p>
    ${steps.length ? `<ol>${steps.map(step=>`<li>${escapeHtml(step)}</li>`).join('')}</ol>` : ''}
  </div>
</details>`;
}
