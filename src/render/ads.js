import { escapeHtml } from '../lib/format.js';
export default function renderAdsHtml({ page, site } = {}) {
  return `${
    site.adsense_publisher && site.adsense_publisher !== ''
      ? `
<meta name="google-adsense-account" content="${escapeHtml(site.adsense_publisher)}">${
          site.adsense_auto_ads === true && page.no_ads !== true && page.noindex !== true
            ? `
<!--online-only--><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${escapeHtml(site.adsense_publisher)}" crossorigin="anonymous" fetchpriority="low" referrerpolicy="strict-origin-when-cross-origin"></script>`
            : ''
        }`
      : ''
  }
`;
}
