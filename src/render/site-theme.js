import { fallback } from '../lib/format.js';
import { inlineScript } from '../lib/inline-script.js';

const bootstrap = inlineScript(`
  (() => {
    const root = document.documentElement;
    root.classList.add('js');
    let theme;
    try { theme = localStorage.getItem('theme'); } catch { /* Storage can be blocked. */ }
    if (theme === 'light' || theme === 'dark') {
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (!meta.hasAttribute('data-site-chrome-only')) meta.content = theme;
    } else {
      theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    root.dataset.theme = theme;
  })();
`);

export default function renderSiteThemeHtml({} = {}, props = {}) {
  return `<meta name="color-scheme" content="${fallback(props.scheme, 'light dark') ?? ''}"${props.chrome_only ? ` data-site-chrome-only` : ''}>
${bootstrap}
`;
}
