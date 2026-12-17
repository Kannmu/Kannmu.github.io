import { fallback } from '../lib/format.js';
import { localizedPages } from '../lib/localized-pages.js';

const fields = { tools: 'tool_id', games: 'game_id', gyms: 'gym_id' };
export default function toolPath({ site }, { tool, lang, section = 'tools' }) {
  const url = fallback(tool?.url, `/${section}/${tool?.id ?? ''}/`);
  if (lang !== 'zh-CN') return url;
  const translated = key => localizedPages(site, key).find(item => item.lang === lang);
  const page = translated({ [fields[section]]: tool?.id }) ??
    (section === 'tools' && translated({ tool_en: url }));
  return page && !page.noindex ? page.url : fallback(tool?.localized_urls?.[lang], url);
}
