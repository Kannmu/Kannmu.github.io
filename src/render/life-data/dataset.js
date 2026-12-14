import renderDatasetJsonldHtml from '../dataset-jsonld.js';
import { entriesOf, fallback, sizeOf, sliceFrom } from '../../lib/format.js';
export default function renderLifeDataDatasetHtml({ page, site } = {}, props = {}) {
  let output = '';
  let life_coverage,
    life_data_path,
    life_end,
    life_id,
    life_license_scheme,
    life_license_url,
    life_scheme,
    life_snapshot,
    life_source_urls,
    life_start,
    life_url;
  life_snapshot = props.snapshot;
  if (life_snapshot) {
    life_id = fallback(page.tool_id, life_snapshot?.id);
    life_data_path = String('/tools/' + String(life_id ?? '')) + '/data.json';
    life_source_urls = ''.split(',').filter(Boolean);
    const items1 = entriesOf(life_snapshot?.sources);
    for (const life_source of items1) {
      life_url = String(life_source?.url ?? '').trim();
      life_scheme = sliceFrom(life_url, 0, 8);
      if (life_scheme === 'https://' && sizeOf(life_url) > 8) {
        life_source_urls = [...(life_source_urls ?? []), life_url];
      }
    }
    life_license_url = String(life_snapshot?.license_url ?? '').trim();
    if (life_license_url === '') {
      life_license_url = String(
        items1.map((life_source) => life_source?.license_url ?? '').find((value) => String(value).trim() !== '') ?? '',
      ).trim();
    }
    life_license_scheme = sliceFrom(life_license_url, 0, 8);
    if (!(life_license_scheme === 'https://' && sizeOf(life_license_url) > 8)) {
      life_license_url = '';
    }
    life_start = String(life_snapshot?.coverage_start ?? '').trim();
    life_end = String(life_snapshot?.coverage_end ?? '').trim();
    life_coverage = '';
    if (life_start !== '' && life_end !== '') {
      life_coverage = life_start;
      if (life_end !== life_start) {
        life_coverage = String(String(life_start ?? '') + '/') + String(life_end ?? '');
      }
    }
    output += `${renderDatasetJsonldHtml(
      {
        page,
        site,
      },
      {
        data_path: life_data_path,
        temporal_coverage: life_coverage,
        sources: life_source_urls,
        license_url: life_license_url,
      },
    )}`;
  }
  return output + `
`;
}
