import { entriesOf } from '../../lib/format.js';
export default function renderPagesRedirectsJson({ site } = {}) {
  let redirect_posts;
  let output = '';
  output += `{
  "/2026/12/01/non-euclidean-dimension/": ${JSON.stringify(new URL('/zh/2026/12/01/non-euclidean-dimension/', site.url).href) ?? ''},`;
  redirect_posts = (site.posts ?? []).filter((entry) => entry?.redirect_from != null);
  const items1 = entriesOf(redirect_posts);
  for (const [index1, post] of items1.entries()) {
    const loop1 = {
      index0: index1,
      index: index1 + 1,
      first: index1 === 0,
      last: index1 === items1.length - 1,
    };
    output += `${JSON.stringify(post?.redirect_from ?? null) ?? ''}: ${JSON.stringify(new URL(post?.url ?? '', site.url).href) ?? ''}${!loop1.last ? `,` : ''}`;
  }
  output += `}
`;
  return output;
}
