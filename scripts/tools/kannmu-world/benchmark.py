"""Measure steady 1080p hardware FPS and individual GPU passes in headless Chrome."""
import argparse
import json
import os
import statistics
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

LOCAL = Path(os.environ.get('KANNMU_LOCAL_ROOT', Path(__file__).resolve().parents[3] / 'local')) / 'tools/kannmu-world'
sys.path.insert(0,str(LOCAL/'tests'))
from browser_accept import static_server

# Sample existing pass boundaries asynchronously. One pool sample is a single
# substep, not the sum of substeps, grid drawing, or mask/lighting bakes.
TIMESTAMPS = r'''(() => {
  const req=GPUAdapter.prototype.requestDevice, begin=GPUCommandEncoder.prototype.beginComputePass,
        finish=GPUCommandEncoder.prototype.finish, submit=GPUQueue.prototype.submit;
  const stages={'bakeBase':4,'ocean-mip-moments':6,'foam-advect':8,'Pool damped waves':10};
  const count=12, bytes=8*count;
  let queries, resolve, read, active=false, busy=false, sample=false, found=false;
  let labels=[], measured=new Set();
  window.profile={times:[],passes:[],stageTimes:{},adapter:null,compile:[]};
  for(const name of ['createRenderPipelineAsync','createComputePipelineAsync']){
    const call=GPUDevice.prototype[name];
    GPUDevice.prototype[name]=function(desc){
      const start=performance.now();
      return call.call(this,desc).then(p=>{
        profile.compile.push([desc.label||desc.compute?.entryPoint||'unlabeled',Math.round(start),Math.round(performance.now()-start)]);
        return p;
      });
    };
  }
  GPUAdapter.prototype.requestDevice=async function(desc={}){
    profile.adapter={vendor:this.info.vendor,arch:this.info.architecture,fallback:this.info.isFallbackAdapter};
    if(!this.features.has('timestamp-query'))return req.call(this,desc);
    const device=await req.call(this,{...desc,requiredFeatures:[...(desc.requiredFeatures||[]),'timestamp-query']});
    queries=device.createQuerySet({type:'timestamp',count});
    resolve=device.createBuffer({size:bytes,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC});
    read=device.createBuffer({size:bytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    return device;
  };
  GPUCommandEncoder.prototype.beginComputePass=function(desc={}){
    if(!queries)return begin.call(this,desc);
    const label=desc.label||'';
    if(!active&&!busy&&window.__worldStats?.submitted%16===0){
      active=true;sample=false;found=false;measured=new Set();labels=[];
    }
    if(active){
      let stamps;
      if(/ocean-frame|evolve/i.test(label)) stamps={beginningOfPassWriteIndex:0};
      if(/fft|bit.reverse/i.test(label)){
        if(!found){stamps={beginningOfPassWriteIndex:1};found=true;}
        labels.push(label);
      }
      if(/ocean-post/i.test(label)&&found){stamps={beginningOfPassWriteIndex:2,endOfPassWriteIndex:3};sample=true;}
      if(Object.hasOwn(stages,label)&&!measured.has(label)){
        measured.add(label);stamps={beginningOfPassWriteIndex:stages[label],endOfPassWriteIndex:stages[label]+1};
      }
      if(stamps)desc={...desc,timestampWrites:{querySet:queries,...stamps}};
    }
    return begin.call(this,desc);
  };
  GPUCommandEncoder.prototype.finish=function(...args){
    if(active&&sample){this.resolveQuerySet(queries,0,count,resolve,0);this.copyBufferToBuffer(resolve,0,read,0,bytes);}
    return finish.apply(this,args);
  };
  GPUQueue.prototype.submit=function(...args){
    const result=submit.apply(this,args);
    if(active&&sample&&!busy){
      busy=true;profile.passes=[...labels];const captured=[...measured];
      read.mapAsync(GPUMapMode.READ).then(()=>{
        const t=new BigUint64Array(read.getMappedRange());
        const ms=(a,b)=>Number(t[b]-t[a])/1e6;
        if(t[0]>0n&&t[3]>=t[0]&&t[2]>=t[1])profile.times.push([ms(0,3),ms(1,2)]);
        for(const label of captured){const i=stages[label];(profile.stageTimes[label]??=[]).push(ms(i,i+1));}
        read.unmap();
      }).finally(()=>{busy=false;});
    }
    active=false;sample=false;return result;
  };
})()'''


def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('--root',type=Path,default=LOCAL/'dist');p.add_argument('--route',default='')
 p.add_argument('--quality',choices=['auto','low','medium','high'],default='high')
 p.add_argument('--terrain',choices=['beach','ocean','pool','salt','reef'],default='beach')
 p.add_argument('--legacy',action='store_true');p.add_argument('--frames',type=int,default=360)
 a=p.parse_args()
 with static_server(a.root.resolve()) as (_,url),sync_playwright() as pw:
  browser=pw.chromium.launch(channel='chrome',headless=True)
  page=browser.new_page(viewport={'width':1920,'height':1080})
  page.add_init_script("Object.defineProperty(Element.prototype,'requestPointerLock',{value:undefined})")
  page.add_init_script(TIMESTAMPS);errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
  page.goto(f'{url}{a.route}#quality={a.quality}&terrain={a.terrain}&drift=0',wait_until='domcontentloaded')
  if a.legacy:page.locator('#start').click()
  page.wait_for_function("window.__worldStats?.submitted>=2 || !document.querySelector('#unsupported').hidden")
  assert page.locator('#unsupported').is_hidden(),page.locator('#unsupported').inner_text()
  page.wait_for_function('window.__worldStats.cloudFade>.99',timeout=90000)
  if not a.legacy:page.wait_for_function('window.__worldStats.surfaceDetailMs>0',timeout=90000)
  page.evaluate("document.querySelector('#start-card').hidden=true")
  dt=page.evaluate('''frames=>new Promise(resolve=>{
    const deltas=[];let before;
    requestAnimationFrame(function tick(t){
      if(before!==undefined)deltas.push(t-before);before=t;
      deltas.length<frames?requestAnimationFrame(tick):resolve(deltas);
    });
  })''',a.frames)
  report=page.evaluate('({profile:window.profile,stats:window.__worldStats})')
  report['browser']=browser.version;browser.close()
  profile=report['profile'];times=profile['times'];report['errors']=errors
  profile['times']=len(times)
  profile['medianOceanGpuMs']=statistics.median(v[0] for v in times) if times else None
  profile['medianFftGpuMs']=statistics.median(v[1] for v in times) if times else None
  profile['stageTimes']={label:{'samples':len(values),'medianMs':statistics.median(values)} for label,values in profile['stageTimes'].items()}
  report['sample']={'terrain':a.terrain,'quality':a.quality,'frames':len(dt),'viewport':[1920,1080],
   'fps':len(dt)*1000/sum(dt),'p50Ms':statistics.median(dt),'p95Ms':sorted(dt)[int(len(dt)*.95)]}
  print(json.dumps(report,indent=2))
  assert profile['adapter'] and not profile['adapter']['fallback'] and not errors and not report['stats']['shaderErrors']
  return report


if __name__=='__main__':main()
