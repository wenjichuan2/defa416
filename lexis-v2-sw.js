const CACHE='lexis-spire-v2-61';
const urls=['lexis-v2.html','lexis-v2-manifest.json','lexis-v2-icon.png','LEXIS-V2-LICENSE.txt','LEXIS-V2-NOTICES.txt','LEXIS-V2-APACHE.txt','LEXIS-V26-IDB-LICENSE.txt'].map(x=>new URL(x,self.location.href).href);
// Versioned, all-or-nothing precache. Only remove obsolete caches owned by this game.
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);try{await c.addAll(urls.map(u=>new Request(u,{cache:'reload'})))}catch(err){await caches.delete(CACHE);throw err}await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(/^lexis-spire-v2-\d+$/.test(k)&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;const u=new URL(e.request.url),key=u.origin+u.pathname;if(!urls.includes(key))return;e.respondWith((async()=>{const c=await caches.open(CACHE);const cached=await c.match(key);if(cached)return cached;try{return await fetch(e.request)}catch(err){return new Response('请联网初始化离线缓存。',{status:503})}})())});
