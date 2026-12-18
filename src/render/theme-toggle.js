import { inlineScript } from '../lib/inline-script.js';
import runtime from '../lib/site-controls-runtime.js?raw';

// Install once, after all adjacent keys have been parsed, not between controls.
export const controlsRuntime = inlineScript(runtime);

export default function renderThemeToggleHtml({} = {}, props = {}) {
  let theme_label;
  theme_label = '';
  theme_label += `${props.lang === 'zh-CN' ? `${props.chrome_only ? `站点深色模式` : `深色模式`}` : `${props.chrome_only ? `Site dark mode` : `Dark mode`}`}`;
  const sound = props.lang === 'zh-CN' ? '交互音效' : 'Interaction sounds';
  return `<button class="${props.class ?? ''} sound-key" data-site-sound type="button" hidden aria-label="${sound}" title="${sound}" aria-pressed="true">
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z"/><path class="waves" d="M15 9q3 3 0 6m3-9q6 6 0 12"/><path class="silence" d="m16 10 5 5m0-5-5 5"/></svg></button>
<button class="theme-toggle ${props.class ?? ''}" id="themeToggle" type="button" hidden aria-label="${theme_label ?? ''}" title="${theme_label ?? ''}" aria-pressed="false">
  <svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"></path></svg>
  <svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path></svg>
</button>
`;
}
