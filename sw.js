const CACHE='first-jump-v3';
const FILES=['./','./index.html','./sterne.js','./sektor.js','./manifest.json','./icon.svg'];
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(FILES);await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith((async()=>{const hit=await caches.match(e.request);if(hit)return hit;try{const r=await fetch(e.request);if(r.ok&&new URL(e.request.url).origin===self.location.origin)(await caches.open(CACHE)).put(e.request,r.clone());return r}catch{return hit||Response.error()}})())});
