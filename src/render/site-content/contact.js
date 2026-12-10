import { entriesOf } from '../../lib/format.js';
export default function renderSiteContentContactMd({ page, site } = {}) {
  let contact, contact_platforms, profile_link;
  let output = '';
  contact = site.data?.profile?.contact;
  output += `
`;
  contact_platforms = 'github,scholar,orcid,linkedin'.split(',').filter(Boolean);
  output += `
${
  page.lang === 'zh-CN'
    ? `- **学术交流：** [${contact?.email_academic ?? ''}](mailto:${contact?.email_academic ?? ''})
- **网站反馈：** [${site.email ?? ''}](mailto:${site.email ?? ''})`
    : `- **Academic inquiries:** [${contact?.email_academic ?? ''}](mailto:${contact?.email_academic ?? ''})
- **Site feedback:** [${site.email ?? ''}](mailto:${site.email ?? ''})`
}

## ${page.lang === 'zh-CN' ? `平台` : `Profiles`}

`;
  const items1 = entriesOf(contact_platforms);
  for (const key of items1) {
    profile_link = (site.data?.profile?.links ?? []).filter((item) => item?.key === key)?.[0];
    output += `- [${profile_link?.label ?? ''}](${profile_link?.url ?? ''})
`;
  }
  return output;
}
