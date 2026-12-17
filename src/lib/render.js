import { getCollection } from 'astro:content';
import { readdirSync } from 'node:fs';
import { parse } from 'yaml';
import { marked } from 'marked';
import config from '../data/site.yml?raw';
import authoredRoutes from '../data/routes.json';
import {redirectPages,edgeRules} from './redirects.js';
const routes={...authoredRoutes,...redirectPages};

const sources = import.meta.glob('../data/site/**/*.{json,yml}', { eager: true, query: '?raw', import: 'default' });
const data = {};
for (const [file, text] of Object.entries(sources)) {
  const keys = file.slice('../data/site/'.length).replace(/\.(json|yml)$/, '').split('/');
  const name = keys.pop();
  const parent = keys.reduce((record, key) => record[key] ??= {}, data);
  parent[name] = file.endsWith('.json') ? JSON.parse(text) : parse(text);
}
const views = import.meta.glob('../render/**/*.js', { eager: true, import: 'default' });
function view(name, context) {
  const component = views[`../render/${name}.js`];
  if (!component) throw new Error(`Unknown page component ${name} for ${context.page.url}`);
  return component(context);
}
const static_files = readdirSync('public', {recursive:true, withFileTypes:true}).filter(entry=>entry.isFile()).map(entry=>{
  const path = '/' + (entry.parentPath + '/' + entry.name).replaceAll('\\','/').split('public/').pop();
  return {path, extname:path.match(/\.[^/.]+$/)?.[0]};
});
// One immutable snapshot per static build. Development must still see edits between requests.
let snapshot;
export function siteContent() {
  if (import.meta.env.DEV) return buildSite();
  return snapshot ??= buildSite();
}

async function buildSite() {
  const articles = (await getCollection('articles')).map(entry => ({ ...entry.data, url:entry.data.permalink, articleId:entry.id,
    layout: entry.data.scenes ? 'story' : entry.data.lang === 'zh-CN' ? 'post' : 'page', content:entry.rendered?.html ?? entry.body }));
  const posts = articles.filter(entry=>entry.lang === 'zh-CN').sort((a,b)=>b.date-a.date);
  for (const [i,post] of posts.entries()) { post.previous=posts[i+1] && {title:posts[i+1].title,url:posts[i+1].url}; post.next=posts[i-1] && {title:posts[i-1].title,url:posts[i-1].url}; post.collection='posts'; }
  const pages = [...Object.entries(routes).map(([url, page])=>({...page,url})), ...articles.filter(page=>page.lang==='en')];
  const settings = parse(config);
  if (import.meta.env.DEV || process.env.KANNMU_PREVIEW === '1') settings.adsense_auto_ads = false;
  return {...settings,time:new Date(),data,pages,posts,static_files};
}
export {routes};
export function bodyMarkup(page,site,articleBody) {
  if (page.url === "/_redirects") return edgeRules;
  if (page.snapshot) return JSON.stringify(page.snapshot.split("/").reduce((value,key)=>value[key],site.data));
  const context = {page,site};
  let content = articleBody ?? (page.view ? view(page.view, context) : '');
  if (page.markdown) content=marked.parse(content);
  return content;
}
