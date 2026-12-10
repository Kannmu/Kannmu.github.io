import { escapeHtml, fallback } from '../../lib/format.js';
export default function renderSiteContentArticleTopicLabelHtml({ site } = {}, props = {}) {
  let article_topic_label;
  article_topic_label = site.data?.article_topics?.labels?.[props.topic];
  return `${escapeHtml(fallback(article_topic_label?.[props.lang], props.topic))}`;
}
