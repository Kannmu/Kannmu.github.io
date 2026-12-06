// The same published schema drives the JS API, WebMCP and the configuration form.
export function validate(value, spec, defs, path = 'input') {
  const fail = note => { throw new TypeError(`${path}: ${note}`); };
  if (spec.$ref) return validate(value, defs[spec.$ref.split('/').at(-1)], defs, path);
  if (spec.oneOf) {
    for (const choice of spec.oneOf) { try { validate(value,choice,defs,path); return; } catch {} }
    fail('does not match an accepted message format');
  }
  if ('const' in spec && value!==spec.const || spec.enum && !spec.enum.includes(value)) fail('unsupported value');
  const types = Array.isArray(spec.type)?spec.type:[spec.type];
  if(spec.type && !types.some(type => type==='null'?value===null:type==='integer'?Number.isSafeInteger(value):type==='array'?Array.isArray(value):type==='object'?value!==null && typeof value==='object' && !Array.isArray(value):typeof value===type)) fail('wrong type');
  if (typeof value==='number' && (!Number.isFinite(value)||value<spec.minimum||value>spec.maximum)) fail('outside supported range');
  if (spec.pattern && !new RegExp(spec.pattern).test(value)) fail('invalid format');
  if (Array.isArray(value)) {
    if(value.length<spec.minItems||value.length>spec.maxItems||spec.uniqueItems && new Set(value).size!==value.length)fail('invalid array');
    value.forEach((v,i)=>validate(v,spec.prefixItems?.[i]??spec.items,defs,`${path}[${i}]`));
  }
  if (spec.properties) {
    for(const k of spec.required??[])if(!Object.hasOwn(value,k))fail(`missing ${k}`);
    for(const [k,v] of Object.entries(value)) {if(!Object.hasOwn(spec.properties,k)) fail(`unknown field ${k}`); validate(v,spec.properties[k],defs,`${path}.${k}`);}
  }
}
export function normalize(input,defs) {
  validate(input,defs.config,defs,'config');
  const c=Object.fromEntries(Object.entries(defs.config.properties).map(([k,v])=>[k,structuredClone(input[k]??v.default)]));
  c.seed=BigInt(c.seed).toString(); c.obs.sort();
  if(c.task==='vertical_nav') c.grid[2]=Math.max(3,c.grid[2]);
  if(c.task==='sensor_degraded') {c.res=input.res??[224,224]; c.fov=input.fov??44; c.noise=input.noise??.08;}
  return c;
}
export function fromQuery(params,defs) {
  const o={}; for(const [k,v] of params) {
    if(k==='headless'||k==='lang')continue;
    const p=defs.config.properties[k];if(!p)continue;
    if(k==='grid'||k==='res')o[k]=v.split('x').map(Number);
    else if(k==='obs')o[k]=v?v.split(','):[];
    else if(k==='camera_angles')o[k]=v.split(',').map(Number);
    else if(p.type==='boolean'){if(!['0','1','true','false'].includes(v))throw Error(`Invalid ${k}`);o[k]=v==='1'||v==='true';}
    else if(typeof p.default==='number')o[k]=Number(v);
    else o[k]=v;
  }return o;
}
export function toQuery(c) {
  return new URLSearchParams(Object.entries(c).map(([k,v])=>[k,Array.isArray(v)?v.join(['grid','res'].includes(k)?'x':','):typeof v==='boolean'?Number(v):v]));
}
export function canonical(v){return Array.isArray(v)?'['+v.map(canonical).join(',')+']':v!==null&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);}
export async function sha(v){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(v)));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');}
