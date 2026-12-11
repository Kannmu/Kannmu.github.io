import { entriesOf, fallback } from '../../lib/format.js';
export default function renderSiteContentArticleTopicKeysHtml({ site } = {}, props = {}) {
  let topic_key;
  let output = '';
  const items1 = entriesOf(props.tags);
  for (const [index1, tag] of items1.entries()) {
    const loop1 = {
      index0: index1,
      index: index1 + 1,
      first: index1 === 0,
      last: index1 === items1.length - 1,
    };
    topic_key = fallback(site.data?.article_topics?.aliases?.[tag], tag);
    output += `${topic_key ?? ''}${!loop1.last ? `|` : ''}`;
  }
  return output;
}
