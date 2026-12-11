const CACHE='oddodyssey-v2.04.0-pwa1';
const SHELL=['./','./index.html','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png'];
const SHELL_PATHS=new Set(SHELL.map(u=>new URL(u, self.location.href).pathname));
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
  // The game's one adaptation of the HaydenWorks shell recipe:
  // only the app shell is ever cached. The game file itself is
  // content, not shell (every publish replaces it), the share
  // page is not shell, and no data or API response is ever
  // written to the cache. Non-shell requests pass to the
  // network untouched, exactly as the game has always loaded.
  if(!SHELL_PATHS.has(new URL(e.request.url).pathname))return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy))}return r}).catch(()=>caches.match(e.request)))
});
