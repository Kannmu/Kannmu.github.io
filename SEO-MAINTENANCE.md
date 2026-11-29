# Search and discovery maintenance

## Authoring and release

- Keep the English URL stable. Put new Simplified Chinese equivalents at a stable route, set `lang: zh-CN`, and give both pages the same `translation_key`. The shared templates generate reciprocal `hreflang`, an English `x-default`, and a regular language link. Link to the locale you are writing in.
- Write a unique title, description, and useful answer or worked example in the delivered HTML. A tool may mount its work surface with JavaScript; the title, sources, and a route back to the directory should still be available without JavaScript. For existing static apps published by the tool CLI, put optional article fragments in `docs/_includes/static-tools/<id>.html`.
- Register tool URLs in `docs/_data/tools.json`. Add English directory copy in `docs/_data/tool_editorial_en.yml` when the original catalog entry is Chinese. The directory, sitemap and `/api/catalog.json` are generated on build. `docs/llms.txt` links to the site’s main content and any registered machine-readable tool sources.
- Use `last_modified_at` only for a material content update. Give intentionally non-indexable pages `noindex: true` and `sitemap: false`. Keep legacy redirects outside of the sitemap and continue to let crawlers reach them.
- The discovery workflow builds with the GitHub Pages Jekyll image and runs `python3 scripts/check-site.py _site` on site changes. It does not deploy or create commits. Batch related edits into one site release when possible; leave another developer’s tool work out of the batch until it is ready.

## Post-release checks

1. In Google Search Console, confirm that the `https://kannmu.top/sitemap.xml` submission is successful. Inspect `/`, `/tools/`, `/zh/tools/`, the OpenMonitor article, and priority tools from the “Crawled, currently not indexed” export. Compare Google's selected canonical, rendered HTML and last crawl date.
2. Use the same date window for a before/after comparison, then segment by page, query, device and country. Start with OpenMonitor, Python Efficiency, and the portfolio. Track clicks, impressions, average position and CTR. Check Search Console’s generative AI performance reports and controls when shown for the property.
3. Use PageSpeed Insights and Search Console’s Core Web Vitals report on mobile. Track the 75th-percentile LCP, INP and CLS once field data is available. Profile each large tool separately before changing its bundle.

## AdSense

- Verify the site with the ownership meta tag and the `ads.txt` record. The verification tag remains on ad-free pages. The public Privacy and Contact links are available in both locales.
- In AdSense, confirm site status, review Policy Center, and publish a [Google-certified CMP](https://support.google.com/adsense/answer/13554116) via Privacy & messaging or another certified integration. Test acceptance, refusal, and withdrawal in the EEA, UK and Switzerland. Keep the runtime off while configuring the consent flow.
- After the CMP flow is verified, enable `adsense_serving_enabled` in the site configuration; only pages with `ads: true` will serve ads. Review Auto ads exclusions or use manual slots on substantive content, away from navigation and application controls. Check for layout shift and accidental click risk on mobile.
- The shared heads don't load Baidu Analytics or Ahrefs Analytics during this rollout. Use Search Console for discovery metrics. Reintroduce traffic analytics only after deciding on consent and updating the privacy disclosures for the chosen provider.
