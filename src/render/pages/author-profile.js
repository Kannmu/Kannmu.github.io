import { entriesOf, ordered, sizeOf } from '../../lib/format.js';
export default function renderPagesAuthorProfileJson({ site } = {}) {
  let caupa, cofirst_authored, first_authored, papers, profile;
  let output = '';
  profile = site.data?.profile;
  papers = [...(ordered(site.data?.publications, 'date') ?? [])].reverse();
  first_authored = sizeOf((papers ?? []).filter((item) => item?.author_role === 'first'));
  cofirst_authored = sizeOf((papers ?? []).filter((item) => item?.author_role === 'cofirst'));
  caupa = (profile?.built ?? []).filter((item) => item?.key === 'caupa')?.[0];
  output += `{
  "schema_version": 1,
  "urls": {
    "en": ${JSON.stringify(new URL('/about/', site.url).href) ?? ''},
    "zh-CN": ${JSON.stringify(new URL('/zh/about/', site.url).href) ?? ''}
  },
  "name": ${JSON.stringify(profile?.name ?? null) ?? ''},
  "description": ${JSON.stringify(profile?.lede ?? null) ?? ''},
  "university": ${JSON.stringify(profile?.education?.[0]?.institution ?? null) ?? ''},
  "orcid": ${JSON.stringify(profile?.identifiers?.orcid ?? null) ?? ''},
  "research_topics": ${JSON.stringify((profile?.research ?? []).map((item) => item?.title) ?? null) ?? ''},
  "education": ${JSON.stringify(profile?.education ?? null) ?? ''},
  "experience": ${JSON.stringify(profile?.experience ?? null) ?? ''},
  "research_projects": ${JSON.stringify(profile?.projects ?? null) ?? ''},
  "featured_system": {
    "title": ${JSON.stringify(caupa?.title ?? null) ?? ''},
    "description": ${JSON.stringify(caupa?.detail ?? null) ?? ''}
  },
  "publication_counts": {
    "total": ${sizeOf(papers) ?? ''},
    "first_or_cofirst_author": ${Number(first_authored ?? 0) + Number(cofirst_authored ?? 0)}
  },
  "publications": [`;
  const items1 = entriesOf(papers);
  for (const [index1, paper] of items1.entries()) {
    const loop1 = {
      index0: index1,
      index: index1 + 1,
      first: index1 === 0,
      last: index1 === items1.length - 1,
    };
    output += `
    {
      "title": ${JSON.stringify(paper?.title ?? null) ?? ''},
      "year": ${JSON.stringify(paper?.year ?? null) ?? ''},
      "venue": ${JSON.stringify(paper?.venue ?? null) ?? ''},
      "doi": ${JSON.stringify(paper?.doi ?? null) ?? ''},
      "author_role": ${JSON.stringify(paper?.author_role ?? null) ?? ''}
    }${!loop1.last ? `,` : ''}`;
  }
  output += `
  ],
  "patents": ${JSON.stringify(profile?.patents ?? null) ?? ''}
}
`;
  return output;
}
