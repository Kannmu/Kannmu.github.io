import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import { satteri } from '@astrojs/markdown-satteri';
import { articleMath } from './src/lib/article-math.mjs';

export default defineConfig({
  site: 'https://kannmu.com',
  output: 'static',
  integrations: [mdx()],
  trailingSlash: 'ignore',
  markdown: {
    shikiConfig: { langAlias: { gitattributes: 'text' } },
    processor: satteri({
      features: { math: { singleDollarTextMath: false } },
      mdastPlugins: [articleMath],
    }),
  },
});
