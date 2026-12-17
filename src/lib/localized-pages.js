// Group each namespace separately: a guide can have both a game id and its own translation key.
const indexes = new WeakMap();
const keys = ['translation_key', 'tool_id', 'game_id', 'gym_id', 'tool_en'];
export function localizedPages(site, page) {
  const key = keys.find(key => page[key]);
  if (!key) return [];
  if (!indexes.has(site)) {
    const pages = [...(site.pages ?? []), ...(site.posts ?? [])].filter(item => item?.lang);
    const groups = keys.map(field => [field,
      Map.groupBy(pages.filter(item => item[field]), item => item[field]),
    ]);
    indexes.set(site, Object.fromEntries(groups));
  }
  return indexes.get(site)[key].get(page[key]) ?? [];
}
