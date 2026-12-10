import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

export default defineConfig({
  site: 'https://kannmu.com',
  output: 'static',
  integrations: [mdx()],
  trailingSlash: 'ignore',
  markdown: { shikiConfig: { langAlias: {gitattributes:'text'} } },
});
