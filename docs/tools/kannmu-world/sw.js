// The build substitutes a content fingerprint and the complete generated bundle list.
// A failed update must leave the last fully installed world usable offline.
const PREFIX='kannmu-world-', CACHE=PREFIX+'5ec418b4cd25c0';
const ASSETS=["assets/audio.worklet-CHD2WwOi.js","assets/first-light-worker-C3ZSok5z.js","assets/index-BaiFM1K9.js","assets/index-D6D7kqhu.css"];
const routes=['./','./zh/'];
const scope=self.registration.scope;
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll([...routes,...ASSETS].map(p=>new Request(new URL(p,scope),{cache:'reload'})));
  // The standalone bundle has no shell dependencies. On the site, warm only local
  // script/stylesheet links (never ads, alternate languages on other hosts, etc.).
  const chrome=new Set();
  for(const path of routes){
    const base=new URL(path,scope), page=await cache.match(base);
    for(const [tag] of (await page.text()).matchAll(/<(?:script|link)\b[^>]*>/gi)){
      if(!/^<script\b/i.test(tag)&&!(/\brel=["']stylesheet["']/i.test(tag)))continue;
      const src=tag.match(/\b(?:src|href)=["']([^"']+)["']/i);if(!src)continue;
      const url=new URL(src[1].replace(/&amp;/g,'&'),base);
      if(url.origin===base.origin&&!url.pathname.startsWith(new URL('assets/',scope).pathname))chrome.add(url.href);
    }
  }
  await Promise.all([...chrome].map(url=>cache.add(url).catch(()=>{})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);if(req.method!=='GET'||url.origin!==self.location.origin)return;
  const navigate=req.mode==='navigate';
  if(navigate&&!url.href.startsWith(scope))return;
  event.respondWith((async()=>{
    let cache,hit;
    try{
      cache=await caches.open(CACHE);
      if(navigate){url.search='';url.pathname=url.pathname.replace(/\/index\.html$/,'/');}
      hit=await cache.match(navigate?url:req);
    }catch{/* No cache storage in some private profiles. */}
    if(hit&&!navigate)return hit;
    try{
      const res=await fetch(req);
      if(res.ok&&cache&&!/\b(private|no-store)\b/i.test(res.headers.get('Cache-Control')||'')&&
          ((navigate&&res.headers.get('Content-Type')?.includes('text/html'))||(!navigate&&['script','style','audioworklet'].includes(req.destination)))){
        const copy=res.clone();event.waitUntil(cache.put(navigate?url:req,copy).catch(()=>{}));
      }
      return res;
    }catch(error){if(hit)return hit;throw error;}
  })());
});
