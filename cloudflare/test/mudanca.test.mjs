// Enche o app atual com uma viagem inteira, muda para o banco novo e compara tudo.
import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { spawn, execFileSync } from 'node:child_process'; import { liga } from '../local.mjs';
const raiz = new URL('../..', import.meta.url).pathname, espera = ms => new Promise(f => setTimeout(f, ms));
test('mudança de casa: nada some e os saldos batem', async () => {
  const d = fs.mkdtempSync('/tmp/muda-'), p = spawn('node', ['scripts/dev.mjs'], { cwd: raiz, env: { ...process.env, DATA: d, PORT: '8941' } }); await espera(3000);
  const T = 'http://localhost:8941/api/'; try { execFileSync('node', ['--test', 'test/viagem.test.js'], { cwd: raiz, env: { ...process.env, NODE_TEST_CONTEXT: undefined, BASE: 'http://localhost:8941' } }); }
  finally { p.kill(); }
  const { ligaBlobs } = await import('../../scripts/blobs-local.mjs'), bs = await ligaBlobs(d); const s = await import('../../netlify/lib/store.mjs');
  const [g0] = (await s.live().list({ directories: true })).directories; for (const e of (await s.readGroup(g0)).entries.filter(e => e.kind === 'pay').slice(-2)) await s.live().delete(`${g0}/e/${e.id}`); // sobra dívida para comparar
  await s.guardaFoto(g0 + '/foto1', new Uint8Array([255, 216, 255, 7]).buffer); await s.saved().setJSON('fotos/x/2026-12-29', { t: "d'água 💸 ".repeat(9000) });
  const { tira, resumo } = await import('../migra.mjs'), antes = await tira(d + '/sai'), velho = await s.readGroup(g0); await bs.stop();
  const mf = await liga('porta'); after(() => mf.dispose()); const db = await mf.getD1Database('DB'), r2 = await mf.getR2Bucket('FOTOS'), f = async (f, b = {}) => (await (await mf.dispatchFetch('http://x/', { method: 'POST', body: JSON.stringify({ f, ...b }) })).json()).r;
  const ls = fs.readFileSync(d + '/sai/dados.sql', 'utf8').trim().split(/;\n/).map(x => x.replace(/;$/, '')); assert.ok(Math.max(...ls.map(l => Buffer.byteLength(l))) < 100_000, 'cabe no limite por comando'); for (let i = 0; i < ls.length; i += 50) await db.batch(ls.slice(i, i + 50).map(l => db.prepare(l)));
  for (const a of fs.readdirSync(d + '/sai/fotos')) await r2.put(decodeURIComponent(a), fs.readFileSync(d + '/sai/fotos/' + a));
  const { createHash } = await import('node:crypto'), fotos = {}; for (const o of (await r2.list()).objects) fotos[o.key] = createHash('sha256').update(Buffer.from(await (await r2.get(o.key)).arrayBuffer())).digest('hex');
  const depois = resumo((await db.prepare('SELECT loja, chave, valor FROM registros').all()).results.map(r => [r.loja, r.chave, JSON.parse(r.valor)]), fotos); assert.deepEqual(depois, antes);
  const g = Object.values(antes.grupos)[0]; assert.ok(g.lancamentos > 100 && Object.values(g.saldos).some(x => x)); assert.equal(Object.keys(fotos).length, 2); assert.equal((await f('grupo', { g: g0 })).v, velho.v, 'o grupo lido pelo app é idêntico');
  assert.equal((await f('saved', { k: 'fotos/x/2026-12-29' })).t.length, "d'água 💸 ".length * 9000); console.log(`${antes.registros} registros, ${g.lancamentos} lançamentos, ${g.pessoas} pessoas`); 
});
