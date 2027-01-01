"""Prepare a local-only subset of Pocket Avatar v1.7.1's learning assets."""
from pathlib import Path
import hashlib, re, shutil, subprocess, concurrent.futures, os

root = Path('pocket')
commit = 'f04e06d4b757f759fadc43e6ad6a0b9bfd01b1e4'
if not root.exists():
    subprocess.run(['git','clone','--depth','1','--branch','v1.7.1','https://github.com/kerpopule/pocket-avatar',str(root)],check=True)
assert subprocess.check_output(['git','rev-parse','HEAD'],cwd=root).decode().strip() == commit
if not (root/'node_modules').exists():
    subprocess.run([shutil.which('npm'),'ci','--ignore-scripts'], cwd=root,check=True)
files = (root/'src/photo/files.ts').read_text() + (root/'src/photo/one.ts').read_text()
face = re.search("face: '([^']+)'",(root/'src/assets.ts').read_text()).group(1)
hub = 'https://huggingface.co/darlow/pocket-avatar/resolve/main/'
jobs = []
for name, key, size, digest in re.findall(r"(\w+): [\[][`']([^`']+)[`'], (\d+), '([a-f0-9]{64})'",files):
    if name.startswith(('soft','crisp','act','hear','outline','bones')): continue
    path = key.replace('${HERE}','photo/').replace('${THEIRS}','makers/face/')
    jobs.append((path,face+path[12:] if path.startswith('makers/face/') else hub+path,int(size),digest))
for k in re.findall("'([^']+)'", files.split('export const PY = [')[1].split(';')[0]):
    path = 'photo/py/' + (k if '.' in k else f'ampixa_talkinghead/{k}.py')
    jobs.append((path,hub+path,0,None))
for k,size in re.findall(r"\['(.*?)', (\d+)\]",files.split('export const RUN:')[1].split(';')[0]):
    source = 'node_modules/@mediapipe/tasks-vision/wasm/' if k.startswith('vision') else 'https://cdn.jsdelivr.net/pyodide/v0.29.0/full/'
    jobs.append(('photo/run/'+k,source+k,int(size),None))
for v in ('jspi','asyncify'):
    k = f'ort-wasm-simd-threaded.{v}.wasm'
    jobs.append(('photo/run/'+k,'node_modules/onnxruntime-web/dist/'+k,0,None))

def get(job):
    path,url,size,digest = job
    dest = Path('files')/path
    dest.parent.mkdir(parents=True,exist_ok=True)
    def valid():
        return dest.exists() and (dest.stat().st_size or path.endswith("__init__.py")) and (not size or dest.stat().st_size==size) and (not digest or hashlib.sha256(dest.read_bytes()).hexdigest()==digest)
    if not valid():
        if url.startswith('node_modules/'):
            shutil.copyfile(root/url,dest)
        else:
            urls = [url.replace('https://huggingface.co',os.getenv('HF_ENDPOINT','https://huggingface.co')), url]
            for src in dict.fromkeys(urls):
                if subprocess.run(['curl','-fsSL','--connect-timeout','10','--max-time','150','--retry','1','-o',str(dest),src]).returncode == 0 and valid(): break
                dest.unlink(missing_ok=True)
    print('OK' if valid() else 'FAILED',path,flush=True)
    return bool(valid())

with concurrent.futures.ThreadPoolExecutor(8) as pool:
    if not all(list(pool.map(get,jobs))): raise SystemExit(1)

