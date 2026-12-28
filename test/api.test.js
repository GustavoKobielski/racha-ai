import test from 'node:test'; import assert from 'node:assert/strict'; import { randomUUID as U } from 'node:crypto';
import { balances } from '../public/calc.js';
const B = process.env.BASE || 'http://localhost:8899';
const client = () => { let ck = ''; return async (p, body) => { const r = await fetch(B + '/api/' + p, { method: body ? 'POST' : 'GET', headers: { ...(body && { 'content-type': 'application/json' }), cookie: ck }, body: body && JSON.stringify(body) }); const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0]; return { s: r.status, d: r.status === 204 ? null : await r.json() }; }; };
const N = ['Teste A', 'Teste B', 'Teste C', 'Teste D', 'Teste E', 'Teste F', 'Teste G'];
test('fluxo completo', async () => {
  const a = client(); let r = await a('groups', { name: 'Grupo teste', members: N, password: 'abcd1' }); assert.equal(r.s, 201); const g = r.d.id, M = r.d.members.map(m => m.id);
  const anon = client(); r = await anon('g/' + g); assert.ok(r.d.locked); assert.equal(r.d.entries, undefined); assert.equal(r.d.members.length, 0); assert.doesNotMatch(JSON.stringify(r.d), /Teste B/);
  r = await a('g/' + g); const V = r.d.members.map(m => m.inv); assert.ok(V.every(Boolean)); assert.equal(new Set(V).size, 7); r = await anon(`g/${g}?inv=${V[1]}`); assert.equal(r.d.who.name, 'Teste B'); assert.equal(r.d.who.claimed, false);
  assert.equal((await anon(`g/${g}/login`, { user: 'Teste B', password: 'invasor' })).s, 401, 'sem o link ninguém pega o nome do outro');
  assert.equal((await anon(`g/${g}/op`, { op: 'group.rename', name: 'x' })).s, 401);
  assert.equal((await anon(`g/${g}/login`, { user: 'Teste A', password: 'errada' })).s, 401);
  const cs = [a]; for (let i = 1; i < 7; i++) { const c = client(); r = await c(`g/${g}/login`, { inv: V[i], password: 'senha' + i }); assert.equal(r.s, 200, r.d.error); assert.equal(r.d.me, M[i]); assert.ok(r.d.members.every(m => !('inv' in m)), 'só quem administra vê os links'); cs.push(c); }
  assert.equal((await client()(`g/${g}/login`, { inv: V[1], password: 'invasor' })).s, 401);
  assert.equal((await client()(`g/${g}/login`, { user: '  teste b ', password: 'senha1' })).s, 200, 'entra pelo nome');
  assert.doesNotMatch(JSON.stringify(r.d), /"auth"|"ss"|"h":|"s":/);
  assert.ok(r.d.members.every(m => m.claimed));
  // 7 pessoas salvando 6 gastos cada, tudo junto
  const jobs = []; for (let k = 0; k < 3; k++) { jobs.length = 0; for (let i = 0; i < 7; i++) jobs.push(cs[i](`g/${g}/op`, { op: 'expense.save', id: U(), desc: `Gasto ${k} ${i}`, date: '2026-12-28', payer: M[i], total: 1000 + i * 37 + k, split: { mode: 'equal', who: M } })); const rs = await Promise.all(jobs); rs.forEach(x => assert.equal(x.s, 200, x.d.error)); }
  r = await a('g/' + g); assert.equal(r.d.entries.length, 21, 'nenhum gasto perdido');
  assert.equal(Object.values(balances(M, r.d.entries)).reduce((s, x) => s + x.bal, 0), 0);
  assert.equal((await a(`g/${g}?v=${r.d.v}`)).s, 204);
  // reenvio não duplica
  const id = U(), e = { op: 'expense.save', id, desc: 'Mercado', date: '2026-12-28', payer: M[1], total: 10000, split: { mode: 'exact', vals: { [M[0]]: 4000, [M[1]]: 6000 } } };
  await cs[1](`g/${g}/op`, e); r = await cs[1](`g/${g}/op`, e); assert.equal(r.d.entries.filter(x => x.id === id).length, 1);
  assert.equal((await cs[1](`g/${g}/op`, { ...e, id: U(), total: 10001 })).s, 400);
  assert.equal((await cs[2](`g/${g}/op`, { ...e, baseRev: 1 })).s, 403);
  assert.equal((await cs[1](`g/${g}/op`, { ...e, baseRev: 1, desc: 'Mercadão' })).s, 200);
  assert.equal((await a(`g/${g}/op`, { ...e, baseRev: 1 })).s, 409);
  r = await a(`g/${g}/op`, { op: 'entry.delete', id }); assert.ok(r.d.entries.find(x => x.id === id).del);
  r = await a(`g/${g}/op`, { op: 'entry.restore', id }); assert.ok(!r.d.entries.find(x => x.id === id).del);
  assert.equal((await cs[3](`g/${g}/op`, { op: 'pay.save', id: U(), from: M[1], to: M[2], total: 5, date: '2026-12-28' })).s, 403);
  assert.equal((await cs[3](`g/${g}/op`, { op: 'pay.save', id: U(), from: M[3], to: M[2], total: 500, date: '2026-12-28' })).s, 200);
  assert.equal((await cs[3](`g/${g}/op`, { op: 'member.reset', id: M[1] })).s, 403);
  assert.equal((await a(`g/${g}/op`, { op: 'member.reset', id: M[1] })).s, 200); assert.ok((await cs[1]('g/' + g)).d.locked); assert.equal((await client()(`g/${g}/login`, { inv: V[1], password: 'senha1' })).s, 401, 'link antigo morre'); { const nv = (await a('g/' + g)).d.members[1].inv; assert.notEqual(nv, V[1]); assert.equal((await cs[1](`g/${g}/login`, { inv: nv, password: 'outra1' })).d.me, M[1]); }
  assert.equal((await cs[2](`g/${g}/op`, { op: 'me.update', name: 'Teste C', pixType: 'tel', pixKey: '47 99999-8888', pixName: 'C' })).s, 200);
  assert.equal((await cs[2](`g/${g}/password`, { old: 'senha2', password: 'nova22' })).s, 200);
  await cs[4](`g/${g}/logout`, {}); assert.ok((await cs[4]('g/' + g)).d.locked);
  for (let i = 0; i < 6; i++) await anon(`g/${g}/login`, { user: 'Teste F', password: 'zzzz' }); assert.equal((await anon(`g/${g}/login`, { user: 'Teste F', password: 'senha5' })).s, 429);
  // vários pagadores e foto
  { const A = { op: 'expense.save', id: U(), desc: 'Jantar', date: '2026-12-28', payer: M[0], total: 9000, split: { mode: 'equal', who: M.slice(0, 3) } };
    assert.equal((await a(`g/${g}/op`, { ...A, payers: { [M[0]]: 5000, [M[2]]: 3999 } })).s, 400);
    r = await a(`g/${g}/op`, { ...A, payers: { [M[0]]: 3000, [M[2]]: 6000 } }); assert.equal(r.s, 200, r.d.error); const e = r.d.entries.find(x => x.id === A.id); assert.equal(e.payer, M[2]); assert.equal(Object.values(balances(M, r.d.entries)).reduce((s, x) => s + x.bal, 0), 0);
    assert.equal((await a(`g/${g}/op`, { ...A, id: U(), photo: U() })).s, 400, 'foto que não existe');
    const pid = U(), jpg = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]), u = `${B}/api/g/${g}/photo/${pid}`; assert.equal((await fetch(u, { method: 'POST', body: jpg })).status, 401); assert.equal((await fetch(u)).status, 401);
  }
  // backup: conferência bate e a exportação traz tudo
  r = await a(`g/${g}/verify`, {}); assert.equal(r.d.check.restored, 0); assert.equal(r.d.check.entries, r.d.entries.length);
  r = await a(`g/${g}/backup`); assert.equal(r.s, 200); assert.ok(r.d.entries.length >= 23); assert.ok(r.d.log.length > 25);
  assert.equal((await client()(`g/${g}/backup`)).s, 401);
});
test('7 criando senha no mesmo instante', async () => {
  const a = client(); let r = await a('groups', { name: 'Rush', members: N }); const g = r.d.id; assert.ok(r.d.locked); assert.equal(r.d.who.name, 'Teste A'); await a(`g/${g}/login`, { inv: r.d.inv, password: 'adm1' }); r = await a('g/' + g);
  const rs = await Promise.all(r.d.members.slice(1).map((m, i) => client()(`g/${g}/login`, { inv: m.inv, password: 'pw00' + i })));
  rs.forEach(x => assert.equal(x.s, 200, x.d.error)); r = await a('g/' + g); assert.ok(r.d.members.every(m => m.claimed));
});
