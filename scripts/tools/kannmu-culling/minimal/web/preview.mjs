import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { digest, fileDigest, json, privateExisting, privateRoot, safeName, serialize, SHA256, stageLocation, STAGE_SCHEMA, TOOL_PATH } from './lib.mjs';

const extensions = {
  '.html': 'text/html;charset=utf-8', '.css': 'text/css;charset=utf-8', '.mjs': 'text/javascript;charset=utf-8',
  '.js': 'text/javascript;charset=utf-8', '.json': 'application/json;charset=utf-8', '.svg': 'image/svg+xml',
  '.txt': 'text/plain;charset=utf-8', '.wasm': 'application/wasm', '.ico': 'image/x-icon', '.onnx': 'application/octet-stream',
};
const CSP = "default-src 'none'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' blob: data:; connect-src 'self'; worker-src 'self'; font-src 'self'; object-src 'none'; frame-src 'none'; " +
  "frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

export async function openPreview({ runRoot, port = 0, diagnostic = false, webgpu = false }) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid loopback port');
  const root = await privateRoot(runRoot);
  const location = stageLocation(diagnostic);
  const stagePath = await privateExisting(root, join(location, 'stage.json'));
  const { fingerprint_sha256, ...meta } = await json(stagePath);
  if (meta.schema !== STAGE_SCHEMA || meta.mode !== (diagnostic ? 'diagnostic' : 'stage-a-candidate') ||
      digest(JSON.stringify(meta)) !== fingerprint_sha256 || !SHA256.test(meta.artifact?.sha256) ||
      !SHA256.test(meta.resize_sha256) || !meta.files || (webgpu && !meta.webgpu_assets_available)) {
    throw new Error('Invalid private stage (or WebGPU runtime was not staged)');
  }
  if (!diagnostic && meta.artifact.ema_sha256 !== await fileDigest(await privateExisting(root, 'artifacts/model_final_ema.pt'))) {
    throw new Error('The EMA changed after staging');
  }
  if (meta.resize_sha256 !== await fileDigest(await privateExisting(root, meta.resize_file)) ||
      meta.artifact.audit_sha256 !== await fileDigest(await privateExisting(root, meta.artifact.audit))) {
    throw new Error('Resize lock or export audit changed after staging');
  }

  // Serve a verified, in-memory snapshot so edits after listen cannot affect a running acceptance session.
  const files = new Map();
  for (const [file, hash] of Object.entries(meta.files)) {
    if (!safeName(file) || !SHA256.test(hash) || !Object.hasOwn(extensions, extname(file)) || file.endsWith('.onnx')) {
      throw new Error('Private stage lists an invalid static path');
    }
    const bytes = await readFile(await privateExisting(root, join(location, 'site', file)));
    if (digest(bytes) !== hash) throw new Error(`Staged bytes changed: ${file}`);
    files.set('/' + file, bytes);
  }
  const model = JSON.parse(files.get(TOOL_PATH + 'model.json'));
  if (model.sha256 !== meta.artifact.sha256 || model.resize_sha256 !== meta.resize_sha256 ||
      model.asset !== `private-${meta.artifact.sha256}.onnx` || model.bytes !== meta.artifact.bytes || model.backend !== 'wasm') {
    throw new Error('Browser model manifest does not match the stage');
  }
  const modelPath = await privateExisting(root, meta.artifact.file);
  const weights = await readFile(modelPath);
  if (weights.length !== meta.artifact.bytes || digest(weights) !== meta.artifact.sha256) {
    throw new Error('Private experiment graph changed after staging');
  }
  files.set(TOOL_PATH + model.asset, weights);
  if (webgpu) files.set(TOOL_PATH + 'model.json', Buffer.from(serialize({ ...model, backend: 'webgpu' })));

  const traffic = [];
  const server = createServer((req, res) => {
    const denied = code => { traffic.push({ method: req.method, rejected: code, has_body: Boolean(req.headers['content-length'] || req.headers['transfer-encoding']) }); res.writeHead(code).end(); };
    if (req.headers.host !== `127.0.0.1:${server.address().port}` || req.headers['sec-fetch-site'] === 'cross-site') return denied(403);
    if (!['GET', 'HEAD'].includes(req.method)) return denied(405);
    if (req.headers['transfer-encoding'] || Number(req.headers['content-length'] || 0) !== 0) return denied(400);
    const match = /^(\/[A-Za-z0-9._/-]*)(?:\?v=[a-f0-9-]{1,64})?$/u.exec(req.url);
    if (!match) return denied(400);
    let path = match[1];
    if (path === '/' || path === TOOL_PATH.slice(0, -1)) {
      res.writeHead(302, { Location: TOOL_PATH }).end();
      return;
    }
    if (path.endsWith('/')) path += 'index.html';
    if (!files.has(path)) {
      // Do not log unexpected paths: callers may accidentally send filenames or image data.
      return denied(404);
    }
    const bytes = files.get(path);
    traffic.push({ method: req.method, path, status: 200 });
    res.writeHead(200, {
      'Content-Type': extensions[extname(path)], 'Content-Length': bytes.length,
      'Content-Security-Policy': CSP, 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin', 'X-Robots-Tag': 'noindex, nofollow, noarchive',
      'Cache-Control': 'private, no-store',
    });
    res.end(req.method === 'HEAD' ? undefined : bytes);
  });
  await new Promise((done, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => { server.removeListener('error', reject); done(); });
  });
  return { origin: `http://127.0.0.1:${server.address().port}`, traffic, mode: meta.mode,
    fingerprint_sha256, artifact: meta.artifact, resize_sha256: meta.resize_sha256,
    close: () => new Promise((done, reject) => server.close(error => error ? reject(error) : done())),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { values: options } = parseArgs({ options: {
    'run-root': { type: 'string' }, port: { type: 'string', default: '7419' }, diagnostic: { type: 'boolean' }, webgpu: { type: 'boolean' },
  } });
  if (!options['run-root']) throw new Error('Usage: preview.mjs --run-root PATH [--port 7419] [--webgpu] [--diagnostic]');
  const preview = await openPreview({ runRoot: options['run-root'], port: Number(options.port), diagnostic: options.diagnostic, webgpu: options.webgpu });
  console.log(serialize({ url: preview.origin + TOOL_PATH, mode: preview.mode,
    backend: options.webgpu ? 'webgpu (with WASM fallback)' : 'wasm/1', fingerprint_sha256: preview.fingerprint_sha256 }));
}
