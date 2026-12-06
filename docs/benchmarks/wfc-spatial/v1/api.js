import {episode} from './episode.js';
import {renderer} from './render.js';
import {normalize,fromQuery} from './contract.js';

export const spec=await (await fetch(new URL('../spec/schema.json',import.meta.url))).json();
export const defs=spec.$defs;
const canvas=document.querySelector('#view');
const draw=renderer(canvas),capture=()=>canvas.toDataURL('image/png');
let config=normalize(fromQuery(new URLSearchParams(location.search),defs),defs),live;
const humanView=!!document.querySelector('#setup') && !document.documentElement.classList.contains('headless');
let announced=false,queue=Promise.resolve();
function notify(detail){if(humanView)window.dispatchEvent(new CustomEvent('wfc-state',{detail}));}
async function advance(action){const outcome=await ready().step(action);await inform(outcome.observation,outcome.done);return outcome;}
async function inform(observation,done){
  if(!humanView || done && announced)return;
  if(done)announced=true;
  // Automated batch runs never accumulate a human-side archive.
  notify({observation,done,trace:done && !config.batch_mode ? await ready().exportTrace():null});
}
function serial(fn){return (...args)=>{const result=queue.then(()=>fn(...args));queue=result.catch(()=>{});return result;};}
function reset(seed){
  const next=normalize({...config,seed:seed??config.seed},defs);
  const session=episode(next,defs,draw,capture);
  const gl=canvas.getContext('webgl2');gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const obs=session.initial();live=session;config=next;announced=false;notify({config:structuredClone(config),observation:obs,done:false});return obs;
}
const api=Object.freeze({
  configure:serial(input=>{const next=normalize(input,defs);config=next;live=null;return structuredClone(next);}),
  reset:serial(({seed}={})=>reset(seed)),
  step:serial(advance),observe:serial(ch=>ready().observe(ch)),submit:serial(async a=>{await advance({type:'SUBMIT_ANSWER',answer:a});return ready().evaluate();}),
  evaluate:serial(async()=>{const r=await ready().evaluate();await inform(null,true);return r;}),exportTrace:serial(opts=>ready().exportTrace(opts))
});
function ready(){if(!live)throw Error('Call reset after configure.');return live;}
export const initialObservation=reset();
export const initialConfig=structuredClone(config);
window.KannmuBench=Object.freeze({...(window.KannmuBench??{}),wfcSpatial:api});
export {api};
const ctx=document.modelContext??navigator.modelContext;
if(ctx?.registerTool){
  const object=(properties={},required=[])=>({type:'object',properties,required,additionalProperties:false});
  const tools=[
    ['init','Configure and start a fresh episode.',object({config:defs.config},['config']),defs.observation,serial(({config:input})=>{config=normalize(input,defs);return reset();})],
    ['step','Take one action and receive the enabled sensors.',object({action:defs.action},['action']),defs.step,({action})=>api.step(action)],
    ['observe','Read enabled channels without advancing the episode.',object({channels:defs.config.properties.obs}),defs.observation,({channels})=>api.observe(channels)],
    ['submit','Finish with a structured answer and receive the score.',object({answer_payload:defs.answer},['answer_payload']),defs.report,({answer_payload})=>api.submit(answer_payload)],
    ['evaluate','Finish the current episode and open the score report.',object(),defs.report,()=>api.evaluate()],
    ['reset','Discard this episode and start a new seed with the current configuration.',object({seed:defs.config.properties.seed}),defs.observation,({seed})=>api.reset({seed})]
  ];
  const expand=v=>Array.isArray(v)?v.map(expand):v&&typeof v==='object'?(v.$ref?expand(defs[v.$ref.split('/').at(-1)]):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,expand(x)]))):v;
  const controller=new AbortController();
  for(const [id,description,input,output,run] of tools){ctx.registerTool({name:'wfc_spatial_'+id,description,inputSchema:expand(input),outputSchema:expand(output),async execute(args){const result=await run(args);return {content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result};}},{signal:controller.signal});}
  addEventListener('pagehide',e=>{if(!e.persisted)controller.abort();},{once:true});
}
