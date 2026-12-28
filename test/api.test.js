import test from 'node:test'; import assert from 'node:assert/strict'; import { randomUUID as U } from 'node:crypto';
import { balances } from '../public/calc.js'; import { aparelho } from './aparelho.mjs';
const B = process.env.BASE || 'http://localhost:8899', RUN = Math.random().toString(36).replace(/[^a-z]/g, '').slice(0, 5);
export const client = (ip = '10.0.' + (Math.random() * 250 | 0) + '.' + (Math.random() * 250 | 0)) => { let ck = ''; const f = async (p, body, h = {}) => { const r = await fetch(B + '/api/' + p, { method: body ? 'POST' : 'GET', headers: { ...(body && { 'content-type': 'application/json' }), cookie: ck, 'x-test-ip': ip, ...h }, body: body && (typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body)) }); const sc = r.headers.get('set-cookie'); if (sc) { ck = sc.split(';')[0]; f.cookie = sc; } const t = await r.text(); let d = null; try { d = JSON.parse(t); } catch { d = t; } return { s: r.status, d, h: r.headers }; }; f.ck = v => v === undefined ? ck : (ck = v); return f; };
const ok = (r, s = 200) => { assert.equal(r.s, s, JSON.stringify(r.d)?.slice(0, 200)); return r.d; };
const adm = client(); let ADM, CODE;
// ativa o Face ID do aparelho a nesta sessão; entra com ele; confirma ação sensível
const ativa = async (c, a) => { const { cid, options } = ok(await c('auth/pk/new-begin', {})); return c('auth/pk/new', { cid, cred: a.cria(options) }); };
const entra = async (c, a, o) => { const { cid, options } = ok(await c('auth/pk/begin', {})); return c('auth/pk/login', { cid, cred: a.usa(options, o) }); };
const AP = {};
const N = ['Bruno', 'Caio', 'Duda', 'Edu', 'Fê', 'Gabi'];
const nova = (n, extra = {}) => ({ name: n + ' Silveira', about: 'amigo do grupo', email: n.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase() + '.' + RUN + '@teste.com', ...extra });
async function monta(n = N, dono = adm) { const { id } = ok(await dono('groups', { name: 'Praia de teste', me: 'Dono', members: n }), 201); const v = ok(await dono('g/' + id)), cs = [dono]; const inv = v.members.map(m => m.inv); return { id, v, inv, M: v.members.map(m => m.id), cs }; }

test('primeiro acesso cria um único administrador', async () => {
  assert.equal(ok(await adm('me')).setup, true, 'rode com banco limpo'); assert.equal((await adm('auth/setup', { ...nova('Dono'), name: 'eusi' })).s, 400); assert.equal((await adm('auth/setup', { ...nova('Dono'), email: 'dono' })).s, 400);
  const cs = [client(), client(), client()], j = await Promise.all(cs.map((c, i) => c('auth/setup', nova('Dono', { email: `dono${i}@teste.com` })))); assert.equal(j.filter(r => r.s === 201).length, 1, 'só um vence'); const w = j.findIndex(r => r.s === 201); adm.ck(cs[w].ck()); CODE = j[w].d.code; assert.match(CODE, /^(.{5}-){3}.{5}$/);
  AP.adm = aparelho(B); ADM = ok(await ativa(adm, AP.adm)).user; assert.equal(ADM.role, 'admin'); assert.equal(ADM.keys.length, 1); assert.equal((await client()('auth/setup', nova('Intruso'))).s, 404);
  assert.match(cs[w].cookie, /^__Host-racha=.*HttpOnly; Secure; SameSite=Strict/); assert.doesNotMatch(cs[w].cookie, /Domain/i);
});
test('cadastro só por convite, com nome e descrição de verdade', async () => {
  const g = await monta(), c = client(); assert.equal((await c('auth/signup', nova('Bruno'))).s, 403);
  const q = b => c('auth/signup', { ...nova('Bruno'), gid: g.id, inv: g.inv[1], ...b });
  for (const b of [{ name: 'aaaa' }, { name: 'eusi' }, { name: '1234' }, { name: 'Bruno' }, { about: '' }, { about: 'aaa' }, { about: '12345' }, { about: 'asdfgh' }, { email: '' }, { email: 'bruno' }, { email: 'b@gmial.com' }, { email: '<img>@x.com' }]) assert.equal((await q(b)).s, 400, JSON.stringify(b));
  const pub = ok(await c(`g/${g.id}`)); assert.equal(pub.name, undefined); assert.doesNotMatch(JSON.stringify(pub), /Praia|Bruno/);
  assert.equal(ok(await c(`g/${g.id}?inv=${g.inv[1]}`)).who.name, 'Bruno'); ok(await q(), 201); assert.equal(ok(await c('g/' + g.id)).me, g.M[1]);
  assert.equal((await client()('auth/signup', { ...nova('Outro'), gid: g.id, inv: g.inv[1] })).s, 404, 'convite é de uso único');
  assert.equal((await client()('auth/signup', { ...nova('Bruno'), gid: g.id, inv: g.inv[2] })).s, 400, 'e-mail repetido');
});
test('7 pessoas salvando juntas: nada se perde', async () => {
  const g = await monta(['Lia', 'Nando', 'Otto', 'Paulo', 'Rita', 'Sara']), cs = [adm];
  const rs = await Promise.all(g.inv.slice(1).map(async (inv, i) => { const c = client(); cs[i + 1] = c; return c('auth/signup', { ...nova(['Lia', 'Nando', 'Otto', 'Paulo', 'Rita', 'Sara'][i]), gid: g.id, inv }); })); rs.forEach(r => ok(r, 201));
  for (let k = 0; k < 3; k++) (await Promise.all(cs.map((c, i) => c(`g/${g.id}/op`, { op: 'expense.save', id: U(), desc: 'Mercado da casa', date: '2026-12-28', payer: g.M[i], total: 1000 + i * 37 + k, split: { mode: 'equal', who: g.M } })))).forEach(r => ok(r));
  let v = ok(await adm('g/' + g.id)); assert.equal(v.entries.length, 21); assert.equal(Object.values(balances(g.M, v.entries)).reduce((s, x) => s + x.bal, 0), 0); assert.ok(v.members.every(m => m.claimed && !m.inv));
  assert.doesNotMatch(JSON.stringify(v), /"pk"|"rec"|"uid"|teste\.com"[^}]*"claimed"/); assert.equal((await adm(`g/${g.id}?v=${v.v}`)).s, 204);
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
  const y = await monta(['Tiago'], x); assert.ok(ok(await adm('g/' + y.id)).locked); assert.equal((await adm(`g/${y.id}/backup`)).s, 404); assert.doesNotMatch(JSON.stringify(ok(await adm('adm'))), /Mercado da casa|"pix":|"pk":|"rec":/);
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
test('segurança: Face ID forjado, repetido ou de outro site não entra', async () => {
  const { id, M, cs } = globalThis.G7, c = client(); AP.lia = aparelho(B); ok(await ativa(cs[1], AP.lia));
  const r = await entra(c, AP.lia); ok(r); assert.equal(r.d.user.email, nova('Lia').email); assert.equal(ok(await c('g/' + id)).me, M[1]);
  const x = client(); assert.equal((await entra(x, AP.lia, { origem: 'https://racha-falso.com' })).s, 401, 'site falso'); assert.equal((await entra(x, AP.lia, { rosto: false })).s, 401, 'sem confirmar o rosto'); assert.equal((await entra(x, aparelho(B))).s, 401, 'aparelho desconhecido'); assert.equal((await entra(x, AP.lia, { dono: Buffer.from(ADM.id).toString('base64url') })).s, 401, 'fingindo ser o administrador');
  const { cid, options } = ok(await x('auth/pk/begin', {})), cred = AP.lia.usa(options); ok(await client()('auth/pk/login', { cid, cred })); assert.equal((await client()('auth/pk/login', { cid, cred })).s, 400, 'resposta copiada não serve de novo');
  const o2 = ok(await x('auth/pk/begin', {})); assert.equal((await x('auth/pk/login', { cid: o2.cid, cred })).s, 401, 'resposta de outro desafio'); assert.equal(o2.options.allowCredentials?.length || 0, 0, 'não revela quem tem conta');
  for (const b of [{}, { cid: 'x' }, { cid: 1, cred: null }, { cid: ok(await x('auth/pk/begin', {})).cid, cred: { id: 'a', response: {} } }]) assert.ok([400, 401].includes((await x('auth/pk/login', b)).s));
  // o servidor tem que recusar um Face ID de outra pessoa na confirmação
  const s = ok(await cs[1]('auth/pk/begin', { sudo: true })); assert.equal((await cs[1]('auth/pk/sudo', { cid: s.cid, cred: AP.adm.usa(s.options) })).s, 401); const s2 = ok(await cs[1]('auth/pk/begin', { sudo: true })); ok(await cs[1]('auth/pk/sudo', { cid: s2.cid, cred: AP.lia.usa(s2.options) }));
});
test('link de acesso, código de recuperação e bloqueio', async () => {
  const { id, M, cs } = globalThis.G7, op = o => adm('adm/op', o), u = ok(await cs[2]('me')).user, c = client();
  assert.deepEqual(ok(await c('auth/ask', { email: u.email })), ok(await c('auth/ask', { email: 'ninguem@teste.com' })), 'pedido não revela quem tem conta'); assert.ok(ok(await adm('adm')).users.find(x => x.id === u.id).pede);
  const { token } = ok(await op({ op: 'user.link', id: u.id })); assert.ok(ok(await c('auth/link?t=' + token)).name); const rs = await Promise.all([1, 2, 3].map(() => client()('auth/link', { token }))); assert.equal(rs.filter(r => r.s === 200).length, 1, 'uso único mesmo com três ao mesmo tempo'); assert.equal((await c('auth/link', { token })).s, 404); assert.ok(!ok(await adm('adm')).users.find(x => x.id === u.id).pede);
  const t2 = ok(await op({ op: 'user.link', id: u.id })).token; ok(await c('auth/link', { token: t2 })); assert.equal(ok(await c('g/' + id)).me, M[2]);
  ok(await op({ op: 'user.block', id: u.id, on: true })); assert.equal((await c('me')).d.anon, true); assert.equal((await client()('auth/link', { token: ok(await op({ op: 'user.link', id: u.id })).token })).s, 404); ok(await op({ op: 'user.block', id: u.id, on: false }));
  assert.equal((await op({ op: 'user.block', id: ADM.id, on: true })).s, 400);
  // perdeu o celular: chave antiga morre
  const l = ok(await cs[1]('me')).user; ok(await op({ op: 'user.keys', id: l.id })); assert.equal((await entra(client(), AP.lia)).s, 401); assert.equal(ok(await cs[1]('me')).anon, true);
  cs[1].ck(''); ok(await cs[1]('auth/link', { token: ok(await op({ op: 'user.link', id: l.id })).token }));
  // código: errado trava, certo entra uma vez e gera outro
  const e = ADM.email, z = client('5.5.5.5'), k = await Promise.all(Array.from({ length: 20 }, () => z('auth/recover', { email: e, code: 'aaaaa-bbbbb-ccccc-ddddd' }))); assert.ok(k.filter(r => r.s === 401).length <= 8); assert.ok(k.some(r => r.s === 429));
});
test('Pix, aparelhos, conversa, apagar conta', async () => {
  const { id, M, cs } = globalThis.G7, c = cs[1], op = (x, o) => x(`g/${id}/op`, o);
  ok(await c('me/pix', { type: 'tel', key: '47 99999-8888', name: 'Lia Silveira' })); assert.equal(ok(await adm('g/' + id)).members[1].pix.key, '+5547999998888');
  AP.l2 = aparelho(B); ok(await ativa(c, AP.l2)); const d2 = client(); ok(await entra(d2, AP.l2)); assert.ok(ok(await c('me/devices')).length >= 2); ok(await c('me/devices', { all: true })); assert.equal((await d2('me')).d.anon, true);
  ok(await c('me', { name: 'Lia Silveira', about: 'amiga do grupo', email: 'lia.nova@teste.com' })); assert.equal((await c('me', { name: 'Lia Silveira', about: 'amiga do grupo', email: ADM.email })).s, 400, 'e-mail de outro'); assert.equal(ok(await c('me')).user.email, 'lia.nova@teste.com');
  const e = ok(await adm('g/' + id)).entries.find(x => x.kind === 'exp' && x.by === M[0]); let v = ok(await op(c, { op: 'entry.comment', id: e.id, text: 'acho que foi 90', flag: true })).entries.find(x => x.id === e.id); assert.equal(v.com.length, 1); assert.equal(v.flag.by, M[1]); assert.equal(v.rev, e.rev, 'comentar não atrapalha quem está editando');
  await Promise.all(cs.slice(3).map((x, i) => op(x, { op: 'entry.comment', id: e.id, text: 'oi ' + i }))); assert.equal(ok(await adm('g/' + id)).entries.find(x => x.id === e.id).com.length, 5, 'comentários juntos não se perdem'); assert.equal((await op(cs[3], { op: 'entry.solve', id: e.id })).s, 403); ok(await op(adm, { op: 'entry.solve', id: e.id })); assert.equal((await op(c, { op: 'entry.comment', id: e.id, text: ' ' })).s, 400);
  const g = cs[6]; ok(await g('me/pix', { type: 'email', key: 'sara@ex.com', name: 'Sara Silveira' })); ok(await g('me/delete', {})); const w = ok(await adm('g/' + id)).members[6]; assert.equal(w.pix, null); assert.equal(w.claimed, false);
  const p = ok(await adm('adm')); assert.ok(p.users.length > 6 && p.events.length > 10); assert.ok(p.events.every(x => !/\d+\.\d+\.\d+\.\d+/.test(x.ip))); assert.equal(ok(await adm('adm/op', { op: 'verify' })).check.restored, 0);
  ok(await adm('adm/op', { op: 'cfg.open', on: true })); ok(await client()('auth/signup', nova('Livre')), 201); ok(await adm('adm/op', { op: 'cfg.open', on: false }));
  const r = client('6.6.6.6'), x = ok(await r('auth/recover', { email: ADM.email, code: CODE.toUpperCase() })); assert.equal(x.user.role, 'admin'); assert.notEqual(x.code, CODE); assert.equal((await client('6.6.6.7')('auth/recover', { email: ADM.email, code: CODE })).s, 401, 'código é de uso único');
});
