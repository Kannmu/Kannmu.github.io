import { formatDate } from '../../lib/format.js';
export default function renderSiteContentArticleDateHtml({ page } = {}, props = {}) {
  return `${page.lang === 'zh-CN' ? `${props.short ? `${formatDate(props.date, '%-m月%-d日')}` : `${formatDate(props.date, '%Y年%-m月%-d日')}`}` : `${props.short ? `${formatDate(props.date, '%b %-d')}` : `${formatDate(props.date, '%b %-d, %Y')}`}`}`;
}
