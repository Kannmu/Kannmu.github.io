import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsSeuChargingLlmsTxt({ page, site } = {}) {
  return `# SEU E-bike Charging

> Check reported socket status by charging site and box on the Jiulonghu, Sipailou and Dingjiaqiao campuses of Southeast University in Nanjing, China.

- [Dashboard](${new URL('/tools/seu-charging/', site.url).href})
- [中文看板](${new URL('/tools/seu-charging/zh/', site.url).href})
- [Русский](${new URL('/tools/seu-charging/ru/', site.url).href})
- [العربية](${new URL('/tools/seu-charging/ar/', site.url).href})
- [Source directory JSON](${new URL('/tools/seu-charging/data.json', site.url).href}): This directory lists stable campus IDs, URLs for the feeds and one verified station QR entry. It contains no current socket readings.
- [Public status API](${site.data?.seu_charging?.source?.documentation ?? ''}): The community feed includes a source timestamp and a status code for each socket: 0 for in use, 1 for available, and 2 for fault. It does not report how much time is left on each socket.
- [Official campus map service](${site.data?.seu_charging?.source?.official_map_announcement ?? ''}): 云游东南.

When citing a result, include the selected campus, the charging site and the source’s \`last_update_time\`.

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
