import { createHash } from 'node:crypto';
// Apaga registros por fora do app e confere se o backup repõe (só no ambiente local).
import test from 'node:test'; import assert from 'node:assert/strict'; import { ligaBlobs } from '../scripts/blobs-local.mjs'; import fs from 'node:fs';
const bs = await ligaBlobs(fs.mkdtempSync('/tmp/perda-'));
const { live, saved, contas, photos, guardaFoto, leFoto, G, C, readGroup, repair } = await import('../netlify/lib/store.mjs'); const daily = (await import('../netlify/functions/backup-diario.mjs')).default;
test('repõe o que sumiu, na última versão', async () => {
  const g = 'abcdefghabcdefgh'; await G.put(g + '/meta', { id: g, name: 'x' });
  for (let i = 0; i < 5; i++) await G.put(`${g}/e/id${i}`, { id: 'id' + i, kind: 'exp', total: i, at: i });
  await new Promise(r => setTimeout(r, 5)); await G.change(`${g}/e/id3`, e => ({ ...e, total: 333 }));
  await live().delete(`${g}/e/id3`); await live().delete(`${g}/e/id1`); assert.equal((await readGroup(g)).entries.length, 3);
  await G.put(g + '/m/ab', { id: 'ab', name: 'A', at: 1, pix: { key: 'segredo' } });
  await C.put('acc/u1', { id: 'u1', email: 'ana@x.com', keys: [{ id: 'k' }] }); const MA = 'mail/' + createHash('sha256').update('ana@x.com').digest('hex'); await C.put(MA, { uid: 'u1' }); await contas().delete('acc/u1'); await contas().delete(MA);
  await C.put('sess/u1/a', { exp: 1 }); await C.put('sess/u1/b', { exp: Date.now() + 1e9 });
  await daily(); assert.equal((await contas().get('acc/u1', { type: 'json' })).email, 'ana@x.com'); assert.equal((await contas().get(MA, { type: 'json' })).uid, 'u1'); assert.equal(await contas().get('sess/u1/a'), null); assert.ok(await contas().get('sess/u1/b')); { const k = (await saved().list({ prefix: 'fotos/' })).blobs[0].key; assert.doesNotMatch(await saved().get(k), /segredo/); } assert.equal((await saved().list({ prefix: 'contas/sess' })).blobs.length, 0); const d = await readGroup(g); assert.equal(d.entries.length, 5); assert.equal(d.entries.find(e => e.id === 'id3').total, 333);
  assert.equal((await saved().list({ prefix: 'fotos/' })).blobs.length, 1); assert.equal((await repair(g)).restored, 0); assert.equal((await repair('contas')).restored, 0); await bs.stop();
});
test('12 gravações no mesmo registro ao mesmo tempo: todas contam', async () => {
  const bs = await ligaBlobs(fs.mkdtempSync('/tmp/perda-')); await G.put('x/e/n', { n: 0 }); let ok = 0;
  await Promise.all(Array.from({ length: 12 }, () => G.change('x/e/n', o => ({ n: o.n + 1 })).then(() => ok++))); assert.equal((await G.get('x/e/n')).n, ok); assert.equal(ok, 12); await bs.stop();
});
test('foto que sumiu volta da cópia', async () => {
  const bs = await ligaBlobs(fs.mkdtempSync('/tmp/perda-')); const b = new Uint8Array([255, 216, 255, 9]).buffer; await guardaFoto('g/f1', b); await photos().delete('g/f1'); assert.equal((await leFoto('g/f1')).byteLength, 4); assert.ok(await photos().getMetadata('g/f1')); assert.equal(await leFoto('g/nada'), null); await bs.stop();
});
test('se o registro do administrador sumir, ninguém toma o lugar dele', async () => {
  const bs = await ligaBlobs(fs.mkdtempSync('/tmp/perda-')), { cfg } = await import('../netlify/lib/contas.mjs'); assert.equal((await cfg()).setup, true);
  await C.put('cfg', { admin: 'dono', at: 1 }); await C.put('acc/dono', { id: 'dono', email: 'd@x.com' }); await contas().delete('acc/dono'); assert.equal((await cfg()).setup, false); await bs.stop();
});
test('limite vale para a rede inteira no IPv6', async () => { const { rede } = await import('../netlify/lib/contas.mjs'); assert.equal(rede('2001:db8:1:2:aaaa::1'), rede('2001:0db8:1:2:bbbb:1:2:3')); assert.notEqual(rede('2001:db8:1:2::1'), rede('2001:db8:1:3::1')); assert.equal(rede('1.2.3.4'), '1.2.3.4'); });
