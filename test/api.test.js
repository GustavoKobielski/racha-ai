import test from 'node:test'; import assert from 'node:assert/strict'; import { randomUUID as U } from 'node:crypto';
import { balances } from '../public/calc.js';
const B = process.env.BASE || 'http://localhost:8899', RUN = Math.random().toString(36).replace(/[^a-z]/g, '').slice(0, 5);
export const client = (ip = '10.0.' + (Math.random() * 250 | 0) + '.' + (Math.random() * 250 | 0)) => { let ck = ''; const f = async (p, body, h = {}) => { const r = await fetch(B + '/api/' + p, { method: body ? 'POST' : 'GET', headers: { ...(body && { 'content-type': 'application/json' }), cookie: ck, 'x-test-ip': ip, ...h }, body: body && (typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body)) }); const sc = r.headers.get('set-cookie'); if (sc) { ck = sc.split(';')[0]; f.cookie = sc; } const t = await r.text(); let d = null; try { d = JSON.parse(t); } catch { d = t; } return { s: r.status, d, h: r.headers }; }; f.ck = v => v === undefined ? ck : (ck = v); return f; };
const ok = (r, s = 200) => { assert.equal(r.s, s, JSON.stringify(r.d)?.slice(0, 200)); return r.d; };
const PW = 'marreco azul da praia', adm = client(); let ADM;
const N = ['Bruno', 'Caio', 'Duda', 'Edu', 'Fê', 'Gabi'];
const nova = (n, extra = {}) => ({ name: n + ' Silveira', about: 'amigo do grupo', login: n.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase() + '.' + RUN, password: PW + n, ...extra });
async function monta(n = N, dono = adm) { const { id } = ok(await dono('groups', { name: 'Praia de teste', me: 'Dono', members: n }), 201); const v = ok(await dono('g/' + id)), cs = [dono]; const inv = v.members.map(m => m.inv); return { id, v, inv, M: v.members.map(m => m.id), cs }; }

test('primeiro acesso cria um único administrador', async () => {
  const me = ok(await adm('me')); 
  if (me.setup) {
    assert.equal((await adm('auth/setup', { ...nova('Dono'), name: 'eusi' })).s, 400);
    const j = await Promise.all([1, 2, 3].map(i => (i === 1 ? adm : client())('auth/setup', nova('Dono', { login: 'dono' + i })))); assert.equal(j.filter(r => r.s === 201).length, 1, 'só um vence'); const w = j.findIndex(r => r.s === 201) + 1;
    ok(await adm('auth/login', { login: 'dono' + w, password: PW + 'Dono' }));
  } else { let r; for (const i of [1, 2, 3]) if ((r = await adm('auth/login', { login: 'dono' + i, password: PW + 'Dono' })).s === 200) break; ok(r); }
  ADM = ok(await adm('me')).user; assert.equal(ADM.role, 'admin'); assert.equal((await client()('auth/setup', nova('Intruso'))).s, 404);
  assert.match(adm.cookie, /^__Host-racha=.*HttpOnly; Secure; SameSite=Strict/); assert.doesNotMatch(adm.cookie, /Domain/i);
});
test('cadastro só por convite, com nome e descrição de verdade', async () => {
  const g = await monta(), c = client(); assert.equal((await c('auth/signup', nova('Bruno'))).s, 403);
  const q = b => c('auth/signup', { ...nova('Bruno'), gid: g.id, inv: g.inv[1], ...b });
  for (const b of [{ name: 'aaaa' }, { name: 'eusi' }, { name: '1234' }, { name: 'Bruno' }, { about: '' }, { about: 'aaa' }, { about: '12345' }, { about: 'asdfgh' }, { password: '12345678' }, { password: 'curta' }, { password: 'bruno1234' }, { login: 'a b' }, { login: '<img>' }]) assert.equal((await q(b)).s, 400, JSON.stringify(b));
  const pub = ok(await c(`g/${g.id}`)); assert.equal(pub.name, undefined); assert.doesNotMatch(JSON.stringify(pub), /Praia|Bruno/);
  assert.equal(ok(await c(`g/${g.id}?inv=${g.inv[1]}`)).who.name, 'Bruno'); ok(await q(), 201); assert.equal(ok(await c('g/' + g.id)).me, g.M[1]);
  assert.equal((await client()('auth/signup', { ...nova('Outro'), gid: g.id, inv: g.inv[1] })).s, 404, 'convite é de uso único');
  assert.equal((await client()('auth/signup', { ...nova('Bruno'), gid: g.id, inv: g.inv[2] })).s, 400, 'login repetido');
});
test('7 pessoas salvando juntas: nada se perde', async () => {
  const g = await monta(['Lia', 'Nando', 'Otto', 'Paulo', 'Rita', 'Sara']), cs = [adm];
  const rs = await Promise.all(g.inv.slice(1).map(async (inv, i) => { const c = client(); cs[i + 1] = c; return c('auth/signup', { ...nova(['Lia', 'Nando', 'Otto', 'Paulo', 'Rita', 'Sara'][i]), gid: g.id, inv }); })); rs.forEach(r => ok(r, 201));
  for (let k = 0; k < 3; k++) (await Promise.all(cs.map((c, i) => c(`g/${g.id}/op`, { op: 'expense.save', id: U(), desc: 'Mercado da casa', date: '2026-12-28', payer: g.M[i], total: 1000 + i * 37 + k, split: { mode: 'equal', who: g.M } })))).forEach(r => ok(r));
  let v = ok(await adm('g/' + g.id)); assert.equal(v.entries.length, 21); assert.equal(Object.values(balances(g.M, v.entries)).reduce((s, x) => s + x.bal, 0), 0); assert.ok(v.members.every(m => m.claimed && !m.inv));
  assert.doesNotMatch(JSON.stringify(v), /"pw"|"ss"|"uid"|"h":|"s":/); assert.equal((await adm(`g/${g.id}?v=${v.v}`)).s, 204);
  const b = cs[1], id = U(), e = { op: 'expense.save', id, desc: 'Gelo', date: '2026-12-28', payer: g.M[1], total: 10000, split: { mode: 'exact', vals: { [g.M[0]]: 4000, [g.M[1]]: 6000 } } }, op = (c, o) => c(`g/${g.id}/op`, o);
  ok(await op(b, e)); assert.equal(ok(await op(b, e)).entries.filter(x => x.id === id).length, 1, 'reenvio não duplica');
  assert.equal((await op(b, { ...e, id: U(), total: 10001 })).s, 400); assert.equal((await op(b, { ...e, id: U(), desc: 'aaaa' })).s, 400); assert.equal((await op(b, { ...e, id: U(), date: '2026-02-31' })).s, 400);
  assert.equal((await op(cs[2], { ...e, baseRev: 1 })).s, 403); ok(await op(b, { ...e, baseRev: 1, desc: 'Gelo e carvão' })); assert.equal((await op(adm, { ...e, baseRev: 1 })).s, 409);
  ok(await op(adm, { op: 'entry.delete', id })); ok(await op(adm, { op: 'entry.restore', id }));
  ok(await op(b, { op: 'expense.save', id: U(), desc: 'Caução do apto', back: true, date: '2026-12-28', payer: g.M[1], total: 7000, split: { mode: 'equal', who: g.M } })); v = ok(await op(b, { op: 'pay.save', id: U(), from: g.M[1], to: g.M[0], total: 500, date: '2026-12-28' }));
  assert.equal(Object.values(balances(g.M, v.entries)).reduce((s, x) => s + x.bal, 0), 0, 'com devolução ainda fecha');
  assert.equal((await op(cs[3], { op: 'pay.save', id: U(), from: g.M[1], to: g.M[2], total: 5, date: '2026-12-28' })).s, 403);
  assert.equal((await op(b, { op: 'group.close', on: true })).s, 403); ok(await op(adm, { op: 'group.close', on: true })); assert.equal((await op(b, { ...e, id: U() })).s, 400, 'encerrado'); ok(await op(b, { op: 'pay.save', id: U(), from: g.M[1], to: g.M[0], total: 1, date: '2026-12-28' })); ok(await op(adm, { op: 'group.close', on: false }));
  assert.equal((await op(b, { op: 'member.leave' })).s, 400, 'não sai devendo');
  const r = ok(await adm(`g/${g.id}/verify`, {})); assert.equal(r.check.restored, 0); assert.ok(r.check.entries >= 24);
  globalThis.G7 = { ...g, cs };
});
test('segurança: quem não é do grupo não vê nem mexe em nada', async () => {
  const { id, M, cs } = globalThis.G7, o = await monta(['Zeca']), x = client(); ok(await x('auth/signup', { ...nova('Zeca'), gid: o.id, inv: o.inv[1] }), 201);
  assert.ok(ok(await x('g/' + id)).locked); for (const [p, b] of [[`g/${id}/backup`], [`g/${id}/verify`, {}], [`g/${id}/op`, { op: 'group.rename', name: 'Invadido' }], [`g/${id}/photo/${U()}`], [`g/${id}/op`, { op: 'expense.save' }]]) { assert.equal((await x(p, b)).s, 404, p); assert.equal((await client()(p, b)).s, 401, p); }
  const pid = U(), jpg = new Uint8Array([255, 216, 255, 1, 2]); ok(await cs[1](`g/${id}/photo/${pid}`, jpg, { 'content-type': 'image/jpeg' })); assert.equal((await cs[2](`g/${id}/photo/${pid}`)).s, 200); assert.equal((await x(`g/${id}/photo/${pid}`)).s, 404); assert.equal((await cs[1](`g/${id}/photo/${U()}`, new Uint8Array([60, 115, 118]), { 'content-type': 'image/jpeg' })).s, 400, 'só foto');
  // administrador do app não lê gasto de grupo que não é dele
  const y = await monta(['Tiago'], x); assert.ok(ok(await adm('g/' + y.id)).locked); assert.equal((await adm(`g/${y.id}/backup`)).s, 404); assert.doesNotMatch(JSON.stringify(ok(await adm('adm'))), /Mercado da casa|"pix":|"pw":/);
  for (const [p, b] of [['adm'], ['adm/op', { op: 'user.role', id: ADM.id, on: false }], ['adm/op', { op: 'cfg.open', on: true }]]) { assert.equal((await x(p, b)).s, 404, 'usuário comum em ' + p); assert.equal((await client()(p, b)).s, 401); }
  assert.equal((await cs[1](`g/${id}/op`, { op: '__proto__' })).s, 400); assert.equal((await cs[1](`g/${id}/op`, { op: 'constructor' })).s, 400);
  // não dá para se passar por outra conta mexendo no cookie nem no corpo
  const [, tok] = x.ck().split('='); const z = client(); z.ck(`__Host-racha=${ADM.id}.${tok.split('.')[1]}`); assert.equal((await z('adm')).s, 401); ok(await x('me', { name: 'Zeca Silveira', about: 'amigo do grupo', role: 'admin', id: ADM.id })); assert.equal(ok(await x('me')).user.role, 'user');
});
test('segurança: pedido forjado por outro site é recusado', async () => {
  const { id, cs } = globalThis.G7, b = { op: 'group.rename', name: 'Forjado aqui' };
  assert.equal((await adm(`g/${id}/op`, b, { origin: 'https://site-ruim.com' })).s, 403); assert.equal((await adm(`g/${id}/op`, b, { origin: 'null' })).s, 403); assert.equal((await adm(`g/${id}/op`, b, { 'sec-fetch-site': 'cross-site' })).s, 403); assert.equal((await adm(`g/${id}/op`, JSON.stringify(b), { 'content-type': 'text/plain' })).s, 400);
  assert.equal((await adm(`g/${id}/op`, '{{')).s, 400); assert.equal((await adm(`g/${id}/op`, 'null')).s, 400); assert.equal((await adm(`g/${id}/op`, 'x'.repeat(100001))).s, 400);
});
test('segurança: adivinhar senha trava, mesmo com 30 tentativas juntas', async () => {
  const l = nova('Lia').login, a = client('9.9.9.9'), rs = await Promise.all(Array.from({ length: 30 }, (_, i) => a('auth/login', { login: l, password: 'chute numero ' + i }))); const c = {}; rs.forEach(r => c[r.s] = (c[r.s] || 0) + 1); assert.ok((c[401] || 0) <= 6, JSON.stringify(c)); assert.equal((await a('auth/login', { login: l, password: PW + 'Lia' })).s, 429);
  ok(await client('8.8.4.4')('auth/login', { login: l, password: PW + 'Lia' })); // de outro lugar a dona ainda entra
  const e1 = (await client()('auth/login', { login: l, password: 'errada errada' })).d.error, e2 = (await client()('auth/login', { login: 'nao.existe', password: 'errada errada' })).d.error; assert.equal(e1, e2, 'não revela se o login existe');
});
test('administrador: senha nova, bloqueio, sair de tudo, Pix pede senha', async () => {
  const { id, M, cs } = globalThis.G7, u = ok(await cs[2]('me')).user, op = o => adm('adm/op', o);
  ok(await op({ op: 'user.block', id: u.id, on: true })); assert.equal((await cs[2]('g/' + id)).s, 200); assert.ok(ok(await cs[2]('g/' + id)).locked); assert.equal((await client()('auth/login', { login: u.login, password: PW + 'Nando' })).s, 403); ok(await op({ op: 'user.block', id: u.id, on: false }));
  const { token } = ok(await op({ op: 'user.reset', id: u.id })), c = client(); assert.equal(ok(await c('auth/reset?t=' + token)).login, u.login); assert.equal((await c('auth/reset', { token, password: '12345678' })).s, 400); ok(await c('auth/reset', { token, password: 'outra senha comprida' })); assert.equal((await client()('auth/reset', { token, password: 'mais uma senha boa' })).s, 404, 'link de uso único'); assert.equal(ok(await c('g/' + id)).me, M[2]);
  assert.equal((await op({ op: 'user.block', id: ADM.id, on: true })).s, 400); const p = ok(await adm('adm')); assert.ok(p.users.length > 7 && p.events.length > 10 && p.groups.length >= 3); assert.ok(p.events.every(e => !/\d+\.\d+\.\d+\.\d+/.test(e.ip)));
  ok(await c('me/pix', { type: 'tel', key: '47 99999-8888', name: 'Nando Silveira' })); assert.equal(ok(await adm('g/' + id)).members[2].pix.key, '+5547999998888');
  const d2 = client(); ok(await d2('auth/login', { login: u.login, password: 'outra senha comprida' })); assert.equal(ok(await c('me/devices')).length, 2); ok(await c('me/devices', { all: true })); assert.equal((await d2('me')).d.anon, true);
  ok(await c('auth/password', { password: 'terceira senha boa' })); ok(await c('auth/logout', {})); assert.equal(ok(await c('me')).anon, true);
  // apagar conta: some login e Pix, fica só o nome no grupo para a conta continuar fechando
  const g = globalThis.G7.cs[6]; ok(await g('me/pix', { type: 'email', key: 'sara@ex.com', name: 'Sara Silveira' })); ok(await g('me/delete', {})); const v = ok(await adm('g/' + id)).members[6]; assert.equal(v.pix, null); assert.equal(v.claimed, false); assert.equal((await client()('auth/login', { login: nova('Sara').login, password: PW + 'Sara' })).s, 401);
  assert.equal(ok(await op({ op: 'verify' })).check.restored, 0);
  ok(await op({ op: 'cfg.open', on: true })); ok(await client()('auth/signup', nova('Livre')), 201); ok(await op({ op: 'cfg.open', on: false }));
});
