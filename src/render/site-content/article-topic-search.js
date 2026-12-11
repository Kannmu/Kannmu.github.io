import renderSiteContentArticleTopicKeysHtml from './article-topic-keys.js';
import { entriesOf } from '../../lib/format.js';
export default function renderSiteContentArticleTopicSearchHtml({ site } = {}, props = {}) {
  let article_topic, article_topic_keys;
  let output = '';
  article_topic_keys = '';
  article_topic_keys += `${renderSiteContentArticleTopicKeysHtml(
    {
      site,
    },
    {
      tags: props.tags,
    },
  )}`;
  article_topic_keys = [
    ...new Set(
      String(article_topic_keys ?? '')
        .split('|')
        .filter(Boolean),
    ),
  ];
  const items1 = entriesOf(article_topic_keys);
  for (const article_key of items1) {
    article_topic = site.data?.article_topics?.labels?.[article_key];
    output += `${article_topic ? `${String(article_topic?.en ?? '') + ' '}${String(article_topic?.zh ?? '') + ' '}` : ''}`;
  }
  return output;
}
