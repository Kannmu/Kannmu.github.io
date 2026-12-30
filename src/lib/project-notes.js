import { marked } from 'marked';
import { escapeHtml } from './format.js';

export function projectNotes({ page, site }, { lang = page?.lang ?? 'en' } = {}) {
  const id = page?.tool_id ?? page?.game_id ?? page?.gym_id;
  const copy = site?.data?.project_notes?.[id]?.[lang];
  if (!copy) return '';
  const article = [...site.posts, ...site.pages].find(entry => entry.articleId && entry.project_page === page.url && entry.lang === lang);
  if (!article) throw new Error(`Missing companion article for ${page.url}`);
  const label = lang === 'zh-CN' ? '扩展阅读' : 'Further reading';
  // Markdown and article URLs are authored locally, never taken from tool inputs.
  return `<section class="project-notes" lang="${lang}" aria-label="${lang === 'zh-CN' ? '项目说明' : 'About this project'}" data-project-notes="${id}">
${marked.parse(copy)}
<p>${label}: <a href="${article.url}" data-companion-article>${escapeHtml(article.title)}</a></p>
</section>`;
}
