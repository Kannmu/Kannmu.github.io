import { marked } from 'marked';
import { escapeHtml } from './format.js';

export function projectNotes({ page, site }, { lang = page?.lang ?? 'en', viewport = false } = {}) {
  const id = page?.tool_id ?? page?.game_id ?? page?.gym_id;
  const copy = site?.data?.project_notes?.[id]?.[lang];
  if (!copy) return '';
  const article = [...site.posts, ...site.pages].find(entry => entry.articleId && entry.project_page === page.url && entry.lang === lang);
  if (!article) throw new Error(`Missing companion article for ${page.url}`);
  const label = lang === 'zh-CN' ? '扩展阅读' : 'Further reading';
  // Markdown and article URLs are authored locally, never taken from tool inputs.
  const heading = lang === 'zh-CN' ? '项目说明' : 'About this project';
  const jump = viewport ? `<a class="project-notes-jump" href="#project-notes">${heading}</a>` : '';
  return `<section class="project-notes${viewport ? ' project-notes--viewport' : ''}"${viewport ? ' id="project-notes" tabindex="-1"' : ''} lang="${lang}" aria-label="${heading}" data-project-notes="${id}">
${jump}
${marked.parse(copy)}
<p>${label}: <a href="${article.url}" data-companion-article>${escapeHtml(article.title)}</a></p>
</section>`;
}
