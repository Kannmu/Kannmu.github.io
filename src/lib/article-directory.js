// Adapt authored posts to directory rows; translations share one bookmark ID.
export function articleDirectory(site, lang) {
  const editions = new Map(site.pages.filter(p => p.original_post && !p.noindex).map(p => [p.original_post, p]));
  const { aliases, labels } = site.data.article_topics;
  const zh = lang === 'zh-CN';
  const years = new Map(), topics = new Set();
  const entries = site.posts.filter(post => !post.noindex).map(post => {
    const date = post.date.toISOString().slice(0, 10);
    const [year, month] = date.split('-');
    const group = years.get(year) ?? { id: year, name: year, en: year, icon: 'calendar', subgroups: [] };
    years.set(year, group);
    if (!group.subgroups.some(sub => sub.id === month)) group.subgroups.push({ id: month,
      en: post.date.toLocaleString('en', { month: 'long', timeZone: 'UTC' }), name: `${Number(month)}月` });
    const en = editions.get(post.url) ?? post;
    const tags = [...new Set(post.tags.map(tag => aliases[tag] ?? tag))];
    tags.forEach(tag => topics.add(tag));
    const id = post.url.split('/').filter(Boolean).pop().toLowerCase();
    const item = { id, group: year, subgroup: month, name: post.title, description: post.description,
      tags: [...post.tags, ...tags.flatMap(tag => [tag, ...Object.values(labels[tag] ?? {})]), post.subtitle, en.subtitle] };
    const display = zh ? post : en;
    return { entry: item, item, updated: date, tags, copy: { name: en.title, description: en.description, zh: { name: post.title } },
      lang: display.lang, edition: display.note_summary ? 'English summary' : (!zh && display === post ? 'Chinese original' : undefined),
      url: en.url + (en.lang === 'en' && en.translation_key ? '?lang=en' : ''), zh: post.url, projectPage: post.project_page };
  });
  return { entries, groups: [...years.values()], prefix: 'sp-arc-', feed: site.data.feeds[lang], aliases,
    topics: [...topics].map(id => ({ id, name: labels[id]?.[zh ? 'zh' : 'en'] ?? id })).sort((a,b) => a.name.localeCompare(b.name, lang)) };
}
