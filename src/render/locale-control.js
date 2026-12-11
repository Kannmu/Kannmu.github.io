import renderUiIconHtml from './ui-icon.js';
import { escapeHtml } from '../lib/format.js';
export default function renderLocaleControlHtml({ site } = {}, props = {}) {
  return `<a${props.id ? ` id="${escapeHtml(props.id)}"` : ''} class="locale-control${props.class ? ` ${props.class ?? ''}` : ''}" href="${escapeHtml(props.href)}" aria-label="${props.lang === 'en' ? `English` : props.lang === 'zh-CN' ? `简体中文` : ''}" lang="${escapeHtml(props.lang)}" hreflang="${escapeHtml(props.lang)}"${props.tool ? ` data-tool-language data-site-language` : ` data-site-language`}>
  ${renderUiIconHtml(
    {
      site,
    },
    {
      name: 'globe',
      inline: props.inline,
    },
  )}<span>${props.lang === 'en' ? `English` : props.lang === 'zh-CN' ? `简体中文` : ''}</span>
</a>
`;
}
