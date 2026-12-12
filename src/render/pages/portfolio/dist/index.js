import renderAdsHtml from '../../../ads.js';
export default function renderPagesPortfolioDistIndexHtml({ page, site } = {}) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Linhan Fan | Interactive Portfolio Demo</title>
    <meta name="robots" content="noindex" />
    ${renderAdsHtml({
      page,
      site,
    })}
    <meta
      name="description"
      content="Linhan Fan’s interactive portfolio demo: ultrasonic phased arrays, mid-air ultrasonic haptics, gaze interaction, and brain–computer interfaces."
    />
    <meta name="theme-color" content="#050505" />
    <script data-cfasync="false" defer src="/js/site-locale.js" data-locale-query></script>
    <script data-cfasync="false" type="module" crossorigin="anonymous" src="./assets/index-CQc6jtab.js"></script>
    <link rel="stylesheet" crossorigin href="./assets/index-OXSFsNFl.css">
  </head>
  <body>
    <div id="app"></div>
    <noscript>
      <a href="/portfolio/">Linhan Fan’s portfolio</a> · <a href="/zh/portfolio/" lang="zh-CN">范林涵的作品集</a>
    </noscript>
  </body>
</html>
`;
}
