const C='twd-v11-calm-linear-20261110';
const A=['./','./index.html','./manifest.webmanifest','./brand-mark.svg','./icon-180.png','./icon-192.png','./icon-512.png','./fonts/staatliches-latin-400-normal.woff2','./fonts/public-sans-latin-400-normal.woff2','./fonts/public-sans-latin-600-normal.woff2','./fonts/public-sans-latin-800-normal.woff2'];
self.addEventListener('install',e=>{
  self.skipWaiting();
  e.waitUntil((async()=>{
    const c=await caches.open(C);
    await Promise.all(A.map(async u=>{try{const r=await fetch(u);if(r.ok)await c.put(u,r)}catch{}}));
  })());
});
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  const ks=await caches.keys();
  await Promise.all(ks.filter(x=>x!==C).map(x=>caches.delete(x)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET')return;
  // The release check must always reach the server, never this cache.
  if(new URL(r.url).pathname==='/version.json')return;
  if(r.mode==='navigate'){
    e.respondWith((async()=>{
      try{const n=await fetch(r);if(n.ok){const c=await caches.open(C);c.put('./index.html',n.clone())}return n}
      catch{return (await caches.match(r))||(await caches.match('./index.html'))||Response.error()}
    })());
    return;
  }
  e.respondWith((async()=>{
    const hit=await caches.match(r);
    if(hit)return hit;
    const n=await fetch(r);
    if(n.ok){const c=await caches.open(C);c.put(r,n.clone())}
    return n;
  })());
});
