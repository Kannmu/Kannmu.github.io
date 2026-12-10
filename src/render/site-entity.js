export default function renderSiteEntityHtml({ page, site } = {}) {
  let output = '';
  let person_id, profile, profile_image, profile_lang, profile_links, profile_url, research_topics;
  if (page.translation_key === 'author') {
    output += `
  `;
    profile = site.data?.profile;
    output += `
  `;
    person_id = new URL('/about/#linhan-fan', site.url).href;
    output += `
  `;
    profile_links = ((profile?.links ?? []).filter((link) => (link?.url ?? []).includes('https://')) ?? []).map(
      (item) => item?.url,
    );
    output += `
  `;
    profile_url = new URL(page.url ?? '', site.url).href;
    output += `
  `;
    profile_image = new URL('/img/Kannmu-Avatar.jpg', site.url).href;
    output += `
  `;
    profile_lang = String(page.lang ?? '')
      .split('-')
      .filter(Boolean)?.[0];
    output += `
  `;
    research_topics = ((profile?.research ?? []).map((item) => item?.title) ?? []).map(
      (item) => item?.[profile_lang],
    );
    output += `
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "ProfilePage",
  "@id": ${JSON.stringify(String(profile_url ?? '') + '#profile') ?? ''},
  "url": ${JSON.stringify(profile_url ?? null) ?? ''},
  "inLanguage": ${JSON.stringify(page.lang ?? null) ?? ''},
  "mainEntity": {
    "@type": "Person",
    "@id": ${JSON.stringify(person_id ?? null) ?? ''},
    "name": ${JSON.stringify(profile?.name?.en ?? null) ?? ''},
    "alternateName": ${
      JSON.stringify([
        ...[
          ...(String(profile?.name?.zh ?? '')
            .split('|')
            .filter(Boolean) ?? []),
          profile?.handle,
        ],
        profile?.handle_zh,
      ]) ?? ''
    },
    "description": ${JSON.stringify(profile?.lede?.[profile_lang] ?? null) ?? ''},
    "image": ${JSON.stringify(profile_image ?? null) ?? ''},
    "affiliation": {"@type": "CollegeOrUniversity", "name": ${JSON.stringify(profile?.affiliation_short ?? null) ?? ''}},
    "knowsAbout": ${JSON.stringify(research_topics ?? null) ?? ''},
    "sameAs": ${JSON.stringify(profile_links ?? null) ?? ''}
  }
}
</script>
`;
  }
  return output + `
`;
}
