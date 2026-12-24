import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const configs = {
  tools: { dir: 'tools', catalog: 'src/data/site/tools.json', output: 'src/data/site/tool_updates.json',
    excluded: ['src/data/site/tools.json','src/data/site/tool_updates.json','src/data/site/tool_editorial_en.yml'] },
  games: { dir: 'games', catalog: 'src/data/site/games.yml', output: 'src/data/site/game_updates.json',
    excluded: ['src/data/site/games.yml','src/data/site/game_updates.json','src/data/site/game_editorial_en.yml'] },
};
const git = (cwd,...args) => execFileSync('git',args,{cwd,encoding:'utf8',maxBuffer:32*1024*1024});
const iso = date => date.toISOString().replace(/\.000Z$/,'Z');
const routePath = url => { const path=url?.split(/[?#]/,1)[0]; return path?.startsWith('/')&&!path.startsWith('//')&&path.length>1?`public${path}`:undefined; };

function ownersFor(entries, kind) {
  const cfg=configs[kind], ids=new Set(entries.map(e=>e.id)), explicit=new Map();
  for(const entry of entries){
    const urls=kind==='games'?[entry.url??`/${cfg.dir}/${entry.id}/`,`/${cfg.dir}/${entry.id}/zh/`,...Object.values(entry.localized_urls??{})]:[entry.url,...Object.values(entry.localized_urls??{})];
    for(const path of new Set([...urls.map(routePath).filter(Boolean),...(entry.update_paths??[])])){if(!explicit.has(path))explicit.set(path,new Set());explicit.get(path).add(entry.id);}
  }
  const owns=path=>{
    if(cfg.excluded.includes(path)||new RegExp(`^public/${cfg.dir}/[^/]+/README\\.md$`).test(path))return [];
    const result=new Set(explicit.get(path));
    for(const {index} of path.matchAll(/\//g))for(const id of explicit.get(path.slice(0,index+1))??[])result.add(id);
    const match=new RegExp(`^public/${cfg.dir}/([^/]+)/`).exec(path);if(ids.has(match?.[1]))result.add(match[1]);
    const data=/^src\/data\/site\/(?:[^/]+\/)*([^/]+)\.(?:json(?:\.gz)?|ya?ml|csv|tsv)$/.exec(path)?.[1];
    if(data){const id=data.replaceAll('_','-');if(ids.has(id))result.add(id);else{const copy=data.replace(/_(?:copy|ui)$/,'').replaceAll('_','-');if(ids.has(copy))result.add(copy);}}
    const template=/^src\/render\/(?:[^/]+\/)*([^/]+)\.[^./]+$/.exec(path)?.[1];if(ids.has(template))result.add(template);
    return result;
  };
  return owns;
}

export function collectUpdates(root, entries, stagedAt, kind='tools') {
  const cfg=configs[kind];if(!cfg)throw new Error(`Unknown directory category: ${kind}`);
  if(git(root,'rev-parse','--is-shallow-repository').trim()==='true')throw new Error(`${kind} update dates require a full Git history.`);
  const owns=ownersFor(entries,kind), dates=new Map();
  if(stagedAt!==undefined){const d=new Date(stagedAt);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(stagedAt)||Number.isNaN(d.valueOf())||iso(d)!==stagedAt)throw new Error('--staged-at requires whole-second UTC (YYYY-MM-DDTHH:mm:ssZ).');
    for(const p of git(root,'diff','--cached','--name-only','-z','--no-renames').split('\0'))for(const id of owns(p))dates.set(id,stagedAt);}
  const paths=[...new Set([`public/${cfg.dir}/`,'src/data/site/','src/render/',...entries.flatMap(e=>[e.url,...Object.values(e.localized_urls??{})].map(routePath).filter(Boolean).concat(e.update_paths??[]))])];
  const history=git(root,'--literal-pathspecs','log','--first-parent','--diff-merges=first-parent','--root','--format=%x00@%ct','--name-only','-z','--no-renames','HEAD','--',...paths);let timestamp;
  for(const r of history.split('\0')){if(r.startsWith('@'))timestamp=iso(new Date(Number(r.slice(1))*1000));else if(r)for(const id of owns(r.replace(/^\n/,'')))if(!dates.has(id))dates.set(id,timestamp);if(dates.size===entries.length)break;}
  return Object.fromEntries([...dates.keys()].sort().map(id=>[id,dates.get(id)]));
}

export function runDirectoryDates(kind,args=[]){
  const cfg=configs[kind];if(!cfg)throw new Error(`Unknown directory category: ${kind}`);
  if(args.length&&(args.length!==2||args[0]!=='--staged-at'))throw new Error(`Usage: node scripts/${kind}/directory-dates.mjs [--staged-at YYYY-MM-DDTHH:mm:ssZ]`);
  const root=git(process.cwd(),'rev-parse','--show-toplevel').trim(),raw=readFileSync(resolve(root,cfg.catalog),'utf8');
  const entries=kind==='tools'?(JSON.parse(raw).tools??[]):(require('yaml').parse(raw).games??[]);
  const body=`${JSON.stringify(collectUpdates(root,entries,args[1],kind),null,2)}\n`,target=resolve(root,cfg.output);
  if(!existsSync(target)||readFileSync(target,'utf8').replaceAll('\r\n','\n')!==body)writeFileSync(target,body);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const kind=process.argv[2]==='--kind'?process.argv[3]:'tools';runDirectoryDates(kind,process.argv[2]==='--kind'?process.argv.slice(4):process.argv.slice(2));
}
