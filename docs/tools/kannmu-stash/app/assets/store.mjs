const databaseName = 'kannmu-stash';
const metaName = 'items_meta';
const blobsName = 'items_blobs';
const both = [metaName, blobsName];

function result(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transact(db, names, mode, run) {
  const tx = db.transaction(names, mode);
  const done = new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error ?? new Error('The storage operation was rolled back.'));
  });
  const work = async () => {
    try { return await run(tx.objectStore(names[0]), names[1] && tx.objectStore(names[1])); }
    catch (error) {
      try { tx.abort(); } catch { /* The operation has already been rolled back. */ }
      throw error;
    }
  };
  return Promise.all([work(), done]).then(([value]) => value);
}

export async function openStash() {
  const request = indexedDB.open(databaseName, 1);
  request.onupgradeneeded = () => {
    const db = request.result;
    const meta = db.createObjectStore(metaName, { keyPath: 'id' });
    meta.createIndex('byHash', 'hashKey', { unique: true });
    meta.createIndex('byDeletedAt', 'deletedAt');
    meta.createIndex('byDeleteToken', 'deleteToken');
    db.createObjectStore(blobsName, { keyPath: 'id' });
  };
  let abandoned = false;
  const db = await new Promise((resolve, reject) => {
    request.onblocked = () => {
      abandoned = true;
      reject(new Error('Another tab is updating the stash. Close it and reload.'));
    };
    request.onsuccess = () => {
      if (abandoned) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
  db.onversionchange = () => db.close();
  const reader = run => transact(db, [metaName], 'readonly', run);
  const writer = run => transact(db, [metaName], 'readwrite', run);
  const latest = record => ({ ...record, lastUsedAt: Math.max(record.lastUsedAt, Date.now()) });

  return {
    all: () => reader(store => result(store.getAll())),
    add: (prepared, blob) => transact(db, both, 'readwrite', async (store, blobs) => {
      const prior = prepared.hashKey && await result(store.index('byHash').get(prepared.hashKey));
      if (prior) {
        const item = { ...latest(prior), deletedAt: null, deleteToken: null };
        store.put(item);
        return { item, duplicate: true };
      }
      store.add(prepared);
      if (blob) blobs.add({ id: prepared.id, original: blob });
      return { item: prepared, duplicate: false };
    }),
    blob: (id, instance) => transact(db, both, 'readonly', async (store, blobs) => {
      const item = await result(store.get(id));
      return item && !item.deletedAt && item.instance === instance ? (await result(blobs.get(id)))?.original ?? null : null;
    }),
    touch: id => writer(async store => {
      const item = await result(store.get(id));
      if (!item || item.deletedAt) return null;
      const updated = latest(item);
      store.put(updated);
      return updated;
    }),
    update: (id, changes, expected) => writer(async store => {
      const item = await result(store.get(id));
      if (!item || item.deletedAt || item.instance !== expected.instance || item.revision !== expected.revision) return null;
      const updated = { ...item, ...changes, revision: item.revision + 1 };
      store.put(updated);
      return updated;
    }),
    favorite: id => writer(async store => {
      const item = await result(store.get(id));
      if (!item || item.deletedAt) return null;
      const updated = { ...item, favorite: !item.favorite, favoriteOrder: Date.now() };
      store.put(updated);
      return updated;
    }),
    reorder: ids => writer(async store => {
      const items = await Promise.all(ids.map(id => result(store.get(id))));
      const updated = [];
      for (const [order, item] of items.entries()) {
        if (!item?.favorite || item.deletedAt) continue;
        const next = { ...item, favoriteOrder: order };
        store.put(next);
        updated.push(next);
      }
      return updated;
    }),
    remove: (ids, { allowFavorites = false, usedBefore = Infinity } = {}) => writer(async store => {
      const token = crypto.randomUUID(), deletedAt = Date.now();
      const items = await Promise.all([...new Set(ids)].map(id => result(store.get(id))));
      const updated = [];
      for (const item of items) {
        if (!item || item.deletedAt || item.lastUsedAt >= usedBefore || (!allowFavorites && item.favorite)) continue;
        const next = { ...item, deletedAt, deleteToken: token };
        store.put(next);
        updated.push(next);
      }
      return { token, items: updated, deletedAt };
    }),
    undoRemove: (token, cutoff) => writer(async store => {
      const items = await result(store.index('byDeleteToken').getAll(token));
      return items.filter(item => item.deletedAt > cutoff).map(item => {
        const restored = { ...item, deletedAt: null, deleteToken: null };
        store.put(restored);
        return restored;
      });
    }),
    purgeExpired: cutoff => transact(db, both, 'readwrite', async (store, blobs) => {
      const ids = await result(store.index('byDeletedAt').getAllKeys(IDBKeyRange.upperBound(cutoff)));
      for (const id of ids) { store.delete(id); blobs.delete(id); }
      return ids;
    }),
    snapshot: ids => transact(db, both, 'readonly', async (store, blobs) => {
      const items = ids ? await Promise.all(ids.map(id => result(store.get(id)))) : await result(store.getAll());
      return Promise.all(items.filter(item => item && !item.deletedAt).map(async item => ({
        item, blob: item.originalText === null ? (await result(blobs.get(item.id)))?.original : null,
      })));
    }),
    restore: (entries, mode) => transact(db, both, 'readwrite', async (store, blobs) => {
      if (mode === 'replace') { store.clear(); blobs.clear(); }
      const known = await result(store.getAll());
      const ids = new Map(known.map(item => [item.id, item]));
      const hashes = new Map(known.filter(item => item.hashKey).map(item => [item.hashKey, item]));
      const orderOffset = known.reduce((max, item) => item.favorite && !item.deletedAt ? Math.max(max, item.favoriteOrder + 1) : max, 0);
      const favoriteRanks = new Map(entries.filter(row => row.item.favorite)
        .sort((a, b) => a.item.favoriteOrder - b.item.favoriteOrder || b.item.createdAt - a.item.createdAt || a.item.id.localeCompare(b.item.id))
        .map(({ item }, rank) => [item.id, orderOffset + rank]));
      const added = [];
      let skipped = 0;
      for (const { item, blob } of entries) {
        const duplicate = item.hashKey ? hashes.get(item.hashKey) : ids.get(item.id)?.hashKey === null ? ids.get(item.id) : null;
        if (duplicate) {
          if (!duplicate.deletedAt) { skipped += 1; continue; }
          const revived = { ...duplicate, deletedAt: null, deleteToken: null };
          store.put(revived);
          added.push(revived);
          continue;
        }
        const id = ids.has(item.id) ? crypto.randomUUID() : item.id;
        const next = { ...item, id, instance: crypto.randomUUID(), favoriteOrder: favoriteRanks.get(item.id) ?? 0 };
        store.add(next);
        if (blob) blobs.add({ id, original: blob });
        ids.set(id, next);
        if (next.hashKey) hashes.set(next.hashKey, next);
        added.push(next);
      }
      return { added, skipped };
    }),
  };
}
