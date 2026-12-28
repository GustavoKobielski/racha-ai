import { Err, live, saved, contas, photos, G, C, listar, lerTodos, readGroup, repair } from '../lib/store.mjs';
import * as K from '../lib/contas.mjs';
import { computeShares, checkPayers, paidBy, balances, brl } from '../../public/calc.js';

const { bad, rid, texto } = K, DIA = 864e5, MIN = 6e4, CORES = 12;
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...h } });
const cents = v => { if (!Number.isInteger(v) || v <= 0 || v > 100_000_000) bad('Valor inválido.'); return v; };
const data = v => { if (typeof v !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(v) || isNaN(Date.parse(v)) || new Date(v).toISOString().slice(0, 10) !== v) bad('Data inválida.'); return v; };
const uid = v => { if (typeof v !== 'string' || !/^[a-z0-9-]{8,40}$/i.test(v)) bad('Identificador inválido.'); return v; };
const same = (a, b) => a.trim().toLocaleLowerCase('pt-BR') === b.trim().toLocaleLowerCase('pt-BR');
const naoAchei = () => { throw new Err(404, 'Endereço não encontrado.'); };

// ---------- grupo ----------
const load = async gid => (/^[a-z2-9]{16}$/.test(gid) && await readGroup(gid)) || naoAchei();
const ativos = d => d.members.filter(m => !m.gone);
const member = (d, id) => ativos(d).find(m => m.id === id) || bad('Essa pessoa não está mais no grupo.');
const nome = (d, id) => d.members.find(m => m.id === id)?.name || '?';
const nota = (o, by, txt) => { o.log = [{ t: Date.now(), by, txt }, ...(o.log || [])].slice(0, 80); return o; };
const livre = (d, n, menos) => { n = texto(n, 'membro'); if (ativos(d).some(m => m.id !== menos && same(m.name, n))) bad(`Já tem ${n} no grupo.`); return n; };
const convite = () => ({ inv: rid(20), exp: Date.now() + 7 * DIA });
const vale = i => i?.inv && i.exp > Date.now();
const porConvite = (d, inv) => typeof inv === 'string' && inv.length === 20 ? ativos(d).find(m => !m.uid && vale(d.inv[m.id]) && d.inv[m.id].inv === inv) : null;
const view = (d, me, u) => ({
  id: d.meta.id, name: d.meta.name, admin: d.meta.admin, closed: d.meta.closed || null, v: d.v, me, user: { name: u.name, email: u.email, role: u.role, keys: (u.keys || []).length },
  members: d.members.map(m => ({ id: m.id, name: m.name, color: m.color, pix: m.pix, pixAt: m.pixAt, gone: m.gone, claimed: !!m.uid, ...(me === d.meta.admin && !m.gone && !m.uid && vale(d.inv[m.id]) && { inv: d.inv[m.id].inv, exp: d.inv[m.id].exp }) })),
  entries: d.entries.map(({ log, ...e }) => e),
  log: [d.meta, ...d.members, ...d.entries].flatMap(o => (o.log || []).map(l => ({ ...l, e: o.kind ? o.id : undefined }))).sort((a, b) => b.t - a.t).slice(0, 400),
});

function cleanSplit(d, s) {
  const has = id => d.members.some(m => m.id === id) || bad('Alguém da divisão não está no grupo.');
  const ids = a => { if (!Array.isArray(a) || a.length > 60) bad('Divisão inválida.'); const u = [...new Set(a)]; u.forEach(has); return u; };
  const map = (o, max) => { const r = {}; for (const [k, v] of Object.entries(o || {})) { has(k); if (!Number.isInteger(v) || v < 0 || v > max) bad('Divisão inválida.'); if (v) r[k] = v; } return r; };
  if (s?.mode === 'equal') return { mode: 'equal', who: ids(s.who) };
  if (s?.mode === 'parts') return { mode: 'parts', parts: map(s.parts, 99) };
  if (s?.mode === 'exact') return { mode: 'exact', vals: map(s.vals, 100_000_000) };
  if (s?.mode === 'items' && Array.isArray(s.items) && s.items.length <= 80)
    return { mode: 'items', items: s.items.map(i => ({ name: String(i?.name || '').trim().slice(0, 40), cents: cents(i?.cents), who: ids(i?.who) })) };
  bad('Divisão inválida.');
}
const podeEditar = (d, me, e) => [d.meta.admin, e.by, e.from, e.to, ...(e.kind === 'exp' ? Object.keys(paidBy(e)) : [])].includes(me);
const rotulo = (d, e) => e.kind === 'exp' ? `${e.back ? 'devolução ' : ''}${e.desc} (${brl(e.total)})` : `pagamento de ${nome(d, e.from)} para ${nome(d, e.to)} (${brl(e.total)})`;
const soAdmG = (d, me) => { if (d.meta.admin !== me) throw new Err(403, `Só ${nome(d, d.meta.admin)}, que administra o grupo, pode fazer isso.`); };
const semDireito = (d, q) => { throw new Err(403, `Só quem lançou, quem pagou ou ${nome(d, d.meta.admin)} pode ${q}.`); };
const ekey = (d, id) => `${d.meta.id}/e/${uid(id)}`, mkey = (d, id) => `${d.meta.id}/m/${id}`, sumiu = () => bad('Esse lançamento não existe mais.');
const aberto = d => { if (d.meta.closed) bad('Esse grupo foi encerrado. Dá para registrar pagamentos, mas não mudar gastos.'); };

async function upsert(d, me, o, fresh) {
  const key = ekey(d, o.id);
  if (fresh.photo && !await photos().getMetadata(`${d.meta.id}/${fresh.photo}`)) bad('A foto não chegou ao servidor. Tente de novo.');
  if (o.baseRev == null) {
    if (d.entries.length >= 3000) bad('Esse grupo chegou no limite de lançamentos.');
    const e = { id: o.id, ...fresh, rev: 1, at: Date.now(), by: me };
    // onlyIfNew: o mesmo lançamento reenviado (internet ruim) não duplica nem sobrescreve
    await G.put(key, nota(e, me, `lançou ${rotulo(d, e)}`), { onlyIfNew: true }); return;
  }
  await G.change(key, e => {
    if (!e) sumiu();
    if (e.del) bad('Esse lançamento foi apagado por alguém. Restaure na lixeira antes de editar.');
    if (e.kind !== fresh.kind) bad('Lançamento inválido.');
    if (!podeEditar(d, me, e)) semDireito(d, 'editar');
    if (e.rev !== o.baseRev) throw new Err(409, 'Alguém mudou esse lançamento enquanto você editava. Confira a versão atual e tente de novo.');
    const old = e.total; Object.assign(e, fresh, { rev: e.rev + 1, edited: Date.now(), editedBy: me });
    return nota(e, me, `editou ${rotulo(d, e)}${old !== e.total ? `, antes era ${brl(old)}` : ''}`);
  });
}
const CATS = ['mercado', 'comida', 'bebida', 'casa', 'transporte', 'festa', 'passeio', 'outros'];
const ops = {
  'expense.save'(d, me, o) {
    aberto(d);
    const total = cents(o.total), split = cleanSplit(d, o.split), r = computeShares(total, split); if (r.error) bad(r.error);
    let payers, payer = o.payer;
    if (o.payers) {
      payers = cleanSplit(d, { mode: 'exact', vals: o.payers }).vals; const e = checkPayers(total, payers); if (e) bad(e);
      payer = Object.keys(payers).sort((a, b) => payers[b] - payers[a])[0]; if (Object.keys(payers).length < 2) payers = undefined;
    }
    if (!d.members.some(m => m.id === payer)) bad('Escolha quem pagou.');
    return upsert(d, me, o, { payers, photo: o.photo ? uid(o.photo) : undefined, back: o.back === true || undefined, obs: String(o.obs || '').trim().slice(0, 200) || undefined, kind: 'exp', desc: texto(o.desc, 'gasto'), cat: CATS.includes(o.cat) ? o.cat : 'outros', date: data(o.date), payer, total, split, shares: r.shares });
  },
  'pay.save'(d, me, o) {
    member(d, o.from); member(d, o.to); if (o.from === o.to) bad('Escolha duas pessoas diferentes.');
    if (![o.from, o.to, d.meta.admin].includes(me)) throw new Err(403, `Só ${nome(d, o.from)} ou ${nome(d, o.to)} pode registrar esse pagamento.`);
    return upsert(d, me, o, { kind: 'pay', from: o.from, to: o.to, total: cents(o.total), date: data(o.date) });
  },
  'entry.delete': (d, me, o) => G.change(ekey(d, o.id), e => {
    if (!e) sumiu(); if (e.del) return null; if (e.kind === 'exp') aberto(d); if (!podeEditar(d, me, e)) semDireito(d, 'apagar');
    Object.assign(e, { del: Date.now(), delBy: me, rev: e.rev + 1 }); return nota(e, me, `apagou ${rotulo(d, e)}`);
  }),
  'entry.restore': (d, me, o) => G.change(ekey(d, o.id), e => {
    if (!e) sumiu(); if (!e.del) return null; if (e.kind === 'exp') aberto(d); if (!podeEditar(d, me, e) && e.delBy !== me) semDireito(d, 'restaurar');
    delete e.del; delete e.delBy; e.rev++; return nota(e, me, `restaurou ${rotulo(d, e)}`);
  }),
  // Conversa em cada lançamento. "Tem erro" acende um aviso para todos até alguém resolver.
  'entry.comment': (d, me, o) => G.change(ekey(d, o.id), e => {
    if (!e) sumiu(); const txt = String(o.text || '').replace(/\s+/g, ' ').trim(); if (!txt) bad('Escreva o comentário.'); if ([...txt].length > 200) bad('O comentário está longo demais (até 200 letras).');
    e.com = [...(e.com || []), { by: me, t: Date.now(), txt, ...(o.flag === true && { flag: true }) }].slice(-100); if (o.flag === true) { e.flag = { by: me, t: Date.now() }; nota(e, me, `avisou que tem erro em ${rotulo(d, e)}`); } return e;
  }),
  'entry.solve': (d, me, o) => G.change(ekey(d, o.id), e => { if (!e) sumiu(); if (!e.flag) return null; if (e.flag.by !== me && !podeEditar(d, me, e)) semDireito(d, 'marcar como resolvido'); delete e.flag; return nota(e, me, `marcou como resolvido: ${rotulo(d, e)}`); }),
  async 'member.add'(d, me, o) {
    const n = livre(d, o.name); if (d.members.length >= 60) bad('O limite é de 60 pessoas por grupo.');
    const m = { id: rid(6), name: n, color: d.members.length % CORES, pix: null, uid: null, at: Date.now() };
    await G.put(`${d.meta.id}/a/${m.id}`, convite()); await G.put(mkey(d, m.id), nota(m, me, `adicionou ${n} ao grupo`), { onlyIfNew: true });
  },
  'member.rename'(d, me, o) { if (o.id !== me) soAdmG(d, me); member(d, o.id); const n = livre(d, o.name, o.id); return G.change(mkey(d, o.id), m => { const was = m.name; if (was === n) return null; m.name = n; return nota(m, me, `mudou o nome de ${was} para ${n}`); }); },
  async 'member.invite'(d, me, o) { soAdmG(d, me); const m = member(d, o.id); if (m.uid) bad(`${m.name} já entrou.`); await G.put(`${d.meta.id}/a/${m.id}`, convite()); },
  // Solta a pessoa da conta (entrou no lugar errado, trocou de conta) e gera outro convite
  async 'member.unlink'(d, me, o) {
    soAdmG(d, me); const m = member(d, o.id); if (m.id === me) bad('Você não pode se desligar por aqui.'); if (!m.uid) return;
    await C.change(`mem/${m.uid}/${d.meta.id}`, x => x && { ...x, left: Date.now() });
    await G.change(mkey(d, m.id), x => nota({ ...x, uid: null, pix: null, pixAt: null }, me, `desligou a conta de ${m.name} do grupo`)); await G.put(`${d.meta.id}/a/${m.id}`, convite());
  },
  async 'member.remove'(d, me, o) {
    soAdmG(d, me); const m = member(d, o.id); if (m.id === me) bad('Quem administra não pode sair do grupo. Passe a administração antes.');
    if (d.entries.some(e => !e.del && ([e.payer, e.from, e.to].includes(m.id) || e.payers?.[m.id] || e.shares?.[m.id]))) bad(`${m.name} está em algum lançamento, então não dá para remover sem bagunçar a conta.`);
    if (m.uid) await C.change(`mem/${m.uid}/${d.meta.id}`, x => x && { ...x, left: Date.now() });
    await G.change(mkey(d, m.id), x => nota({ ...x, uid: null, pix: null, gone: Date.now() }, me, `removeu ${m.name} do grupo`));
  },
  async 'member.leave'(d, me) {
    if (d.meta.admin === me) bad('Você administra o grupo. Passe a administração para alguém antes de sair.');
    if (balances(d.members.map(m => m.id), d.entries)[me].bal !== 0) bad('Você ainda tem conta em aberto aqui. Acerte antes de sair.');
    const m = member(d, me); await C.change(`mem/${m.uid}/${d.meta.id}`, x => x && { ...x, left: Date.now() });
    await G.change(mkey(d, me), x => nota({ ...x, uid: null, pix: null, pixAt: null }, me, 'saiu do grupo'));
  },
  'group.rename'(d, me, o) { soAdmG(d, me); const n = texto(o.name, 'grupo'); return G.change(`${d.meta.id}/meta`, g => nota({ ...g, name: n }, me, `mudou o nome do grupo para ${n}`)); },
  'group.admin'(d, me, o) { soAdmG(d, me); const m = member(d, o.id); if (!m.uid) bad(`${m.name} ainda não entrou no app.`); return G.change(`${d.meta.id}/meta`, g => { if (g.admin !== me) soAdmG(d, null); return nota({ ...g, admin: m.id }, me, `passou a administração para ${m.name}`); }); },
  'group.close'(d, me, o) { soAdmG(d, me); return G.change(`${d.meta.id}/meta`, g => nota({ ...g, closed: o.on ? Date.now() : null }, me, o.on ? 'encerrou o grupo' : 'reabriu o grupo')); },
};
const COM_SENHA = new Set(['group.admin', 'member.unlink']);

async function entraNoGrupo(ctx, u, gid, inv) {
  const d = await load(gid), m = porConvite(d, inv); if (!m) throw new Err(404, `Esse convite não vale mais. Peça outro para quem administra o grupo.`);
  if (ativos(d).some(x => x.uid === u.id)) bad(`Você já está nesse grupo como ${ativos(d).find(x => x.uid === u.id).name}.`);
  await G.change(`${gid}/a/${m.id}`, a => { if (a?.inv !== inv || !vale(a)) throw new Err(409, 'Esse convite acabou de ser usado em outro celular.'); return { usado: Date.now(), por: u.id }; });
  await G.change(`${gid}/m/${m.id}`, x => { if (x.uid) throw new Err(409, 'Alguém já entrou nesse lugar.'); return nota({ ...x, uid: u.id, pix: u.pix || null, pixAt: u.pixAt || null }, m.id, 'entrou no grupo'); });
  await C.put(`mem/${u.id}/${gid}`, { mid: m.id, at: Date.now() });
}
const meusGrupos = async u => (await Promise.all((await K.grupos(u.id)).map(async g => { const m = await G.get(g.gid + '/meta'); return m && { id: g.gid, name: m.name, closed: !!m.closed }; }))).filter(Boolean).sort((a, b) => a.closed - b.closed || a.name.localeCompare(b.name));
const euTudo = async u => ({ user: K.publico(u), groups: await meusGrupos(u) });

// ---------- administração do app: conta, acesso e números. Não mostra gasto de grupo nenhum.
async function painelAdm() {
  const [accs, mems, sess, logs, grps, c] = await Promise.all([lerTodos(contas, await listar(contas, 'acc/')), lerTodos(contas, await listar(contas, 'mem/')), lerTodos(contas, await listar(contas, 'sess/')), listar(contas, 'log/'), listar(live, ''), K.cfg()]);
  const n = Date.now(), por = {}, gs = {};
  for (const [k, m] of mems) if (!m.left) (por[k.split('/')[1]] ||= { g: 0, d: 0, seen: 0 }).g++;
  for (const [k, s] of sess) if (s.exp > n) { const p = por[k.split('/')[1]] ||= { g: 0, d: 0, seen: 0 }; p.d++; p.seen = Math.max(p.seen, s.seen); }
  for (const k of grps) { const [g, t] = k.split('/'), o = gs[g] ||= { people: 0, entries: 0 }; if (t === 'm') o.people++; if (t === 'e') o.entries++; }
  const metas = await lerTodos(live, Object.keys(gs).map(g => g + '/meta'));
  return {
    open: c.open, now: n,
    users: accs.map(([, u]) => u).filter(u => !u.deleted).map(u => ({ id: u.id, name: u.name, about: u.about, email: u.email, role: u.role, blocked: !!u.blocked, pede: u.pede || null, keys: (u.keys || []).length, at: u.at, groups: por[u.id]?.g || 0, devices: por[u.id]?.d || 0, seen: por[u.id]?.seen || null })).sort((a, b) => (b.seen || b.at) - (a.seen || a.at)),
    groups: metas.map(([k, m]) => ({ id: m.id, name: m.name, at: m.at, closed: !!m.closed, ...gs[m.id] })).sort((a, b) => b.at - a.at),
    events: (await lerTodos(contas, logs.sort().slice(0, 150))).map(([, e]) => e),
  };
}
const adm = {
  async 'user.link'(ctx, u, a) { const t = await K.novoLink(a.id); await K.evento(ctx, 'adm', `gerou um link de acesso para ${a.name}`, u); return { token: t, name: a.name }; },
  async 'user.keys'(ctx, u, a) { await C.change('acc/' + a.id, x => ({ ...x, keys: [] })); await K.derruba(a.id); await K.evento(ctx, 'adm', `zerou os acessos de ${a.name}`, u); },
  async 'user.block'(ctx, u, a, o) { await C.change('acc/' + a.id, x => ({ ...x, blocked: o.on ? Date.now() : null })); if (o.on) await K.derruba(a.id); await K.evento(ctx, 'adm', `${o.on ? 'bloqueou' : 'desbloqueou'} ${a.name}`, u); },
  async 'user.role'(ctx, u, a, o) { await C.change('acc/' + a.id, x => ({ ...x, role: o.on ? 'admin' : 'user' })); await K.derruba(a.id); await K.evento(ctx, 'adm', `${o.on ? 'deu' : 'tirou'} administração ${o.on ? 'para' : 'de'} ${a.name}`, u); },
  'user.delete': (ctx, u, a) => K.apagaConta(ctx, a, u),
};

const CHAVE_JSON = req => (req.headers.get('content-type') || '').includes('application/json');
function mesmaOrigem(req, url) { // contra pedido forjado por outro site
  const o = req.headers.get('origin'), f = req.headers.get('sec-fetch-site');
  let h = null; try { h = o && new URL(o).host; } catch { h = '?'; }
  if ((o && h !== url.host) || (f && f !== 'same-origin')) throw new Err(403, 'Pedido recusado.');
}

async function handle(req, ctx) {
  const url = new URL(req.url), p = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '').split('/'), post = req.method === 'POST', rota = p.join('/');
  if (!post && req.method !== 'GET') throw new Err(405, 'Método não aceito.');
  let b = {};
  if (post) {
    mesmaOrigem(req, url);
    if (p[2] !== 'photo') { if (!CHAVE_JSON(req)) bad('Formato inválido.'); const raw = await req.text(); if (raw.length > 100_000) bad('Conteúdo grande demais.'); try { b = JSON.parse(raw); } catch { bad('Formato inválido.'); } if (!b || typeof b !== 'object' || Array.isArray(b)) bad('Formato inválido.'); }
  }
  const u = await K.quem(req);

  // ----- entrar e criar conta
  if (rota === 'me' && !post) { if (u) return json(await euTudo(u)); const c = await K.cfg(); return json({ anon: true, setup: c.setup, open: c.open }); }
  if (rota === 'auth/setup' && post) { const n = await K.primeiroAdm(ctx, b); return json({ ...await euTudo(n), code: await K.novoCodigo(ctx, n) }, 201, await K.sessao(ctx, n)); }
  if (rota === 'auth/pk/begin' && post) { await K.limite('ip-' + ctx.ip, 60, 10 * MIN); return json(await K.pedeChave(ctx, b.sudo ? u || bad('Entre de novo.') : null)); }
  if (rota === 'auth/pk/login' && post) { const n = await K.entra(ctx, b); if (u) await contas().delete(u.key); return json(await euTudo(n), 200, await K.sessao(ctx, n)); }
  if (rota === 'auth/ask' && post) { await K.pedeAcesso(ctx, b.email); return json({ ok: true }); }
  if (rota === 'auth/recover' && post) { const n = await K.recupera(ctx, b); return json({ ...await euTudo(n), code: await K.novoCodigo(ctx, n) }, 200, await K.sessao(ctx, n)); }
  if (rota === 'auth/link') {
    await K.limite('link-' + ctx.ip, 30, 60 * MIN); if (!post) return json({ name: (await K.verLink(url.searchParams.get('t'))).name });
    const n = await K.usaLink(ctx, b.token); return json(await euTudo(n), 200, await K.sessao(ctx, n));
  }
  if (rota === 'auth/signup' && post) {
    await K.limite('criar-' + ctx.ip, 15, 60 * MIN);
    if (b.inv) { if (!porConvite(await load(String(b.gid || '')), b.inv)) throw new Err(404, 'Esse convite não vale mais. Peça outro para quem administra o grupo.'); }
    else if (!(await K.cfg()).open) throw new Err(403, 'O cadastro é só por convite.');
    const n = await K.criaConta(ctx, b); if (b.inv) await entraNoGrupo(ctx, n, b.gid, b.inv);
    return json(await euTudo(n), 201, await K.sessao(ctx, n));
  }

  // ----- quem chega num grupo sem ser dele
  if (p[0] === 'g' && !p[2] && !post) {
    const inv = url.searchParams.get('inv'), d = await load(p[1]).catch(e => { if (e.status === 404 && !u) return null; throw e; }), m = u && d && ativos(d).find(x => x.uid === u.id);
    if (m) { if (!inv && url.searchParams.get('v') === d.v) return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } }); return json(view(d, m.id, u)); }
    const w = d && porConvite(d, inv); // sem convite válido, nem o nome do grupo aparece
    return json({ locked: true, user: u ? { name: u.name, email: u.email } : null, badInv: !!inv && !w, ...(w && { name: d.meta.name, who: { id: w.id, name: w.name, color: w.color } }) });
  }
  if (!u) throw new Err(401, 'Sua sessão terminou. Entre de novo.');

  // ----- minha conta
  if (rota === 'auth/logout' && post) { await contas().delete(u.key); return json({ ok: true }, 200, K.cookie('', 0)); }
  if (rota === 'auth/pk/sudo' && post) { await K.confirma(ctx, u, b); return json({ ok: true }); }
  if (rota === 'auth/pk/new-begin' && post) return json(await K.chaveNova(ctx, u));
  const eu = async (h = {}) => json(await euTudo(await C.get('acc/' + u.id)), 200, h);
  if (rota === 'auth/pk/new' && post) { await K.guardaChave(ctx, u, b); return eu(); }
  if (rota === 'auth/pk/remove' && post) { await K.tiraChave(ctx, u, b.id); return eu(); }
  if (rota === 'auth/code' && post) { K.soAdm(u); K.precisaConfirmar(u); return json({ code: await K.novoCodigo(ctx, u) }); }
  if (rota === 'me' && post) { await K.trocaDados(ctx, u, b); return eu(); }
  if (rota === 'me/pix' && post) { K.precisaConfirmar(u); await K.salvaPix(ctx, u, b); return eu(); }
  if (rota === 'me/devices' && !post) return json((await lerTodos(contas, await listar(contas, `sess/${u.id}/`))).map(([k, s]) => ({ id: K.sha(k).slice(0, 12), de: s.de, at: s.at, seen: s.seen, this: k === u.key })).sort((a, z) => z.seen - a.seen));
  if (rota === 'me/devices' && post) { if (b.all) await K.derruba(u.id, u.key); else for (const k of await listar(contas, `sess/${u.id}/`)) if (K.sha(k).slice(0, 12) === b.id) await contas().delete(k); await K.evento(ctx, 'sessao', 'desconectou outro aparelho', u); return json({ ok: true }); }
  if (rota === 'me/delete' && post) { K.precisaConfirmar(u); await K.apagaConta(ctx, u); return json({ ok: true }, 200, K.cookie('', 0)); }

  // ----- administrador do app
  if (p[0] === 'adm') {
    K.soAdm(u); K.precisaConfirmar(u);
    if (rota === 'adm' && !post) return json(await painelAdm());
    if (rota !== 'adm/op' || !post) naoAchei();
    if (b.op === 'cfg.open') { await C.change('cfg', c => ({ ...c, open: b.on === true })); await K.evento(ctx, 'adm', b.on === true ? 'abriu o cadastro para qualquer pessoa' : 'fechou o cadastro, só por convite', u); return json({ ok: true, ...await painelAdm() }); }
    if (b.op === 'verify') { const r = { entries: 0, versions: 0, restored: 0 }; for (const g of ['contas', ...new Set((await listar(live, '')).map(k => k.split('/')[0]))]) { const x = await repair(g); for (const k in r) r[k] += x[k]; } return json({ check: r, ...await painelAdm() }); }
    if (!Object.hasOwn(adm, b.op)) bad('Ação desconhecida.');
    const a = /^[a-z2-9]{10}$/.test(b.id || '') ? await C.get('acc/' + b.id) : null; if (!a || a.deleted) bad('Essa conta não existe mais.');
    if (a.id === u.id) bad('Isso não dá para fazer com a sua própria conta.');
    return json({ ...await adm[b.op](ctx, u, a, b), panel: await painelAdm() });
  }

  // ----- grupos
  if (rota === 'groups' && post) {
    if ((await K.grupos(u.id)).length >= 30) bad('O limite é de 30 grupos por conta.'); await K.limite('grupos-' + u.id, 10, DIA);
    const gid = rid(16), t = Date.now(), d = { meta: { id: gid, name: texto(b.name, 'grupo'), at: t, log: [] }, members: [] };
    if (!Array.isArray(b.members) || b.members.length > 59) bad('Lista de pessoas inválida.');
    for (const [i, n] of [b.me || u.name.split(' ')[0], ...b.members].entries()) d.members.push({ id: rid(6), name: livre(d, n), color: i % CORES, pix: null, uid: null, at: t + i });
    const me = d.members[0]; Object.assign(me, { uid: u.id, pix: u.pix || null, pixAt: u.pixAt || null }); d.meta.admin = me.id;
    await Promise.all(d.members.flatMap((m, i) => [G.put(`${gid}/m/${m.id}`, m), i && G.put(`${gid}/a/${m.id}`, convite())]));
    await G.put(`${gid}/meta`, nota(d.meta, me.id, 'criou o grupo'), { onlyIfNew: true }); await C.put(`mem/${u.id}/${gid}`, { mid: me.id, at: t });
    return json({ id: gid }, 201);
  }
  if (p[0] !== 'g') naoAchei();
  const gid = p[1];
  if (p[2] === 'join' && post) { await K.limite('entrar-' + u.id, 20, 60 * MIN); await entraNoGrupo(ctx, u, gid, b.inv); const d = await load(gid); return json(view(d, ativos(d).find(m => m.uid === u.id).id, u)); }
  // daqui para baixo, só quem é do grupo. Para os outros é como se ele não existisse.
  const d = await load(gid), me = ativos(d).find(m => m.uid === u.id)?.id; if (!me) naoAchei();
  if (p[2] === 'photo') {
    const key = `${gid}/${uid(p[3])}`;
    if (!post) { const x = await photos().get(key, { type: 'arrayBuffer' }); if (!x) naoAchei(); return new Response(x, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } }); }
    await K.limite('foto-' + u.id, 80, DIA, 'Você já mandou muitas fotos hoje.');
    const x = await req.arrayBuffer(), h = new Uint8Array(x, 0, Math.min(3, x.byteLength)); if (x.byteLength > 2_000_000) bad('A foto ficou grande demais.'); if (h[0] !== 0xff || h[1] !== 0xd8 || h[2] !== 0xff) bad('Envie uma foto.');
    await photos().set(key, x, { onlyIfNew: true }); return json({ ok: true });
  }
  if (p[2] === 'backup' && !post) return json({ ...view(d, me, u), exportedAt: new Date().toISOString() });
  if (p[2] === 'verify' && post) { await K.limite('conferir-' + u.id, 20, 60 * MIN); const r = await repair(gid); return json({ ...view(await load(gid), me, u), check: r }); }
  if (p[2] === 'op' && post) {
    if (!Object.hasOwn(ops, b.op)) bad('Ação desconhecida.'); if (COM_SENHA.has(b.op)) K.precisaConfirmar(u);
    await ops[b.op](d, me, b); if (b.op === 'member.leave') return json({ left: true });
    return json(view(await load(gid), me, u));
  }
  naoAchei();
}

export default async (req, context) => {
  try { return await handle(req, { req, ip: context?.ip || 'x', url: new URL(req.url) }); }
  catch (e) {
    if (e instanceof Err) return json({ error: e.message, code: e.code }, e.status);
    console.error(e); return json({ error: 'O servidor falhou ao salvar. Tente de novo em instantes.' }, 500);
  }
};
export const config = { path: '/api/*', rateLimit: { windowLimit: 300, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
