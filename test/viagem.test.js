// Um fim de ano inteiro: 7 pessoas, 6 dias, 150 lançamentos de todo tipo, conferido por uma conta feita à parte
import { tranca } from '../public/senha.js'; import test from 'node:test'; import assert from 'node:assert/strict'; import { randomUUID as U } from 'node:crypto'; import { balances, settle } from '../public/calc.js';
const B = process.env.BASE || 'http://localhost:8899', P = ['Dona', 'Beto', 'Cris', 'Davi', 'Elis', 'Fabi', 'Guto'];
const cli = i => { let ck = ''; const f = async (p, b) => { if (b?.password) b = await tranca(p, b, f); const r = await fetch(B + '/api/' + p, { method: b ? 'POST' : 'GET', headers: { ...(b && { 'content-type': 'application/json' }), cookie: ck, 'x-test-ip': '10.9.0.' + i }, body: b && JSON.stringify(b) }); const c = r.headers.get('set-cookie'); if (c) ck = c.split(';')[0]; const d = await r.json(); assert.ok(r.ok, d.error); return d; }; return f; };
let sem = 7; const R = n => (sem = (sem * 1103515245 + 12345) & 0x7fffffff) % n;
test('viagem completa bate com a conta de papel', async t => {
  const conta = n => ({ name: n + ' Moraes', about: 'da viagem de fim de ano', email: n.toLowerCase() + '@viagem.com', password: 'areia sol mar ' + n }), cs = P.map((_, i) => cli(i));
  const me = await cs[0]('me'); if (!me.setup) return t.skip('precisa de banco limpo'); await cs[0]('auth/setup', conta('Dona'));
  const { id } = await cs[0]('groups', { name: 'Fim de ano', me: 'Dona', members: P.slice(1) }), v0 = await cs[0]('g/' + id), M = v0.members.map(m => m.id); for (let i = 1; i < 7; i++) await cs[i]('auth/signup', { ...conta(P[i]), gid: id, inv: v0.members[i].inv });
  const papel = Object.fromEntries(M.map(m => [m, 0])), cat = ['Mercado', 'Cerveja', 'Uber', 'Jantar', 'Gasolina', 'Ingresso da festa'], rev = [];
  for (let dia = 0; dia < 25; dia++) await Promise.all([...Array(6)].map(async (_, k) => {
    const q = R(7), total = 500 + R(90000), tipo = R(5), alguns = M.filter(() => R(3)); if (!alguns.length) alguns.push(M[q]); const base = { id: U(), date: `2026-12-${28 + dia % 4}`, payer: M[q], total };
    let split, partes; // a "conta de papel": frações, sem arredondar
    if (tipo === 0) { split = { mode: 'equal', who: M }; partes = M.map(m => [m, total / 7]); }
    if (tipo === 1) { split = { mode: 'equal', who: alguns }; partes = alguns.map(m => [m, total / alguns.length]); }
    if (tipo === 2) { const w = Object.fromEntries(alguns.map(m => [m, 1 + R(3)])), s = Object.values(w).reduce((a, b) => a + b); split = { mode: 'parts', parts: w }; partes = Object.entries(w).map(([m, x]) => [m, total * x / s]); }
    if (tipo === 3) { const a = 1 + R(total - 1); split = { mode: 'exact', vals: { [M[0]]: a, [M[q || 1]]: total - a } }; partes = Object.entries(split.vals); }
    if (tipo === 4) { const a = Math.floor(total * .6), b = Math.floor(total * .3), s = a + b; split = { mode: 'items', items: [{ name: 'Picanha', cents: a, who: alguns }, { name: 'Gin', cents: b, who: [M[q]] }] }; const w = {}; alguns.forEach(m => w[m] = a / alguns.length); w[M[q]] = (w[M[q]] || 0) + b; partes = Object.entries(w).map(([m, x]) => [m, total * x / s]); }
    const volta = R(12) === 0, s = volta ? -1 : 1; papel[M[q]] += s * total; for (const [m, x] of partes) papel[m] -= s * x;
    await cs[q](`g/${id}/op`, { op: 'expense.save', ...base, desc: cat[R(6)], split, ...(volta && { back: true }) }); rev.push(base.id);
  }));
  const t0 = performance.now(), v = await cs[3]('g/' + id), ms = performance.now() - t0; assert.equal(v.entries.length, 150);
  const b = balances(M, v.entries); let pior = 0; for (const m of M) pior = Math.max(pior, Math.abs(b[m].bal - papel[m])); assert.equal(Object.values(b).reduce((s, x) => s + x.bal, 0), 0);
  t.diagnostic(`maior diferença contra a conta de papel: ${(pior / 100).toFixed(2)} real em 150 lançamentos; abriu em ${ms.toFixed(0)} ms`); assert.ok(pior < 60, 'só centavos de arredondamento, deu ' + pior);
  // todo mundo paga o que o app mandou: tem que zerar
  const ac = settle(Object.fromEntries(M.map(m => [m, b[m].bal]))); assert.ok(ac.length <= 6); for (const a of ac) { const pid = U(), r = await cs[M.indexOf(a.from)](`g/${id}/op`, { op: 'pay.save', id: pid, ...a, date: '2027-01-02' }), e = r.entries.find(x => x.id === pid); assert.ok(e.pend); await cs[M.indexOf(a.to)](`g/${id}/op`, { op: 'pay.ok', id: pid, rev: e.rev }); }
  const f = await cs[6]('g/' + id), z = balances(M, f.entries); assert.ok(M.every(m => z[m].bal === 0), 'todo mundo quite'); assert.equal((await cs[2]('me')).groups[0].bal, 0); t.diagnostic(`${ac.length} Pix zeraram os 7`);
});
