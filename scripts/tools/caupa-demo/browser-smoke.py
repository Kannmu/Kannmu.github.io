"""Exercise the production shell and simulated CDC streams. Never requests a physical port."""
import argparse
from playwright.sync_api import sync_playwright, expect

# Keep this independent of the production codec. Split frames across stream chunks.
MOCK = r"""
window.ports=[];
Object.defineProperty(navigator,'serial',{value:{async requestPort(){
  const log=[];ports.push(log);
  let rx,mask,staged,start,carrier=40000,mode=0,role=0,trim=0,gen=2,gates=0,buffer=0;
  let stream=0,first=0,micSense=0;
  const port={async open(){},async close(){},readable:new ReadableStream({start(c){rx=c;window.unplug=()=>c.close()}}),
    writable:new WritableStream({write(q){
      const u=new DataView(q.buffer,q.byteOffset,q.byteLength),op=q[2],flags=q[10];
      if(u.getUint16(0,true)!==0x384d||q.length!==12+u.getUint16(8,true)) throw Error('header');
      log.push([op,flags,q[12],q.length]);
      const n=({1:1040,2:28,5:32,51:12,66:gates*16,68:4,97:112,98:256,101:32})[op]||0;
      const a=new Uint8Array(12+n),d=new DataView(a.buffer,12);a.set(q.slice(0,8));new DataView(a.buffer).setUint16(8,n,true);
      const h=(i,x)=>d.setUint16(i,x,true),w=(i,x)=>d.setUint32(i,x,true);
      if(op===1){a.set(new TextEncoder().encode('UMH-84'),12);h(8,8);h(10,84);w(12,carrier);w(16,1e6);w(20,343e6);w(24,65536);w(28,gen);
        for(let i=0;i<84;i++){w(32+12*i,(i%9-4)*10000);w(36+12*i,(Math.floor(i/9)-4)*10000);w(40+12*i,7000);}}
      if(op===100){carrier=40450;gen++;}
      if(op===101&&carrier!==40000){a[12]=5;a[13]=100;a[15]=12;w(4,carrier);w(8,carrier);w(12,carrier);
        d.setFloat32(16,43,true);d.setFloat32(20,43.1,true);d.setFloat32(24,41.8,true);}
      if(op===98){for(let i=0;i<84;i++)a.set([gen===2?0:(i%2?132:4),255,1],12+i*3);a.set([255,255,255],264);}
      if(op===2){w(8,gen);a[32]=mode;a[33]=25;a[37]=1;}
      if(op===4){role=q[12];trim=q[13];}
      if(op===5){a[28]=role;a[30]=trim;}
      if(op===32&&mode!==3)mode=1;
      if(op===40)mode=2;
      if(op===48){mode=3;buffer=0;}
      if(op===50){buffer+=q.length-12;return;}
      if(op===51){w(0,buffer);h(6,1);}
      if(op===41&&u.getUint32(12,true)===0)staged=q.slice(16,184);
      if(op===42)mask=staged;
      if(op===64){gates=q[17];start=u.getUint16(12,true);micSense=q[18]|0x80;}
      if(window.pcmMonitor && op===64 && q[18]===19){
        if(q[16]!==1)throw Error('baseband width');
        first=0;
        stream=setInterval(()=>{
          for(let k=0;k<20;k++){
            const data=new Uint8Array(24+8*20),view=new DataView(data.buffer);
            data.set([77,56,67]);view.setUint32(4,first,true);view.setUint16(8,data.length-12,true);
            view.setUint32(12,first,true);data.set([20,19,1,0],20);
            for(let j=0;j<20;j++)for(let ch=0;ch<4;ch++)view.setInt16(24+8*j+2*ch,mode===0&&!window.silent?Math.round(2500*Math.sin((first+j)*0.2)):0,true);
            first+=20;rx.enqueue(data);
          }
        },10);
      }
      if(op===65||op===3){clearInterval(stream);stream=0;micSense=0;}
      if(op===2){a[35]=micSense;}
      if(window.vib && op===33 && q[14]!==255)throw Error('Master');
      if(window.vib && op===41 && staged.some((v,i)=>i%2 && v!==24))throw Error('Drive');
      if(op===66&&mask&&gates===64){
        // A reflector at (80, -50, 730) mm, using the staged RAW phases
        // and mock DESCRIBE geometry. RX1 has failed silently.
        const k=2*Math.PI/8.575;
        for(const [ch,[x,y]] of [[0,[-43.305,24.994]],[2,[0,0]],[3,[-.004,-49.994]]]){
          let a=0,b=0;
          for(let i=0;i<84;i++){
            const path=Math.hypot(80-(i%9-4)*10,-50-(Math.floor(i/9)-4)*10,730)+Math.hypot(80-x,-50-y,737);
            const ph=path*k+mask[2*i]*Math.PI/128;
            a+=10*Math.cos(ph);b+=10*Math.sin(ph);
          }
          if(start<100){h(16*19+ch*2,Math.round(a));h(16*19+ch*2+8,Math.round(b));}
        }
      }else if(op===66){for(let i=0;i<4;i++) h(16*Math.min(gates-1,5)+i*2,100);}
      if(op===68)w(0,1234);
      if((op===96&&!window.weak)||op===99)gen++;
      if(op===97){a[12]=window.weak?6:5;a[13]=100;a[14]=window.weak?2:0;
        d.setFloat32(4,95.5,true);a[123]=window.weak?0x84:0x8c;}
      if(op===3||op===35) mode=0;
      if(!(flags&1)){rx.enqueue(a.slice(0,7));rx.enqueue(a.slice(7));}
    }})};return port;
}}});
"""


def check(browser, base):
    context = browser.new_context(viewport={'width': 1390, 'height': 930}, locale='en-US', reduced_motion='reduce')
    context.add_init_script(MOCK)
    page = context.new_page()
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append(r.url) if r.status >= 400 and '/caupa-demo/' in r.url else None)
    context.clear_cookies()
    page.goto(base.rstrip('/') + '/tools/caupa-demo/')
    get = lambda k: page.locator(f'[data-key="{k}"]')
    btn = lambda k: page.locator(f'[data-do="{k}"]').first
    nav = lambda name: page.locator(f'[data-nav="{name}"]').first
    mode = lambda name: get('s.mode').select_option(name)
    state = page.locator('#cp-state')
    expect(state).to_have_text('Simulation')
    guide = page.locator('details[data-tool-guide="caupa-demo"]')
    expect(guide).to_have_count(1)
    expect(guide.locator('li')).to_have_count(4)
    # The workspace opens in immersive mode. Leave it before checking the
    # page-level guide and continue to exercise the same full-screen control
    # below.
    if page.locator('#cp-stage').evaluate('e=>e.matches(":fullscreen,.cp-full")'):
        nav('full').click()
        expect(page.locator('#cp-stage')).not_to_have_class('cp-full')
    guide.locator('summary').press('Enter')
    expect(guide.locator('li').first).to_be_visible()
    guide.locator('summary').press('Escape')
    if guide.evaluate('e=>e.open'):
        guide.locator('summary').press('Enter')
    expect(btn('run')).to_be_disabled()
    expect(get('s.field')).to_have_value('db')
    page.wait_for_function("()=>document.querySelector('[data-offline-ready]')?.hidden===false", timeout=15000)
    page.wait_for_function('()=>navigator.serviceWorker.controller?.scriptURL.endsWith("/caupa-demo/sw.js")')
    expect(page.locator('#cp-drawer')).to_be_hidden()
    expect(btn('run')).to_be_hidden()
    expect(get('s.slice')).to_have_value('3D')
    viewport = page.locator('#cp-map')
    box = viewport.bounding_box()
    assert box['width'] > 1300 and box['height'] > 700
    gl = page.locator('#cp-gl')
    expect(gl).to_be_visible()
    expect(gl).to_have_attribute('data-webgpu', 'ready', timeout=15000)
    assert gl.evaluate("e=>!!e.getContext('webgpu')")
    # Camera-only gestures must never edit the model, even in a connected session.
    def drag(x, y, dx, dy, button='left'):
        page.mouse.move(x, y)
        page.mouse.down(button=button)
        page.mouse.move(x+dx, y+dy, steps=4)
        page.mouse.up(button=button)
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    axis = nav('X').bounding_box()
    drag(x-200,y,80,40)
    page.wait_for_function("(x)=>Math.abs(document.querySelector('[data-nav=X]').getBoundingClientRect().x-x)>1",arg=axis['x'])
    drag(x+150,y,50,12,'right')
    page.mouse.wheel(0,-180)
    viewport.press('7')
    viewport.press('5')
    expect(page.locator('#cp-projection')).not_to_be_checked()
    viewport.press('Home')
    expect(page.locator('#cp-projection')).to_be_checked()
    expect(get('s.center.0')).to_have_value('0')
    expect(get('s.center.2')).to_have_value('80')
    viewport.press('f')
    viewport.press('g')
    page.wait_for_timeout(240)
    drag(x,y,48,30)
    assert float(get('s.center.0').input_value()) != 0
    # The X handle in a front view constrains even a diagonal drag, including after zooming.
    viewport.press('1')
    viewport.press('f')
    viewport.press('=')
    page.wait_for_timeout(240)
    def xyz():
        return [float(get(f's.center.{i}').input_value()) for i in range(3)]
    before = xyz()
    drag(x + 78, y, 40, 25)
    after = xyz()
    assert after[0] > before[0] and after[1:] == before[1:], (before, after)
    nav('display').click()
    get('s.section').select_option('XZ')
    get('s.cutOffset').press('ArrowRight')
    get('s.field').select_option('phase')
    get('s.fieldVisible').uncheck()
    expect(page.locator('#cp-legend')).to_be_hidden()
    get('s.fieldVisible').check()
    get('s.slice').select_option('YZ')
    expect(gl).to_be_visible()
    get('s.field').select_option('force')
    get('s.slice').select_option('3D')
    expect(get('s.field')).to_have_value('db')
    nav('monitor').click()
    expect(page.locator('#cp-aperture')).to_be_visible()
    nav('close').press('Enter')
    nav('full').click()
    expect(page.locator('#cp-stage')).to_have_class('cp-full')
    nav('full').click()
    mode('tweezers')
    mode('haptics')
    viewport.focus()
    page.keyboard.press('Shift+ArrowRight')
    expect(get('s.center.0')).to_have_value('0.1')
    page.keyboard.press('PageDown')
    expect(get('s.center.2')).to_have_value('79')
    btn('preview').focus()
    page.keyboard.press('Enter')
    expect(btn('preview')).to_contain_text('Pause')
    page.keyboard.press('Escape')
    expect(btn('preview')).to_have_text('Preview')
    assert len(page.evaluate('ports')) == 0
    for name in ['tweezers', 'force', 'volume', 'cal', 'raw', 'sonar', 'reflect', 'audio', 'haptics']:
        mode(name)
        assert page.locator('#cp-panel :invalid').count() == 0, name
        expect(page.locator('#cp-message')).to_be_empty()
    nav('settings').click()
    for preset in ['rain','texture','circle','swirl','pinch','beat','click','point']:
        get('s.preset').select_option(preset)
        expect(page.locator('#cp-message')).to_be_empty()
    mode('reflect')
    get('s.paint').select_option('segments')
    get('s.segments').fill('6')
    get('s.segments').press('Tab')
    expect(get('s.segmentColors.5')).to_be_visible()
    get('s.path').select_option('polygon')
    expect(get('s.sides')).to_have_value('6')
    get('s.path').select_option('text')
    get('s.path').select_option('equation')
    page.locator('#cp-file').set_input_files([])
    with page.expect_file_chooser() as fc:
        btn('path').click()
    fc.value.set_files({'name':'path.csv','mimeType':'text/csv','buffer':b'x,y,z,jump\n0,1,2,0\n1,2,3,0'})
    expect(get('s.path')).to_have_value('custom')
    with page.expect_download() as doc:
        btn('pathOut').click()
    assert doc.value.suggested_filename == 'caupa-path.csv'
    # Volume introduced a second simulated board. Connect one, then both.
    mode('audio')
    nav('device').click()
    btn('connect').click()
    expect(state).to_contain_text('USB × 1')
    assert page.evaluate('ports[0].slice(0,4).map(x=>x[0])') == [1,98,2,5]
    btn('run').click()
    expect(state).to_have_text('Device running')
    page.wait_for_function('()=>ports[0].some(([op,flags,kind])=>op===32&&kind===1&&flags===1)')
    assert page.evaluate('ports[0].some(([op])=>op===50)')
    btn('stop').click()
    expect(page.locator('#cp-message')).to_have_text('STOP')
    mode('volume')
    get('local.board').select_option('1')
    btn('connect').click()
    expect(state).to_contain_text('USB × 2')
    btn('run').click()
    expect(state).to_have_text('Device running')
    assert page.evaluate('ports.every(log=>[40,41,42,43,44].every(x=>log.some(([op])=>op===x)))')
    viewport.press('Home')
    viewport.press('5')
    expect(state).to_have_text('Device running')
    nav('settings').click()
    page.locator('[data-part=advanced] > summary').click()
    page.locator('[data-part=timing] summary').click()
    btn('swap').click()
    page.wait_for_function('()=>ports.every(log=>log.filter(([op])=>op===42).length===2)')
    page.keyboard.press('Escape')
    expect(page.locator('#cp-message')).to_have_text('ESTOP')
    assert page.evaluate('ports.every(log=>log.some(([op])=>op===3))')
    nav('device').click()
    page.locator('[data-part=sync] summary').click()
    get('s.wait').check()
    btn('run').click()
    expect(state).to_contain_text('Armed')
    assert page.evaluate('ports.every(log=>log.some(([op,flags])=>op===42&&flags===2))')
    btn('hard').click()
    expect(state).to_contain_text('USB')
    mode('tweezers')
    # Selecting B in an opposed layout must not imply A transmits in a single-board scene.
    page.evaluate('ports.forEach(log=>log.length=0)')
    btn('run').click()
    expect(state).to_have_text('Device running')
    assert page.evaluate('ports[1].some(([op,,kind])=>op===40&&kind===1) && !ports[0].some(([op])=>op===40)')
    expect(btn('run')).to_have_text('Catch')
    expect(btn('track')).to_be_disabled()
    get('s.trap').select_option('vortexBottle')
    get('s.path').select_option('circle')
    btn('lock').press('Enter')
    expect(btn('track')).to_be_enabled()
    btn('track').click()
    page.wait_for_function('()=>ports[1].filter(([op,f,,size])=>op===41 && f===1 && size===352).length>5')
    btn('hover').click()
    expect(page.locator('#cp-trap')).to_contain_text('Hover')
    assert page.evaluate('ports[1].filter(([op])=>op===35).length===1 && ports[1].filter(([op])=>op===33).length===7')
    get('s.slice').select_option('XZ')
    nav('display').click()
    get('s.field').select_option('force')
    expect(get('s.average')).to_be_checked()
    get('s.average').uncheck()
    get('s.slot').select_option('3')
    get('s.average').check()
    expect(gl).to_have_attribute('data-webgpu', 'ready')
    get('s.slice').select_option('3D')
    expect(get('s.envelope')).to_be_checked()
    get('s.envelope').uncheck()
    btn('hard').click()
    expect(page.locator('#cp-message')).to_have_text('ESTOP')
    mode('sonar')
    nav('settings').click()
    get('s.probe').select_option('single')
    get('local.index').select_option('83')
    btn('capture').click()
    expect(page.locator('#cp-reading')).to_contain_text('1234 µs')
    mode('cal')
    get('s.slice').select_option('XY')
    # Compare actual pixels around the focus. The mock changes every drive
    # phase, alternating by a half cycle, without changing the target field.
    def focal_slice():
        page.wait_for_timeout(200)
        box = gl.bounding_box()
        return page.screenshot(clip={'x': box['x'] + box['width']/2 - 90,
                                     'y': box['y'] + box['height']/2 - 90,
                                     'width': 180, 'height': 180})
    result = page.locator('#cp-cal')
    expect(result).to_contain_text('EEPROM Gen 2')
    page.evaluate('window.weak = true')
    btn('cal').click()
    expect(result).to_contain_text('Weak-RX')
    expect(result).to_contain_text('No new trims saved')
    expect(result).not_to_contain_text('RMS')
    expect(result).to_contain_text('EEPROM Gen 2')
    page.evaluate('window.weak = false')
    before = focal_slice()
    btn('cal').click()
    expect(result).to_contain_text('OK')
    expect(result).to_contain_text('RX2 RX3')
    expect(result).to_contain_text('EEPROM Gen 3')
    expect(page.locator('#cp-info')).to_contain_text('Gen 3')
    expect(get('local.phase')).to_have_value('4')
    assert focal_slice() == before, 'stored compensation changed the predicted wavefront'
    btn('neutral').click()
    assert focal_slice() != before, 'draft or GPU field not updating'
    btn('read').click()
    expect(get('local.phase')).to_have_value('4')
    assert focal_slice() == before
    expect(page.locator('#cp-resonance')).to_contain_text('40000 Hz')
    page.once('dialog', lambda d: d.accept())
    btn('resonate').click()
    expect(page.locator('#cp-resonance')).to_contain_text('40450 Hz   EEPROM')
    expect(page.locator('#cp-resonance')).to_contain_text('0.25 dB')
    expect(page.locator('#cp-info')).to_contain_text('λ/2 = 4.24 mm')
    expect(result).to_contain_text('EEPROM Gen 4')
    expect(btn('calHeight')).to_be_disabled()
    btn('cal').click()
    expect(result).to_contain_text('EEPROM Gen 5')
    btn('calHeight').click()
    expect(get('s.height')).to_have_value('95.5')
    expect(gl).to_have_attribute('data-webgpu', 'ready')
    nav('device').click()
    btn('disconnect').click()
    expect(state).to_have_text('USB × 1')
    page.locator('#themeToggle').click()
    page.set_viewport_size({'width': 390, 'height': 844})
    context.set_offline(True)
    page.reload()
    expect(state).to_have_text('Simulation')
    if page.locator('#cp-stage').evaluate('e=>e.matches(":fullscreen,.cp-full")'):
        page.locator('[data-nav="full"]').first.click()
    page.locator('a[data-tool-language]').click(force=True)
    expect(state).to_have_text('仿真')
    expect(gl).to_have_attribute('data-webgpu', 'ready', timeout=15000)
    expect(guide.locator('li')).to_have_count(4)
    expect(guide.locator('summary')).to_contain_text('快速上手')
    nav('settings').click()
    expect(viewport).to_be_visible()
    expect(gl).to_be_visible()
    for name in ['audio','reflect','tweezers','volume','force','sonar','acoustic','depth','raw','cal','haptics']:
        mode(name)
        if name == 'acoustic':
            expect(page.locator('#cp-acoustic')).to_be_visible()
            expect(page.locator('#cp-listen-state')).to_have_text('就绪')
            expect(get('s.volume')).to_be_visible()
            expect(get('s.suppression')).to_have_value('85')
            expect(btn('noise')).to_have_text('采样底噪')
        if name == 'depth':
            expect(btn('depth')).to_have_text('启动')
            expect(page.locator('#cp-cloud')).to_contain_text('0 点')
            expect(gl).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), name
        assert page.locator('option:empty').count() == 0, name
    page.evaluate('localStorage.clear(); sessionStorage.clear()')
    context.clear_cookies()
    page.goto(base.rstrip('/') + '/tools/caupa-demo/')
    expect(state).to_have_text('Simulation')
    context.set_offline(False)
    page.goto(base.rstrip('/') + '/tools/')
    expect(page.locator('a[href="/tools/caupa-demo/"]').first).to_be_visible()
    context.close()
    assert not errors, errors


def acoustic_scan(browser, base):
    page = browser.new_page(service_workers='block', viewport={'width': 360, 'height': 740})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script(MOCK + """
    window.pcmMonitor=true; window.silent=true; window.pcm=0;
    const connect=AudioNode.prototype.connect;
    AudioWorkletNode.prototype.connect=function(destination) {
      const analyser=this.context.createAnalyser();
      analyser.fftSize=512;
      window.monitorOutput=analyser;
      connect.call(this,analyser);
      return connect.call(analyser,destination);
    };
    const post=MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage=function(data,...args){
      if(data instanceof Float32Array && data.length===256) {
        window.buffers=(window.buffers||0)+1;
        if(data.some(v=>Math.abs(v)>0.01))pcm++;
      }
      return post.call(this,data,...args);
    };
    """)
    page.goto(base.rstrip('/') + '/tools/caupa-demo/')
    page.locator('[data-key="s.mode"]').select_option('acoustic')
    start = page.locator('[data-do=depth]')
    state = page.locator('#cp-listen-state')
    volume = page.locator('[data-key="s.volume"]')
    gain = page.locator('[data-key="s.listenGain"]')
    suppression = page.locator('[data-key="s.suppression"]')
    learn = page.locator('[data-do=noise]')
    expect(learn).to_be_disabled()
    expect(gain).to_have_value('36')
    assert page.locator('#cp-acoustic').evaluate('el => el.scrollWidth <= el.clientWidth')
    expect(page.locator('#cp-map')).to_be_hidden()
    assert page.evaluate('ports.length') == 0
    start.click()
    expect(state).to_have_text('Listening')
    page.wait_for_function('window.buffers>4')
    assert page.evaluate('pcm===0 && ports[0].some(([op,flags])=>op===64&&flags===0)')
    expect(page.locator('#cp-frequency')).to_have_text('40 kHz PCM')
    learn.click()
    expect(page.locator('#cp-noise')).to_have_text('Sampling…')
    expect(page.locator('#cp-noise')).to_have_text('Background learned')
    page.evaluate('window.silent=false')
    page.wait_for_function('pcm>3')
    page.wait_for_function('''() => {
      const samples=new Float32Array(monitorOutput.fftSize);
      monitorOutput.getFloatTimeDomainData(samples);
      return samples.some(value=>Math.abs(value)>0.02);
    }''')
    volume.press('Home')
    expect(volume).to_have_value('0')
    gain.press('End')
    expect(gain).to_have_value('84')
    expect(page.locator('#cp-boost')).to_contain_text('15848.9×')
    page.wait_for_function("parseFloat(document.querySelector('#cp-boost').textContent.split('/')[1]) > 50")
    learn.click()
    suppression.press('Home')
    expect(learn).to_be_disabled()
    suppression.press('End')
    expect(learn).to_be_enabled()
    page.locator('[data-nav=settings]').first.click()
    aim = page.locator('[data-key="s.aimX"]')
    aim.fill('12')
    aim.press('Tab')
    expect(page.locator('#cp-rx')).to_have_text('12° / 0°')
    page.locator('[data-nav=close]').first.click()
    assert page.evaluate('!ports[0].some(([op])=>[32,33,40,41,42,66].includes(op))')
    gain.press('Home')
    volume.press('End')
    expect(volume).to_have_value('100')
    page.keyboard.press('Escape')
    expect(page.locator('#cp-message')).to_have_text('ESTOP')
    expect(learn).to_be_disabled()
    expect(page.locator('#cp-listen-level')).to_have_text('—')
    expect(start).to_be_enabled()
    assert page.evaluate('ports[0].some(([op])=>op===3)')
    page.close()
    assert not errors, errors


def depth_scan(browser, base):
    page = browser.new_page(service_workers='block')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script(MOCK)
    page.goto(base.rstrip('/') + '/tools/caupa-demo/')
    mode = page.locator('[data-key="s.mode"]')
    mode.select_option('depth')
    start = page.locator('[data-do=depth]')
    points = page.locator('[data-do=points]')
    cloud = page.locator('#cp-cloud')
    expect(start).to_have_text('Start')
    expect(points).to_be_disabled()
    assert page.evaluate('ports.length') == 0
    expect(page.locator('#cp-drawer')).to_be_hidden()
    expect(page.locator('#cp-gl')).to_be_visible()
    expect(page.locator('#cp-panel input,#cp-panel select')).to_have_count(0)
    start.click()
    expect(start).to_be_disabled()
    expect(cloud).to_contain_text('Hz', timeout=15000)
    expect(points).to_be_enabled()
    expect(page.locator('#cp-depth-stats')).to_contain_text('RX   0 / 2 / 3')
    assert page.evaluate('ports[0].filter(([op])=>op===35).length') == 1
    page.locator('#cp-map').press('7')
    page.locator('[data-do=stop]').click()
    expect(page.locator('#cp-message')).to_have_text('STOP')
    frozen = cloud.inner_text()
    page.locator('[data-nav=settings]').first.click()
    with page.expect_download() as export:
        points.click()
    rows = export.value.path().read_text(encoding='utf-8-sig').splitlines()
    assert rows[0] == 'x_m,y_m,z_m,range_m,contrast_db,origin_us' and len(rows) > 2, rows[:2]
    assert all(r.endswith(',1234') for r in rows[1:])
    peak = max((list(map(float, r.split(','))) for r in rows[1:]), key=lambda xyz:xyz[4])
    assert all(abs(x-y)<0.02 for x,y in zip(peak, [0.08, -0.05, 0.73])), peak
    assert cloud.inner_text() == frozen
    page.locator('[data-nav=display]').click()
    page.locator('[data-key="s.arrayVisible"]').uncheck()
    page.locator('[data-key="s.gridVisible"]').uncheck()
    assert cloud.inner_text() == frozen
    page.locator('[data-nav=display]').click()
    start.click()
    expect(points).to_be_enabled()
    page.keyboard.press('Escape')
    expect(page.locator('#cp-message')).to_have_text('ESTOP')
    start.click()
    expect(points).to_be_enabled()
    mode.select_option('sonar')
    expect(page.locator('#cp-gl')).to_be_visible()
    page.wait_for_timeout(200)
    assert page.evaluate('ports[0].filter(([op])=>op===42||op===3).at(-1)[0]') == 3
    mode.select_option('depth')
    start.click()
    expect(points).to_be_enabled()
    page.evaluate('unplug()')
    expect(start).to_be_enabled()
    expect(page.locator('#cp-state')).to_have_text('Not connected')
    page.close()
    assert not errors, errors


def touch_and_webgpu(browser, base):
    context = browser.new_context(viewport={'width': 360, 'height': 760}, locale='zh-CN', has_touch=True)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(base.rstrip('/') + '/tools/caupa-demo/zh/')
    viewport = page.locator('#cp-map')
    expect(viewport).to_be_visible()
    expect(page.locator('#cp-gl')).to_be_visible()
    expect(page.locator('#cp-gl')).to_have_attribute('data-webgpu', 'ready', timeout=15000)
    session = context.new_cdp_session(page)
    def touch(action, *points):
        session.send('Input.dispatchTouchEvent', {'type': action, 'touchPoints': [
            {'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(points)]})
    touch('touchStart', (100, 345), (260, 345))
    touch('touchMove', (90, 385), (285, 385))
    touch('touchEnd')
    expect(page.locator('#cp-xyz')).to_contain_text('Z 80 mm')
    touch('touchStart', (110, 450))
    touch('touchMove', (210, 500))
    touch('touchEnd')
    page.locator('[data-nav=reset]').tap()
    page.locator('[data-nav=display]').tap()
    expect(page.locator('#cp-display')).to_be_visible()
    assert viewport.bounding_box()['height'] > 200
    expect(page.locator('#cp-gl')).to_have_attribute('data-webgpu', 'ready')
    expect(page.locator('#cp-message')).to_be_empty()
    assert not errors, errors
    context.close()


def gpu_errors(browser, base):
    for stub, message in [
        ("Object.defineProperty(navigator, 'gpu', {value: undefined})", 'unavailable'),
        ("Object.defineProperty(navigator, 'gpu', {value: {requestAdapter: async()=>null}})", 'adapter'),
        ("GPUDevice.prototype.createRenderPipelineAsync = async()=>{throw Error('WGSL test')}", 'WGSL test'),
    ]:
        page = browser.new_page()
        page.add_init_script(stub)
        page.goto(base.rstrip('/') + '/tools/caupa-demo/')
        expect(page.locator('#cp-gl')).to_have_attribute('data-webgpu', 'error')
        expect(page.locator('#cp-message')).to_contain_text(message)
        page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('--channel', default='chrome', help='Installed WebGPU browser channel')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=args.channel, headless=True)
        check(browser, args.base)
        acoustic_scan(browser, args.base)
        depth_scan(browser, args.base)
        touch_and_webgpu(browser, args.base)
        gpu_errors(browser, args.base)
        browser.close()
    print('CAUPA: WebGPU, focus pixels, errors, files, simulated v8, bilingual offline and directory passed.')
