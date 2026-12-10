export default function renderThemeToggleHtml({} = {}, props = {}) {
  let theme_label;
  theme_label = '';
  theme_label += `${props.lang === 'zh-CN' ? `${props.chrome_only ? `站点深色模式` : `深色模式`}` : `${props.chrome_only ? `Site dark mode` : `Dark mode`}`}`;
  return `<button class="theme-toggle ${props.class ?? ''}" id="themeToggle" type="button" hidden aria-label="${theme_label ?? ''}" title="${theme_label ?? ''}" aria-pressed="false">
  <svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"></path></svg>
  <svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path></svg>
</button>
`;
}
