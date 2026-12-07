// WFC-Spatial 2.0 message contract and canonical configuration.
// This is intentionally dependency-free so the browser, Node tests and the
// replay verifier use identical validation and hashing.

const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const clone = value => typeof structuredClone === 'function' ? structuredClone(value) : value;

export function validate(value, spec, defs, path = 'input') {
  const fail = note => { throw new TypeError(`${path}: ${note}`); };
  if (!spec || typeof spec !== 'object') return;
  if (spec.$ref) {
    const name = spec.$ref.split('/').at(-1);
    return validate(value, defs[name], defs, path);
  }
  if (spec.oneOf) {
    for (const choice of spec.oneOf) {
      try { validate(value, choice, defs, path); return; } catch { /* next branch */ }
    }
    fail('does not match an accepted message format');
  }
  if (own(spec, 'const') && value !== spec.const) fail('unsupported value');
  if (spec.enum && !spec.enum.includes(value)) fail('unsupported value');
  const types = Array.isArray(spec.type) ? spec.type : [spec.type];
  if (spec.type && !types.some(type => {
    if (type === 'null') return value === null;
    if (type === 'integer') return Number.isSafeInteger(value);
    if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
    if (type === 'array') return Array.isArray(value);
    if (type === 'object') return value !== null && typeof value === 'object' && !Array.isArray(value);
    return typeof value === type;
  })) fail('wrong type');
  if (typeof value === 'number') {
    if (spec.minimum !== undefined && value < spec.minimum) fail('outside supported range');
    if (spec.maximum !== undefined && value > spec.maximum) fail('outside supported range');
  }
  if (spec.pattern && typeof value === 'string' && !new RegExp(spec.pattern).test(value)) fail('invalid format');
  if (Array.isArray(value)) {
    if (spec.minItems !== undefined && value.length < spec.minItems || spec.maxItems !== undefined && value.length > spec.maxItems) fail('invalid array');
    if (spec.uniqueItems && new Set(value).size !== value.length) fail('duplicate array item');
    value.forEach((item, index) => validate(item, spec.prefixItems?.[index] ?? spec.items, defs, `${path}[${index}]`));
  }
  if (spec.properties) {
    if (spec.required) for (const key of spec.required) if (!own(value, key)) fail(`missing ${key}`);
    if (spec.additionalProperties === false) for (const key of Object.keys(value)) if (!own(spec.properties, key)) fail(`unknown field ${key}`);
    for (const [key, item] of Object.entries(value)) if (own(spec.properties, key)) validate(item, spec.properties[key], defs, `${path}.${key}`);
  }
}

const TIER = Object.freeze({
  easy: Object.freeze({grid: [8, 8, 2], budget: 40, preset: 'semantic'}),
  standard: Object.freeze({grid: [12, 12, 3], budget: 80, preset: 'semantic'}),
  hard: Object.freeze({grid: [16, 16, 4], budget: 120, preset: 'neutral'})
});
export const tierDefaults = TIER;
export const DISCRETE_CAP = Object.freeze({easy: 40, standard: 80, hard: 120});
export const CONTINUOUS_DEFAULT = 36000;
export const CONTINUOUS_MAX = 72000;

function defaultsFromDefs(defs) {
  const out = {};
  for (const [key, spec] of Object.entries(defs.config.properties ?? {})) if (own(spec, 'default')) out[key] = clone(spec.default);
  return out;
}

export function normalize(input = {}, defs) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('config: expected an object');
  // Validate only supplied keys first: JSON schema defaults are applied below.
  const supplied = {...input};
  validate(supplied, {...defs.config, required: []}, defs, 'config');
  const c = {...defaultsFromDefs(defs), ...clone(supplied)};
  c.v = '2.0';
  const tier = TIER[c.difficulty] ?? TIER.standard;
  // Tier defaults are canonical whenever the corresponding option was omitted.
  if (!own(supplied, 'grid')) c.grid = [...tier.grid];
  else c.grid = [...c.grid];
  c.preset = tier.preset; // The task’s landmark clues and visuals always agree.
  const action = c.action ?? 'discrete';
  c.action = action;
  if (!own(supplied, 'budget')) c.budget = action === 'continuous' ? CONTINUOUS_DEFAULT : tier.budget;
  const cap = action === 'continuous' ? CONTINUOUS_MAX : (DISCRETE_CAP[c.difficulty] ?? DISCRETE_CAP.standard);
  if (!Number.isSafeInteger(c.budget) || c.budget < 4 || c.budget > cap) {
    throw new RangeError(`config.budget must be between 4 and ${cap} for ${action} ${c.difficulty}`);
  }
  if (action === 'continuous') {
    // Human mode is private and intentionally does not spend PNG bytes per tick.
    if (!own(supplied, 'obs')) c.obs = ['collision', 'step_index', 'task_prompt'];
  }
  c.seed = BigInt(c.seed).toString();
  c.obs = [...new Set(c.obs)].sort();
  c.grid = c.grid.map(Number);
  c.res = [...c.res];
  c.camera_angles = [...c.camera_angles];
  if (c.task === 'sensor_degraded' && !own(supplied, 'res')) c.res = [224, 224];
  if (c.task === 'sensor_degraded' && !own(supplied, 'fov')) c.fov = 44;
  if (c.task === 'sensor_degraded' && !own(supplied, 'noise')) c.noise = .08;
  // Do not raise easy vertical worlds: the official easy tier intentionally has
  // exactly two floors and vertical_nav must solve through those two floors.
  if (c.task === 'vertical_nav' && c.grid[2] < 2) throw new RangeError('vertical_nav needs at least two floors');
  // Re-check the fully materialized config, including tier mutations.
  validate(c, defs.config, defs, 'config');
  return c;
}

export function fromQuery(params, defs) {
  const out = {};
  for (const [key, value] of params) {
    if (key === 'headless' || key === 'lang') continue;
    const spec = defs.config.properties[key];
    if (!spec) continue;
    if (key === 'grid' || key === 'res') out[key] = value.split('x').map(Number);
    else if (key === 'obs') out[key] = value ? value.split(',') : [];
    else if (key === 'camera_angles') out[key] = value.split(',').map(Number);
    else if (spec.type === 'boolean') {
      if (!['0', '1', 'true', 'false'].includes(value)) throw new TypeError(`Invalid ${key}`);
      out[key] = value === '1' || value === 'true';
    } else if (typeof spec.default === 'number') out[key] = Number(value);
    else out[key] = value;
  }
  return out;
}

export function toQuery(config) {
  return new URLSearchParams(Object.entries(config).map(([key, value]) => [
    key,
    Array.isArray(value) ? value.join(['grid', 'res'].includes(key) ? 'x' : ',') : typeof value === 'boolean' ? Number(value) : String(value)
  ]));
}

export function canonical(value) {
  if (typeof value === 'bigint') return `${value}n`;
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export async function sha(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(value)));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function actionMode(action) {
  if (typeof action === 'string') return action;
  return action?.type ?? null;
}
