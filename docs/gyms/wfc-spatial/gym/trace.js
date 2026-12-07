// Ordered-key comparisons distinguish determinism from incidental insertion order.
export function canonicalJSON(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJSON).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJSON(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function traceRecord(action, result) {
  const {reward, terminated, truncated, telemetry} = result;
  return {action, reward, terminated, truncated, telemetry};
}

export function parseTrace(input) {
  let trace = input;
  if (typeof input === 'string') {
    if (input.length > 128 * 1024 * 1024) throw new RangeError('Trace exceeds 128 MiB');
    const source = input.trim().replace(/^\uFEFF/, '');
    try {
      trace = JSON.parse(source);
      // A zero-step JSONL trace consists only of its header and a newline.
      if (trace && !Object.hasOwn(trace, 'steps') && /\r?\n\s*$/.test(input)) trace = {...trace, steps: []};
    }
    catch {
      const [header, ...steps] = source.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
      trace = {...header, steps};
    }
  }
  if (!trace || typeof trace !== 'object' || Array.isArray(trace) || !trace.config || !trace.initial ||
      !Array.isArray(trace.steps) || trace.steps.length > 100000 ||
      trace.steps.some(step => !step || typeof step !== 'object' || !step.action || !step.telemetry)) {
    throw new TypeError('Expected a trace with config, initial snapshot and ordered steps');
  }
  return trace;
}

export function encodeTrace(trace, format = 'json') {
  if (format === 'json') return JSON.stringify(trace);
  if (format !== 'jsonl') throw new TypeError('Trace format must be json or jsonl');
  const {steps, ...header} = trace;
  return [JSON.stringify(header), ...steps.map(step => JSON.stringify(step))].join('\n') + '\n';
}
