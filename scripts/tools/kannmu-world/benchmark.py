"""Headless-only hardware benchmark for a built Kannmu World. Requires Python Playwright, Chrome and the local tool checkout. No deployment."""
import argparse
import json
import os
import statistics
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

LOCAL = Path(os.environ.get('KANNMU_LOCAL_ROOT', Path(__file__).resolve().parents[3] / 'local')) / 'tools/kannmu-world'
sys.path.insert(0,str(LOCAL/'tests'))
from browser_accept import static_server

# Timestamp writes go only on existing production passes, every 16th frame. No GPU waits
# on the rendering path; readback measures evolve + FFT + post, not browser/CPU time.
TIMESTAMPS = r'''(() => {
 const req=GPUAdapter.prototype.requestDevice, begin=GPUCommandEncoder.prototype.beginComputePass,
       finish=GPUCommandEncoder.prototype.finish, submit=GPUQueue.prototype.submit;
 let device, queries, resolve, read, active=false, busy=false, sample=false, found=false, count=0;
 window.profile={times:[],passes:[],bake:[],adapter:null,compile:[]};
 for(const name of ['createRenderPipelineAsync','createComputePipelineAsync']){
   const call=GPUDevice.prototype[name];GPUDevice.prototype[name]=function(desc){const start=performance.now();return call.call(this,desc).then(p=>{profile.compile.push([desc.label||desc.compute?.entryPoint||'unlabeled',Math.round(start),Math.round(performance.now()-start)]);return p;});};
 }
 GPUAdapter.prototype.requestDevice=async function(desc={}){
   profile.adapter={vendor:this.info.vendor,arch:this.info.architecture,fallback:this.info.isFallbackAdapter};
   if(!this.features.has('timestamp-query'))return req.call(this,desc);
   device=await req.call(this,{...desc,requiredFeatures:[...(desc.requiredFeatures||[]),'timestamp-query']});
   queries=device.createQuerySet({type:'timestamp',count:6});resolve=device.createBuffer({size:48,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC});
   read=device.createBuffer({size:48,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});return device;
 };
 let labels=[],bake=false;
 GPUCommandEncoder.prototype.beginComputePass=function(desc={}){
   const label=desc.label||'';
   if(!queries)return begin.call(this,desc);
   if(!active&&!busy&&window.__worldStats?.submitted%16===0){active=true;sample=false;found=false;bake=false;labels=[];}
   if(active){let stamps;
     if(/ocean-frame|evolve/i.test(label)) stamps={beginningOfPassWriteIndex:0};
     if(/fft|bit.reverse/i.test(label)){if(!found){stamps={beginningOfPassWriteIndex:1};found=true;}labels.push(label);}
     if(/ocean-post/i.test(label)&&found){stamps={beginningOfPassWriteIndex:2,endOfPassWriteIndex:3};sample=true;}
     if(/bakeBase/i.test(label)){stamps={beginningOfPassWriteIndex:4,endOfPassWriteIndex:5};bake=true;}
     if(stamps)desc={...desc,timestampWrites:{querySet:queries,...stamps}};
   }
   return begin.call(this,desc);
 };
 GPUCommandEncoder.prototype.finish=function(...args){if(active&&sample){const n=bake?6:4;this.resolveQuerySet(queries,0,n,resolve,0);this.copyBufferToBuffer(resolve,0,read,0,8*n);}return finish.apply(this,args);};
 GPUQueue.prototype.submit=function(...args){const result=submit.apply(this,args);
   if(active&&sample&&!busy){busy=true;profile.passes=[...labels];const baked=bake;
     read.mapAsync(GPUMapMode.READ).then(()=>{const t=new BigUint64Array(read.getMappedRange());
       if(t[0]>0n&&t[3]>=t[0]&&t[2]>=t[1])profile.times.push([Number(t[3]-t[0])/1e6,Number(t[2]-t[1])/1e6]);
       if(baked)profile.bake.push(Number(t[5]-t[4])/1e6);read.unmap();busy=false;});}
   active=false;sample=false;return result;
 };
})()'''

def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=Path,default=LOCAL/'dist');p.add_argument('--quality',default='high');p.add_argument('--route',default='');p.add_argument('--legacy',action='store_true');p.add_argument('--frames',type=int,default=360);a=p.parse_args()
 with static_server(a.root.resolve()) as (_,url), sync_playwright() as pw:
  browser=pw.chromium.launch(channel='chrome',headless=True);page=browser.new_page(viewport={'width':1920,'height':1080});page.add_init_script(TIMESTAMPS);errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
  page.goto(url+a.route+'#quality='+a.quality,wait_until='domcontentloaded');
  if a.legacy:page.locator('#start').click()
  page.wait_for_function("window.__worldStats?.submitted>=2 || !document.querySelector('#unsupported').hidden");
  assert page.locator('#unsupported').is_hidden(),page.locator('#unsupported').inner_text();page.wait_for_function('n=>window.__worldStats.submitted>=n',arg=a.frames,timeout=90000)
  report=page.evaluate('({profile:window.profile,stats:window.__worldStats})'); browser.close()
  prof=report['profile']; times=prof['times']; report['errors']=errors
  print(json.dumps({**report,'profile':{**prof,'times':len(times),'medianOceanGpuMs':statistics.median(v[0] for v in times) if times else None,'medianFftGpuMs':statistics.median(v[1] for v in times) if times else None}},indent=2)); assert prof['adapter'] and not prof['adapter']['fallback'] and not errors and not report['stats']['shaderErrors']; return report
if __name__=='__main__':main()
