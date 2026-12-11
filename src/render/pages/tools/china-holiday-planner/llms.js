import renderLifeDataContextTxt from '../../../life-data/context.js';
import renderToolQueryContextTxt from '../../../tool-query-context.js';
import { entriesOf, fallback, sizeOf } from '../../../../lib/format.js';
export default function renderPagesToolsChinaHolidayPlannerLlmsTxt({ page, site } = {}) {
  let snapshot;
  let output = '';
  snapshot = site.data?.china_holiday_planner;
  output += `${renderLifeDataContextTxt(
    {
      page,
      site,
    },
    {
      snapshot: snapshot,
    },
  )}
## Coverage and share links

- Covered: ${snapshot?.coverage_start ?? ''} to ${snapshot?.coverage_end ?? ''}. Default notice year: ${snapshot?.default_year ?? ''}.
- \`years[].events[]\` records \`off_dates\` and \`make_up_dates\` from the annual notice. \`featured[]\` lists the best window per holiday under the default budget (${snapshot?.featured_budget ?? ''} days), with \`leave_dates\`, \`make_up_leave_dates\` (inside the window) and \`nearby_make_up_dates\` (outside it).
- Share a plan with \`?year=YYYY&leave=0..3&start=YYYY-MM-DD&end=YYYY-MM-DD\` on either language page. The leave budget is a maximum.
- [holiday-cn MIT notice](${new URL('/tools/china-holiday-planner/holiday-cn-license.txt', site.url).href})

## Example plans for ${snapshot?.default_year ?? ''}

`;
  const items1 = entriesOf(snapshot?.featured);
  for (const plan of items1) {
    output += `- [${plan?.name_en ?? ''}: ${plan?.start ?? ''} to ${plan?.end ?? ''}](${new URL('/tools/china-holiday-planner/', site.url).href}?year=${snapshot?.default_year ?? ''}&leave=${snapshot?.featured_budget ?? ''}&start=${plan?.start ?? ''}&end=${plan?.end ?? ''}) — ${plan?.total_days ?? ''} consecutive days; annual leave: ${fallback((plan?.leave_dates ?? []).join(', '), 'none') ?? ''}.${sizeOf(plan?.make_up_leave_dates) > 0 ? ` Make-up workdays included in those leave dates: ${(plan?.make_up_leave_dates ?? []).join(', ') ?? ''}.` : ''}
`;
  }
  output += `${renderToolQueryContextTxt(
    {
      page,
      site,
    },
    {
      id: 'china-holiday-planner',
    },
  )}
`;
  return output;
}
