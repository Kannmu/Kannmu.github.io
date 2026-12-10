import renderToolPathHtml from '../tool-path.js';
import { entriesOf, escapeHtml, fallback } from '../../lib/format.js';
export default function renderLifeDataRelatedHtml({ page, site } = {}) {
  let life_default_path,
    life_en_path,
    life_lang,
    life_related_copy,
    life_related_description,
    life_related_ids,
    life_related_items,
    life_related_name,
    life_related_path,
    life_related_tool;
  life_lang = fallback(page.lang, 'en');
  life_related_ids = [...new Set(page.related)];
  life_related_items = '';
  const items1 = entriesOf(life_related_ids);
  for (const life_related_id of items1) {
    if (life_related_id === page.tool_id) {
      continue;
    }
    life_related_tool = (site.data?.tools?.tools ?? []).filter((item) => item?.id === life_related_id)?.[0];
    if (!life_related_tool) {
      continue;
    }
    life_related_copy = site.data?.tool_editorial_en?.[life_related_id];
    life_related_path = '';
    life_related_path += `${renderToolPathHtml(
      {
        site,
      },
      {
        tool: life_related_tool,
        lang: life_lang,
      },
    )}`;
    if (life_lang === 'zh-CN') {
      life_related_copy = life_related_copy?.zh;
      life_default_path = String('/tools/' + String(life_related_id ?? '')) + '/';
      life_en_path = fallback(life_related_tool?.url, life_default_path);
      if (life_related_path === life_en_path) {
        continue;
      }
    }
    life_related_name = fallback(life_related_copy?.name, life_related_tool?.name);
    life_related_description = fallback(life_related_copy?.description, life_related_tool?.description);
    life_related_items += `<li>
      <a href="${escapeHtml(life_related_path)}">${escapeHtml(life_related_name)}</a>
      ${life_related_description ? `<p>${escapeHtml(life_related_description)}</p>` : ''}
    </li>`;
  }
  return `${
    life_related_items !== ''
      ? `
<nav class="life-related" aria-labelledby="life-related-heading">
  <h2 id="life-related-heading">${life_lang === 'zh-CN' ? `相关工具` : `Related tools`}</h2>
  <ul class="life-related-list" role="list">${life_related_items ?? ''}</ul>
</nav>`
      : ''
  }
`;
}
