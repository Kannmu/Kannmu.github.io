import { fallback, sizeOf, truncate } from '../lib/format.js';
export default function renderDatasetJsonldHtml({ page, site } = {}, props = {}) {
  let dataset_json, dataset_lang;
  dataset_lang = fallback(page.lang, 'en');
  dataset_json = '';
  const datasetDescription = truncate(page.description, 200);
  const creator = site.author?.name
    ? { '@type': 'Person', name: site.author.name, ...(site.author.url ? { url: site.author.url } : {}) }
    : null;
  dataset_json += `{
  "@context": "https://schema.org",
  "@type": "Dataset",
  ${
    sizeOf(props.identifier) > 0
      ? `"identifier": ${JSON.stringify(props.identifier ?? null) ?? ''},
  `
      : ''
  }"name": ${JSON.stringify(page.title ?? null) ?? ''},
  "description": ${JSON.stringify(datasetDescription ?? null) ?? ''},
  "inLanguage": ${JSON.stringify(dataset_lang ?? null) ?? ''},
  "url": ${JSON.stringify(new URL(page.url ?? '', site.url).href) ?? ''},
  "creator": ${JSON.stringify(creator) ?? ''},
  ${
    sizeOf(props.date_modified) > 0
      ? `"dateModified": ${JSON.stringify(props.date_modified ?? null) ?? ''},
  `
      : ''
  }${
    sizeOf(props.temporal_coverage) > 0
      ? `"temporalCoverage": ${JSON.stringify(props.temporal_coverage ?? null) ?? ''},
  `
      : ''
  }${
    sizeOf(props.sources) > 0
      ? `"isBasedOn": ${JSON.stringify([...new Set(props.sources)]) ?? ''},
  `
      : ''
  }${
    sizeOf(props.license_url) > 0
      ? `"license": ${JSON.stringify(props.license_url ?? null) ?? ''},
  `
      : ''
  }"distribution": {
    "@type": "DataDownload",
    "encodingFormat": "application/json",
    "contentUrl": ${JSON.stringify(new URL(props.data_path ?? '', site.url).href) ?? ''}
  }
}`;
  return `<script type="application/ld+json">
${String(dataset_json ?? '').replaceAll('<', '\\u003c') ?? ''}
</script>
`;
}
