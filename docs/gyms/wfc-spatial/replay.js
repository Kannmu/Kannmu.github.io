// An imported file is evidence, not a result. Reconstruct the actions with
// the published ruleset before exposing any score, pose or node on the page.
export async function verifyTrace(input, engine) {
  const {defs, normalize, episode, sha} = engine;
  if (!input || typeof input !== 'object' || !input.config?.v) throw new TypeError('Missing trace version.');
  const config = normalize(input.config, defs);
  const saved = input.evaluation;
  const actions = input.actions ?? input.steps?.map(step => step.action);
  const reason = saved?.reason ?? input.reason;
  const fingerprint = saved?.trace_sha256 ?? input.trace_sha256;
  if (!Array.isArray(actions) || actions.length > config.budget || !/^[0-9a-f]{64}$/.test(fingerprint ?? '') ||
      (saved && await sha(config) !== saved.config_hash)) throw new Error('Invalid trace fingerprint or action count.');
  const sim = episode(config, defs, () => {}, () => '');
  sim.initial();
  for (const action of actions) await sim.step(action);
  if (reason === 'EVALUATE') await sim.evaluate();
  const verified = await sim.exportTrace();
  const {evaluation} = verified;
  if (evaluation.trace_sha256 !== fingerprint || evaluation.reason !== reason ||
      (saved && (await sha(verified.poses) !== await sha(input.poses) ||
        await sha(evaluation.metrics) !== await sha(saved.metrics)))) {
    throw new Error('Trace does not replay under this version.');
  }
  const timestamp = saved?.timestamp ?? input.timestamp;
  if (typeof timestamp === 'string' && !Number.isNaN(Date.parse(timestamp))) evaluation.timestamp = timestamp;
  // Images are rendered from the verified poses, never taken from an imported file.
  delete verified.frames;
  return verified;
}

export function traceRecords(text) {
  const source = text.trim();
  if (!source) throw new Error('No episodes in the trace file.');
  try { return [JSON.parse(source)]; }
  catch { return source.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line)); }
}

export function compactTrace(trace) {
  const {reason, timestamp, trace_sha256} = trace.evaluation;
  return {config: trace.config, actions: trace.steps.map(step => step.action), reason, timestamp, trace_sha256};
}
