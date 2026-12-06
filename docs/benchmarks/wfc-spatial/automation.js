import {loadVersion} from './versions.js';
import {createAgent, publishAgent} from './v2/api.js';

export async function bootAutomation(canvas, params = new URLSearchParams(location.search)) {
  const version = params.get('v') ?? '2.0';
  if (version === '1.0') return import('./v1/api.js');
  const engine = await loadVersion(version);
  const automation = createAgent(canvas, engine, engine.fromQuery(params, engine.defs));
  await automation.api.reset();
  publishAgent(automation, engine.defs);
  return automation;
}
