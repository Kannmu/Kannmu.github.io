import catalog from '../data/site/tools.json';
import aliases from '../data/site/route_aliases.json';

const tools = [...catalog.tools,...(catalog.unlisted ?? [])];
const moves = tools.flatMap(tool => (tool.legacy ?? []).map(from => ({from,to:tool.url ?? `/tools/${tool.id}/`,lang:'en',title:tool.name})));
for (const {from,to,pages,assets = {}} of aliases) {
  for (const [suffix,lang] of Object.entries(pages)) moves.push({from:from+suffix,to:to+suffix,lang});
  for (const [oldName,newName] of Object.entries(assets)) moves.push({from:from+oldName,to:to+newName});
}
export const redirectPages = Object.fromEntries(moves.filter(move=>move.lang).map(move=>[move.from,{
  layout:'moved',lang:move.lang,title:move.title,sitemap:false,redirect_destination:move.to,
}]));
redirectPages['/_redirects'] = {sitemap:false};
const variants = path => path.endsWith('/') ? [path,path.slice(0,-1),path+'index.html'] : [path];
export const edgeRules = [
  // Static tool indexes bypass the Pages Function that returns 410 for retired pages.
  '/tools/kannmu-remote/llms.txt /llms.txt 301',
  ...moves.flatMap(move=>variants(encodeURI(move.from)).map(path=>`${path} ${move.to} 301`)),
  ...aliases.map(({from,to})=>`${from}* ${to}:splat 301`),'',
].join('\n');
