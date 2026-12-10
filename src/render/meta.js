import { escapeHtml, fallback } from '../lib/format.js';
export default function renderMetaHtml({ page, site } = {}) {
  let preview;
  let output = '';
  output += `<title>${escapeHtml(fallback(page.title, site.title))}</title>
<meta name="description" content="${escapeHtml(fallback(page.description, site.description))}">
<link rel="canonical" href="${escapeHtml(new URL(fallback(page.canonical_url, page.url) ?? '', site.url).href)}">
<meta property="og:title" content="${escapeHtml(fallback(page.title, site.title))}">
<meta property="og:description" content="${escapeHtml(fallback(page.description, site.description))}">
<meta property="og:url" content="${escapeHtml(new URL(fallback(page.canonical_url, page.url) ?? '', site.url).href)}">
<meta property="og:site_name" content="${escapeHtml(site.title)}">`;
  preview = fallback(fallback(fallback(page.image?.path, page.image), page['header-img']), site['header-img']);
  output += `<meta property="og:image" content="${escapeHtml(new URL(preview ?? '', site.url).href)}"><meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">{"@context":"https://schema.org","@type":${JSON.stringify(fallback(page.seo?.type, 'WebPage') ?? null) ?? ''},"headline":${JSON.stringify(page.title ?? null) ?? ''},"description":${JSON.stringify(page.description ?? null) ?? ''},"url":${JSON.stringify(new URL(fallback(page.canonical_url, page.url) ?? '', site.url).href) ?? ''}}</script>
`;
  return output;
}
