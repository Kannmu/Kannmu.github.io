import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
const articles = defineCollection({
  loader: glob({ base: './src/content/articles', pattern: '**/*.{md,mdx}' }),
  schema: z.object({ title: z.string(), lang: z.enum(['en', 'zh-CN']), permalink: z.string().startsWith('/'), date: z.coerce.date(), tags: z.array(z.string()).default([]), project_page: z.string().regex(/^\/(tools|games|gyms)\/[a-z0-9-]+\/(zh\/)?$/).optional() }).passthrough(),
});
export const collections = { articles };
