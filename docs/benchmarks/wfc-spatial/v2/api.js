// Deterministic API for automation. The free-roam UI owns a different episode
// and clock; calling a tool never drives or resets the visitor's session.
export function createAgent(canvas, engine, input = {}) {
  const {defs, normalize, episode, renderer} = engine;
  function configForAgent(options) {
    const result = normalize(options, defs);
    if (result.action !== 'discrete') throw new TypeError('Automation uses discrete actions.');
    return result;
  }
  let config = configForAgent(input), live, draw, requireReset = false, queue = Promise.resolve();
  const listeners = new Set();
  const capture = () => canvas.toDataURL('image/png');
  const emit = state => listeners.forEach(fn => fn(state));
  const serial = fn => (...args) => {
    const result = queue.then(() => fn(...args));
    queue = result.catch(() => {});
    return result;
  };
  function ready() {
    if (!live && !requireReset) reset();
    if (!live) throw new Error('Call reset after configure.');
    return live;
  }
  function reset(seed) {
    const next = configForAgent({...config, seed: seed ?? config.seed});
    draw ??= renderer(canvas);
    const session = episode(next, defs, draw, capture);
    const observation = session.initial();
    live = session;
    config = next;
    emit({config: structuredClone(config), observation, done: false});
    return observation;
  }
  async function advance(action) {
    const result = await ready().step(action);
    emit(result);
    return result;
  }
  const api = Object.freeze({
    configure: serial(options => {
      config = configForAgent(options);
      live = null;
      requireReset = true;
      return structuredClone(config);
    }),
    reset: serial(({seed} = {}) => reset(seed)),
    step: serial(advance),
    observe: serial(channels => !live && !requireReset && channels === undefined ? reset() : ready().observe(channels)),
    submit: serial(async answer => {
      await advance({type: 'SUBMIT_ANSWER', answer});
      return ready().evaluate();
    }),
    evaluate: serial(async () => {
      const report = await ready().evaluate();
      emit({done: true});
      return report;
    }),
    exportTrace: serial(options => ready().exportTrace(options))
  });
  // Delay constructing the agent's GL context until an automation operation
  // actually needs it; a human visitor only pays for the free-roam camera.
  const start = serial(({config: options}) => {
    config = configForAgent(options);
    return reset();
  });
  return {
    api, start,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }
  };
}

export function publishAgent(controller, defs) {
  const {api, start} = controller;
  window.KannmuBench = Object.freeze({...window.KannmuBench, wfcSpatial: api});
  if (!('modelContext' in document) || !document.modelContext?.registerTool) return;
  const context = document.modelContext;
  const object = (properties = {}, required = []) => ({type: 'object', properties, required, additionalProperties: false});
  const config = {...defs.config, properties: {...defs.config.properties, action: {const: 'discrete', default: 'discrete'}}};
  const action = {...defs.action, oneOf: defs.action.oneOf.filter(choice => !choice.properties?.linear_velocity)};
  const tools = [
    ['init', 'Configure and start a fresh fixed-step episode.', object({config}, ['config']), defs.observation, start],
    ['step', 'Take one fixed action and receive the enabled sensors.', object({action}, ['action']), defs.step, args => api.step(args.action)],
    ['observe', 'Read enabled sensors without advancing the episode.', object({channels: defs.config.properties.obs}), defs.observation, args => api.observe(args.channels)],
    ['submit', 'Finish with a structured answer and receive a report.', object({answer_payload: defs.answer}, ['answer_payload']), defs.report, args => api.submit(args.answer_payload)],
    ['evaluate', 'Finish the current episode and open the score report.', object(), defs.report, () => api.evaluate()],
    ['reset', 'Start the same task again with an optional new seed.', object({seed: defs.config.properties.seed}), defs.observation, args => api.reset(args)]
  ];
  const expand = value => Array.isArray(value) ? value.map(expand) : value && typeof value === 'object'
    ? value.$ref ? expand(defs[value.$ref.split('/').at(-1)]) : Object.fromEntries(Object.entries(value).map(([k, v]) => [k, expand(v)])) : value;
  const abort = new AbortController();
  for (const [id, description, input, output, execute] of tools) {
    context.registerTool({name: `wfc_spatial_${id}`, description, inputSchema: expand(input), outputSchema: expand(output),
      async execute(args = {}) {
        const result = await execute(args);
        return {content: [{type: 'text', text: JSON.stringify(result)}], structuredContent: result};
      }
    }, {signal: abort.signal});
  }
  addEventListener('pagehide', event => { if (!event.persisted) abort.abort(); });
}
