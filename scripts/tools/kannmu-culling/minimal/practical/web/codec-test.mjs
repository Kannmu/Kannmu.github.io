// Correctness fixtures, not a timing or model benchmark. All generated images stay in this browser.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, realpath, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { hostname } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const [experiment, output, codecDir]=process.argv.slice(2);
assert.equal(hostname(),'NiuLab-Zero');
process.umask(0o077);
const root=await realpath(join(experiment,'practical')), dest=resolve(output);
assert.ok(dest.startsWith(root+sep) && await realpath(dirname(dest))===dirname(dest));
const base=dirname(fileURLToPath(import.meta.url));
const assets=new Map([['/',Buffer.from('<!doctype html><meta charset="utf-8">')]]);
for (const name of ['bench-worker.mjs','practical-preprocess.mjs']) assets.set('/'+name,await readFile(join(base,name)));
if(codecDir) {
  const path=await realpath(codecDir);
  assert.ok(path.startsWith(root+sep));
  for(const name of ['jpeg-dct.mjs','jpeg-dct.wasm']) assets.set('/codec/'+name,await readFile(join(path,name)));
}
const server=createServer((req,res)=>{
  const asset=assets.get(req.url);
  if(!asset||req.method!=='GET'||req.headers.host!==`127.0.0.1:${server.address().port}`) {res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':req.url.endsWith('.mjs')?'text/javascript':req.url.endsWith('.wasm')?'application/wasm':'text/html',
    'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'"}); res.end(asset);
});
const { chromium }=createRequire(import.meta.url)(process.env.PLAYWRIGHT_ROOT);
let browser;
try {
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--disable-gpu','--disable-webgpu','--disable-accelerated-2d-canvas','--disable-background-networking']});
  const page=await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  const traces=await page.evaluate(async useWasm=>{
    const assert=(cond,message)=>{if(!cond)throw new Error(message);};
    const worker=new Worker('/bench-worker.mjs',{type:'module'});
    let next=0;
    function call(type,ops={}){return new Promise((resolve,reject)=>{
      const id=++next;
      worker.onmessage=({data})=>{if(data.id===id)resolve(data);};
      worker.onerror=e=>reject(new Error(e.message)); worker.postMessage({id,type,...ops});
    });}
    try {
      const modes=['native-full','native-hints','native-webcodecs',...(useWasm?['wasm-dct']:[])];
      assert((await call('setup',{config:{side:192,modes}})).ok,'no photo worker');
      const rawCanvas=new OffscreenCanvas(2048,1280), ctx=rawCanvas.getContext('2d',{alpha:false,colorSpace:'srgb'});
      const palette=[[203,17,60],[15,196,40],[19,70,230],[242,222,22]];
      palette.forEach((rgb,i)=>{ctx.fillStyle=`rgb(${rgb.join(' ')})`;ctx.fillRect((i%2)*1024,(i>>1)*640,1024,640);});
      const base=new Uint8Array(await (await rawCanvas.convertToBlob({type:'image/jpeg',quality:.96})).arrayBuffer());
      const expected=[[0,1,2,3],[1,0,3,2],[3,2,1,0],[2,3,0,1],[0,2,1,3],[2,0,3,1],[3,1,2,0],[1,3,0,2]];
      const results=[];
      for(let o=1;o<=8;o++) {
        // Insert a single EXIF IFD0 orientation, preserving the identical encoded pixels for all operations.
        const exif=Uint8Array.of(0xff,0xe1,0,34, 69,120,105,102,0,0, 0x49,0x49,42,0,8,0,0,0,
          1,0,0x12,1,3,0,1,0,0,0,o,0,0,0,0,0,0,0);
        const blob=new Blob([base.subarray(0,2),exif,base.subarray(2)],{type:'image/jpeg'});
        for(const mode of modes) {
          const {details,error}=await call('score',{mode,blob});
          assert(!error,`${mode} orientation ${o}: ${error}`);
          const {rgb,fit,orientation,originalDimensions,used}=details;
          const [w,h]=o>=5?[1280,2048]:[2048,1280];
          assert(orientation===o && originalDimensions[0]===w && originalDimensions[1]===h,'Wrong image orientation or bounds');
          assert(fit.w===(o>=5?120:192) && fit.h===(o>=5?192:120),'Wrong half-up alignment');
          assert(used===mode,`Unwanted fallback on compatible synthetic ${mode} EXIF ${o}`);
          const corners=expected[o-1];
          const at=(x,y)=>Array.from(rgb.subarray((y*192+x)*3,(y*192+x)*3+3));
          for(let i=0;i<4;i++) {
            const pixel=at(fit.x+Math.floor(fit.w*(i%2?.75:.25)),fit.y+Math.floor(fit.h*(i>=2?.75:.25)));
            assert(pixel.every((v,c)=>Math.abs(v-palette[corners[i]][c])<=4),`${mode} EXIF ${o} asymmetric corner ${i}: ${pixel}`);
          }
          assert(at(0,0).every((v,i)=>v===[124,116,104][i]),'Wrong padding');
          results.push({test:'synthetic-jpeg-orientation',orientation:o,mode,used,fit,decoded:details.decodedDimensions});
        }
      }
      const small=new OffscreenCanvas(403,256), smallCanvas=small.getContext('2d',{alpha:false});
      smallCanvas.fillStyle='#934';smallCanvas.fillRect(0,0,403,256);
      const smallJpeg=await small.convertToBlob({type:'image/jpeg'});
      const smallResult=await call('score',{mode:'native-webcodecs',blob:smallJpeg});
      assert(smallResult.details?.used==='native-full'&&smallResult.details?.acceptedFallback==='small-jpeg-or-unsupported-header',
        'Small JPEG must directly use native full decode to avoid undersampled input');
      results.push({test:'small-jpeg-uses-full-decode',mode:'native-webcodecs',used:smallResult.details.used});
      const alpha=new OffscreenCanvas(384,192), ac=alpha.getContext('2d');
      ac.fillStyle='rgba(200,30,20,0.5)';ac.fillRect(0,0,384,192);
      const png=await alpha.convertToBlob({type:'image/png'});
      for(const mode of modes) {
        const {details,error}=await call('score',{mode,blob:png});
        assert(!error&&details.used==='native-full','PNG needs native fallback');
        const { rgb }=details;
        assert([227,142,137].every((v,i)=>Math.abs(v-rgb[(96*192+96)*3+i])<=2),'Alpha did not composite on white');
        results.push({test:'synthetic-alpha-png-over-white',mode,used:details.used});
      }
      const broken=new Blob([Uint8Array.of(254,100,4,0)],{type:'image/jpeg'});
      for(const mode of modes) {
        const {error}=await call('score',{mode,blob:broken}); assert(error==='type','Unexpected read of unsupported input');
      }
      return {results,negative_formats_checked:modes.length,mode_count:modes.length};
    } finally {worker.terminate();}
  },Boolean(codecDir));
  await writeFile(dest,JSON.stringify({browser:browser.version(),correctness_only:true,...traces},null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(`Codec correctness tests: ${traces.results.length} cases and ${traces.negative_formats_checked} invalid inputs.`);
} finally { await browser?.close(); await new Promise(resolve=>server.close(resolve)); }
