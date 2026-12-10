import {createEnv} from './env.js';

const empty = {};
const schema = (properties, required = []) => ({type: 'object', properties, required, additionalProperties: false});
const text = (maxLength, description) => ({type: 'string', maxLength, description});
const toolOutput = schema({result_json: {type: 'string'}}, ['result_json']);

function image(frame, doc) {
  const canvas = doc.createElement('canvas');
  canvas.width = frame.width;
  canvas.height = frame.height;
  const context = canvas.getContext('2d');
  const pixels = context.createImageData(frame.width, frame.height);
  const source = atob(frame.data);
  for (let i = 0, j = 0; i < pixels.data.length; i += 4, j += 3) {
    pixels.data[i] = source.charCodeAt(j); pixels.data[i + 1] = source.charCodeAt(j + 1);
    pixels.data[i + 2] = source.charCodeAt(j + 2); pixels.data[i + 3] = 255;
  }
  context.putImageData(pixels, 0, 0);
  return {type: 'image', data: canvas.toDataURL('image/png').split(',')[1], mimeType: 'image/png'};
}

// WebMCP exposes the policy-facing surface, not ground truth or save states.
// Mutations are explicit, local to this tab, and never written to storage.
export function registerGymTools(api, doc = globalThis.document) {
  if (!doc || !('modelContext' in doc) || typeof doc.modelContext?.registerTool !== 'function') return () => {};
  let registration;
  const lifetime = new AbortController();
  function disposeRegistration() { registration?.abort(); registration = undefined; }
  function register() {
    if (registration || lifetime.signal.aborted) return;
    registration = new AbortController();
    const {signal} = registration;
    const tools = [
      ['reset', 'Start a seeded episode. Images are fetched separately with observe; no trainer diagnostics are exposed.', {config_json: text(16000, 'Optional reset configuration as JSON')}, [],
        ({config_json}) => api.reset(config_json===undefined?{}:JSON.parse(config_json), {observe:false}).observation],
      ['step', 'Advance this episode by one ACT, SCAN, STOP or SUBMIT. Use observe to read the next sensor frame.',
        {action_json: text(16000, 'One structured action encoded as JSON')}, ['action_json'], ({action_json}) => {
          const {observation,terminated,truncated}=api.step(JSON.parse(action_json),{observe:false});
          return {observation,terminated,truncated};
        }],
      ['observe', 'Read policy inputs without consuming a step. Optionally request one rgb/depth/normal/semantic/odometry frame, or one multi_cam view at index 0–11.',
        {sensor:text(10,'An optional sensor name'),index:{type:'number',minimum:0,maximum:11,description:'Index into the most recent multi_cam scan'}}, [], ({sensor,index=0}) => {
          if (!Number.isInteger(index)||index<0||index>11)throw new RangeError('Camera index outside 0–11');
          const obs=api.observe(sensor?[sensor]:[]);
          if(sensor==='multi_cam'){const frame=obs.multi_cam[index];if(!frame)throw new RangeError('View not in scan');delete obs.multi_cam;obs.rgb=frame;}
          return obs;
        }],
    ];
    for (const [name, description, properties, required, call] of tools) {
      try {
        Promise.resolve(doc.modelContext.registerTool({
          name: `wfc_spatial_${name}`, description, inputSchema: schema(properties, required), outputSchema: toolOutput,
          annotations: {readOnlyHint: name === 'observe', untrustedContentHint: true},
          execute: (input = empty, options = {}) => {
            signal.throwIfAborted(); options.signal?.throwIfAborted();
            if (!input || typeof input !== 'object' || Array.isArray(input) || required.some(key => !Object.hasOwn(input, key)) ||
                Object.entries(input).some(([key, value]) => !Object.hasOwn(properties, key) || typeof value !== properties[key].type ||
                  (typeof value === 'string' && value.length > properties[key].maxLength))) throw new TypeError('Invalid WebMCP tool input');
            const out = call(input);
            const {rgb, ...textResult} = out;
            const structuredContent = {result_json: JSON.stringify(textResult)};
            const content = [{type: 'text', text: structuredContent.result_json}];
            if (rgb) content.push(image(rgb, doc));
            return {...structuredContent, structuredContent, content};
          },
        }, {signal})).catch(error => { if (!signal.aborted) console.warn(`WFCSpatialGym WebMCP ${name}: ${error.message}`); });
      } catch (error) { console.warn(`WFCSpatialGym WebMCP ${name}: ${error.message}`); }
    }
  }
  doc.defaultView?.addEventListener('pagehide', disposeRegistration, {signal: lifetime.signal});
  doc.defaultView?.addEventListener('pageshow', event => { if (event.persisted) register(); }, {signal: lifetime.signal});
  register();
  return () => { disposeRegistration(); lifetime.abort(); };
}

let shared;
export function installAPI({config, webmcp = true} = {}) {
  // The Studio, automation and WebMCP must never silently fork a tab's state.
  if(typeof window!=='undefined'&&shared)return shared;
  const env = createEnv(config);
  const listeners = new Set();
  const notify = (type, result) => {
    for (const listener of listeners) {
      try { listener({type, result}); }
      catch (error) { console.error('WFCSpatialGym subscriber:', error); }
    }
    return result;
  };
  const api = Object.freeze({
    reset: (config = {}, options) => notify('reset', env.reset(config, options)),
    step: (action, options) => notify('step', env.step(action, options)),
    observe: channels => env.observe(channels),
    saveState: () => env.saveState(),
    loadState: (snapshot, options) => notify('load', env.loadState(snapshot, options)),
    exportTrace: format => env.exportTrace(format),
    verifyTrace: trace => env.verifyTrace(trace),
    replay: (trace, count, options) => notify('replay', env.replay(trace, count, options)),
    subscribe(listener) {
      if (typeof listener !== 'function') throw new TypeError('subscribe expects a function');
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });
  if (typeof window !== 'undefined') window.WFCSpatialGym = api;
  const unregister=webmcp?registerGymTools(api):()=>{};
  const instance={api,env,dispose(){unregister();listeners.clear();if(shared===instance){shared=undefined;if(window.WFCSpatialGym===api)delete window.WFCSpatialGym;}}};
  if(typeof window!=='undefined')shared=instance;
  return instance;
}
