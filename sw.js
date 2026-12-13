/* Public offline guidance only. Never cache account pages, API requests or user files. */
const scope=new URL(self.registration.scope);
const prefix='kypyn-public-'+encodeURIComponent(scope.pathname)+'-';
const cacheName=prefix+'v1';
const offline=new URL('offline.html',scope).href;
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const response=await fetch(offline,{cache:'no-store',credentials:'omit',redirect:'error'});
 if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))throw Error('Offline guide unavailable');
 await (await caches.open(cacheName)).put(offline,response);
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('message',event=>{
 if(event.data?.type==='KYPYN_ACTIVATE_UPDATE'&&event.source?.url===new URL('install.html',scope).href)event.waitUntil(self.skipWaiting());
});
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||req.mode!=='navigate'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 event.respondWith((async()=>{
  try{return await fetch(req,{cache:'no-store'});}
  catch{
   const cached=await (await caches.open(cacheName)).match(offline);
   return cached||new Response('Kypyn is offline. Reconnect before opening account records.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
  }
 })());
});
