export function createAchievements(definitions) {
  const ids = new Set();
  const rules = definitions.map(({ id, test }) => {
    if (typeof id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || ids.has(id) || typeof test !== 'function') {
      throw new TypeError('Achievement IDs must be unique slugs with a test function');
    }
    ids.add(id);
    return { id, test };
  });
  return Object.freeze({
    evaluate(state, previous, now = Date.now()) {
      if (!Number.isSafeInteger(now) || now < 0) throw new RangeError('Invalid achievement timestamp');
      const gained = [];
      for (const { id, test } of rules) {
        if (!Object.hasOwn(previous, id) && test(state)) gained.push(id);
      }
      const unlocked = gained.length ? { ...previous, ...Object.fromEntries(gained.map(id => [id, now])) } : previous;
      return { unlocked, gained };
    },
    list(unlocked) {
      return rules.map(({ id }) => ({ id, unlockedAt: Object.hasOwn(unlocked, id) ? unlocked[id] : null }));
    },
  });
}
