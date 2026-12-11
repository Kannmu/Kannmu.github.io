"""Regenerate the lossless Infinite Castle catalogue transport asset with WebGPU."""

import argparse
import base64
import gzip
from pathlib import Path
import runpy
import sys

from playwright.sync_api import sync_playwright


BAKE = """async () => {
  const game='/public/games/infinite-castle/';
  const [sh, bake, transport] = await Promise.all([
    import(game+'sdf-shape.js'), import('/scripts/games/infinite-castle/infinite-castle-transport-bake.mjs'),
    import(game+'sdf-transport.js'),
  ]);
  const {transportFaceCount:count}=transport;
  const adapter=await navigator.gpu?.requestAdapter();
  if (!adapter || adapter.info?.isFallbackAdapter) throw Error('A hardware WebGPU adapter is required');
  const dev=await adapter.requestDevice();
  try {
    dev.pushErrorScope('validation');
    const q=dev.queue, U=GPUBufferUsage;
    function buffer(data) {
      const item=dev.createBuffer({size:data.byteLength,usage:U.STORAGE|U.COPY_DST});
      q.writeBuffer(item,0,data);
      return item;
    }
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(bake.profile)));
    const header=transport.transportHeader(digest);
    const module=dev.createShaderModule({label:'Catalogue transport bake',code:bake.profile});
    const pipeline=await dev.createComputePipelineAsync({layout:'auto',compute:{module}});
    const profileSize=count*4, patchSize=count*48;
    const profiles=dev.createBuffer({size:profileSize,usage:U.STORAGE|U.COPY_SRC});
    const patches=dev.createBuffer({size:patchSize,usage:U.STORAGE|U.COPY_SRC});
    const group=dev.createBindGroup({layout:pipeline.getBindGroupLayout(0), entries:[
      [1,buffer(sh.primitiveBuffer)],[2,buffer(Uint32Array.from(sh.spans.flat()))],
      [7,profiles],[18,buffer(sh.bvhBuffer)],[23,patches],
    ].map(([binding,buffer])=>({binding,resource:{buffer}}))});
    const read=dev.createBuffer({size:profileSize+patchSize,usage:U.COPY_DST|U.MAP_READ});
    const encoder=dev.createCommandEncoder(), pass=encoder.beginComputePass();
    pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(count/6,6);pass.end();
    encoder.copyBufferToBuffer(profiles,0,read,0,profileSize);
    encoder.copyBufferToBuffer(patches,0,read,profileSize,patchSize);
    q.submit([encoder.finish()]);
    const error=await dev.popErrorScope();if(error)throw Error(error.message);
    await read.mapAsync(GPUMapMode.READ);
    try {
      const data=new Uint8Array(read.getMappedRange());
      const blob=new Uint8Array(header.byteLength+data.byteLength);
      blob.set(new Uint8Array(header));blob.set(data,header.byteLength);
      const {profiles,patches}=transport.decodeTransport(blob.buffer);
      if (!profiles.some(x=>x>0) || profiles.some(x=>x>65535) || !patches.every(Number.isFinite) ||
          !patches.some((x,i)=>i%12===11&&x===1)) throw Error('Transport bake produced invalid data');
      let binary='';
      for(let offset=0;offset<blob.length;offset+=8192) binary+=String.fromCharCode(...blob.subarray(offset,offset+8192));
      return {base64:btoa(binary),records:count,key:transport.transportKey};
    } finally { read.unmap(); }
  } finally { dev.destroy(); }
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--channel', default='msedge')
    parser.add_argument('--out', type=Path, help='Default: public/games/infinite-castle/transport.bin')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[3]
    output = args.out or root / 'public/games/infinite-castle/transport.bin'
    sys.dont_write_bytecode = True
    capture = runpy.run_path(str(root / 'scripts/games/infinite-castle/infinite-castle-capture.py'))
    with capture['serve_site'](root, root) as origin, sync_playwright() as pw:
        browser = pw.chromium.launch(channel=args.channel, headless=True, args=['--enable-unsafe-webgpu'])
        try:
            page = browser.new_page()
            page.goto(origin + '/public/games/infinite-castle/sdf-transport.js')
            bake = page.evaluate(BAKE)
        finally:
            browser.close()
    raw = base64.b64decode(bake['base64'], validate=True)
    packed = gzip.compress(raw, compresslevel=9, mtime=0)
    output.write_bytes(packed)
    print(f"Baked {bake['records']} module faces, key {bake['key']:08x}: {len(raw)} -> {len(packed)} bytes ({output})")


if __name__ == '__main__':
    main()
