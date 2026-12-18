import { fallback, truncate } from '../lib/format.js';

export default function renderDatasetJsonldHtml({ page, site }, props) {
  const absolute = path => new URL(path, site.url).href;
  const creator = site.author?.name
    ? { '@type': 'Person', name: site.author.name, ...(site.author.url && { url: site.author.url }) }
    : null;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    ...(props.id_path && { '@id': absolute(props.id_path) }),
    ...(props.identifier && { identifier: props.identifier }),
    name: props.title ?? page.title,
    description: props.description ?? truncate(page.description, 200),
    inLanguage: fallback(page.lang, 'en'),
    url: absolute(page.url),
    creator,
    ...(props.date_modified && { dateModified: props.date_modified }),
    ...(props.temporal_coverage && { temporalCoverage: props.temporal_coverage }),
    ...(props.sources?.length && { isBasedOn: [...new Set(props.sources)] }),
    ...(props.license_url && { license: props.license_url }),
    ...(typeof props.free === 'boolean' && { isAccessibleForFree: props.free }),
    distribution: {
      '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: absolute(props.data_path),
    },
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>\n`;
}
