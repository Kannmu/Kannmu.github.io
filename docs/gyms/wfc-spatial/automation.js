import {loadVersion} from './versions.js';
import {createAgent, publishAgent} from './v2/api.js';

export async function bootAutomation(canvas, params = new URLSearchParams(location.search)) {
  const version = params.get('v') ?? '2.0';
  if (version === '1.0') throw new TypeError('WFC-Spatial 1.0 is archived. Run this environment with v=2.0.');
  const engine = await loadVersion(version);
  const automation = createAgent(canvas, engine, engine.fromQuery(params, engine.defs));
  await automation.api.reset();
  publishAgent(automation, engine.defs);
  return automation;
}
