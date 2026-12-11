import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
const script=fileURLToPath(new URL('../games/directory-dates.mjs',import.meta.url));
const day=n=>`2025-02-${String(n).padStart(2,'0')}T01:02:03Z`;
function fixture(t){
 const cwd=mkdtempSync(join(tmpdir(),'game-dates-'));t.after(()=>rmSync(cwd,{recursive:true,force:true}));
 const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
 git('init','-q','-b','main');git('config','user.name','Game Dates');git('config','user.email','fixture@example.test');git('config','commit.gpgsign','false');
 const write=(p,s)=>{const f=join(cwd,p);mkdirSync(dirname(f),{recursive:true});writeFileSync(f,s);};
 const commit=(date,msg)=>execFileSync('git',['commit','-qm',msg],{cwd,env:{...process.env,GIT_AUTHOR_DATE:date,GIT_COMMITTER_DATE:date}});
 const save=(date,files)=>{for(const [p,s] of Object.entries(files))write(p,s);git('add','.');commit(date,'snapshot');};
 const yaml='games:\n  - id: alpha\n    localized_urls:\n      zh-CN: /games/alpha/zh/\n    update_paths:\n      - src/data/site/alpha_data.json\n  - id: beta\n';
 const run=(...args)=>{execFileSync(process.execPath,[script,...args],{cwd});return JSON.parse(readFileSync(join(cwd,'src/data/site/game_updates.json'),'utf8'));};
 return {cwd,git,write,commit,save,yaml,run};
}
test('Game timestamps track only Game routes and per-game update paths',t=>{
 const f=fixture(t);f.save(day(1),{'src/data/site/games.yml':f.yaml,'src/data/site/game_updates.json':'{}','public/games/alpha/index.html':'en','public/games/alpha/zh/index.html':'zh','public/games/beta/index.html':'beta','public/tools/beta/index.html':'tool'});
 f.write('public/games/alpha/app.mjs','changed');f.write('src/data/site/alpha_data.json','snapshot');f.git('add','.');
 assert.deepEqual(f.run('--staged-at',day(2)),{alpha:day(2),beta:day(1)});
 f.git('add','src/data/site/game_updates.json');f.commit(day(2),'publish dates');assert.deepEqual(f.run(),{alpha:day(2),beta:day(1)});assert.equal(f.git('status','--porcelain'),'');
});
test('Game maintenance-only edits do not update public dates',t=>{
 const f=fixture(t);f.save(day(1),{'src/data/site/games.yml':f.yaml,'src/data/site/game_updates.json':'{}','public/games/alpha/index.html':'en','public/games/beta/index.html':'beta'});
 f.write('docs/games/alpha/README.md','guide');f.git('add','.');f.commit(day(2),'maintenance guide');f.write('docs/games/alpha/README.md','revised');f.git('add','docs/games/alpha/README.md');
 assert.deepEqual(f.run('--staged-at',day(3)),{alpha:day(1),beta:day(1)});
});
