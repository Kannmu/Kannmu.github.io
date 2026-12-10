import { entriesOf, fallback, sizeOf } from '../lib/format.js';
export default function queryValues({ page, site } = {}, props = {}) {
  let query_archive_count,
    query_base,
    query_camera_date,
    query_collection,
    query_count,
    query_data,
    query_date,
    query_date_path,
    query_id,
    query_live_count,
    query_rows,
    query_schema,
    query_schema_key,
    query_spec,
    query_static,
    query_tool,
    query_unit;
  query_id = fallback(props.id, page.tool_id);
  query_tool = (site.data?.tools?.tools ?? []).filter((item) => item?.id === query_id)?.[0];
  query_spec = site.data?.tool_query?.[query_id];
  query_data = site.data?.[query_spec?.source];
  if (query_spec?.source_id) {
    query_data = query_data?.[query_spec?.source_id];
  }
  query_static = site.data?.tool_static_overviews?.[query_id];
  query_base = String('/tools/' + String(query_id ?? '')) + '/';
  query_date = fallback(query_spec?.date, query_static?.snapshot_utc);
  query_date_path = String(fallback(query_spec?.date_key, 'updated_at') ?? '')
    .split('.')
    .filter(Boolean);
  if (!query_date) {
    query_date = query_data;
    const items1 = entriesOf(query_date_path);
    for (const key of items1) {
      query_date = query_date?.[key];
    }
  }
  query_schema_key = fallback(query_spec?.schema_key, 'schema_version');
  query_schema = fallback(
    fallback(query_spec?.schema, query_static?.data_schema_version),
    query_data?.[query_schema_key],
  );
  if (query_spec?.source === 'research') {
    query_schema = 1;
  }
  query_collection = fallback(query_spec?.rows, 'rows');
  query_rows = query_data?.[query_collection];
  query_count = fallback(
    fallback(fallback(query_spec?.count, query_static?.record_count), query_data?.record_count),
    sizeOf(query_rows),
  );
  if (query_spec?.rows === 'journal_year_count') {
    query_count = query_rows;
  }
  if (query_spec?.nested) {
    query_count = 0;
    const items2 = entriesOf(query_rows);
    for (const query_parent of items2) {
      query_count = Number(query_count ?? 0) + Number(sizeOf(query_parent?.[query_spec?.nested]) ?? 0);
    }
  }
  switch (query_spec?.computed) {
    case 'camera':
      const items3 = entriesOf(query_data?.sources);
      for (const query_camera_source of items3) {
        query_camera_date = query_camera_source?.[1]?.latest;
        if (query_camera_date && query_camera_date > query_date) {
          query_date = query_camera_date;
        }
      }
      query_live_count = 0;
      query_archive_count = 0;
      const items4 = entriesOf(query_data?.models);
      for (const query_model of items4) {
        const items5 = entriesOf(query_model?.[1]);
        for (const query_market of items5) {
          query_live_count = Number(query_live_count ?? 0) + Number(sizeOf(query_market?.[1]) ?? 0);
        }
      }
      const items6 = entriesOf(query_data?.archive?.series);
      for (const query_model of items6) {
        query_archive_count = Number(query_archive_count ?? 0) + Number(sizeOf(query_model?.[1]) ?? 0);
      }
      query_count = Number(query_live_count ?? 0) + Number(query_archive_count ?? 0);
      break;
    case 'light':
      query_count = 0;
      const items7 = entriesOf(query_data?.days);
      for (const query_date_record of items7) {
        query_count = Number(query_count ?? 0) + Number(sizeOf(query_date_record?.[1]) ?? 0);
      }
      break;
    case 'fx':
      query_count = 0;
      const items8 = entriesOf(query_data?.observations);
      for (const query_observation of items8) {
        query_count = Number(query_count ?? 0) + Number(sizeOf(query_observation?.rates) ?? 0);
      }
      break;
    case 'deepseek':
      query_count = Number(sizeOf(query_data?.api_offers) ?? 0) + Number(sizeOf(query_data?.plans) ?? 0);
  }
  query_unit = fallback(fallback(query_spec?.unit, query_static?.record_unit), 'record');
  return {
    query_archive_count,
    query_base,
    query_count,
    query_data,
    query_date,
    query_id,
    query_live_count,
    query_schema,
    query_spec,
    query_static,
    query_tool,
    query_unit,
  };
}
