import { escapeHtml } from '../lib/format.js';
export default function renderGameMachineHeadHtml({page,site}={}) {
  const game=(site.data?.games?.games??[]).find(item=>item.id===page.game_id);
  const base=`/games/${page.game_id}/`;
  const m=game?.machine ?? {};
  return `${m.context?`<link rel="alternate" type="text/plain" title="Game reference" href="${escapeHtml(new URL(base+m.context,site.url).href)}">`:''}${m.data?`<link rel="alternate" type="application/json" title="Game data" href="${escapeHtml(new URL(base+m.data,site.url).href)}">`:''}${m.overview?`<link rel="alternate" type="application/json" title="Game summary" href="${escapeHtml(new URL(base+m.overview,site.url).href)}">`:''}`;
}
