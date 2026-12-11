import { parse } from 'yaml';
import tools from '../data/site/tools.json';
import toolUpdates from '../data/site/tool_updates.json';
import gameUpdates from '../data/site/game_updates.json';
import gameData from '../data/site/games.yml?raw';
import gymData from '../data/site/gyms.yml?raw';
import toolEditorialData from '../data/site/tool_editorial_en.yml?raw';
import gameEditorialData from '../data/site/game_editorial_en.yml?raw';
import uiData from '../data/site/catalog_ui.yml?raw';

const catalogs = { tools, games: parse(gameData), gyms: parse(gymData) };
export const sections = Object.keys(catalogs);
export const labels = parse(uiData);
const editorial = { tools: parse(toolEditorialData), games: parse(gameEditorialData) };
const updates = { tools: toolUpdates, games: gameUpdates };

export function directory(section) {
  const catalog = catalogs[section];
  if (!catalog) throw new Error(`Unknown directory section: ${section}`);
  const entries = catalog[section].map(item => {
    const copy = item.copy ?? editorial[section]?.[item.id] ?? {};
    const source = section;
    const url = item.url ?? `/${section}/${item.id}/`;
    const zh = item.localized_urls?.['zh-CN'] ?? `${url}zh/`;
    return { entry: item, item, source, copy, url, zh, updated: updates[section]?.[item.id] ?? item.updated_at ?? null };
  });
  return { groups: catalog.groups, entries };
}

export function catalogDocument(section, site) {
  const absolute = path => new URL(path, site).href;
  const { groups, entries } = directory(section);
  const groupName = ({ id, en, name }) => ({ id, name: { en, 'zh-CN': name } });
  return { schema_version: 1, site: absolute('/'), default_language: 'en',
    directories: { en: absolute(`/${section}/`), 'zh-CN': absolute(`/zh/${section}/`) },
    groups: groups.map(group => ({ ...groupName(group), subgroups: group.subgroups.map(groupName) })),
    [section]: entries.map(({ entry, item, copy, url, zh, updated }) => {
      const access = copy.zh?.access ?? item.access;
      return { id: entry.id, group: entry.group, subgroup: entry.subgroup, updated_at: updated,
        url: absolute(url), localized_urls: { default: absolute(url), ...(zh !== url && { 'zh-CN': absolute(zh) }) },
        name: copy.name ?? item.name, summary: { en: copy.description ?? item.description ?? null, 'zh-CN': copy.zh?.description ?? item.description ?? null },
        access: { en: copy.access ?? labels.access_en[access], 'zh-CN': access ?? null }, tags: item.tags ?? [],
        ...(item.machine && { machine_summary: item.machine.summary,
          resources: Object.fromEntries(['context', 'overview', 'data', 'csv'].filter(k => item.machine[k]).map(k => [k, absolute(url + item.machine[k])])) }),
      };
    }),
  };
}
