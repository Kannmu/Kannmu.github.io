import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsSeuChargingLlmsTxt({ page, site } = {}) {
  return `# SEU E-bike Charging

> Charging site, box and socket status for the Jiulonghu, Sipailou and Dingjiaqiao campuses of Southeast University in Nanjing, China.

- [Dashboard](${new URL('/tools/seu-charging/', site.url).href})
- [中文看板](${new URL('/tools/seu-charging/zh/', site.url).href})
- [Русский](${new URL('/tools/seu-charging/ru/', site.url).href})
- [العربية](${new URL('/tools/seu-charging/ar/', site.url).href})
- [Source directory JSON](${new URL('/tools/seu-charging/data.json', site.url).href}): Stable campus IDs, feed locations and one verified station QR entry. The file contains no current outlet readings.
- [Public status API](${site.data?.seu_charging?.source?.documentation ?? ''}): The community-operated feed provides a source timestamp and numeric socket codes: 0 in use, 1 available, 2 fault. It does not include per-socket time remaining.
- [Official campus map service](${site.data?.seu_charging?.source?.official_map_announcement ?? ''}): 云游东南.

Cite the selected campus, charging site and the source's \`last_update_time\`.

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'seu-charging',
  },
)}
`;
}
