import { ordered } from '../../lib/format.js';
export default function renderSiteContentFeedDataHtml({ page, site } = {}) {
  let feed_copy, feed_posts;
  feed_copy = site.data?.feeds?.[page.lang];
  if (page.lang === 'en') {
    feed_posts = [
      ...(ordered(
        (
          ((site.pages ?? []).filter((item) => item?.lang === 'en') ?? []).filter(
            (entry) => entry?.original_post != null,
          ) ?? []
        ).filter((entry) => entry?.noindex !== true),
        'date',
      ) ?? []),
    ].reverse();
  } else {
    feed_posts = ((site.posts ?? []).filter((item) => item?.lang === 'zh-CN') ?? []).filter(
      (entry) => entry?.noindex !== true,
    );
  }
  return {
    feed_copy,
    feed_posts,
  };
}
