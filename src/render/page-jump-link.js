export default function renderPageJumpLinkHtml({ document_lang } = {}, props = {}) {
  let jump_icon_path, jump_label, jump_target;
  if (props.direction === 'down') {
    jump_target = '#page-bottom';
    jump_icon_path = 'M5 21h14M12 3v14m-6-6 6 6 6-6';
    jump_label = '';
    jump_label += `${document_lang === 'zh-CN' ? `跳到底部` : `Jump to bottom`}`;
  } else {
    jump_target = '#top';
    jump_icon_path = 'M5 3h14M12 21V7m-6 6 6-6 6 6';
    jump_label = '';
    jump_label += `${document_lang === 'zh-CN' ? `回到顶部` : `Back to top`}`;
  }
  return `<a class="tool-btn page-jump-link" href="${jump_target ?? ''}" aria-label="${jump_label ?? ''}" title="${jump_label ?? ''}">
  <svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${jump_icon_path ?? ''}"/></svg>
</a>
`;
}
