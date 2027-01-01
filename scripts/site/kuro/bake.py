"""Run in an isolated TEMP directory after prepare.py, with kuro.webp staged here."""
from pathlib import Path
import base64, json, re, hashlib, threading, shutil, subprocess, http.server
from playwright.sync_api import sync_playwright

from PIL import Image, ImageDraw
# Open-mouth second reference, aligned to the original 1600 square pixel grid.
opened = Image.open('kuro.webp').convert('RGB')
assert opened.size == (1600,1600)
draw = ImageDraw.Draw(opened)
for y,w,colour in [(950,67,'#928f98'),(960,101,'#2a3047'),(970,93,'#151931'),(980,83,'#1b213a'),(990,74,'#26253d'),(1000,64,'#494057'),(1010,54,'#25283d'),(1020,48,'#a09a9f'),(1030,37,'#c2bfc0')]:
    draw.rectangle((795-w,y,795+w,y+9),colour)
draw.rectangle((719,970,870,979),'#dad6cf')
draw.rectangle((735,980,850,985),'#a7a7b4')
draw.rectangle((750,1000,833,1009),'#846273')
opened.save('opened.png')
here = Path(__file__).resolve().parent
# Apply only to the disposable learning environment.
shutil.copy(here/'atlas.ts','pocket/src/atlas.ts')
config = Path('pocket/vite.config.ts').read_text().replace('src/element.ts','src/atlas.ts')
Path('pocket/atlas.config.ts').write_text(config)
subprocess.run([shutil.which('npm'),'run','build','--','--config','atlas.config.ts'],cwd='pocket',check=True)
extra = '''
    def lattice(self, opening, rounded):
        x = dict(self.info["x_s_info_lst"][0])
        d = np.zeros(63, np.float32)
        d[mouth.LIPS] = (opening * .117 - .008) * mouth.MOVE[0] + (.01 - rounded * .084) * mouth.MOVE[1]
        x["exp"] = x["exp"] + d
        return to_js(transform_keypoint(x).astype(np.float32).ravel())

'''
model = Path('files/photo/py/photo_avatar.py')
original = model.read_text(encoding='utf8')
class Local(http.server.SimpleHTTPRequestHandler):
    extensions_map = {'.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm'}
    def log_message(self,*args): pass
    def do_POST(self):
        if self.path != '/made': return self.send_error(404)
        Path('made').write_bytes(self.rfile.read(int(self.headers['Content-Length'])))
        self.send_response(200)
        self.end_headers()

server = http.server.ThreadingHTTPServer(('127.0.0.1',0),Local)
threading.Thread(target=server.serve_forever,daemon=True).start()
key = hashlib.sha256(Path('kuro.webp').read_bytes()+Path('opened.png').read_bytes()).hexdigest()
cache = Path('made.sha256')
try:
    model.write_text(original.replace('    def poses(self):',extra+'    def poses(self):'),encoding='utf8')
    Path('stage.html').write_text('<!doctype html><title>Bake</title>')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
        page = browser.new_page()
        page.on('console',lambda msg: print(msg.text[:280],flush=True))
        page.on('pageerror',lambda error: print(error,flush=True))
        page.on('response',lambda r: print(r.status,r.url) if not r.ok else None)
        page.goto(f'http://127.0.0.1:{server.server_port}/stage.html')
        data = page.evaluate("async cached => (await import('/pocket/dist/pocket-avatar.js')).bake(cached)",cache.exists() and cache.read_text()==key and Path('made').exists())
        cache.write_text(key)
        browser.close()
finally:
    model.write_text(original,encoding='utf8')
    server.shutdown()
for i,url in enumerate(data.pop('frames')):
    Path(f'frame{i}.png').write_bytes(base64.b64decode(url.split(',')[1]))
mouth = Path('files/photo/py/mouth-7.py').read_text(encoding='utf8')
data['see'] = json.loads(re.search(r'SEE = np.array\((.*?), np.float32',mouth)[1])[0]
worker = Path('pocket/src/photo/mouth.worker.ts').read_text(encoding='utf8')
data['teeth'] = json.loads(re.search(r'const TEETH = (.*?);',worker,re.S)[1].replace(',\n]',']'))
Path('condition.json').write_text(json.dumps(data))


