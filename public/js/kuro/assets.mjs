// Only public files named by their content hash. Never store visitor text or audio.
import { verifiedBytes } from '../../tools/shared/verified-bytes.mjs';
import { sha256Hex } from '../../tools/shared/sha256.mjs';

export async function asset(entry,name,onBytes) {
  const url=new URL(entry.url,import.meta.url);
  if(url.origin!==location.origin || !url.pathname.startsWith('/js/kuro/assets/') ||
     !url.pathname.endsWith(`-${entry.sha256.slice(0,16)}.${entry.url.split('.').pop()}`)) throw Error('Invalid Kuro asset');
  let cache;
  try {
    cache=await caches.open('kannmu-kuro');
    const hit=await cache.match(url);
    if(hit) {
      const bytes=new Uint8Array(await hit.arrayBuffer());
      if(bytes.length===entry.bytes && await sha256Hex(bytes)===entry.sha256) return bytes;
      await cache.delete(url);
    }
  } catch { /* Storage is optional in private browsing. */ }
  const bytes=await verifiedBytes(url,entry,name,{cache:'force-cache',timeout:60000,onBytes});
  if(cache) try {
    await cache.put(url,new Response(bytes));
    // Retire previous fingerprints of this file, not other languages or clips.
    const stem=url.pathname.slice(0,url.pathname.lastIndexOf('-')+1);
    for(const old of await cache.keys()) {
      const path=new URL(old.url).pathname;
      if(path!==url.pathname && path.slice(0,path.lastIndexOf('-')+1)===stem) await cache.delete(old);
    }
  } catch { /* Quota exhaustion must not break playback. */ }
  return bytes;
}
export async function unpack(entry,name,onBytes) {
  const compressed=await asset(entry,name,onBytes);
  const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
