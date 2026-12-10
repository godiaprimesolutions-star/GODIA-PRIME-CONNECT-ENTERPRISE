const CACHE_NAME="godia-prime-shell-v4";
const APP_SHELL=[
"./","./index.html","./manifest.webmanifest","./offline.html",
"./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png",
"./icons/favicon-64.png","./icons/apple-touch-icon.png",
"./icons/features/marketplace.png","./icons/features/pos.png","./icons/features/suppliers.png","./icons/features/customers.png","./icons/features/business-partners.png","./icons/features/reports.png","./icons/features/orders-delivery.png","./icons/features/mpesa-payments.png","./icons/features/my-shop.png","./icons/features/barcode-scanner.png","./icons/features/settings.png","./icons/features/offline-ready.png"
];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE_NAME).then(c=>c.addAll(APP_SHELL)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE_NAME).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{const r=e.request,u=new URL(r.url);if(r.method!=="GET"||u.origin!==self.location.origin||u.pathname.includes("/api/"))return;e.respondWith(fetch(r).then(res=>{if(res.ok&&(r.mode==="navigate"||/\\.(?:html|css|js|png|svg|webmanifest)$/i.test(u.pathname))){const c=res.clone();caches.open(CACHE_NAME).then(cache=>cache.put(r,c));}return res;}).catch(async()=>(await caches.match(r))||(await caches.match("./offline.html"))));});
