import renderCatalogEntryHtml from '../catalog-entry.js';
import renderToolPathHtml from '../tool-path.js';
import { fallback } from '../../lib/format.js';
export default function renderSiteContentSearchCatalogEntryJson({ site } = {}, props = {}) {
  let catalog_item,
    catalog_item_copy,
    catalog_item_section,
    catalog_item_updated,
    search_en_path,
    search_key,
    search_tags,
    search_zh,
    search_zh_path;
  ({ catalog_item, catalog_item_copy, catalog_item_section, catalog_item_updated } = renderCatalogEntryHtml(
    {
      site,
    },
    {
      entry: props.entry,
      section: props.section,
    },
  ));
  search_tags = (catalog_item?.tags ?? []).join(' ');
  search_key = String(String(props.type ?? '') + ':') + String(props.entry?.id ?? '');
  search_zh = catalog_item_copy?.zh;
  search_en_path = '';
  search_en_path += `${renderToolPathHtml(
    {
      site,
    },
    {
      tool: catalog_item,
      lang: 'en',
      section: catalog_item_section,
    },
  )}`;
  search_zh_path = '';
  search_zh_path += `${renderToolPathHtml(
    {
      site,
    },
    {
      tool: catalog_item,
      lang: 'zh-CN',
      section: catalog_item_section,
    },
  )}`;
  return `${
    search_zh_path !== search_en_path
      ? `, {"type": ${JSON.stringify(props.type ?? null) ?? ''}, "note": ${JSON.stringify(search_key ?? null) ?? ''}, "lang": "zh-CN", "has_translation": true,
   "title": ${JSON.stringify(fallback(search_zh?.name, catalog_item?.name) ?? null) ?? ''},
   "subtitle": ${JSON.stringify(String(fallback(search_zh?.description, catalog_item?.description) ?? '').replace(/<[^>]*>/g, '') ?? null) ?? ''},
   "tags": ${JSON.stringify(search_tags ?? null) ?? ''}, "url": ${JSON.stringify(search_zh_path ?? null) ?? ''}}`
      : ''
  }, {"type": ${JSON.stringify(props.type ?? null) ?? ''}, "note": ${JSON.stringify(search_key ?? null) ?? ''}, "lang": "en",
   "has_translation": ${search_zh_path !== search_en_path ? `true` : `false`},
   "title": ${JSON.stringify(fallback(catalog_item_copy?.name, catalog_item?.name) ?? null) ?? ''},
   "subtitle": ${JSON.stringify(String(fallback(catalog_item_copy?.description, catalog_item?.description) ?? '').replace(/<[^>]*>/g, '') ?? null) ?? ''},
   "tags": ${JSON.stringify(search_tags ?? null) ?? ''}, "url": ${JSON.stringify(search_en_path ?? null) ?? ''}}
`;
}
