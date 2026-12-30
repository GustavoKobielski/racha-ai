// Gerado por scripts/site.mjs. Nunca guarda dados de grupo nem respostas da API.
const V = 'racha-c4fb3727fdf9', ARQ = ["/app","/style.css","/gabarito.woff2","/icone.png","/app.js","/base.js","/boas.js","/calc.js","/conta.js","/icons.js","/legal.js","/numeros.js","/qr.js","/rapido.js","/retro.js","/texto.js"];
const doApp = p => p === '/app' || p.startsWith('/g/');
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(ARQ.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('racha-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const guardado = async (u, req) => { const r = await (await caches.open(V)).match(u); return r ? r.redirected ? new Response(r.body, { status: 200, headers: r.headers }) : r : fetch(req); };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (e.request.mode === 'navigate') { if (doApp(u.pathname)) e.respondWith(guardado('/app', e.request)); return; }
  if (ARQ.includes(u.pathname)) e.respondWith((async () => { const c = e.clientId && await self.clients.get(e.clientId); return c && doApp(new URL(c.url).pathname) ? guardado(u.pathname, e.request) : fetch(e.request); })());
});
