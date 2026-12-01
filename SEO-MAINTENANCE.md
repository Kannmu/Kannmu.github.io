# Search and discovery maintenance

## Authoring and release

- Keep the English URL stable. Put new Simplified Chinese equivalents at a stable route, set `lang: zh-CN`, and give both pages the same `translation_key`. The shared templates generate reciprocal `hreflang`, an English `x-default`, and a regular language link. Link to the locale you are writing in.
- Write a unique title, description, and useful answer or worked example in the delivered HTML. A tool may mount its work surface with JavaScript; the title, sources, and a route back to the directory should still be available without JavaScript. For existing static apps published by the tool CLI, put optional article fragments in `docs/_includes/static-tools/<id>.html`.
- Register tool URLs in `docs/_data/tools.json`. Provide `machine.data` and `machine.context` (and `machine.csv` when available) to add a tool to the bilingual dataset pages, `/tools/catalog.json` and `llms.txt`. Link to the new catalog route: production routes `/api/*` separately even though the old Jekyll output remains.
- Use `last_modified_at` only for a material content update. Give intentionally non-indexable pages `noindex: true` and `sitemap: false`. Keep legacy redirects outside of the sitemap and continue to let crawlers reach them.
- The discovery workflow validates pull requests. On default-branch pushes it waits for Cloudflare Pages to deploy that commit, checks the public sitemap, catalog, download links and share metadata, then notifies [IndexNow](https://www.indexnow.org/documentation) of selected new or edited canonical pages. Routine snapshot-only refreshes, aliases, query strings and assets are not submitted. To replay a missed batch, run **Check site discovery** on the default branch with up to 50 space-separated canonical paths in `routes`. Run `python3 scripts/search-discovery.py --site _site` for a live check without a submission.

## Cloudflare Pages

- The public domain uses the `kannmu-github-io` Pages project; GitHub Pages builds the same branch independently. Keep `noindex` scoped to the duplicate Pages hostname in `docs/_headers`, never the public domain.
- Pages compiles `docs/functions/site-locale.js` and `docs/functions/mcp.js` separately from Jekyll. The root middleware serves HTML by default. Markdown requires an explicit `Accept: text/markdown` preference stronger than any explicit HTML preference. The release check fetches both formats from the public domain. Static JSON, feeds, assets, and existing `/api/*` Worker routes stay on their normal response paths. `_routes.json` keeps those static routes out of Function invocations. The MCP endpoint is public, read-only, stateless, and uses the Pages asset binding for `/tools/catalog.json`.
- Public agent metadata lives under `/.well-known/`, with the RFC 9727 API catalog, Agent Skills index, MCP cards, and Auth.md registration document. Keep the published skill digest synchronized with its raw source when its content changes.

- If a public URL becomes unreadable to a crawler, check Cloudflare Security Events for the challenged request before changing protections. Bot Fight Mode is off because it challenged public pages and the sitemap; keep the managed WAF and DDoS protection enabled.

## Post-release checks

1. In Google Search Console, inspect the dataset pages, GGUF Size Planner, Web Slop Index and Journal APC Compare first. Compare selected canonicals, last crawl dates and index status. The regular sitemap remains the Google discovery channel.
2. Compare 28 days before and after release by canonical URL, query, country and device. Track impressions, clicks and CTR for non-brand queries. Use the Search Console Generative AI report for AI impressions if available and Bing Webmaster Tools for crawl activity and citations. IndexNow receipt is not indexing; neither clicks nor citations measure downloads or task completion.
3. Use PageSpeed Insights and Search Console’s Core Web Vitals report on mobile. Track the 75th-percentile LCP, INP and CLS once field data is available. Profile each large tool separately before changing its bundle.

## AdSense

- Verify the site with the ownership meta tag and the `ads.txt` record. The verification tag remains on ad-free pages. The public Privacy and Contact links are available in both locales.
- In AdSense, confirm site status, review Policy Center, turn Auto ads off at the site level, and publish a [Google-certified CMP](https://support.google.com/adsense/answer/13554116) via Privacy & messaging or another certified integration. Test acceptance, refusal, and withdrawal in the EEA, UK and Switzerland. Keep the runtime off until those checks pass.
- Register each exact route in the [manual placement list](docs/_data/manual_ads.json), configure the matching responsive Display unit ID and then enable `adsense_serving_enabled`. Do not add a page-wide AdSense loader. See the [setup and rollback steps](docs/_doc/adsense.md).
- The shared heads don't load Baidu Analytics or Ahrefs Analytics during this rollout. Use Search Console for discovery metrics. Reintroduce traffic analytics only after deciding on consent and updating the privacy disclosures for the chosen provider.
