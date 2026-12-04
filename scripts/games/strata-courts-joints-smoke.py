"""Render certified joints with the shipped WebGPU kernel and inspect canvas pixels."""
import argparse
import json
from importlib import import_module
from io import BytesIO
from pathlib import Path
from urllib.parse import urljoin

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import expect, sync_playwright

MONITOR = '''
window.passes = []; let events = [];
const begin = GPUCommandEncoder.prototype.beginComputePass;
GPUCommandEncoder.prototype.beginComputePass = function(d) {
  events.push(d.label); return begin.call(this, d);
};
const submit = GPUQueue.prototype.submit;
GPUQueue.prototype.submit = function(...args) {
  const value = submit.apply(this, args); passes.push(events.join('/')); events = []; return value;
};
GPURenderPassEncoder.prototype.draw = () => { throw Error('Unexpected mesh draw'); };
Element.prototype.requestPointerLock = () => { throw Error('Unexpected pointer lock'); };
'''
READBACK = r'''async (route) => {
  const load = file => import(new URL(file,route));
  const [{SDFWorld}, kit, {cellIndex, packTile}] = await Promise.all([
    load('sdf-gpu.js'), load('kit-catalog.js'), load('world-native-grid.js')]);
  const adapter = await navigator.gpu.requestAdapter();
  if(!adapter) throw Error('No WebGPU adapter');
  const device = await adapter.requestDevice();
  const world = new SDFWorld(device, {});
  const B = GPUBufferUsage, rays = [], expected = [];
  const fixture = (asset, x, z=0, turn=0, y=0) => {
    if(!asset) throw Error('Missing readback module');
    const cx=x>>3, cy=y>>3, cz=z>>3, key=`${cx},${cy},${cz}`;
    if(!chunks.has(key)) chunks.set(key,{cx,cy,cz,tiles:new Uint16Array(512)});
    chunks.get(key).tiles[cellIndex(x&7,y&7,z&7)]=packTile(asset.id,turn,0);
    return (name, ro, rd, t, kind, n, far=4, solid=true) => {
      rays.push(ro[0]+4*x,ro[1]+4*y,ro[2]+4*z,far,...rd,+solid);
      expected.push({name,t,kind,n});
    };
  };
  const chunks = new Map(), find = match => kit.KIT_MODULES.find(match);
  const asset = (role,style) => find(a=>a.role===role&&a.style===style);
  const snap = x => Math.round(x*65536)/65536;
  const roof = style => asset('roof',style);
  const dome = fixture(roof(2),0);
  dome('unbored dome axis',[2,2,2],[0,-1,0],.42,5,[0,1,0]);
  const bored = fixture(roof(3),2);
  const innerExit = .6*1.37+Math.sqrt(1.27**2-.8**2*1.37**2);
  bored('overlapping dome cuts',[2,1.55,2],[.8,-.6,0],innerExit,5,
    [-.8*innerExit/1.27,(-1.37+.6*innerExit)/1.27,0]);
  bored('empty bored axis',[2,2,2],[0,-1,0],4,-1,null);
  const slot = fixture(roof(5),4), seam = Math.round(1.90*65536)/65536;
  slot('coplanar same-cell slot slab',[seam,2,.16],[0,-1,0],1.75,9,[0,1,0]);
  slot('true slot wall',[2,.125,2],[-1,0,0],2-seam,9,[1,0,0]);
  slot('exposed slot lip',[2,.25,2],[-1,0,0],2-seam,9,[Math.SQRT1_2,Math.SQRT1_2,0]);
  const turned = fixture(roof(5),6,0,1);
  turned('rotated coplanar slot slab',[3.84,2,seam],[0,-1,0],1.75,9,[0,1,0]);
  const groin = fixture(find(a=>a.form==='groin-vault'),0,2);
  const barrel = fixture(find(a=>a.form==='barrel-vault'),2,2);
  groin('groin Z passage',[2,1,-.5],[0,0,1],5,-1,null,5);
  groin('groin X passage',[-.5,1,2],[1,0,0],5,-1,null,5);
  barrel('barrel Z passage',[2,1,-.5],[0,0,1],5,-1,null,5);
  barrel('barrel side remains closed',[-.5,1,2],[1,0,0],.5,1,[-1,0,0]);
  const {ARCH_RADIUS:r, ARCH_SPRING:s}=kit, diag=[Math.SQRT1_2,0,Math.SQRT1_2];
  const cut = y => Math.sqrt(r*r-(y-s)**2);
  for(const [y,x,z] of [[2.5,.3,1],[2.8,.05,2.15]]) {
    const a=cut(y), joined=z-x<2*a, t=(2+a-(joined?x:z))*Math.SQRT2;
    const n=joined?[-a/r,(s-y)/r,0]:[0,(s-y)/r,-a/r];
    for(const reverse of [false,true]) {
      groin(`groin ${joined?'overlapping voids':'solid between voids'} ${reverse?'XZ':'ZX'}`,
        reverse?[z,y,x]:[x,y,z],diag,t,19,reverse?[n[2],n[1],n[0]]:n);
    }
  }
  const landing = fixture(asset('landing',1),4,2);
  const nose=snap(.72), z=.96, grade=4/(4-.72), unit=Math.hypot(1,grade);
  landing('flipped corbel top',[.46,2,z],[0,-1,0],2-(.25+kit.FLIGHT_GUARD-grade*(z-nose)),
    11,[0,1/unit,grade/unit]);
  const stair = fixture(asset('stair',1),-2);
  const bits = new ArrayBuffer(4), ulp = new Uint32Array(bits), meter = new Float32Array(bits);
  const run=(4-nose)/19;
  for(let j=1;j<19;j++) for(const offset of [-16,-2,-1,0,1,2,16]) {
    meter[0]=4-j*run; ulp[0]+=offset;
    const top=4.25-j*3.75/18, bottom=top+3.75/18;
    // Rounded geometry can put a ray on either adjoining tread, never in a gap.
    const t=Math.abs(offset)<16?[top,bottom]:offset<0?top:bottom;
    stair(`stair riser ${j} ulp ${offset}`,[2,4.5,meter[0]],[0,-1,0],t,14,null,5);
  }
  const canal=fixture(find(a=>a.role==='water'&&a.style===0&&a.water===15),6,2);
  const bank=snap(2+1.04), level=snap(kit.KIT_WATER);
  canal('coplanar same-cell water reaches',[bank,1,2],[0,-1,0],1-level,7,[0,1,0],4,false);
  canal('water does not weld the stone bank',[3.5,level-.001,bank-.0004],[.6,0,.8],.0005,9,[0,0,-1]);
  const bridge=fixture(asset('bridge',0),0,4);
  bridge('open bridge rail bay',[2,.8,1],[-1,0,0],2,-1,null,2);
  bridge('exposed bridge post face',[2,.8,2],[-1,0,0],2-snap(2-kit.BROAD_RADIUS-.02),0,[1,0,0],2);
  const flight=fixture(asset('flight-high',0),0,6);
  const cap=fixture(asset('flight-cap',0),0,6,0,1);
  const exposed=fixture(asset('flight-high',0),2,6);
  flight('welded flight below storey plane',[1.939094,3.999986,-1],[0,0,1],1,4,[0,0,-1]);
  flight('welded flight on storey plane',[2,5,-1],[0,-1,1],Math.SQRT2,4,[0,0,-1]);
  cap('landing above storey plane',[1.939094,.000014,-1],[0,0,1],1,9,[0,0,-1]);
  exposed('flight lip with empty upper cell',[2,5,-1],[0,-1,1],Math.SQRT2,4,[0,Math.SQRT1_2,-Math.SQRT1_2]);
  for(const c of chunks.values()) world.install(c);
  const bindings = [0,1,2,4,5,20,21];
  const buffer = (size,usage) => device.createBuffer({size,usage});
  const size = expected.length*8*4;
  const input = buffer(size,B.STORAGE|B.COPY_DST);
  const output = buffer(size,B.STORAGE|B.COPY_SRC);
  const read = buffer(size,B.COPY_DST|B.MAP_READ);
  world.res[20]={buffer:input}; world.res[21]={buffer:output};
  device.queue.writeBuffer(input,0,new Float32Array(rays));
  const source = await (await fetch(new URL('sdf-scene.wgsl',route))).text();
  const module = device.createShaderModule({code:`
    const ARCH_SPRING=${kit.ARCH_SPRING}; const WINDOW_SILL=${kit.WINDOW_SILL};
    const FLIGHT_GUARD=${kit.FLIGHT_GUARD};
    ${source}
    struct Ray { o:vec4f, d:vec4f }
    struct Result { hit:vec4f, n:vec4f }
    @group(0) @binding(20) var<storage,read> rays:array<Ray>;
    @group(0) @binding(21) var<storage,read_write> results:array<Result>;
    @compute @workgroup_size(1) fn check(@builtin(global_invocation_id) id:vec3u){
      let a=rays[id.x]; let d=normalize(a.d.xyz); let h=trace(a.o.xyz,d,a.o.w,a.d.w!=0.);
      if(h.word==0u){results[id.x].hit=vec4f(h.t,-1.,0.,0.);return;}
      let s=dressed(shapes[h.op],h.word);
      results[id.x].hit=vec4f(h.t,s.c.w,density(s,h.q,vec3<bool>(false)),0.);
      results[id.x].n=vec4f(normal(h,d),0.);
    }`});
  const pipeline = await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'check'}});
  const group = device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
    entries:bindings.map(binding=>({binding,resource:world.res[binding]}))});
  const encoder = device.createCommandEncoder(), pass = encoder.beginComputePass({label:'ray readback'});
  pass.setPipeline(pipeline); pass.setBindGroup(0,group); pass.dispatchWorkgroups(expected.length); pass.end();
  encoder.copyBufferToBuffer(output,0,read,0,size);
  device.queue.submit([encoder.finish()]);
  await read.mapAsync(GPUMapMode.READ);
  const raw = new Float32Array(read.getMappedRange());
  const cases = expected.map((want,i)=>({want,got:Array.from(raw.slice(8*i,8*i+7))}));
  read.unmap(); device.destroy();
  return cases;
}'''
FIXTURES = '''async (route) => {
  const load = file => import(new URL(file,route));
  const { CityView, prepareCityView } = await load('city-render.min.js');
  const { KIT_MODULES } = await load('kit-catalog.js');
  const { cellIndex, packTile } = await load('world-native-grid.js');
  const { COMPOUNDS, STATES, stateForAsset, fits } = await load('world-native-rules.js');
  const canvas = document.querySelector('canvas');
  const view = await CityView.create(canvas,false,await prepareCityView());
  window.heldChunks = [];
  window.sampleJoint = () => view.probeCenter();
  const asset = (role,style=0,ports) => KIT_MODULES.find(a => a.role===role&&a.style===style&&(ports===undefined||a.ports===ports));
  const packed = (role,style=0,turn=0,ports) => packTile(asset(role,style,ports).id,turn,0);
  window.drawJoint = async (name, mode=1) => {
    for(const c of heldChunks) view.drop(c);
    const chunks = new Map();
    function put(x,y,z,w) {
      const cx=x>>3,cy=y>>3,cz=z>>3,k=[cx,cy,cz].join(',');
      if(!chunks.has(k)) chunks.set(k,{cx,cy,cz,tiles:new Uint16Array(512)});
      chunks.get(k).tiles[cellIndex(x&7,y&7,z&7)] = w;
    }
    let eye, look;
    if(name==='vault'||name==='switchback') {
      const slots=COMPOUNDS[+(name==='switchback')][0];
      for(let i=0;i<8;i++) {
        const {id,turn}=STATES[slots[i].state].variants[0],q=i&3;
        if(id) put(+ (q===1||q===2)-1,i>>2,+(q>=2),packTile(id,turn,0));
      }
      [eye,look] = name==='vault' ? [[-2.7,2.1,6.7],[.9,6.5,3.4]] : [[-.9,2.04,7.75],[-2,2.4,2.5]];
    } else if(name==='canal') {
      const canal=KIT_MODULES.find(a=>a.role==='water'&&a.water===5&&a.style===0).id;
      if(!fits(stateForAsset(canal,1),stateForAsset(canal,3),1)) throw Error('Illegal canal fixture');
      put(-1,0,0,packTile(canal,1,0)); put(0,0,0,packTile(canal,3,0));
      eye=[-3.4,1.9,.25];look=[.1,.28,2.2];
    } else if(name==='arcade') {
      const gallery=asset('gallery',0,5).id,hall=asset('hall',2,5).id;
      if(!fits(stateForAsset(gallery,0),stateForAsset(hall,0),2)) throw Error('Illegal arch fixture');
      put(0,0,-1,packTile(gallery,0,0));put(0,0,0,packTile(hall,0,0));
      eye=[2.13,1.77,-2.8];look=[1.94,1.9,2.7];
    } else if(name==='deck') {
      for(const x of [-1,0]) for(const z of [-1,0]) put(x,-1,z,packed('roof'));
      eye=[0,3,0];look=[0,-3.75,0];
    } else {
      for(const x of [-1,0]) for(const z of [-1,0]) {
        put(x,0,z,name==='pier-3'&&x===-1&&z===-1 ? packed('bridge') : packed('support',1,(x-z)&3));
      }
      eye=[1.8,1.35,1.5];look=[0,1.8,0];
    }
    heldChunks=[...chunks.values()];for(const c of heldChunks) view.install(c);
    const dx=look[0]-eye[0],dy=look[1]-eye[1],dz=look[2]-eye[2];
    view.pose({x:eye[0],y:eye[1],z:eye[2],yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(dy,Math.hypot(dx,dz))});
    view.setInspection(mode);
    await view.world.prepareInspection(mode);
    if(!view.draw(0,false)) throw Error('No fixture frame');
    await view.device.queue.onSubmittedWorkDone();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  };
}'''


def shot(page):
    return Image.open(BytesIO(page.locator('canvas').first.screenshot())).convert('RGB')


def report(images, target):
    target.mkdir(parents=True, exist_ok=True)
    for name, image in images.items():
        slug = '-'.join(name.lower().replace(':', '').split())
        image.save(target / f'{slug}.png')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('--chromium')
    parser.add_argument('--shots', type=Path)
    parser.add_argument('--readback-only', action='store_true')
    args = parser.parse_args()
    route = urljoin(args.base.rstrip('/')+'/', 'games/strata-courts/')
    smoke = import_module('strata-courts-smoke')
    errors, images = [], {}
    with sync_playwright() as pw:
        browser = smoke.launch_chromium(pw, args.chromium)
        ctx = browser.new_context(viewport={'width': 721, 'height': 449}, reduced_motion='reduce')
        ctx.add_init_script(MONITOR)
        page = ctx.new_page()
        smoke.watch_errors(page, errors)
        page.route('**/__strata-joints', lambda r: r.fulfill(content_type='text/html', body='''
            <style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>'''))
        page.goto(urljoin(args.base, '/__strata-joints'))
        failures = []
        stairs = 0
        for case in page.evaluate(READBACK, route):
            want, got = case['want'], case['got']
            t, kind, density, _, *normal = got
            depths = want['t'] if isinstance(want['t'], list) else [want['t']]
            good = (any(abs(t-d) < .0001 for d in depths) and kind == want['kind'] and abs(density) < .0001
                    and (want['n'] is None or all(abs(a-b) < .003 for a, b in zip(normal, want['n']))))
            if not good or not want['name'].startswith('stair riser '):
                print(f"{'PASS' if good else 'FAIL'} {want['name']}: "
                      f"t={t:.7f}, op={kind:.0f}, d={density:.7f}, n={tuple(round(n, 5) for n in normal)}",
                      flush=True)
            elif good:
                stairs += 1
            if not good:
                failures.append(case)
        print(f'WebGPU: {stairs}/126 stair riser readbacks hit one of the adjoining treads.', flush=True)
        assert not failures, failures
        assert not errors, errors
        if args.readback_only:
            browser.close()
            return
        page.evaluate(FIXTURES, route)
        for name in ('deck', 'vault', 'switchback', 'canal', 'arcade', 'pier'):
            page.evaluate('([name,mode])=>drawJoint(name,mode)', [name, 2 if name == 'deck' else 1])
            assert page.evaluate('passes.at(-1)') == 'inspect'
            pic = shot(page)
            if name == 'deck':
                crop = pic.crop((290, 155, 431, 294))
                extents = crop.getextrema()
                assert all(abs(lo-axis) <= 1 and abs(hi-axis) <= 1
                           for (lo, hi), axis in zip(extents, (128, 255, 128))), extents
            else:
                assert ImageStat.Stat(pic.convert('L')).stddev[0] > 15, name
                images[name] = pic
        page.evaluate('drawJoint("vault",3)')
        cells = shot(page)
        assert ImageStat.Stat(ImageChops.difference(images['vault'], cells)).mean[0] > .3
        images['vault: cell boundaries'] = cells
        for name, fixture, mode in [('RGB normals', 'vault', 2), ('zebra stripes', 'vault', 4),
                                    ('module IDs', 'deck', 5), ('SDF solid IDs', 'arcade', 6),
                                    ('depth false color', 'arcade', 7)]:
            page.evaluate('([name,mode])=>drawJoint(name,mode)', [fixture, mode])
            assert page.evaluate('passes.at(-1)') == 'inspect'
            pic = shot(page)
            if mode == 4:
                lo, hi = pic.convert('L').getextrema()
                assert lo < 35 and hi > 220, (lo, hi)
            else:
                diff = ImageChops.difference(pic.getchannel('R'), pic.getchannel('B'))
                assert ImageStat.Stat(diff).mean[0] > 7, name
            if mode == 5:
                assert len({pic.getpixel((x, y)) for x in (320, 400) for y in (185, 265)}) == 4
            images[name] = pic
        inspection_passes = {17: 'inspectSurface/occlusion/inspectScreen',
                             18: 'inspectSurface/inspectScreen', 19: 'inspectSurface/occlusion/inspectScreen'}
        for mode in range(8, 24):
            fixture = {8: 'deck', 9: 'deck', 20: 'deck', 21: 'canal', 22: 'pier-3', 23: 'pier-3'}.get(mode, 'vault')
            page.evaluate('([fixture,mode])=>drawJoint(fixture,mode)', [fixture, mode])
            assert page.evaluate('passes.at(-1)').endswith(inspection_passes.get(mode, 'inspectDetail')), mode
            pic = shot(page)
            center = pic.getpixel((pic.width // 2, pic.height // 2))
            if mode == 8:
                assert center == (170, 179, 194), center
            elif mode == 9:
                assert center == (185, 201, 217), center
            elif mode == 20:
                ray = page.evaluate('sampleJoint()')
                assert ray['status'] == 'hit' and ray['word'] > 1 and ray['primitive'] == 9, ray
                assert ray['normal'] == [0, 1, 0] and abs(ray['residual']) < .0001, ray
                t = ray['steps'] / 16
                assert all(abs(c - (a + (b - a) * t)) <= 1 for c, a, b in zip(center, (35, 36, 68), (22, 199, 174))), (center, ray)
            elif mode == 21:
                assert center not in ((24, 24, 24), (48, 52, 59)), center
            elif mode in (22, 23):
                assert center == ((255, 102, 92) if mode == 22 else (197, 123, 237)), center
            images['mode ' + str(mode)] = pic
        ctx.close()
        for mobile in (False, True):
            size = {'width': 390, 'height': 720} if mobile else {'width': 1080, 'height': 768}
            ctx = browser.new_context(viewport=size, has_touch=mobile, reduced_motion='reduce')
            ctx.add_init_script(MONITOR)
            page = ctx.new_page()
            smoke.watch_errors(page, errors)
            requests = []
            page.on('request', lambda req: requests.append(req.url))
            query = '?seed=sun-court&no-pointer-lock' + ('&inspect=coverage' if mobile else '&debug=1&inspect=geometry')
            page.goto(route + ('zh/' if mobile else '') + query)
            expect(page.locator('#game')).to_have_attribute('data-state', 'ready', timeout=90000)
            expect(page.locator('#inspect-sdf')).to_have_value('coverage' if mobile else 'geometry')
            ids = page.locator('#inspect-sdf option').evaluate_all('options => options.map(o=>+o.dataset.mode)')
            assert sorted(ids) == list(range(24)), ids
            assert not any('diagnostics.min.js' in url for url in requests)
            assert not page.evaluate('Boolean(window.strataCourtsDiagnostics)')
            page.locator('#start-game').click()
            page.wait_for_function('passes.length>0')
            assert page.evaluate('expected => passes.every(p=>p===expected)', 'inspectDetail' if mobile else 'inspect')
            pic = shot(page)
            assert ImageStat.Stat(pic.convert('L')).stddev[0] > 10
            images['generated world: ' + ('mobile' if mobile else 'desktop')] = pic
            if not mobile:
                page.keyboard.press('b')
                expect(page.locator('#inspect-sdf')).to_have_value('normals')
                page.keyboard.press('v')
                expect(page.locator('#inspect-sdf')).to_have_value('lit')
                page.keyboard.press('v')
                expect(page.locator('#inspect-sdf')).to_have_value('normals')
                page.keyboard.press('Shift+b')
                expect(page.locator('#inspect-sdf')).to_have_value('geometry')
            page.keyboard.press('Escape')
            expect(page.locator('#pause-menu')).to_be_visible()
            if mobile:
                page.locator('#diagnostics-toggle').check()
            expect(page.locator('#game-diagnostics')).to_be_visible()
            expect(page.locator('#diagnostics-export')).to_be_enabled(timeout=30000)
            assert any('diagnostics.min.js?v=' in url for url in requests)
            page.locator('#inspect-sdf').select_option('column-assembly')
            expect(page.locator('#inspect-legend')).to_contain_text('第四格敞开' if mobile else '3 quarters, 1 open')
            page.locator('#diagnostics-probe').click()
            expect(page.locator('#diagnostics-status')).to_have_text('已取样中心射线。' if mobile else 'Center ray sampled.')
            expect(page.locator('#diagnostics-columns')).to_have_attribute('open', '')
            expect(page.locator('#diagnostics-columns')).to_contain_text('已检查顶点' if mobile else 'Vertices checked')
            page.locator('#diagnostics-world summary').click()
            expect(page.locator('#diagnostics-world')).to_contain_text('构建用时' if mobile else 'Build time')
            page.locator('#diagnostics-render summary').click()
            expect(page.locator('#diagnostics-render')).to_contain_text('inspectDetail')
            with page.expect_download() as downloaded:
                page.locator('#diagnostics-export').click()
            snapshot = json.loads(downloaded.value.path().read_text(encoding='utf-8'))
            assert snapshot['seed'] == 'sun-court' and snapshot['view'] == {'key': 'column-assembly', 'id': 22}
            assert snapshot['ray']['status'] in ('hit', 'miss') and snapshot['ray']['steps'] > 0
            assert snapshot['render']['mode'] == 22 and len(snapshot['pose']['cameraMeters']) == 3
            assert snapshot['scene']['districts'] and snapshot['columns']['district']['total'] > 0
            if snapshot['ray']['status'] == 'hit':
                ray_cell = snapshot['ray']['cell']
                assert snapshot['tileMatch'] is True and list(snapshot['model']['cell'].values()) == ray_cell, snapshot['model']
            timing = snapshot['world']['district']['generation']['timingMs']
            assert (timing is None if mobile else timing['total'] >= timing['tiles'] >= 0), timing
            expect(page.locator('#resume-game')).to_be_in_viewport()
            if args.shots:
                args.shots.mkdir(parents=True, exist_ok=True)
                page.screenshot(path=args.shots / ('diagnostics-zh-mobile.png' if mobile else 'diagnostics-en-desktop.png'))
            page.locator('#diagnostics-toggle').uncheck()
            expect(page.locator('#game-diagnostics')).to_be_hidden()
            page.locator('#inspect-sdf').select_option('lit')
            page.locator('#resume-game').click()
            page.wait_for_function('passes.at(-1).endsWith("primary/occlusion/meter/present")')
            ctx.close()
        ctx = browser.new_context(viewport={'width': 390, 'height': 720}, reduced_motion='reduce')
        ctx.add_init_script(MONITOR)
        page = ctx.new_page()
        smoke.watch_errors(page, errors)
        page.goto(route + '?seed=sun-court&debug=1&capture=1&no-pointer-lock')
        page.wait_for_function("window.strataCourtsDiagnostics && document.querySelector('#game').dataset.state === 'ready'")
        assert page.evaluate('''async () => {
          const api = window.strataCourtsDiagnostics;
          const before = await api.describe();
          const {sceneId} = await api.prepare({width:161,height:129,radius:0,
            camera:{position:[14,2,22],yaw:Math.PI/4,pitch:0}});
          const options = {sceneId,mode:'column-assembly'};
          const [first, report, again] = await Promise.all([
            api.capture(options), api.inspect({sceneId,vertex:[3,0,5]}), api.capture(options)
          ]);
          const after = await api.describe();
          await api.close();
          return first.width === 161 && first.height === 129 && first.png.startsWith('iVBOR') && first.png === again.png &&
            report.columns.selected.status === 'open-three-quarter' && report.columns.selected.quarters[0].asset.id === 51 &&
            report.columns.selected.faces.every(f => f.status === 'compatible') && report.tileMatch &&
            JSON.stringify(before.camera) === JSON.stringify(after.camera);
        }''')
        ctx.close()
        browser.close()
    assert not errors, errors
    if args.shots:
        report(images, args.shots)
    print('WebGPU: certified joints, 24 views, desktop/mobile column inspection, and fixed-pose capture passed.')


if __name__ == '__main__':
    main()
