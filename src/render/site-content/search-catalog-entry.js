import catalogEntry from '../catalog-entry.js';
import toolPath from '../tool-path.js';
import { fallback } from '../../lib/format.js';

export default function catalogSearchEntries({ site }, { entry, section, type }) {
  const { catalog_item: tool, catalog_item_copy: copy, catalog_item_section: source } =
    catalogEntry({ site }, { entry, section });
  const path = lang => toolPath({ site }, { tool, lang, section: source });
  const en = path('en'), zh = path('zh-CN');
  const tags = (tool.tags ?? []).join(' ');
  const row = (lang, url, text) => ({
    type, note: `${type}:${entry.id}`, lang, has_translation: zh !== en,
    title: fallback(text?.name, tool.name) ?? null,
    subtitle: String(fallback(text?.description, tool.description) ?? '').replace(/<[^>]*>/g, ''),
    tags, url,
  });
  const english = row('en', en, copy);
  return zh === en ? [english] : [row('zh-CN', zh, copy?.zh), english];
}
