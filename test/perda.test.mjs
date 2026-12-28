// Apaga registros por fora do app e confere se o backup repõe (só no ambiente local).
import test from 'node:test'; import assert from 'node:assert/strict'; import { BlobsServer } from '@netlify/blobs/server'; import fs from 'node:fs';
const dir = fs.mkdtempSync('/tmp/perda-'), bs = new BlobsServer({ directory: dir, token: 'x' }), { port } = await bs.start(), u = 'http://localhost:' + port;
process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ edgeURL: u, uncachedEdgeURL: u, token: 'x', siteID: 's' })).toString('base64');
const { live, saved, put, change, readGroup, repair } = await import('../netlify/lib/store.mjs'); const daily = (await import('../netlify/functions/backup-diario.mjs')).default;
test('repõe o que sumiu, na última versão', async () => {
  const g = 'abcdefghabcdefgh'; await put(g + '/meta', { id: g, name: 'x' });
  for (let i = 0; i < 5; i++) await put(`${g}/e/id${i}`, { id: 'id' + i, kind: 'exp', total: i, at: i });
  await new Promise(r => setTimeout(r, 5)); await change(`${g}/e/id3`, e => ({ ...e, total: 333 }));
  await live().delete(`${g}/e/id3`); await live().delete(`${g}/e/id1`); assert.equal((await readGroup(g)).entries.length, 3);
  await daily(); const d = await readGroup(g); assert.equal(d.entries.length, 5); assert.equal(d.entries.find(e => e.id === 'id3').total, 333);
  assert.equal((await saved().list({ prefix: 'fotos/' })).blobs.length, 1); assert.equal((await repair(g)).restored, 0); await bs.stop();
});
