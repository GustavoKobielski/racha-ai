// Netlify Blobs local para testes. O simulador oficial não devolve ETag na leitura e não é
// atômico; aqui ele passa a se comportar como o serviço real.
import { BlobsServer } from '@netlify/blobs/server'; import fs from 'node:fs/promises'; import { createHash } from 'node:crypto';
BlobsServer.generateETag = async f => { try { const [b, s] = [await fs.readFile(f), await fs.stat(f, { bigint: true })]; return '"' + createHash('sha1').update(b).update(String(s.mtimeNs)).update(String(s.ino)).digest('hex') + '"'; } catch { return ''; } };
export async function ligaBlobs(directory) {
  const bs = new BlobsServer({ directory, token: 'x' }), h = bs.handleRequest.bind(bs); let fila = Promise.resolve();
  bs.handleRequest = req => { const p = fila.then(async () => {
    const r = await h(req); if (req.method !== 'GET' || !r.ok) return r;
    const { dataPath, key } = bs.getLocalPaths(new URL(req.url, 'http://x')); if (!key) return r;
    const e = await BlobsServer.generateETag(dataPath), hs = new Headers(r.headers); hs.set('etag', e);
    return req.headers.get('if-none-match') === e ? new Response(null, { status: 304, headers: hs }) : new Response(await r.arrayBuffer(), { status: r.status, headers: hs });
  }); fila = p.catch(() => {}); return p; };
  const { port } = await bs.start(), u = 'http://localhost:' + port;
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ edgeURL: u, uncachedEdgeURL: u, token: 'x', siteID: 's' })).toString('base64');
  return bs;
}
