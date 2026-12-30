import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { liga } from './local.mjs';
const mf = await liga('worker', process.env.DATA), port = +process.env.PORT || 8787, site = new URL('dist/site', import.meta.url).pathname;
const T = { js: 'text/javascript', css: 'text/css', html: 'text/html; charset=utf-8', woff2: 'font/woff2', png: 'image/png' };
http.createServer(async (q, s) => {
  const cs = []; for await (const c of q) cs.push(c);
  if (q.url.startsWith('/api/')) { const { host, connection, 'content-length': _, 'transfer-encoding': __, 'x-test-ip': ip, ...h } = q.headers;
    const r = await mf.dispatchFetch(`http://localhost:${port}${q.url}`, { method: q.method, headers: { ...h, 'cf-connecting-ip': ip || '127.0.0.1' }, body: q.method === 'GET' ? undefined : Buffer.concat(cs) }); const o = Object.fromEntries(r.headers); delete o['content-encoding']; delete o['transfer-encoding']; s.writeHead(r.status, o); return s.end(Buffer.from(await r.arrayBuffer())); }
  const u = q.url.split('?')[0]; let f = path.join(site, path.normalize(u)), c = 200; if (u === '/') f = site + '/index.html'; else if (u.startsWith('/g/')) f = site + '/app.html'; else if (!path.extname(f)) f += '.html'; if (!fs.existsSync(f)) { f = site + '/404.html'; c = 404; }
  s.writeHead(c, { 'content-type': T[path.extname(f).slice(1)] || 'application/octet-stream' }); s.end(fs.readFileSync(f));
}).listen(port, () => console.log('ok', port));
