"""Exercise the production shell and simulated CDC streams. Never requests a physical port."""
import argparse
from playwright.sync_api import sync_playwright, expect

# Keep this independent of the production codec. Split frames across stream chunks.
MOCK = r"""
window.ports=[];
Object.defineProperty(navigator,'serial',{value:{async requestPort(){
  const log=[];ports.push(log);
  let rx,mode=0,role=0,trim=0,gen=2,gates=0,buffer=0;
  const port={async open(){},async close(){},readable:new ReadableStream({start(c){rx=c}}),
    writable:new WritableStream({write(q){
      const u=new DataView(q.buffer,q.byteOffset,q.byteLength),op=q[2],flags=q[10];
      if(u.getUint16(0,true)!==0x384d||q.length!==12+u.getUint16(8,true)) throw Error('header');
      log.push([op,flags,q[12],q.length]);
      const n=({1:1040,2:28,5:32,51:12,66:gates*16,68:4,97:112,98:256})[op]||0;
      const a=new Uint8Array(12+n),d=new DataView(a.buffer,12);a.set(q.slice(0,8));new DataView(a.buffer).setUint16(8,n,true);
      const h=(i,x)=>d.setUint16(i,x,true),w=(i,x)=>d.setUint32(i,x,true);
      if(op===1){a.set(new TextEncoder().encode('UMH-84'),12);h(8,8);h(10,84);w(12,40000);w(16,1e6);w(20,343e6);w(24,65536);w(28,gen);
        for(let i=0;i<84;i++){w(32+12*i,(i%9-4)*10000);w(36+12*i,(Math.floor(i/9)-4)*10000);w(40+12*i,7000);}}
      if(op===98){for(let i=0;i<84;i++)a.set([i,255,1],12+i*3);a.set([255,255,255],264);}
      if(op===2){w(8,gen);a[32]=mode;a[33]=25;a[37]=1;}
      if(op===4){role=q[12];trim=q[13];}
      if(op===5){a[28]=role;a[30]=trim;}
      if(op===32&&mode!==3)mode=1;
      if(op===40)mode=2;
      if(op===48){mode=3;buffer=0;}
      if(op===50){buffer+=q.length-12;return;}
      if(op===51){w(0,buffer);h(6,1);}
      if(op===64)gates=q[17];
      if(op===66){for(let i=0;i<4;i++) h(16*Math.min(gates-1,5)+i*2,100);}
      if(op===68)w(0,1234);
      if(op===96||op===99)gen++;
      if(op===97){a[12]=5;a[13]=100;}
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
    page.goto(base.rstrip('/') + '/tools/caupa-demo/')
    get = lambda k: page.locator(f'[data-key="{k}"]')
    btn = lambda k: page.locator(f'[data-do="{k}"]').first
    mode = lambda name: get('s.mode').select_option(name)
    state = page.locator('#cp-state')
    expect(state).to_have_text('Simulation')
    guide = page.locator('details[data-tool-guide="caupa-demo"]')
    expect(guide).to_have_count(1)
    expect(guide.locator('li')).to_have_count(3)
    guide.locator('summary').press('Enter')
    expect(guide.locator('li').first).to_be_visible()
    guide.locator('summary').press('Escape')
    if guide.evaluate('e=>e.open'):
        guide.locator('summary').press('Enter')
    expect(btn('run')).to_be_disabled()
    expect(get('s.field')).to_have_value('db')
    expect(page.locator('[data-offline-ready]')).to_be_visible()
    page.wait_for_function('()=>navigator.serviceWorker.controller?.scriptURL.endsWith("/caupa-demo/sw.js")')
    page.locator('#cp-map').focus()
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
    page.locator('[data-part=timing] summary').click()
    btn('swap').click()
    page.wait_for_function('()=>ports.every(log=>log.filter(([op])=>op===42).length===2)')
    page.keyboard.press('Escape')
    expect(page.locator('#cp-message')).to_have_text('ESTOP')
    assert page.evaluate('ports.every(log=>log.some(([op])=>op===3))')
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
    assert page.evaluate('ports[1].some(([op])=>op===32) && !ports[0].some(([op])=>op===32)')
    btn('hard').click()
    expect(page.locator('#cp-message')).to_have_text('ESTOP')
    mode('sonar')
    get('s.probe').select_option('single')
    get('local.index').select_option('83')
    btn('capture').click()
    expect(page.locator('#cp-reading')).to_contain_text('1234 µs')
    mode('cal')
    btn('cal').click()
    expect(page.locator('#cp-cal')).to_contain_text('OK')
    expect(page.locator('#cp-info')).to_contain_text('Gen 3')
    btn('disconnect').click()
    expect(state).to_have_text('USB × 1')
    page.locator('#themeToggle').click()
    page.set_viewport_size({'width': 390, 'height': 844})
    context.set_offline(True)
    page.reload()
    expect(state).to_have_text('Simulation')
    page.locator('a[data-tool-language]').click()
    expect(state).to_have_text('仿真')
    expect(guide.locator('li')).to_have_count(3)
    expect(guide.locator('summary')).to_contain_text('快速上手')
    for name in ['audio','reflect','tweezers','volume','force','sonar','raw','cal','haptics']:
        mode(name)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), name
        assert page.locator('option:empty').count() == 0, name
    page.locator('a[data-tool-language]').click()
    expect(state).to_have_text('Simulation')
    context.set_offline(False)
    page.goto(base.rstrip('/') + '/tools/')
    expect(page.locator('a[href="/tools/caupa-demo/"]').first).to_be_visible()
    context.close()
    assert not errors, errors


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        check(browser, args.base)
        browser.close()
    print('CAUPA: preview, files, simulated v8, bilingual offline and directory passed.')
