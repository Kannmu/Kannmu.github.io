import { fallback } from '../lib/format.js';
export default function renderCatalogEntryHtml({ site } = {}, props = {}) {
  let catalog_item, catalog_item_copy, catalog_item_section, catalog_item_updated;
  catalog_item = props.entry;
  catalog_item_section = props.section;
  if (props.entry?.tool_id) {
    catalog_item = (site.data?.tools?.tools ?? []).filter((item) => item?.id === props.entry?.tool_id)?.[0];
    catalog_item_section = 'tools';
  }
  if (catalog_item_section === 'tools') {
    catalog_item_copy = fallback(catalog_item?.copy, site.data?.tool_editorial_en?.[catalog_item?.id]);
    catalog_item_updated = site.data?.tool_updates?.[catalog_item?.id];
  } else {
    catalog_item_copy = catalog_item?.copy;
    catalog_item_updated = catalog_item?.updated_at;
  }
  return {
    catalog_item,
    catalog_item_copy,
    catalog_item_section,
    catalog_item_updated,
  };
}
