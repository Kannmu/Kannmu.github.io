import renderSiteContentFeedDataHtml from './feed-data.js';
import { entriesOf, escapeHtml, fallback } from '../../lib/format.js';
export default function renderSiteContentRssXml({ page, site } = {}) {
  let absolute_root, article_guid, article_url, feed_copy, feed_posts, href_root, post_html, src_root;
  let output = '';
  ({ feed_copy, feed_posts } = renderSiteContentFeedDataHtml({
    page,
    site,
  }));
  absolute_root = new URL('/', site.url).href;
  href_root = 'href="' + String(absolute_root ?? '');
  src_root = 'src="' + String(absolute_root ?? '');
  output += `<?xml version="1.0" encoding="UTF-8"?>
<?xml-stylesheet type="text/xsl" href="${escapeHtml('/assets/feed.xsl')}"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeHtml(feed_copy?.title)}</title>
    <description>${escapeHtml(feed_copy?.description)}</description>
    <language>${String(page.lang ?? '').toLowerCase() ?? ''}</language>
    <link>${escapeHtml(new URL(feed_copy?.archive ?? '', site.url).href)}</link>
    <atom:link href="${escapeHtml(new URL(feed_copy?.xml ?? '', site.url).href)}" rel="self" type="application/rss+xml" />
    ${feed_posts?.[0] ? `<pubDate>${new Date(feed_posts?.[0]?.date).toUTCString() ?? ''}</pubDate>` : ''}
    <lastBuildDate>${new Date(site.time).toUTCString() ?? ''}</lastBuildDate>
    `;
  const items1 = entriesOf(feed_posts).slice(0, 10);
  for (const post of items1) {
    article_url = escapeHtml(new URL(post?.url ?? '', site.url).href);
    article_guid = escapeHtml(new URL(fallback(post?.redirect_from, post?.url) ?? '', site.url).href);
    if (page.lang === 'en') {
      post_html = fallback(post?.description, post?.subtitle);
    } else {
      post_html = String(
        String(
          String(String(post?.content ?? '').replaceAll('href="//', 'href="https://') ?? '').replaceAll(
            'src="//',
            'src="https://',
          ) ?? '',
        ).replaceAll('href="/', href_root) ?? '',
      ).replaceAll('src="/', src_root);
    }
    output += `
      <item xml:base="${article_url ?? ''}" xml:lang="${escapeHtml(page.lang)}">
        <title>${escapeHtml(post?.title)}</title>
        <description>${escapeHtml(post_html)}</description>
        <pubDate>${new Date(post?.date).toUTCString() ?? ''}</pubDate>
        <link>${article_url ?? ''}</link>
        <guid isPermaLink="true">${article_guid ?? ''}</guid>
        `;
    const items2 = entriesOf(post?.tags);
    for (const tag of items2) {
      output += `<category>${escapeHtml(tag)}</category>`;
    }
    output += `
        `;
    const items3 = entriesOf(post?.categories);
    for (const category of items3) {
      output += `<category>${escapeHtml(category)}</category>`;
    }
    output += `
      </item>
    `;
  }
  output += `
  </channel>
</rss>
`;
  return output;
}
