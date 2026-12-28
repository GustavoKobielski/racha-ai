// Servidor local: mesma função, com Blobs local gravando em disco.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { ligaBlobs } from './blobs-local.mjs';
const dir = process.env.DATA || '/tmp/racha-data', port = +process.env.PORT || 8899;
fs.mkdirSync(dir, { recursive: true });
await ligaBlobs(dir);
const { default: fn } = await import('../netlify/functions/api.mjs');
const T = { js: 'text/javascript', css: 'text/css', html: 'text/html; charset=utf-8', woff2: 'font/woff2', png: 'image/png', svg: 'image/svg+xml' };
// mesmos cabeçalhos de segurança do site publicado
const H = Object.fromEntries([...fs.readFileSync('netlify.toml', 'utf8').split('[headers.values]')[1].matchAll(/^\s+([\w-]+) = "(.*)"$/gm)].map(m => [m[1], m[2]]));
http.createServer(async (q, s) => {
  const chunks = []; for await (const c of q) chunks.push(c);
  if (q.url.startsWith('/api/')) {
    const r = await fn(new Request('http://localhost:' + port + q.url, { method: q.method, headers: q.headers, body: q.method === 'GET' ? undefined : Buffer.concat(chunks) }), { ip: q.headers['x-test-ip'] || '127.0.0.1' });
    s.writeHead(r.status, Object.fromEntries(r.headers)); return s.end(Buffer.from(await r.arrayBuffer()));
  }
  let f = path.join('public', path.normalize(new URL(q.url, 'http://x').pathname)); if (!path.extname(f)) f = 'public/index.html';
  if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { ...H, 'content-type': T[path.extname(f).slice(1)] || 'application/octet-stream' }); s.end(fs.readFileSync(f));
}).listen(port, () => console.log('ok', port));
