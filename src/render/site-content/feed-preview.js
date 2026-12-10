import renderSiteContentFeedDataHtml from './feed-data.js';
import { entriesOf, formatDate } from '../../lib/format.js';
export default function renderSiteContentFeedPreviewMd({ page, site } = {}) {
  let feed_copy, feed_posts;
  let output = '';
  ({ feed_copy, feed_posts } = renderSiteContentFeedDataHtml({
    page,
    site,
  }));
  output += `
${page.lang === 'zh-CN' ? `将 [RSS 源](${new URL(feed_copy?.xml ?? '', site.url).href})的地址添加到 RSS 阅读器，即可订阅。` : `Add the [RSS feed](${new URL(feed_copy?.xml ?? '', site.url).href}) URL to your feed reader to subscribe.`}

## ${page.lang === 'zh-CN' ? `最新文章` : `Latest articles`}

`;
  const items1 = entriesOf(feed_posts).slice(0, 10);
  for (const post of items1) {
    output += `- [${post?.title ?? ''}](${post?.url ?? ''}) (${formatDate(post?.date, '%Y-%m-%d')})
`;
  }
  return output;
}
