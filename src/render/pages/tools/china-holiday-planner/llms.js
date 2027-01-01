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

* The calendar covers ${snapshot?.coverage_start ?? ''} to ${snapshot?.coverage_end ?? ''}. The default notice year is ${snapshot?.default_year ?? ''}.
* Read \`years[].events[]\` for the \`off_dates\` and \`make_up_dates\` from the annual notice. \`featured[]\` gives the best break per holiday with the default leave limit of ${snapshot?.featured_budget ?? ''} days. \`leave_dates\` lists the days to request. \`make_up_leave_dates\` identifies the included make-up workdays that use leave, and \`nearby_make_up_dates\` lists related make-up workdays outside the break.
* Use \`?year=YYYY&leave=0..3&start=YYYY-MM-DD&end=YYYY-MM-DD\` on either language page to open a shared plan. \`leave\` is the maximum number of leave days the plan can use.
* [holiday-cn MIT notice](${new URL('/tools/china-holiday-planner/holiday-cn-license.txt', site.url).href})

## Example plans for ${snapshot?.default_year ?? ''}

`;
  const items1 = entriesOf(snapshot?.featured);
  for (const plan of items1) {
    output += `* [${plan?.name_en ?? ''}: ${plan?.start ?? ''} to ${plan?.end ?? ''}](${new URL('/tools/china-holiday-planner/', site.url).href}?year=${snapshot?.default_year ?? ''}&leave=${snapshot?.featured_budget ?? ''}&start=${plan?.start ?? ''}&end=${plan?.end ?? ''}): ${plan?.total_days ?? ''} consecutive days off. Annual leave dates: ${fallback((plan?.leave_dates ?? []).join(', '), 'none') ?? ''}.${sizeOf(plan?.make_up_leave_dates) > 0 ? ` Make-up workdays covered by leave: ${(plan?.make_up_leave_dates ?? []).join(', ') ?? ''}.` : ''}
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
