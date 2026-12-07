// Loopback-only SHA-pinned static preview; no upload or data-file endpoint.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { digest, fileDigest, json, privateExisting, privateRoot, safeName, serialize, SHA256, TOOL_PATH } from '../../web/lib.mjs';

const extensions = {
  '.html':'text/html;charset=utf-8','.css':'text/css;charset=utf-8','.mjs':'text/javascript;charset=utf-8',
  '.js':'text/javascript;charset=utf-8','.json':'application/json;charset=utf-8','.svg':'image/svg+xml',
  '.txt':'text/plain;charset=utf-8','.wasm':'application/wasm','.ico':'image/x-icon','.onnx':'application/octet-stream',
};
const CSP = "default-src 'none'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' blob: data:; connect-src 'self'; worker-src 'self'; font-src 'self'; object-src 'none'; frame-src 'none'; " +
  "frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

export async function openPreview({runRoot, port = 0}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new RangeError('Invalid private loopback port');
  const root = await privateRoot(runRoot);
  const stagePath = await privateExisting(root, 'web-stage/stage.json');
  const {fingerprint_sha256, ...m} = await json(stagePath);
  if (m.schema !== 'culling-practical-web/1' || m.mode !== 'stage-a-candidate' ||
      digest(JSON.stringify(m)) !== fingerprint_sha256 || m.codec_file !== 'qa/codec_lock.json' ||
      !SHA256.test(m.codec_sha256) || !SHA256.test(m.artifact?.sha256) ||
      m.artifact.file !== 'artifacts/kannmu_culling.onnx' || m.artifact.audit !== 'artifacts/model.json') throw new Error('Invalid loopback stage');
  for (const [file, hash] of [[m.codec_file,m.codec_sha256],[m.artifact.audit,m.artifact.audit_sha256],['artifacts/student.pt',m.artifact.checkpoint_sha256]]) {
    if (await fileDigest(await privateExisting(root,file)) !== hash) throw new Error(`Private fingerprint mismatch for ${file}`);
  }
  const assets = new Map();
  for (const [file, hash] of Object.entries(m.files)) {
    if (!safeName(file) || !SHA256.test(hash) || !Object.hasOwn(extensions,extname(file)) || file.endsWith('.onnx')) {
      throw new Error('Invalid static file in practical stage');
    }
    const bytes = await readFile(await privateExisting(root,join('web-stage/site',file)));
    if (digest(bytes) !== hash) throw new Error(`Changed byte-pinned private file: ${file}`);
    assets.set('/'+file, bytes);
  }
  const model = JSON.parse(assets.get(TOOL_PATH+'model.json'));
  if (model.sha256 !== m.artifact.sha256 || model.bytes !== m.artifact.bytes || model.codec_sha256 !== m.codec_sha256 ||
      model.asset !== `private-${m.artifact.sha256}.onnx` || model.backend !== 'wasm') throw new Error('Mismatched practical model');
  const onnx = await readFile(await privateExisting(root,m.artifact.file));
  if (onnx.length !== model.bytes || digest(onnx) !== model.sha256) throw new Error('Changed model artifact');
  assets.set(TOOL_PATH+model.asset,onnx);
  const traffic = [];
  const server = createServer((req,res) => {
    const reject = status => { traffic.push({method:req.method,status}); res.writeHead(status).end(); };
    if (req.headers.host !== `127.0.0.1:${server.address().port}` || req.headers['sec-fetch-site'] === 'cross-site') return reject(403);
    if (!['GET','HEAD'].includes(req.method)) return reject(405);
    if (req.headers['transfer-encoding'] || Number(req.headers['content-length'] || 0) !== 0) return reject(400);
    const match = /^(\/[A-Za-z0-9._/-]*)(?:\?v=[a-f0-9-]{1,64})?$/u.exec(req.url);
    if (!match) return reject(400);
    let path = match[1];
    if (path === '/' || path === TOOL_PATH.slice(0,-1)) { res.writeHead(302,{Location:TOOL_PATH}).end(); return; }
    if (path.endsWith('/')) path += 'index.html';
    const bytes = assets.get(path);
    if (!bytes) return reject(404);
    traffic.push({method:req.method,path,status:200});
    res.writeHead(200, {'Content-Type':extensions[extname(path)], 'Content-Length':bytes.length,
      'Content-Security-Policy':CSP,'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
      'Cross-Origin-Resource-Policy':'same-origin','X-Robots-Tag':'noindex, nofollow, noarchive','Cache-Control':'private, no-store'});
    res.end(req.method === 'HEAD' ? undefined : bytes);
  });
  await new Promise((ok,no) => { server.once('error',no); server.listen(port,'127.0.0.1',() => {server.removeListener('error',no); ok();}); });
  return { origin:`http://127.0.0.1:${server.address().port}`, traffic, mode:m.mode, artifact:m.artifact,
    codec_sha256:m.codec_sha256, resize_sha256:m.codec_sha256, fingerprint_sha256,
    close:() => new Promise((ok,no) => server.close(err => err ? no(err) : ok())) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const {values} = parseArgs({options:{'run-root':{type:'string'},port:{type:'string',default:'7422'}}});
  if (!values['run-root']) throw new Error('Set --run-root to the private practical experiment');
  const p = await openPreview({ runRoot:values['run-root'],port:Number(values.port) });
  console.log(serialize({url:p.origin+TOOL_PATH, model_sha256:p.artifact.sha256, fingerprint:p.fingerprint_sha256,backend:'WASM/1'}));
}
