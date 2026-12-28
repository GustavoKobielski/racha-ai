import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { computeShares, checkPayers, paidBy, normalizePix, brl } from '../../public/calc.js';

import { Err, live, photos, put, change, readGroup, repair } from '../lib/store.mjs';

const kdf = promisify(scrypt);
const sha = s => createHash('sha256').update(s).digest('hex');
const rid = n => { const A = 'abcdefghijkmnpqrstuvwxyz23456789'; return [...randomBytes(n)].map(b => A[b % 32]).join(''); };
const bad = m => { throw new Err(400, m); };
const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

const text = (v, max, what) => { v = String(v ?? '').replace(/\s+/g, ' ').trim(); if (!v) bad(`Preencha ${what}.`); if ([...v].length > max) bad(`${what} está longo demais.`); return v; };
const cents = v => { if (!Number.isInteger(v) || v <= 0 || v > 100_000_000) bad('Valor inválido.'); return v; };
const date = v => { if (!/^20\d\d-\d\d-\d\d$/.test(v) || isNaN(Date.parse(v))) bad('Data inválida.'); return v; };
const uid = v => { if (!/^[a-z0-9-]{8,40}$/i.test(v)) bad('Identificador inválido.'); return v; };
const checkPw = p => { if (typeof p !== 'string' || p.length < 4 || p.length > 100) bad('A senha precisa ter pelo menos 4 caracteres.'); };
const mkAuth = async p => { checkPw(p); const s = randomBytes(16).toString('hex'); return { s, h: (await kdf(p, s, 32)).toString('hex') }; };
const okAuth = async (a, p) => timingSafeEqual(await kdf(String(p).slice(0, 100), a.s, 32), Buffer.from(a.h, 'hex'));
const same = (a, b) => a.trim().toLocaleLowerCase('pt-BR') === b.trim().toLocaleLowerCase('pt-BR');

const COLORS = 12;
const okGid = gid => { if (!/^[a-z2-9]{16}$/.test(gid)) throw new Err(404, 'Grupo não encontrado. Confira o link.'); return gid; };
const load = async gid => { const d = await readGroup(okGid(gid)); if (!d) throw new Err(404, 'Grupo não encontrado. Confira o link.'); return d; };
const member = (d, id) => d.members.find(m => m.id === id && !m.gone) || bad('Essa pessoa não está mais no grupo.');
const name = (d, id) => d.members.find(m => m.id === id)?.name || '?';
const active = d => d.members.filter(m => !m.gone);
const note = (o, by, txt) => { o.log = [{ t: Date.now(), by, txt }, ...(o.log || [])].slice(0, 80); return o; };
const freeName = (d, n, except) => { n = text(n, 24, 'o nome'); if (active(d).some(m => m.id !== except && same(m.name, n))) bad(`Já tem ${n} no grupo.`); return n; };

// Só o que cada tela pode ver. Senhas e sessões nunca saem daqui.
// Quem não entrou só vê o nome do grupo e, se veio pelo link pessoal, o próprio nome.
const byInv = (d, inv) => typeof inv === 'string' && inv.length === 14 ? active(d).find(m => d.auth[m.id]?.inv === inv) : null;
const lobby = (d, inv) => { const m = byInv(d, inv); return { id: d.meta.id, name: d.meta.name, locked: true, admin: name(d, d.meta.admin), members: [], who: m ? { id: m.id, name: m.name, color: m.color, claimed: !!d.auth[m.id].h } : null, badInv: !!inv && !m }; };
const view = (d, me) => ({
  id: d.meta.id, name: d.meta.name, admin: d.meta.admin, v: d.v, me,
  members: d.members.map(m => ({ id: m.id, name: m.name, color: m.color, pix: m.pix, gone: m.gone, claimed: !!d.auth[m.id]?.h, ...(me === d.meta.admin && !m.gone && { inv: d.auth[m.id]?.inv }) })),
  entries: d.entries.map(({ log, ...e }) => e),
  log: [d.meta, ...d.members, ...d.entries].flatMap(o => (o.log || []).map(l => ({ ...l, e: o.kind ? o.id : undefined }))).sort((a, b) => b.t - a.t).slice(0, 400),
});

// O cookie carrega "pessoa.token"; no banco fica só o hash do token.
const cookieName = gid => `racha_${gid}`;
const setCookie = (gid, v, age = 31536000) => `${cookieName(gid)}=${v}; Path=/api/g/${gid}; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
async function who(req, gid) {
  const raw = (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(cookieName(gid) + '='))?.split('=')[1];
  const [mid, tok] = (raw || '').split('.');
  if (!/^[a-z2-9]{6}$/.test(mid) || !tok) return null;
  const a = await live().get(`${gid}/a/${mid}`, { type: 'json' });
  return a?.ss?.includes(sha(tok)) ? { me: mid, h: sha(tok) } : null;
}
const session = (a, mid) => { const tok = randomBytes(32).toString('hex'); a.ss = [sha(tok), ...(a.ss || [])].slice(0, 12); return `${mid}.${tok}`; };

function cleanSplit(doc, s) {
  const has = id => doc.members.some(m => m.id === id) || bad('Alguém da divisão não está no grupo.');
  const ids = a => { if (!Array.isArray(a)) bad('Divisão inválida.'); const u = [...new Set(a)]; u.forEach(has); return u; };
  const map = (o, max) => { const r = {}; for (const [k, v] of Object.entries(o || {})) { has(k); if (!Number.isInteger(v) || v < 0 || v > max) bad('Divisão inválida.'); if (v) r[k] = v; } return r; };
  if (s?.mode === 'equal') return { mode: 'equal', who: ids(s.who) };
  if (s?.mode === 'parts') return { mode: 'parts', parts: map(s.parts, 99) };
  if (s?.mode === 'exact') return { mode: 'exact', vals: map(s.vals, 100_000_000) };
  if (s?.mode === 'items' && Array.isArray(s.items) && s.items.length <= 80)
    return { mode: 'items', items: s.items.map(i => ({ name: String(i.name || '').trim().slice(0, 40), cents: cents(i.cents), who: ids(i.who) })) };
  bad('Divisão inválida.');
}
const canEdit = (d, me, e) => [d.meta.admin, e.by, e.from, e.to, ...(e.kind === 'exp' ? Object.keys(paidBy(e)) : [])].includes(me);
const label = (d, e) => e.kind === 'exp' ? `${e.desc} (${brl(e.total)})` : `pagamento de ${name(d, e.from)} para ${name(d, e.to)} (${brl(e.total)})`;
const adminOnly = (d, me) => { if (d.meta.admin !== me) throw new Err(403, `Só ${name(d, d.meta.admin)}, que administra o grupo, pode fazer isso.`); };
const noRight = (d, what) => { throw new Err(403, `Só quem lançou, quem pagou ou ${name(d, d.meta.admin)} pode ${what}.`); };
const ekey = (d, id) => `${d.meta.id}/e/${uid(id)}`;
const gone = () => bad('Esse lançamento não existe mais.');

async function upsert(d, me, o, fresh) {
  const key = ekey(d, o.id);
  if (fresh.photo && !await photos().getMetadata(`${d.meta.id}/${fresh.photo}`)) bad('A foto não chegou ao servidor. Tente de novo.');
  if (o.baseRev == null) {
    if (d.entries.length >= 3000) bad('Esse grupo chegou no limite de lançamentos.');
    const e = { id: o.id, ...fresh, rev: 1, at: Date.now(), by: me };
    // onlyIfNew: o mesmo lançamento reenviado (internet ruim) não duplica nem sobrescreve
    await put(key, note(e, me, `lançou ${label(d, e)}`), { onlyIfNew: true }); return;
  }
  await change(key, e => {
    if (!e) gone();
    if (e.del) bad('Esse lançamento foi apagado por alguém. Restaure na lixeira antes de editar.');
    if (!canEdit(d, me, e)) noRight(d, 'editar');
    if (e.rev !== o.baseRev) throw new Err(409, 'Alguém mudou esse lançamento enquanto você editava. Confira a versão atual e tente de novo.');
    const old = e.total; Object.assign(e, fresh, { rev: e.rev + 1, edited: Date.now(), editedBy: me });
    return note(e, me, `editou ${label(d, e)}${old !== e.total ? `, antes era ${brl(old)}` : ''}`);
  });
}

const CATS = ['mercado', 'comida', 'bebida', 'casa', 'transporte', 'festa', 'passeio', 'outros'];
const mkey = (d, id) => `${d.meta.id}/m/${id}`;
const ops = {
  'expense.save'(d, me, o) {
    const total = cents(o.total), split = cleanSplit(d, o.split), r = computeShares(total, split);
    if (r.error) bad(r.error);
    let payers, payer = o.payer;
    if (o.payers) {
      payers = cleanSplit(d, { mode: 'exact', vals: o.payers }).vals; const e = checkPayers(total, payers); if (e) bad(e);
      payer = Object.keys(payers).sort((a, b) => payers[b] - payers[a])[0]; if (Object.keys(payers).length < 2) payers = undefined;
    }
    if (!d.members.some(m => m.id === payer)) bad('Escolha quem pagou.');
    const photo = o.photo ? uid(o.photo) : undefined;
    return upsert(d, me, o, { payers, photo, kind: 'exp', desc: text(o.desc, 60, 'a descrição'), cat: CATS.includes(o.cat) ? o.cat : 'outros', date: date(o.date), payer, total, split, shares: r.shares });
  },
  'pay.save'(d, me, o) {
    member(d, o.from); member(d, o.to); if (o.from === o.to) bad('Escolha duas pessoas diferentes.');
    if (![o.from, o.to, d.meta.admin].includes(me)) throw new Err(403, `Só ${name(d, o.from)} ou ${name(d, o.to)} pode registrar esse pagamento.`);
    return upsert(d, me, o, { kind: 'pay', from: o.from, to: o.to, total: cents(o.total), date: date(o.date) });
  },
  'entry.delete': (d, me, o) => change(ekey(d, o.id), e => {
    if (!e) gone(); if (e.del) return null; if (!canEdit(d, me, e)) noRight(d, 'apagar');
    Object.assign(e, { del: Date.now(), delBy: me, rev: e.rev + 1 }); return note(e, me, `apagou ${label(d, e)}`);
  }),
  'entry.restore': (d, me, o) => change(ekey(d, o.id), e => {
    if (!e) gone(); if (!e.del) return null; if (!canEdit(d, me, e) && e.delBy !== me) noRight(d, 'restaurar');
    delete e.del; delete e.delBy; e.rev++; return note(e, me, `restaurou ${label(d, e)}`);
  }),
  'me.update'(d, me, o) {
    const n = freeName(d, o.name, me); let pix = null;
    if (String(o.pixKey || '').trim()) {
      const key = normalizePix(o.pixType, o.pixKey); if (!key) bad('Essa chave Pix não parece válida. Confira o tipo e os números.');
      pix = { type: o.pixType, key, name: text(o.pixName, 60, 'o nome do titular do Pix') };
    }
    return change(mkey(d, me), m => {
      const was = m.name, chg = JSON.stringify(pix) !== JSON.stringify(m.pix);
      if (was === n && !chg) return null;
      m.name = n; m.pix = pix;
      if (chg) note(m, me, pix ? 'atualizou a própria chave Pix' : 'removeu a própria chave Pix');
      if (was !== n) note(m, me, `mudou o nome de ${was} para ${n}`);
      return m;
    });
  },
  async 'member.add'(d, me, o) {
    const n = freeName(d, o.name); if (d.members.length >= 40) bad('O limite é de 40 pessoas por grupo.');
    const m = { id: rid(6), name: n, color: d.members.length % COLORS, pix: null, at: Date.now() };
    await put(`${d.meta.id}/a/${m.id}`, { inv: rid(14) });
    await put(mkey(d, m.id), note(m, me, `adicionou ${n} ao grupo`), { onlyIfNew: true });
  },
  'member.rename'(d, me, o) { adminOnly(d, me); member(d, o.id); const n = freeName(d, o.name, o.id); return change(mkey(d, o.id), m => { const was = m.name; m.name = n; return note(m, me, `mudou o nome de ${was} para ${n}`); }); },
  async 'member.reset'(d, me, o) {
    adminOnly(d, me); const m = member(d, o.id); if (m.id === me) bad('Para trocar a sua própria senha, use Minha conta.');
    await change(`${d.meta.id}/a/${m.id}`, () => ({ inv: rid(14), reset: Date.now() }));
    await change(mkey(d, m.id), x => note(x, me, `criou um link novo de acesso para ${m.name}`));
  },
  'member.remove'(d, me, o) {
    adminOnly(d, me); const m = member(d, o.id); if (m.id === me) bad('Quem administra não pode sair do grupo.');
    if (d.entries.some(e => !e.del && ([e.payer, e.from, e.to].includes(m.id) || e.payers?.[m.id] || e.shares?.[m.id]))) bad(`${m.name} está em algum lançamento, então não dá para remover sem bagunçar a conta.`);
    return change(mkey(d, m.id), x => note({ ...x, gone: Date.now() }, me, `removeu ${m.name} do grupo`));
  },
  'group.rename'(d, me, o) { adminOnly(d, me); const n = text(o.name, 40, 'o nome do grupo'); return change(`${d.meta.id}/meta`, g => note({ ...g, name: n }, me, `mudou o nome do grupo para ${n}`)); },
};

async function handle(req) {
  const url = new URL(req.url), p = url.pathname.replace(/^\/api\//, '').split('/');
  let body = {};
  if (req.method === 'POST' && p[2] !== 'photo') {
    if (!(req.headers.get('content-type') || '').includes('application/json')) bad('Formato inválido.');
    const raw = await req.text(); if (raw.length > 100_000) bad('Conteúdo grande demais.');
    try { body = JSON.parse(raw) || {}; } catch { bad('Formato inválido.'); }
  }
  if (p[0] === 'groups' && req.method === 'POST') {
    const gid = rid(16), t = Date.now(), d = { meta: { id: gid, name: text(body.name, 40, 'o nome do grupo'), at: t, log: [] }, members: [], entries: [], auth: {} };
    if (!Array.isArray(body.members) || !body.members.length) bad('Coloque os nomes da galera.');
    if (body.members.length > 40) bad('O limite é de 40 pessoas por grupo.');
    body.members.forEach((n, i) => { n = freeName(d, n); d.members.push({ id: rid(6), name: n, color: i % COLORS, pix: null, at: t + i }); });
    const me = d.members[0].id; d.meta.admin = me; let tok;
    const adm = { inv: rid(14) };
    if (body.password != null) { Object.assign(adm, await mkAuth(body.password)); tok = session(adm, me); }
    await Promise.all(d.members.map((m, i) => put(`${gid}/a/${m.id}`, i ? { inv: rid(14) } : adm)));
    await Promise.all(d.members.map(m => put(`${gid}/m/${m.id}`, m)));
    await put(`${gid}/meta`, note(d.meta, me, 'criou o grupo'), { onlyIfNew: true });
    const now = await load(gid);
    return tok ? json(view(now, me), 201, { 'set-cookie': setCookie(gid, tok) }) : json({ ...lobby(now, adm.inv), inv: adm.inv }, 201);
  }
  if (p[0] !== 'g' || !p[1]) throw new Err(404, 'Endereço não encontrado.');
  const gid = okGid(p[1]);
  if (p[2] === 'photo') {
    const w = await who(req, gid); if (!w) throw new Err(401, 'Sua sessão terminou. Entre de novo.');
    const key = `${gid}/${uid(p[3] || '')}`;
    if (req.method === 'GET') {
      const b = await photos().get(key, { type: 'arrayBuffer' }); if (!b) throw new Err(404, 'Foto não encontrada.');
      return new Response(b, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
    }
    if (req.method !== 'POST') throw new Err(405, 'Método não aceito.');
    const b = await req.arrayBuffer(), h = new Uint8Array(b, 0, Math.min(3, b.byteLength));
    if (b.byteLength > 2_000_000) bad('A foto ficou grande demais.'); if (h[0] !== 0xff || h[1] !== 0xd8 || h[2] !== 0xff) bad('Envie uma foto.');
    await photos().set(key, b, { onlyIfNew: true }); return json({ ok: true });
  }
  if (req.method === 'GET' && (!p[2] || p[2] === 'backup')) {
    const [w, d] = await Promise.all([who(req, gid), load(gid)]);
    const inv = url.searchParams.get('inv');
    if (!w || !active(d).some(m => m.id === w.me)) return json(lobby(d, inv), p[2] ? 401 : 200);
    if (p[2]) return json({ ...view(d, w.me), exportedAt: new Date().toISOString() });
    if (!inv && url.searchParams.get('v') === d.v) return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
    return json({ ...view(d, w.me), ...(inv && { invOf: byInv(d, inv)?.id || null }) });
  }
  if (req.method !== 'POST') throw new Err(405, 'Método não aceito.');

  if (p[2] === 'login') {
    const d = await load(gid), adm = name(d, d.meta.admin);
    checkPw(body.password);
    // identifica pelo link pessoal ou pelo nome digitado
    const viaInv = byInv(d, body.inv), m = viaInv || active(d).find(x => same(x.name, String(body.user || '')));
    if (!m) throw new Err(401, body.inv && !body.user ? `Esse link não vale mais. Peça um novo para ${adm}.` : 'Nome ou senha errados.');
    const key = `${gid}/a/${m.id}`;
    const a0 = await live().get(key, { type: 'json' }); let tok;
    if (a0?.h) {
      if (a0.u > Date.now()) throw new Err(429, `Muitas tentativas erradas. Tente de novo em ${Math.ceil((a0.u - Date.now()) / 60000)} min.`);
      if (!await okAuth(a0, body.password)) {
        await change(key, a => { if (!a?.h) return null; a.f = (a.f || 0) + 1; if (a.f >= 6) { a.u = Date.now() + 5 * 60000; a.f = 3; } return a; });
        throw new Err(401, m.id === d.meta.admin ? 'Nome ou senha errados.' : `Nome ou senha errados. Se esqueceu, peça um link novo para ${adm}.`);
      }
      await change(key, a => { if (a?.h !== a0.h) throw new Err(409, 'A senha mudou agora há pouco. Tente de novo.'); a.f = 0; delete a.u; tok = session(a, m.id); return a; });
    } else {
      if (!viaInv) throw new Err(401, `No primeiro acesso, abra o link que ${adm} mandou só para você.`);
      const a = await mkAuth(body.password), taken = () => { throw new Err(409, `Esse acesso acabou de ser criado em outro celular. Se não foi você, avise ${adm}.`); };
      await change(key, x => { if (x?.h) taken(); if (x?.inv !== body.inv) throw new Err(401, `Esse link não vale mais. Peça um novo para ${adm}.`); const n = { ...a, inv: x.inv }; tok = session(n, m.id); return n; });
      await change(`${gid}/m/${m.id}`, x => note(x, m.id, 'criou a senha e entrou'));
    }
    return json(view(await load(gid), m.id), 200, { 'set-cookie': setCookie(gid, tok) });
  }

  const w = await who(req, gid);
  if (!w) throw new Err(401, 'Sua sessão terminou. Entre de novo.');
  const { me } = w, akey = `${gid}/a/${me}`;
  if (p[2] === 'logout') { await change(akey, a => ({ ...a, ss: a.ss.filter(h => h !== w.h) })); return json({ ok: true }, 200, { 'set-cookie': setCookie(gid, '', 0) }); }
  if (p[2] === 'password') {
    const a0 = await live().get(akey, { type: 'json' });
    if (!await okAuth(a0, body.old ?? '')) throw new Err(403, 'A senha atual não confere.');
    const a = { ...await mkAuth(body.password), inv: a0.inv }, tok = session(a, me); await change(akey, () => a);
    return json(view(await load(gid), me), 200, { 'set-cookie': setCookie(gid, tok) });
  }
  const d = await load(gid); member(d, me);
  if (p[2] === 'verify') { const r = await repair(gid); return json({ ...view(await load(gid), me), check: r }); }
  if (p[2] === 'op') {
    const op = Object.hasOwn(ops, body.op) ? ops[body.op] : bad('Ação desconhecida.');
    await op(d, me, body);
    return json(view(await load(gid), me));
  }
  throw new Err(404, 'Endereço não encontrado.');
}

export default async req => {
  try { return await handle(req); }
  catch (e) {
    if (e instanceof Err) return json({ error: e.message }, e.status);
    console.error(e); return json({ error: 'O servidor falhou ao salvar. Tente de novo em instantes.' }, 500);
  }
};
export const config = { path: '/api/*', rateLimit: { windowLimit: 300, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
