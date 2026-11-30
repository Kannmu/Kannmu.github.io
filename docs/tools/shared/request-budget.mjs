// Reserve before starting a request, so failures and refreshes count too.
export function createRequestBudget({ namespace, interval, gap, storage, locks, now = Date.now }) {
  const memory = new Map();
  const globalKey = `${namespace}:next`;
  const scopeKey = (scope) => `${namespace}:next:${scope}`;
  let busy = false;

  function read(key) {
    let stored = 0;
    try { stored = Number(storage?.getItem(key)); } catch { /* Storage is optional. */ }
    return Math.max(memory.get(key) ?? 0, Number.isFinite(stored) ? stored : 0);
  }

  function write(key, until) {
    const value = Math.max(read(key), until);
    memory.set(key, value);
    try { storage?.setItem(key, String(value)); } catch { /* Keep the in-tab budget. */ }
  }

  const next = (scope) => Math.max(read(globalKey), read(scopeKey(scope)));
  return {
    next,
    pause(ms) {
      if (Number.isFinite(ms) && ms > 0) write(globalKey, now() + ms);
    },
    async run(scope, request, canStart = () => true) {
      if (busy || next(scope) > now()) return { started: false };
      busy = true;
      const attempt = async () => {
        const time = now();
        if (next(scope) > time || !canStart()) return { started: false };
        write(globalKey, time + gap);
        write(scopeKey(scope), time + interval);
        return { started: true, value: await request() };
      };
      try {
        // Serialize across tabs on browsers with Web Locks. Storage also covers navigation.
        if (locks?.request) {
          let entered = false;
          try {
            return await locks.request(namespace, () => {
              entered = true;
              return attempt();
            });
          } catch (error) {
            if (entered) throw error;
          }
        }
        return await attempt();
      } finally {
        busy = false;
      }
    },
  };
}

export function retryAfterMs(header, now = Date.now()) {
  const value = header?.trim();
  if (!value) return 0;
  const ms = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - now;
  return Number.isSafeInteger(ms) && ms > 0 ? ms : 0;
}
