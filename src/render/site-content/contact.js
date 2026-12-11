import renderIcon from '../ui-icon.js';
import { escapeHtml } from '../../lib/format.js';

export default function contact({page,site}) {
  const zh = page.lang === 'zh-CN';
  const links = site.data.profile.links;
  const key = (url, icon, label) => `<a class="panel-key" href="${escapeHtml(url)}">${renderIcon({site},{name:icon})}${escapeHtml(label)}</a>`;
  const profiles = ['github','scholar','orcid','linkedin'].map(id => links.find(link => link.key === id)).filter(Boolean);
  return `<nav class="contact-keys" aria-label="${zh?'联系':'Contact'}">
    ${key('mailto:'+site.data.profile.contact.email_academic,'mail',zh?'学术交流':'Research')}
    ${key('mailto:'+site.email,'mail',zh?'网站反馈':'Site feedback')}
    ${profiles.map(link => key(link.url, 'arrow-up-right', link.label)).join('\n')}
  </nav>`;
}
