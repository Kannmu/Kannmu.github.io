// Each edge transfers an ordered batch. sessionStorage is scoped to this tab,
// while an unguessable batch directory isolates concurrent tabs in OPFS.
export const graph = {
  'kannmu-culling': ['livecrop', 'pholo', 'kannmu-stash'],
  livecrop: ['pholo', 'kannmu-stash'],
  'kannmu-stash': ['text-file-merger'],
};
const names = { livecrop: 'LiveCrop Lite', pholo: 'PhoLo', 'kannmu-stash': 'Kannmu Stash', 'text-file-merger': 'Text File Merger' };
const rootName = 'kannmu-local-pipelines';
const lifetime = 60 * 60 * 1000;
const chinese = () => document.documentElement.lang.startsWith('zh');
const key = to => `${rootName}:${to}`;
const batchPattern = /^(\d+)-[a-f0-9-]{36}$/;

async function storage() {
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle(rootName, { create: true });
  for await (const name of dir.keys()) {
    const created = batchPattern.exec(name)?.[1];
    if (created && Date.now() - Number(created) > lifetime) await discard(dir, name);
  }
  return dir;
}

const discard = (dir, name) => dir.removeEntry(name, { recursive: true }).catch(() => {});
async function write(dir, name, data) {
  const handle = await dir.getFileHandle(name, { create: true });
  const stream = await handle.createWritable();
  try { await stream.write(data); await stream.close(); }
  catch (error) { await stream.abort().catch(() => {}); throw error; }
}

export async function sendBatch(from, to, files) {
  if (!graph[from]?.includes(to)) throw Error('Invalid destination');
  const root = await storage();
  const name = `${Date.now()}-${crypto.randomUUID()}`;
  const dir = await root.getDirectoryHandle(name, { create: true });
  const entries = [];
  try {
    for await (const file of files) {
      await write(dir, String(entries.length), file);
      entries.push({ name: file.name, type: file.type, lastModified: file.lastModified });
    }
    if (!entries.length) throw Error('Empty batch');
    await write(dir, 'manifest', JSON.stringify({ from, to, entries }));
    sessionStorage.setItem(key(to), name);
    location.assign(`/tools/${to}/${chinese() ? 'zh/' : ''}#local-batch`);
  } catch (error) {
    await discard(root, name);
    throw error;
  }
}

export async function receiveBatch(to, accept, report) {
  if (location.hash !== '#local-batch') return;
  if (document.prerendering) await new Promise(resolve => document.addEventListener('prerenderingchange', resolve, { once: true }));
  try {
    const name = sessionStorage.getItem(key(to));
    if (!batchPattern.test(name)) throw Error('Missing batch');
    const root = await storage();
    const dir = await root.getDirectoryHandle(name);
    const manifest = await (await dir.getFileHandle('manifest')).getFile();
    const batch = JSON.parse(await manifest.text());
    if (batch.to !== to || !graph[batch.from]?.includes(to)) throw Error('Unexpected batch');
    const files = [];
    for (const [index, entry] of batch.entries.entries()) {
      const file = await (await dir.getFileHandle(String(index))).getFile();
      // Detach from the file on disk before removing the transient directory.
      files.push(new File([await file.arrayBuffer()], entry.name, entry));
    }
    await accept(files);
    sessionStorage.removeItem(key(to));
    history.replaceState(history.state, '', location.pathname + location.search);
    await discard(root, name);
  } catch {
    report(chinese() ? '无法读取本地批次。请重试或手动选择文件。' : 'Cannot read the local batch. Retry or choose files manually.');
  }
}

export function sendButtons(from, container, send) {
  if (!navigator.storage?.getDirectory || !globalThis.FileSystemFileHandle?.prototype.createWritable) return [];
  const buttons = graph[from].map(to => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'kt-button';
    button.dataset.sendTo = to;
    button.textContent = (chinese() ? '发送到 ' : 'Send to ') + names[to];
    button.addEventListener('click', () => send(to, files => sendBatch(from, to, files)));
    container.append(button);
    return button;
  });
  return buttons;
}
