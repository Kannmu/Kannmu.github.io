import renderPageJumpLinkHtml from './page-jump-link.js';
import renderSiteLegalLinksHtml from './site-legal-links.js';
import renderSiteNavLinksHtml from './site-nav-links.js';
import renderUiIconHtml from './ui-icon.js';
import { escapeHtml, formatDate } from '../lib/format.js';
export default function renderSiteFooterHtml({ document_lang, page, site } = {}) {
  let footer_feed;
  let output = '';
  output += `<!-- ==========================================================================
     Site footer
     ========================================================================== -->
<footer class="site-footer">
  <div class="site-footer__inner">
    <div class="site-footer__top">
      <div class="site-footer__identity">
        <p class="site-footer__name">${document_lang === 'zh-CN' ? `范林涵` : `Linhan Fan`}</p>
        <p class="site-footer__note">${document_lang === 'zh-CN' ? `人机交互、工程笔记和在线工具` : `${escapeHtml(site.tagline)}`}</p>
      </div>

      <nav class="site-footer__navigation" aria-labelledby="footer-navigation">
        <h2 class="site-footer__title" id="footer-navigation">${document_lang === 'zh-CN' ? `站内导航` : `On this site`}</h2>
        <ul class="site-footer__links">
          ${renderSiteNavLinksHtml(
            {
              document_lang,
              page,
              site,
            },
            {
              list: true,
            },
          )}
          ${renderSiteLegalLinksHtml(
            {
              page,
              site,
            },
            {
              list: true,
            },
          )}
          `;
  if (site.RSS) {
    footer_feed = site.data?.feeds?.[document_lang];
    output += `<li><a href="${footer_feed?.preview ?? ''}">${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'rss',
      },
    )}<span>RSS</span></a></li>`;
  }
  output += `
        </ul>
      </nav>

      <nav aria-labelledby="footer-profiles">
        <h2 class="site-footer__title" id="footer-profiles">${document_lang === 'zh-CN' ? `其他平台` : `Profiles`}</h2>
        <ul class="site-footer__links">
          <li>
            <a href="https://scholar.google.com/citations?user=i0o50FAAAAAJ&amp;hl=${document_lang === 'zh-CN' ? `zh-CN` : `en`}" target="_blank" rel="noopener noreferrer">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 1 9l11 6 9-4.91V17h2V9L12 3zM5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82z"/></svg>
              <span>Google Scholar</span>
            </a>
          </li>
          <li>
            <a href="https://orcid.org/0009-0000-8611-7194" target="_blank" rel="noopener noreferrer">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-2.4 4.6a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2zM8.4 3.6h1.5v17H8.4v-17zm3 3.9h3.2c2.6 0 4.4 1.7 4.4 4.4 0 2.6-1.8 4.5-4.4 4.5h-3.2V7.5zm1.5 1.4v6.2h1.6c1.9 0 3-.9 3-3.1 0-2.1-1.1-3.1-3-3.1h-1.6z"/></svg>
              <span>ORCID</span>
            </a>
          </li>
          <li>
            <a href="https://github.com/Kannmu" target="_blank" rel="noopener noreferrer">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .5C5.7.5.5 5.7.5 12c0 5 3.3 9.3 7.9 10.8.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.4-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.7 1.3 3.4 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.8 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.6 4.7 18.6 5 18.6 5c.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.5-2.7 5.5-5.3 5.8.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6 4.6-1.5 7.9-5.8 7.9-10.8C23.5 5.7 18.3.5 12 .5z"/></svg>
              <span>GitHub</span>
            </a>
          </li>
          <li>
            <a href="mailto:Kannmu@163.com">
              ${renderUiIconHtml(
                {
                  site,
                },
                {
                  name: 'mail',
                },
              )}
              <span>${document_lang === 'zh-CN' ? `电子邮件` : `Email`}</span>
            </a>
          </li>
        </ul>
      </nav>
    </div>

    <div class="site-footer__bottom"${page.page_jumps ? ` id="page-bottom" tabindex="-1"` : ''}>
      <span>&copy; ${formatDate(site.time, '%Y')} ${document_lang === 'zh-CN' ? `范林涵` : `Linhan Fan`}</span>
      ${
        page.page_jumps
          ? `${renderPageJumpLinkHtml(
              {
                document_lang,
              },
              {
                direction: 'up',
              },
            )}`
          : ''
      }
    </div>
  </div>
</footer>
`;
  return output;
}
