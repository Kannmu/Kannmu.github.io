// Maintainer command. Nothing from this script is loaded by the public page.
// Validate the full trace first; derive the static, bilingual ranking input second.
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {normalize,canonical} from '../../docs/benchmarks/wfc-spatial/v1/contract.js';
import {episode} from '../../docs/benchmarks/wfc-spatial/v1/episode.js';
const root=new URL('../../docs/',import.meta.url),bench=new URL('benchmarks/wfc-spatial/',root);
const dir=new URL('results/',bench),target=new URL('_data/wfc_runs.json',root);
const json=async url=>JSON.parse(await readFile(url,'utf8'));
const defs=(await json(new URL('spec/schema.json',bench))).$defs,runs=[];
let updated_at='';
for(const filename of (await readdir(dir)).sort()){
  if(!filename.endsWith('.json')||filename==='leaderboard.json')continue;
  const r=await json(new URL(filename,dir));
  assert.match(r.id,/^[a-z0-9][a-z0-9-]+$/);assert.equal(filename,r.id+'.json');
  for(const key of ['origin','model','reasoning','split','prompt'])assert.ok(typeof r[key]==='string' && r[key].trim(),key);
  assert.ok(r.harness?.agent && r.harness?.playwright && r.harness?.chromium,'Missing harness metadata');
  assert.equal(r.trace_file,r.id+'.jsonl');const bytes=await readFile(new URL(r.trace_file,dir));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),r.file_sha256);
  const tasks=[];let passed=0;
  for(const line of bytes.toString('utf8').trimEnd().split('\n')){
    const tr=JSON.parse(line),c=normalize(tr.config,defs);const e=episode(c,defs,()=>{},()=>''),obs=e.initial();
    const row=r.results[tasks.length];assert.deepEqual(row.config,c);
    if(row.assignment)assert.equal(row.assignment,obs.task_prompt.text);
    for(const step of tr.steps)await e.step(step.action);
    if(tr.evaluation.reason==='EVALUATE')await e.evaluate();
    const {evaluation:ev,poses,nodes}=await e.exportTrace();
    assert.deepEqual(tr.poses,poses);assert.deepEqual(tr.nodes,nodes);
    for(const key of Object.keys(ev))if(key!=='timestamp')assert.deepEqual(ev[key],tr.evaluation[key],`${r.id}/${c.seed}/${key}`);
    assert.deepEqual(row.evaluation,tr.evaluation);
    assert.ok(!Number.isNaN(Date.parse(tr.evaluation.timestamp)));if(updated_at<tr.evaluation.timestamp)updated_at=tr.evaluation.timestamp;
    passed+=ev.metrics.SR;
    tasks.push({task:c.task,seed:c.seed,steps:ev.steps,...Object.fromEntries(['SR','SPL','topology_f1','qa_accuracy'].map(k=>[k,ev.metrics[k]]))});
  }
  assert.equal(tasks.length,r.episodes);assert.equal(r.results.length,r.episodes);assert.equal(passed/tasks.length,r.success_rate);
  runs.push({id:r.id,origin:r.origin,model:r.model,reasoning:r.reasoning,protocol:r.split,harness:r.harness.agent+' + Playwright',episodes:r.episodes,passed,success_rate:r.success_rate,record:'results/'+filename,trace:'results/'+r.trace_file,tasks});
}
const summary={updated_at,runs};
if(process.argv.includes('--write'))await writeFile(target,JSON.stringify(summary,null,2)+'\n');
else assert.equal(canonical(await json(target)),canonical(summary),'Stale ranking: verify the source then run with --write');
console.log(`Verified ${runs.length} maintainer run(s), ${runs.reduce((sum,r)=>sum+r.episodes,0)} episodes. No scores uploaded.`);
