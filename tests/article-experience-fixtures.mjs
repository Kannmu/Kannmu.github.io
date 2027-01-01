import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
export const routes = JSON.parse(read('../src/data/routes.json'));
export const articles = ['en', 'zh'].flatMap(dir => readdirSync(new URL(`../src/content/articles/${dir}/`, import.meta.url))
  .map(file => {
    const [, yaml, ...body] = read(`../src/content/articles/${dir}/${file}`).split(/^---[ \t]*\r?$/m);
    return { ...parse(yaml), body: body.join('\n---\n'), file };
  }));
