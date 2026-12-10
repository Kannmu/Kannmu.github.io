import { siteContent } from '../lib/render.js';
import { escapeHtml } from '../lib/format.js';

export async function GET({ site: origin }) {
  const site = await siteContent();
  const entries = new Map();
  for (const page of [...site.pages, ...site.posts]) {
    if (page.sitemap === false || page.noindex || page.redirect_to || !(page.layout || page.sitemap)) continue;
    const path = page.url.replace(/\/index\.html$/, '/');
    const url = new URL(path, origin).href;
    if (!/(?:\/|\.html)$/.test(path) || (page.canonical_url && page.canonical_url !== url)) continue;
    entries.set(url, page.last_modified_at ?? page.date);
  }
  const files = new Set(site.static_files.map(file => file.path));
  for (const tool of [...site.data.tools.tools, ...site.data.tools.unlisted ?? []]) {
    const path = tool.url ?? `/tools/${tool.id}/`;
    const url = new URL(path, origin).href;
    if (tool.sitemap !== false && !entries.has(url) && files.has(`${path}index.html`)) entries.set(url, null);
  }
  const nodes = Array.from(entries, ([url,date]) => {
    const modified = date ? `<lastmod>${new Date(date).toISOString().slice(0,10)}</lastmod>` : '';
    return `<url><loc>${escapeHtml(url)}</loc>${modified}</url>`;
  });
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${nodes.join('\n')}\n</urlset>`, {headers:{'Content-Type':'application/xml; charset=utf-8'}});
}
