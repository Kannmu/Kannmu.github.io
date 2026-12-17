import { routes, siteContent, bodyMarkup } from '../lib/render.js';
export function getStaticPaths(){
  return Object.entries(routes).filter(([url,p])=>!p.astro && !url.endsWith('/')).map(([url,page])=>({params:{resource:url.slice(1)},props:{page:{...page,url}}}));
}
export async function GET({props}){
  const {page}=props;
  const types={json:'application/json',xml:'application/xml',js:'text/javascript',txt:'text/plain',html:'text/html',md:'text/markdown'};
  const mime=types[page.url.split('.').pop()] ?? 'application/octet-stream';
  let site = await siteContent();
  if (page.url === '/feed.xml') {
    // Expanded feed HTML belongs to this response, not the shared article index.
    site = { ...site, posts: site.posts.map(post => ({ ...post })) };
    const [{ getEntry, render }, { experimental_AstroContainer }] = await Promise.all([import('astro:content'),import('astro/container')]);
    const {default: mdx} = await import('@astrojs/mdx/server.js');
    const container = await experimental_AstroContainer.create({renderers:[{name:'astro:jsx',ssr:mdx}]});
    for (const post of site.posts.filter(post => !post.noindex).slice(0,10)) {
      const { Content } = await render(await getEntry('articles',post.articleId));
      post.content = await container.renderToString(Content);
    }
  }
  let content;
  if (page.layout) {
    const { experimental_AstroContainer } = await import('astro/container');
    const { default: Layout } = page.layout === 'gym' ? await import('../layouts/Gym.astro') :
      page.layout === 'moved' ? await import('../layouts/Moved.astro') : await import('../layouts/Space.astro');
    const container = await experimental_AstroContainer.create();
    content = await container.renderToString(Layout, {props:{page,site}, request:new Request(new URL(page.url,site.url))});
  } else content = await bodyMarkup(page,site);
  return new Response(content,{headers:{'Content-Type':mime+'; charset=utf-8'}});
}
