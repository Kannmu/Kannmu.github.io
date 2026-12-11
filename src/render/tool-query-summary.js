import queryValues from './tool-query-values.js';
import { entriesOf, ordered, sizeOf } from '../lib/format.js';
export default function renderToolQuerySummaryJson({ page, site } = {}) {
  let light_city,
    light_sample,
    modality_cells,
    modality_ranked,
    query_archive_count,
    query_base,
    query_count,
    query_data,
    query_data_url,
    query_date,
    query_id,
    query_live_count,
    query_schema,
    query_spec,
    query_static,
    query_tool,
    query_unit;
  let output = '';
  ({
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
  } = queryValues({
    page,
    site,
  }));
  query_data_url = new URL(String(query_base ?? '') + String(query_tool?.machine?.data ?? ''), site.url).href;
  output += `{
  "schema_version": 1,
  "tool_id": ${JSON.stringify(query_id ?? null) ?? ''},
  "snapshot_utc": ${JSON.stringify(query_date ?? null) ?? ''},
  "data_schema_version": ${JSON.stringify(query_schema ?? null) ?? ''},
  "record_count": ${JSON.stringify(query_count ?? null) ?? ''},
  "record_unit": ${JSON.stringify(query_unit ?? null) ?? ''},
  "data_url": ${JSON.stringify(query_data_url ?? null) ?? ''},
  "context_url": ${JSON.stringify(new URL(String(query_base ?? '') + String(query_tool?.machine?.context ?? ''), site.url).href) ?? ''},
  "query": {"mode": "local-filter", "fields": ${JSON.stringify(query_spec?.filter ?? null) ?? ''}, "zero_vs_unknown": ${JSON.stringify(query_spec?.missing ?? null) ?? ''}${query_spec?.browser_actions ? `, "webmcp": ${JSON.stringify(query_spec?.browser_actions ?? null) ?? ''}` : ''}},`;
  if (query_static) {
    output += `
  "aggregates": ${JSON.stringify(query_static?.aggregates ?? null) ?? ''},
  "enums": ${JSON.stringify(query_static?.enums ?? null) ?? ''},
  "top_items": ${JSON.stringify(query_static?.top_items ?? null) ?? ''}`;
  } else {
    switch (query_id) {
      case 'ai-prices':
        output += `
  "aggregates": {"markets": ${sizeOf(query_data?.markets) ?? ''}, "history_records": ${sizeOf(query_data?.history) ?? ''}, "collection": ${JSON.stringify(query_data?.coverage ?? null) ?? ''}},
  "enums": {"plan": ${JSON.stringify(ordered([...new Set((query_data?.quotes ?? []).map((item) => item?.plan))]) ?? null) ?? ''}, "market": ${JSON.stringify(ordered([...new Set((query_data?.quotes ?? []).map((item) => item?.market))].filter((item) => item != null)) ?? null) ?? ''}, "channel": ${JSON.stringify(ordered([...new Set((query_data?.quotes ?? []).map((item) => item?.channel))]) ?? null) ?? ''}, "cycle": ${JSON.stringify(ordered([...new Set((query_data?.quotes ?? []).map((item) => item?.cycle))]) ?? null) ?? ''}},
  "top_items": ${JSON.stringify((query_data?.providers ?? []).map((item) => item?.name) ?? null) ?? ''}`;
        break;
      case 'ai-model-scout':
        output += `
  "aggregates": {"source_dates": ${JSON.stringify(query_data?.dates ?? null) ?? ''}, "makers": ${sizeOf([...new Set((query_data?.models ?? []).map((item) => item?.maker))]) ?? ''}},
  "enums": {"maker": ${JSON.stringify(ordered([...new Set((query_data?.models ?? []).map((item) => item?.maker))].filter((item) => item != null)) ?? null) ?? ''}, "measures": ["writing", "coding", "webdev", "defaultCost"]},
  "top_items": ${JSON.stringify(query_data?.leaders ?? null) ?? ''}`;
        break;
      case 'ai-policy-diff':
        output += `
  "aggregates": {"documents": ${sizeOf(query_data?.documents) ?? ''}, "providers": ${sizeOf(query_data?.providers) ?? ''}, "poll_hours": ${query_data?.cadenceHours ?? ''}},
  "enums": {"providerId": ${JSON.stringify((query_data?.providers ?? []).map((item) => item?.id) ?? null) ?? ''}, "category": ${JSON.stringify(ordered([...new Set((query_data?.documents ?? []).map((item) => item?.category))]) ?? null) ?? ''}, "kind": ${JSON.stringify(ordered([...new Set((query_data?.events ?? []).map((item) => item?.kind))]) ?? null) ?? ''}},
  "top_items": [`;
        const items1 = entriesOf(query_data?.events).slice(0, 5);
        for (const [index1, event] of items1.entries()) {
          const loop1 = {
            index0: index1,
            index: index1 + 1,
            first: index1 === 0,
            last: index1 === items1.length - 1,
          };
          output += `{"id": ${JSON.stringify(event?.id ?? null) ?? ''}, "observedAt": ${JSON.stringify(event?.observedAt ?? null) ?? ''}, "category": ${JSON.stringify(event?.category ?? null) ?? ''}, "sourceUrl": ${JSON.stringify(event?.sourceUrl ?? null) ?? ''}, "summary": ${JSON.stringify(event?.summary?.en ?? null) ?? ''}}${!loop1.last ? `, ` : ''}`;
        }
        output += `]`;
        break;
      case 'ai-modality-map':
        modality_cells = (query_data?.rows ?? []).map((item) => item?.cells);
        modality_ranked = modality_cells
          .filter((row) => row.context_tokens)
          .sort((a, b) => b.context_tokens - a.context_tokens || b.id?.localeCompare(a.id));
        output += `
  "aggregates": {"metrics": ${JSON.stringify(query_data?.metrics ?? null) ?? ''}, "chart": ${JSON.stringify(query_data?.chart ?? null) ?? ''}},
  "enums": {"input_modalities": ${JSON.stringify(ordered([...new Set((modality_cells ?? []).map((item) => item?.input_modalities))].filter((item) => item != null)) ?? null) ?? ''}, "output_modalities": ${JSON.stringify(ordered([...new Set((modality_cells ?? []).map((item) => item?.output_modalities))].filter((item) => item != null)) ?? null) ?? ''}, "catalog_status": ${JSON.stringify(ordered([...new Set((modality_cells ?? []).map((item) => item?.catalog_status))].filter((item) => item != null)) ?? null) ?? ''}},
  "top_items": [`;
        const items2 = entriesOf(modality_ranked).slice(0, 5);
        for (const [index2, row] of items2.entries()) {
          const loop2 = {
            index0: index2,
            index: index2 + 1,
            first: index2 === 0,
            last: index2 === items2.length - 1,
          };
          output += `{"route": ${JSON.stringify(row?.route ?? null) ?? ''}, "context_tokens": ${JSON.stringify(row?.context_tokens ?? null) ?? ''}}${!loop2.last ? `, ` : ''}`;
        }
        output += `]`;
        break;
      case 'camera-prices':
        output += `
  "aggregates": {"market_observations": ${query_live_count ?? ''}, "archive_points": ${query_archive_count ?? ''}, "models_with_market_observations": ${sizeOf(query_data?.models) ?? ''}, "archive_models": ${sizeOf(query_data?.archive?.series) ?? ''}, "source_status": ${JSON.stringify(query_data?.sources ?? null) ?? ''}},
  "enums": {"market": ["us-sold", "cn-sold", "cn-ask", "cn-archive"]},
  "top_items": [`;
        const items3 = entriesOf(query_data?.models).slice(0, 5);
        for (const [index3, model] of items3.entries()) {
          const loop3 = {
            index0: index3,
            index: index3 + 1,
            first: index3 === 0,
            last: index3 === items3.length - 1,
          };
          output += `${JSON.stringify(model?.[0] ?? null) ?? ''}${!loop3.last ? `, ` : ''}`;
        }
        output += `]`;
        break;
      case 'china-trip-weather':
        output += `
  "aggregates": {"city_count": ${sizeOf(query_data?.cities) ?? ''}, "coverage_start": ${JSON.stringify(query_data?.coverage_start ?? null) ?? ''}, "coverage_end": ${JSON.stringify(query_data?.coverage_end ?? null) ?? ''}},
  "enums": {"city_id": ${JSON.stringify((query_data?.cities ?? []).map((item) => item?.id) ?? null) ?? ''}, "month": [1,2,3,4,5,6,7,8,9,10,11,12]},
  "top_items": ${JSON.stringify(query_data?.default_comparison ?? null) ?? ''}`;
        break;
      case 'china-photo-light':
        light_sample = query_data?.days?.[query_data?.dates?.[0]];
        light_city = query_data?.cities?.[0]?.id;
        output += `
  "aggregates": {"city_count": ${sizeOf(query_data?.cities) ?? ''}, "sample_date_count": ${sizeOf(query_data?.dates) ?? ''}, "timezone": ${JSON.stringify(query_data?.timezone ?? null) ?? ''}},
  "enums": {"date": ${JSON.stringify(query_data?.dates ?? null) ?? ''}, "city_id": ${JSON.stringify((query_data?.cities ?? []).map((item) => item?.id) ?? null) ?? ''}},
  "top_items": [{"city_id": ${JSON.stringify(light_city ?? null) ?? ''}, "date": ${JSON.stringify(query_data?.dates?.[0] ?? null) ?? ''}, "events": ${JSON.stringify(light_sample?.[light_city] ?? null) ?? ''}}]`;
        break;
      case 'web-slop-index':
        output += `
  "aggregates": {"start": ${JSON.stringify(query_data?.start ?? null) ?? ''}, "through": ${JSON.stringify(query_data?.through ?? null) ?? ''}, "week_counts": {`;
        const items4 = entriesOf(query_data?.sources);
        for (const [index4, source] of items4.entries()) {
          const loop4 = {
            index0: index4,
            index: index4 + 1,
            first: index4 === 0,
            last: index4 === items4.length - 1,
          };
          output += `${JSON.stringify(source?.id ?? null) ?? ''}: ${sizeOf(source?.weeks) ?? ''}${!loop4.last ? `, ` : ''}`;
        }
        output += `}},
  "enums": {"source": ${JSON.stringify((query_data?.sources ?? []).map((item) => item?.id) ?? null) ?? ''}, "marker": ${JSON.stringify(query_data?.markers ?? null) ?? ''}},
  "top_items": [`;
        const items5 = entriesOf(query_data?.sources);
        for (const [index5, source] of items5.entries()) {
          const loop5 = {
            index0: index5,
            index: index5 + 1,
            first: index5 === 0,
            last: index5 === items5.length - 1,
          };
          output += `{"source": ${JSON.stringify(source?.id ?? null) ?? ''}, "latest_week": ${JSON.stringify(source?.weeks?.at(-1) ?? null) ?? ''}}${!loop5.last ? `, ` : ''}`;
        }
        output += `]`;
        break;
      case 'rmb-trip-fx':
        output += `
  "aggregates": {"observation_dates": ${sizeOf(query_data?.observations) ?? ''}, "supported_currency_count": ${sizeOf(query_data?.currencies) ?? ''}, "windows": ${JSON.stringify(query_data?.windows ?? null) ?? ''}},
  "enums": {"currency": ${JSON.stringify((query_data?.currencies ?? []).map((item) => item?.code) ?? null) ?? ''}, "window_days": [30,90]},
  "top_items": ${JSON.stringify(query_data?.observations?.at(-1) ?? null) ?? ''}`;
        break;
      case 'oa-journal-finder':
      case 'journal-apc-compare':
        output += `
  "aggregates": ${JSON.stringify(query_data?.stats ?? null) ?? ''},
  "enums": {"apc_status": ["none", "priced", "unknown"]},
  "top_items": ${JSON.stringify(query_data?.preview ?? null) ?? ''}`;
        break;
      case 'conference-proceedings':
        output += `
  "aggregates": {"coverage": ${JSON.stringify(query_data?.coverage ?? null) ?? ''}, "series_count": ${query_data?.series_count ?? ''}, "area_count": ${query_data?.area_count ?? ''}},
  "enums": {"year": ${JSON.stringify((query_data?.coverage?.by_year ?? []).map((item) => item?.year) ?? null) ?? ''}},
  "top_items": ${JSON.stringify(query_data?.preview ?? null) ?? ''}`;
        break;
      case 'journal-output-trends':
        output += `
  "aggregates": {"journals": ${query_data?.record_count ?? ''}, "fields": ${query_data?.field_count ?? ''}},
  "enums": {"year": ${JSON.stringify(query_data?.years ?? null) ?? ''}},
  "top_items": ${JSON.stringify(query_data?.preview ?? null) ?? ''}`;
        break;
      case 'paper-status-lookup':
        output += `
  "aggregates": {"counts_by_type": ${JSON.stringify(query_data?.counts_by_type ?? null) ?? ''}},
  "enums": {"update_type": [`;
        const items6 = entriesOf(query_data?.counts_by_type);
        for (const [index6, entry] of items6.entries()) {
          const loop6 = {
            index0: index6,
            index: index6 + 1,
            first: index6 === 0,
            last: index6 === items6.length - 1,
          };
          output += `${JSON.stringify(entry?.[0] ?? null) ?? ''}${!loop6.last ? `, ` : ''}`;
        }
        output += `]},
  "top_items": ${JSON.stringify(query_data?.preview ?? null) ?? ''}`;
    }
  }
  output += `
}
`;
  return output;
}
