// A cache failure (private profiles, exhausted quota) must never block the network.
const CACHE='kannmu-world-v5';
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{try{for(const key of await caches.keys())if(key.startsWith('kannmu-world-')&&key!==CACHE)await caches.delete(key);}finally{await self.clients.claim();}})()));
self.addEventListener('fetch',e=>{const req=e.request;if(req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;
 e.respondWith((async()=>{let cache,cached;try{cache=await caches.open(CACHE);cached=await cache.match(req,{ignoreSearch:true});}catch{}if(cached&&req.mode!=='navigate')return cached;
 try{const response=await fetch(req);if(response.ok&&cache&&!/\b(private|no-store)\b/i.test(response.headers.get('Cache-Control')||'')&&(req.mode!=='navigate'||response.headers.get('Content-Type')?.toLowerCase().startsWith('text/html')))e.waitUntil(cache.put(req,response.clone()).catch(()=>{}));return response;}catch(err){if(cached)return cached;throw err;}})());});
