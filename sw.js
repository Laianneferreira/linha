/* Linha: abre rápido e funciona mesmo com internet fraca (os dados vêm do Supabase) */
const C='linha-v4',CORE=['./','index.html','linha.html','prumo.html','forja.html','chat.html','boot.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','favicon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={title:'Linha',body:e.data?e.data.text():''}}
  e.waitUntil((async()=>{await self.registration.showNotification(d.title||'Linha',{body:d.body||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.tag||'chat',renotify:true,data:{url:d.url||'./#chat'}});
    try{if(self.navigator.setAppBadge)await self.navigator.setAppBadge()}catch(x){}})())});
self.addEventListener('notificationclick',e=>{e.notification.close();const url=(e.notification.data&&e.notification.data.url)||'./#chat';
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{for(const c of cs){if('focus' in c){c.navigate&&c.navigate(url).catch(()=>{});return c.focus()}}return clients.openWindow(url)}))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))))});
