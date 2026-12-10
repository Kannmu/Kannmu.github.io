import renderCatalogEntryHtml from '../catalog-entry.js';
import renderSiteContentArticleDateHtml from './article-date.js';
import renderSiteContentIconHtml from './icon.js';
import renderToolPathHtml from '../tool-path.js';
import renderUiIconHtml from '../ui-icon.js';
import { entriesOf, escapeHtml, fallback, formatDate, sizeOf, truncate } from '../../lib/format.js';
export default function renderSiteContentHomeHtml({ page, site } = {}) {
  let blurb,
    catalog_item,
    catalog_item_copy,
    catalog_item_section,
    catalog_item_updated,
    category,
    copy,
    display_note,
    english_note,
    game_copy,
    game_group,
    game_href,
    group,
    gym_copy,
    gym_group,
    gym_href,
    home_prefix,
    href,
    recent_posts,
    recent_tools,
    subgroup,
    use_zh,
    zh;
  let output = '';
  zh = false;
  home_prefix = '';
  if (page.lang === 'zh-CN') {
    zh = true;
    home_prefix = '/zh';
  }
  output += `<section class="hero" aria-labelledby="home-title">
  <picture class="hero__media" aria-hidden="true">
    <source type="image/webp" srcset="/img/Backgrounds/home-480.webp 480w, /img/Backgrounds/home-720.webp 720w" sizes="100vw">
    <img src="${site['header-img'] ?? ''}" alt="" width="720" height="480" loading="eager" fetchpriority="high" decoding="async">
  </picture>
  <div class="hero__veil" aria-hidden="true"></div>
  <div class="shell">
    <div class="hero__inner"><div>
      <h1 class="hero__title" id="home-title">${zh ? `涵无的博客` : `Kannmu Blog`}</h1>
      <p class="hero__lede">${zh ? `${escapeHtml(site.data?.profile?.home_intro?.zh)}` : `${escapeHtml(site.data?.profile?.home_intro?.en)}`}</p>
      <div class="hero__actions">
        <a class="btn" href="${String(home_prefix ?? '') + '/tools/'}">${renderSiteContentIconHtml(
          {},
          {
            name: 'tools',
          },
        )} ${zh ? `在线工具` : `Browse tools`}</a>
        <a class="btn" href="${String(home_prefix ?? '') + '/games/'}">${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'gamepad-2',
          },
        )} ${zh ? `浏览游戏` : `Browse games`}</a>
        <a class="btn" href="${String(home_prefix ?? '') + '/gyms/'}">${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'compass',
          },
        )} ${zh ? `浏览训练场` : `Gyms`}</a>
        <a class="btn" href="${String(home_prefix ?? '') + '/about/'}">${renderSiteContentIconHtml(
          {},
          {
            name: 'person',
          },
        )} ${zh ? `关于我` : `About me`}</a>
      </div>
    </div></div>
  </div>
</section>

<section class="band band--paper" id="recent-posts" aria-labelledby="recent-posts-title">
  <div class="shell">
    <div class="sec-head sec-head--row">
      <h2 class="sec-title" id="recent-posts-title">${zh ? `最近文章` : `Recent posts`}</h2>
      <a class="link-arrow" href="${String(home_prefix ?? '') + '/archive/'}">${zh ? `查看归档` : `View archive`}</a>
    </div>
    <div class="note-grid">`;
  recent_posts = (site.posts ?? []).filter((entry) => entry?.noindex !== true);
  const items1 = entriesOf(recent_posts).slice(0, 6);
  for (const [index1, post] of items1.entries()) {
    const loop1 = {
      index0: index1,
      index: index1 + 1,
      first: index1 === 0,
      last: index1 === items1.length - 1,
    };
    display_note = post;
    if (!zh) {
      english_note = ((site.pages ?? []).filter((item) => item?.original_post === post?.url) ?? []).filter(
        (entry) => entry?.noindex !== true,
      )?.[0];
      display_note = fallback(english_note, post);
    }
    blurb = String(
      String(
        fallback(fallback(display_note?.description, display_note?.subtitle), display_note?.excerpt) ?? '',
      ).replace(/<[^>]*>/g, '') ?? '',
    ).replace(/[\r\n]/g, '');
    output += `<a class="note-card" href="${display_note?.url ?? ''}" hreflang="${escapeHtml(display_note?.lang)}" aria-labelledby="recent-post-${loop1?.index ?? ''}"${display_note?.note_summary || display_note?.lang !== page.lang ? ` aria-describedby="recent-post-format-${loop1?.index ?? ''}"` : ''}>
          <time datetime="${formatDate(post?.date, '%Y-%m-%d')}">${renderSiteContentArticleDateHtml(
            {
              page,
            },
            {
              date: post?.date,
            },
          )}</time>
          <h3 id="recent-post-${loop1?.index ?? ''}" lang="${escapeHtml(display_note?.lang)}">${escapeHtml(display_note?.title)}</h3>
          ${blurb !== '' ? `<p lang="${escapeHtml(display_note?.lang)}">${escapeHtml(truncate(blurb, 120))}</p>` : ''}${display_note?.note_summary ? `<span class="note-card__tag" id="recent-post-format-${loop1?.index ?? ''}">${zh ? `英文摘要` : `English summary`}</span>` : display_note?.lang !== page.lang ? `<span class="note-card__tag" id="recent-post-format-${loop1?.index ?? ''}">${zh ? `英文原文` : `Chinese original`}</span>` : ''}</a>`;
  }
  output += `${!items1.length ? `<p>${zh ? `暂无文章。` : `No articles yet.`}</p>` : ''}</div>
  </div>
</section>

<section class="band band--paper" id="recent-tools" aria-labelledby="recent-tools-title">
  <div class="shell">
    <div class="sec-head sec-head--row">
      <h2 class="sec-title" id="recent-tools-title">${zh ? `最新工具` : `Recent tools`}</h2>
      <a class="link-arrow" href="${String(home_prefix ?? '') + '/tools/'}">${zh ? `全部工具` : `All tools`}</a>
    </div>
    <div class="note-grid">`;
  recent_tools = [...(site.data?.tools?.tools ?? [])].reverse();
  const items2 = entriesOf(recent_tools).slice(0, 6);
  for (const tool of items2) {
    href = '';
    href += `${renderToolPathHtml(
      {
        site,
      },
      {
        tool: tool,
        lang: page.lang,
      },
    )}`;
    group = (site.data?.tools?.groups ?? []).filter((item) => item?.id === tool?.group)?.[0];
    ({ catalog_item, catalog_item_copy, catalog_item_section, catalog_item_updated } = renderCatalogEntryHtml(
      {
        site,
      },
      {
        entry: tool,
        section: 'tools',
      },
    ));
    copy = catalog_item_copy;
    use_zh = zh;
    if (!copy) {
      use_zh = true;
    }
    subgroup = (group?.subgroups ?? []).filter((item) => item?.id === tool?.subgroup)?.[0];
    category = subgroup?.en;
    if (use_zh) {
      category = subgroup?.name;
    }
    if (zh) {
      copy = copy?.zh;
    }
    output += `<a class="note-card" href="${href ?? ''}"${use_zh && zh === false ? ` lang="zh-CN"` : ''}>
          <span class="note-card__meta">${use_zh ? `${escapeHtml(group?.name)}` : `${escapeHtml(group?.en)}`}</span>
          <h3>${escapeHtml(fallback(copy?.name, tool?.name))}</h3>
          <p>${escapeHtml(truncate(fallback(copy?.description, tool?.description), 120))}</p>
          <span class="note-card__tag">${escapeHtml(fallback(fallback(copy?.purpose, copy?.category), category))}</span>
        </a>`;
  }
  output += `</div>
  </div>
</section>

`;
  if (sizeOf(site.data?.games?.games) > 0) {
    output += `
<section class="band band--paper" id="home-games" aria-labelledby="home-games-title">
  <div class="shell">
    <div class="sec-head sec-head--row">
      <h2 class="sec-title" id="home-games-title">${zh ? `浏览器游戏` : `Browser games`}</h2>
      <a class="link-arrow" href="${String(home_prefix ?? '') + '/games/'}">${zh ? `全部游戏` : `All games`}</a>
    </div>
    <div class="note-grid">`;
    const items3 = entriesOf(site.data?.games?.games).slice(0, 6);
    for (const game of items3) {
      ({ catalog_item, catalog_item_copy, catalog_item_section, catalog_item_updated } = renderCatalogEntryHtml(
        {
          site,
        },
        {
          entry: game,
          section: 'games',
        },
      ));
      game_group = (site.data?.games?.groups ?? []).filter((item) => item?.id === game?.group)?.[0];
      game_copy = catalog_item_copy;
      if (zh) {
        game_copy = game_copy?.zh;
      }
      game_href = '';
      game_href += `${renderToolPathHtml(
        {
          site,
        },
        {
          tool: catalog_item,
          lang: page.lang,
          section: catalog_item_section,
        },
      )}`;
      output += `<a class="note-card" href="${escapeHtml(game_href)}" aria-labelledby="home-game-${escapeHtml(game?.id)}">
          <span class="note-card__meta">${zh ? `${escapeHtml(game_group?.name)}` : `${escapeHtml(game_group?.en)}`}</span>
          <h3 id="home-game-${escapeHtml(game?.id)}">${escapeHtml(fallback(game_copy?.name, catalog_item?.name))}</h3>
          <p>${escapeHtml(truncate(fallback(game_copy?.description, catalog_item?.description), 120))}</p>
        </a>`;
    }
    output += `</div>
  </div>
</section>
`;
  }
  output += `

`;
  if (sizeOf(site.data?.gyms?.gyms) > 0) {
    output += `
<section class="band band--paper" id="home-gyms" aria-labelledby="home-gyms-title">
  <div class="shell">
    <div class="sec-head sec-head--row">
      <h2 class="sec-title" id="home-gyms-title">${zh ? `训练场` : `Gyms`}</h2>
      <a class="link-arrow" href="${String(home_prefix ?? '') + '/gyms/'}">${zh ? `全部训练场` : `All gyms`}</a>
    </div>
    <div class="note-grid">`;
    const items4 = entriesOf(site.data?.gyms?.gyms).slice(0, 6);
    for (const gym of items4) {
      ({ catalog_item, catalog_item_copy, catalog_item_section, catalog_item_updated } = renderCatalogEntryHtml(
        {
          site,
        },
        {
          entry: gym,
          section: 'gyms',
        },
      ));
      gym_group = (site.data?.gyms?.groups ?? []).filter((item) => item?.id === gym?.group)?.[0];
      gym_copy = catalog_item_copy;
      if (zh) {
        gym_copy = gym_copy?.zh;
      }
      gym_href = '';
      gym_href += `${renderToolPathHtml(
        {
          site,
        },
        {
          tool: catalog_item,
          lang: page.lang,
          section: catalog_item_section,
        },
      )}`;
      output += `<a class="note-card" href="${escapeHtml(gym_href)}" aria-labelledby="home-gym-${escapeHtml(gym?.id)}">
          <span class="note-card__meta">${zh ? `${escapeHtml(gym_group?.name)}` : `${escapeHtml(gym_group?.en)}`}</span>
          <h3 id="home-gym-${escapeHtml(gym?.id)}">${escapeHtml(fallback(gym_copy?.name, catalog_item?.name))}</h3>
          <p>${escapeHtml(truncate(fallback(gym_copy?.description, catalog_item?.description), 120))}</p>
        </a>`;
    }
    output += `</div>
  </div>
</section>
`;
  }
  output += `
`;
  return output;
}
