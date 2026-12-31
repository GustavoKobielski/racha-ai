import { Err, live, contas, photos, guardaFoto, leFoto, apagaFoto, G, C, listar, lerTodos, readGroup, repair } from '../lib/store.mjs';
import * as K from '../lib/contas.mjs'; import { arruma } from '../../public/texto.js'; import { randomInt } from 'node:crypto';
import { computeShares, checkPayers, paidBy, balances, acertos, entreDois, juntos, normalizePix, brl } from '../../public/calc.js';

const { bad, rid, texto } = K, semPlano = m => { throw new Err(400, m, 'plano'); }, DIA = 864e5, MIN = 6e4, CORES = 12;
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex', ...h } });
const cents = v => { if (!Number.isInteger(v) || v <= 0 || v > 100_000_000) bad('Valor inválido.'); return v; };
const data = v => { if (typeof v !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(v) || isNaN(Date.parse(v)) || new Date(v).toISOString().slice(0, 10) !== v) bad('Data inválida.'); return v; };
const uid = v => { if (typeof v !== 'string' || !/^[a-z0-9-]{8,40}$/i.test(v)) bad('Identificador inválido.'); return v; };
const same = (a, b) => a.trim().toLocaleLowerCase('pt-BR') === b.trim().toLocaleLowerCase('pt-BR');
const naoAchei = () => { throw new Err(404, 'Endereço não encontrado.'); };

// ---------- grupo ----------
const load = async gid => (/^[a-z2-9]{16}$/.test(gid) && await abreGrupo(gid)) || naoAchei();
// ---- conta que repete todo mês. Não tem robô: ao abrir o grupo, entra o que já venceu. O código do lançamento sai da
// conta e do mês, então duas pessoas abrindo juntas nunca lançam duas vezes, e o que foi apagado não volta.
const hojeBR = () => new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10), MAXR = 24;
const noMes = (m, dia) => `${m}-${String(Math.min(dia, new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate())).padStart(2, '0')}`, mesMais = m => { const y = +m.slice(0, 4), x = +m.slice(5); return x > 11 ? `${y + 1}-01` : `${y}-${String(x + 1).padStart(2, '0')}`; };
const idRec = (r, m) => `rec-${K.sha(r.id + m).slice(0, 30)}`, sairam = (d, g) => [...Object.keys(g.shares), ...Object.keys(paidBy(g))].filter(i => d.members.find(m => m.id === i)?.gone);
const proxima = r => { let m = r.desde; const h = hojeBR(); while (noMes(m, r.dia) <= h) m = mesMais(m); return noMes(m, r.dia); };
async function abreGrupo(gid) {
  const d = await readGroup(gid); if (!d || d.meta.closed || !d.recs.length) return d; const h = hojeBR(), tem = new Set(d.entries.map(e => e.id)), novos = [];
  for (const r of d.recs) { if (r.fim || sairam(d, r.gasto).length) continue; let m = r.desde; for (let i = 0; i < 240 && noMes(m, r.dia) <= h; i++, m = mesMais(m)) if (!tem.has(idRec(r, m)) && noMes(m, r.dia) > (d.meta.reab || '')) novos.push([r, m]); }
  if (!novos.length) return d; if (usoDe(d).gastos >= plano(d.meta, await cobrando(), ativos(d).length).gastos || d.entries.length + novos.length > 3000) return d;
  await Promise.all(novos.slice(-MAXR).map(([r, m]) => { const e = { id: idRec(r, m), ...r.gasto, date: noMes(m, r.dia), rec: r.id, rev: 1, at: Date.now(), by: r.by }; return G.put(`${gid}/e/${e.id}`, nota(e, r.by, `tem ${e.desc} (${brl(e.total)}) todo mês, e entrou sozinho`), { onlyIfNew: true }); }));
  return readGroup(gid);
}
const ativos = d => d.members.filter(m => !m.gone);
const member = (d, id) => ativos(d).find(m => m.id === id) || bad('Essa pessoa não está mais no grupo.');
const nome = (d, id) => d.members.find(m => m.id === id)?.name || '?';
const nota = (o, by, txt) => { o.log = [{ t: Date.now(), by, txt }, ...(o.log || [])].slice(0, 80); return o; };
const livre = (d, n, menos) => { n = texto(n, 'membro'); if (ativos(d).some(m => m.id !== menos && same(m.name, n))) bad(`Já tem ${n} no grupo.`); return n; };
const convite = () => ({ inv: rid(20), exp: Date.now() + 7 * DIA });
const vale = i => i?.inv && i.exp > Date.now();
const porConvite = (d, inv) => typeof inv === 'string' && inv.length === 20 ? ativos(d).find(m => !m.uid && vale(d.inv[m.id]) && d.inv[m.id].inv === inv) : null;
// A chave Pix (que pode ser CPF ou celular) só vai para quem precisa pagar aquela pessoa
const linkVale = d => { const l = d.inv.link; return l?.t && l.exp > Date.now() ? l : null; };
const porLink = (d, t) => { const l = linkVale(d); return typeof t === 'string' && t.length === 20 && l?.t === t ? l : null; };
const idPed = p => K.sha('ped' + p.uid).slice(0, 12);
// Casal: quem aparece pelos dois é quem já tem Pix (ou conta), para a cobrança sair completa.
const parzinhos = d => (d.meta.casais || []).filter(c => c.every(i => d.members.some(m => m.id === i && !m.gone)));
const casaisDe = d => parzinhos(d).map(c => [...c].sort((a, b) => { const f = i => { const m = d.members.find(x => x.id === i); return (m?.pix ? 2 : 0) + (m?.uid ? 1 : 0); }; return f(b) - f(a); }));
const J = d => juntos(casaisDe(d)), par = (d, id) => { const c = parzinhos(d).find(x => x.includes(id)); return c ? c.find(x => x !== id) : null; }, doCasal = (d, id) => [id, par(d, id)].filter(Boolean);
const saldo = (d, id) => { const b = balances(d.members.map(m => m.id), d.entries); return doCasal(d, id).reduce((s, i) => s + (b[i]?.bal || 0), 0); };
const REACOES = ['ri', 'morri', 'fogo', 'palma', 'brinde', 'raiva'];
const view = (d, me, u, cobra) => { const eu = doCasal(d, me), pago = new Set([me, ...acertos(d.entries, J(d)).filter(t => eu.includes(t.from)).flatMap(t => doCasal(d, t.to))]); return {
  id: d.meta.id, name: d.meta.name, admin: d.meta.admin, closed: d.meta.closed || null, sorte: d.meta.sorte || 0, casais: casaisDe(d), teto: d.meta.limite || null, foto: d.meta.capa || null, tipo: d.meta.tipo || 'role', ini: d.meta.ini, fim: d.meta.fim, plano: verPlano(d, me, cobra), v: d.v, me, user: { name: u.name, email: u.email, role: u.role },
  members: d.members.map(m => ({ id: m.id, name: m.name, color: m.color, ...(pago.has(m.id) && { pix: m.pix, pixAt: m.pixAt }), gone: m.gone, claimed: !!m.uid, ...(m.foto && m.uid && { foto: m.foto }), ...(me === d.meta.admin && !m.gone && !m.uid && vale(d.inv[m.id]) && { inv: d.inv[m.id].inv, exp: d.inv[m.id].exp }) })),
  ...(me === d.meta.admin && { link: linkVale(d), pedidos: d.ped.map(p => ({ id: idPed(p), name: p.name, mid: p.mid, conta: p.conta, about: p.about, at: p.at })).sort((a, b) => a.at - b.at) }),
  entries: d.entries.map(({ log, ...e }) => e),
  fotos: d.fotos.filter(f => !f.del).map(({ log, l, ...f }) => ({ ...f, l: Object.keys(l || {}) })), comb: d.comb.filter(q => !q.del).map(({ log, ...q }) => q),
  recs: d.recs.filter(r => !r.fim).map(({ log, gasto: g, ...r }) => ({ ...r, desc: g.desc, cat: g.cat, total: g.total, prox: proxima(r), ...(sairam(d, g).length && { saiu: sairam(d, g)[0] }) })),
  log: [d.meta, ...d.members, ...d.entries, ...d.comb, ...d.recs].flatMap(o => (o.log || []).map(l => ({ ...l, e: o.kind ? o.id : undefined }))).sort((a, b) => b.t - a.t).slice(0, 400),
}; };
// O que a pessoa convidada vê antes de criar conta: só a conta dela, sem o resto do grupo
const resumo = (d, eu) => { const j = J(d), id = j[eu] || eu; return acertos(d.entries, j).filter(t => t.from === id || t.to === id).map(t => { const o = t.from === id ? t.to : t.from, m = d.members.find(x => x.id === o); return { name: doCasal(d, o).map(i => nome(d, i)).join(' e '), color: m.color, deve: t.from === id, total: t.total, ...(t.from === id && m.pix && { pix: m.pix }), itens: d.entries.map(e => ({ desc: e.kind === 'pay' ? 'Acerto' : e.desc, date: e.date, v: entreDois(e, o, id, j) })).filter(x => x.v) }; }); };

// ---------- planos. Só valem depois que o administrador liga a cobrança; grupo criado antes continua completo.
// Preço, limites, Pix e responsável são configurados por quem administra o app, na tela Planos.
const PADRAO = { on: null, avulso: 1990, dias: 60, anual: 8990, evento: 14990, gente: 25, gentee: 100, pessoas: 5, gastos: 30, gastosg: 15, fotos: 2, grupos: 1, pix: null, nome: '', email: '', zap: '' };
const TUDO = { pessoas: 60, gastos: 3000, fotos: 1000 };
const cobrando = async () => ({ ...PADRAO, ...(await C.get('cfg'))?.plan });
const livreDeLimite = (meta, P) => !P.on || meta.at < P.on || meta.ate > Date.now();
// Ninguém é barrado na entrada: grupo maior pode chamar todo mundo, só tem menos gastos para testar.
const plano = (meta, P, gente = 0) => !P.on || meta.at < P.on ? { nome: 'completo', ...TUDO } : meta.ate > Date.now() ? { nome: 'completo', ...TUDO, nivel: meta.nivel || 'avulso', pessoas: meta.nivel === 'medida' ? meta.teto : meta.nivel === 'evento' ? P.gentee : P.gente } : { nome: 'gratis', pessoas: P.gente, pequeno: P.pessoas, gastos: gente > P.pessoas ? P.gastosg : P.gastos, fotos: P.fotos };
// quem já tem o Evento valendo não perde o tamanho ao comprar um passe menor
const subir = (m, k) => { const o = ['avulso', 'anual', 'evento', 'medida'], a = m.ate > Date.now() ? m.nivel : null; return o.indexOf(a) > 1 && o.indexOf(a) > o.indexOf(k) ? a : k; };
const usoDe = d => ({ pessoas: ativos(d).length, gastos: d.entries.filter(e => e.kind === 'exp' && !e.del).length, fotos: d.entries.filter(e => e.photo && !e.del).length });
const verPlano = (d, me, P) => P.on ? { ...plano(d.meta, P, ativos(d).length), antigo: d.meta.at < P.on, ate: d.meta.ate || null, uso: usoDe(d), pede: d.meta.pede || null, por: d.meta.por || null, avulso: P.avulso, dias: P.dias, anual: P.anual, evento: P.evento, gente: P.gente, gentee: P.gentee, pix: P.pix, fala: fala(P) } : null;
const fala = P => P.nome ? { email: P.email, zap: P.zap || null } : null;
const publicoP = P => ({ resp: P.nome ? { nome: P.nome, email: P.email } : null, precos: P.on ? { avulso: P.avulso, dias: P.dias, anual: P.anual, evento: P.evento, gente: P.gente, gentee: P.gentee, fala: fala(P), pessoas: P.pessoas, gastos: P.gastos, gastosg: P.gastosg, fotos: P.fotos } : null });
const VEJA = ' Qualquer pessoa do grupo pode liberar para todos.';

function cleanSplit(d, s) {
  const has = id => d.members.some(m => m.id === id) || bad('Alguém da divisão não está no grupo.');
  const ids = a => { if (!Array.isArray(a) || a.length > 340) bad('Divisão inválida.'); const u = [...new Set(a)]; u.forEach(has); return u; };
  const map = (o, max) => { const r = {}; for (const [k, v] of Object.entries(o || {})) { has(k); if (!Number.isInteger(v) || v < 0 || v > max) bad('Divisão inválida.'); if (v) r[k] = v; } return r; };
  if (s?.mode === 'equal') return { mode: 'equal', who: ids(s.who) };
  if (s?.mode === 'parts') return { mode: 'parts', parts: map(s.parts, 99) };
  if (s?.mode === 'exact') return { mode: 'exact', vals: map(s.vals, 100_000_000) };
  if (s?.mode === 'items' && Array.isArray(s.items) && s.items.length <= 80)
    return { mode: 'items', items: s.items.map(i => ({ name: String(i?.name || '').trim().slice(0, 40), cents: cents(i?.cents), who: ids(i?.who) })) };
  bad('Divisão inválida.');
}
// Só quem lançou muda. Se essa pessoa não tem mais conta no grupo, quem administra assume, para nada ficar preso.
const semDono = (d, id) => !d.members.find(m => m.id === id && m.uid && !m.gone), podeEditar = (d, me, e) => e.by === me || (d.meta.admin === me && semDono(d, e.by));
const rotulo = (d, e) => e.kind === 'exp' ? `${e.back ? 'devolução ' : ''}${e.desc} (${brl(e.total)})` : `pagamento de ${nome(d, e.from)} para ${nome(d, e.to)} (${brl(e.total)})`;
const soAdmG = (d, me) => { if (d.meta.admin !== me) throw new Err(403, `Só ${nome(d, d.meta.admin)}, que administra o grupo, pode fazer isso.`); };
const semDireito = (d, q, e) => { throw new Err(403, `Só ${nome(d, e.by)}, que lançou, pode ${q}. Se tiver algo errado, avise em Conversa.`); };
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
    if (!podeEditar(d, me, e)) semDireito(d, 'editar', e);
    if (e.rev !== o.baseRev) throw new Err(409, 'Alguém mudou esse lançamento enquanto você editava. Confira a versão atual e tente de novo.');
    const old = e.total; Object.assign(e, fresh, { rev: e.rev + 1, edited: Date.now(), editedBy: me });
    return nota(e, me, `editou ${rotulo(d, e)}${old !== e.total ? `, antes era ${brl(old)}` : ''}`);
  });
}
const CATS = ['mercado', 'comida', 'bebida', 'casa', 'transporte', 'festa', 'passeio', 'outros'];
// Os dois lados costumam registrar o mesmo Pix. É repetido quando já existe um igual, confirmado há pouco,
// e contar outro faria a dívida passar do zero e virar para o lado de quem recebeu.
const iguais = (d, from, to, total, menos, pend = false) => d.entries.find(e => e.kind === 'pay' && !e.del && !!e.pend === pend && e.id !== menos && doCasal(d, from).includes(e.from) && doCasal(d, to).includes(e.to) && e.total === total && Date.now() - e.at < 7 * DIA);
const falta = (d, from, to) => { const j = J(d); return d.entries.reduce((s, e) => s + entreDois(e, j[to] || to, j[from] || from, j), 0); }; // quanto `from` ainda deve para `to`
const repetido = (d, from, to, total, menos) => falta(d, from, to) < total && iguais(d, from, to, total, menos);
const confirmaPay = (d, me, id, rev, mesmo, outro) => { const alvo = d.entries.find(e => e.id === id), dup = alvo && !outro && (mesmo ? iguais : repetido)(d, alvo.from, alvo.to, alvo.total, id); if (mesmo && !dup) bad('Não achei outro pagamento igual. Confira a lista de acertos.'); return G.change(ekey(d, id), e => {
  if (!e || e.kind !== 'pay') sumiu(); if (e.del) bad('Esse pagamento foi apagado.'); if (!e.pend) return null; if (!doCasal(d, e.to).includes(me)) throw new Err(403, `Só ${doCasal(d, e.to).map(i => nome(d, i)).join(' ou ')} pode confirmar que recebeu.`); if (e.rev !== rev) throw new Err(409, 'Esse pagamento mudou agora há pouco. Confira o valor de novo.');
  delete e.flag; e.rev++; if (dup) { Object.assign(e, { del: Date.now(), delBy: me }); return nota(e, me, `juntou com o pagamento igual que já estava registrado (${brl(e.total)} de ${nome(d, e.from)})`); }
  delete e.pend; return nota(e, me, `confirmou que recebeu ${brl(e.total)} de ${nome(d, e.from)}`);
}).then(() => dup ? { junto: true } : undefined); };
const ALBUM = 300, frase = (v, max, oque) => { const t = arruma(v); if (!t) bad(`Escreva ${oque}.`); if ([...t].length > max) bad(`Ficou longo demais (até ${max} letras).`); return t; };
const semRep = l => { const r = []; for (const x of l.slice(0, 120)) { const t = arruma(x); if (!t) continue; if ([...t].length > 60) bad('Cada opção vai até 60 letras.'); if (!r.some(y => same(y, t))) r.push(t); } return r; };
// só quem criou mexe; se essa pessoa não tem mais conta no grupo, quem administra assume. A opção também é de quem colocou.
const dono = (d, me, q, oque) => { if (!podeEditar(d, me, q)) throw new Err(403, `Só ${nome(d, q.by)}, que criou, pode ${oque}.`); }, donoOp = (d, me, q, x) => { if (!podeEditar(d, me, q) && !podeEditar(d, me, x)) throw new Err(403, `“${x.t}” é de ${nome(d, x.by)}. Só ${nome(d, x.by)} ou ${nome(d, q.by)}, que criou a ${q.tipo}, pode mudar ou tirar.`); };
const sorteia = l => { const r = [...l]; for (let i = r.length - 1; i > 0; i--) { const j = randomInt(i + 1); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const comb = (d, o, fn) => G.change(`${d.meta.id}/q/${uid(o.id)}`, q => { if (!q || q.del) bad('Isso não existe mais.'); return fn(q); });
const ops = {
  'expense.save'(d, me, o, p) {
    aberto(d); if (o.baseRev == null && usoDe(d).gastos >= p.gastos && !d.entries.some(e => e.id === o.id)) semPlano(`Acabaram os ${p.gastos} gastos do plano grátis.${VEJA}`);
    const total = cents(o.total), split = cleanSplit(d, o.split), r = computeShares(total, split); if (r.error) bad(r.error);
    let payers, payer = o.payer;
    if (o.payers) {
      payers = cleanSplit(d, { mode: 'exact', vals: o.payers }).vals; const e = checkPayers(total, payers); if (e) bad(e);
      payer = Object.keys(payers).sort((a, b) => payers[b] - payers[a])[0]; if (Object.keys(payers).length < 2) payers = undefined;
    }
    if (!d.members.some(m => m.id === payer)) bad('Escolha quem pagou.');
    if (o.photo && d.entries.find(e => e.id === o.id)?.photo !== o.photo && usoDe(d).fotos - (d.entries.find(e => e.id === o.id && !e.del)?.photo ? 1 : 0) >= p.fotos) (p.nome === 'gratis' ? semPlano : bad)(`Este grupo já usou as ${p.fotos} fotos do plano.${p.nome === 'gratis' ? VEJA : ''}`);
    // quem já saiu do grupo não pode ganhar dívida nova
    const antes = d.entries.find(e => e.id === o.id), saiu = [...Object.keys(r.shares), payer, ...Object.keys(payers || {})].find(i => d.members.find(m => m.id === i)?.gone && !antes?.shares?.[i] && antes?.payer !== i && !antes?.payers?.[i]); if (saiu) bad(`${nome(d, saiu)} não está mais no grupo.`);
    const fresh = { payers, photo: o.photo ? uid(o.photo) : undefined, back: o.back === true || undefined, obs: String(o.obs || '').trim().slice(0, 200) || undefined, kind: 'exp', desc: texto(o.desc, 'gasto'), cat: CATS.includes(o.cat) ? o.cat : 'outros', date: data(o.date), payer, total, split, shares: r.shares };
    const rec = antes?.rec || (o.rep === true && !fresh.back ? K.sha('rec' + o.id).slice(0, 24) : undefined), { photo, date, ...gasto } = fresh, k = `${d.meta.id}/r/${rec}`, dia = +date.slice(8), velho = d.recs.find(x => x.id === rec);
    return upsert(d, me, o, { ...fresh, rec }).then(async () => {
      if (!rec || !(o.rep === true || (o.adiante === true && velho && !velho.fim))) return; if (velho && !podeEditar(d, me, velho)) return;
      // começa no próximo vencimento: gasto antigo marcado para repetir não enche o grupo de mês passado
      let desde = mesMais(date.slice(0, 7)); if (velho && !velho.fim) desde = velho.desde; else while (noMes(desde, dia) <= hojeBR()) desde = mesMais(desde);
      if (velho) await G.change(k, x => nota({ ...x, gasto, dia, desde, fim: undefined }, me, `mudou a conta que repete: ${fresh.desc} (${brl(total)})`));
      else if (d.recs.filter(x => !x.fim).length < 30) await G.put(k, nota({ id: rec, by: me, at: Date.now(), dia, desde, gasto }, me, `marcou ${fresh.desc} (${brl(total)}) para repetir todo mês`), { onlyIfNew: true });
    });
  },
  'rec.para': (d, me, o) => G.change(`${d.meta.id}/r/${uid(o.id)}`, r => { if (!r || r.fim) return null; if (!podeEditar(d, me, r)) throw new Err(403, `Só ${nome(d, r.by)}, que lançou, pode parar.`); return nota({ ...r, fim: Date.now() }, me, `parou de repetir ${r.gasto.desc}`); }),
  // um toque: põe, troca ou tira a reação. Não muda a versão do gasto, para não atrapalhar quem está editando.
  'entry.react': (d, me, o) => G.change(ekey(d, o.id), e => { if (!e || e.del) sumiu(); if (o.k && !REACOES.includes(o.k)) bad('Reação inválida.'); if ((e.r?.[me] || null) === (o.k || null)) return null; const r = { ...e.r }; if (o.k) r[me] = o.k; else delete r[me]; return { ...e, r }; }),
  // casal: qualquer um dos dois junta ou separa, ou quem administra
  'casal.on'(d, me, o) { const a = member(d, o.a).id, b = member(d, o.b).id; if (a === b) bad('Escolha duas pessoas diferentes.'); if (![a, b, d.meta.admin].includes(me)) throw new Err(403, 'Só um dos dois, ou quem administra, pode juntar.'); return G.change(`${d.meta.id}/meta`, g => { const l = g.casais || []; if (l.some(c => c.includes(a) && c.includes(b))) return null; const t = l.flat().find(i => i === a || i === b); if (t) bad(`${nome(d, t)} já acerta junto com outra pessoa.`); return nota({ ...g, casais: [...l, [a, b]] }, me, `juntou ${nome(d, a)} e ${nome(d, b)} para acertar como casal`); }); },
  'casal.off'(d, me, o) { return G.change(`${d.meta.id}/meta`, g => { const c = (g.casais || []).find(x => x.includes(o.a)); if (!c) return null; if (![...c, g.admin].includes(me)) throw new Err(403, 'Só um dos dois, ou quem administra, pode separar.'); return nota({ ...g, casais: g.casais.filter(x => x !== c) }, me, `separou a conta de ${nome(d, c[0])} e ${nome(d, c[1])}`); }); },
  // foto do grupo: a imagem já subiu (grande e miniatura). Trocar ou tirar apaga a antiga de verdade.
  async 'group.foto'(d, me, o) {
    soAdmG(d, me); const id = o.id == null ? null : uid(o.id), velha = d.meta.capa; if (id === (velha || null)) return; if (id && (id.length > 38 || d.fotos.some(f => f.id === id) || d.entries.some(e => e.photo === id))) bad('Foto inválida.');
    if (id) for (const x of [id, id + '-m']) if (!await photos().getMetadata(`${d.meta.id}/${x}`)) bad('A foto não chegou ao servidor. Tente de novo.');
    await G.change(`${d.meta.id}/meta`, g => nota({ ...g, capa: id }, me, id ? 'trocou a foto do grupo' : 'tirou a foto do grupo')); if (velha) for (const x of [velha, velha + '-m']) await apagaFoto(`${d.meta.id}/${x}`);
  },
  'group.teto'(d, me, o) { soAdmG(d, me); const v = o.v == null ? null : cents(o.v); return G.change(`${d.meta.id}/meta`, g => (g.limite || null) === v ? null : nota({ ...g, limite: v }, me, v ? `pôs um teto de ${brl(v)} no grupo` : 'tirou o teto do grupo')); },
  // traz gente de outro grupo em que os dois já estão. Quem tem conta entra direto, sem convite.
  async 'member.traz'(d, me, o, p, u) {
    soAdmG(d, me); const l = await daqui(u, o.de, o.quem), fora = []; let n = 0;
    for (const x of l) { if (x.uid && ativos(d).some(m => m.uid === x.uid)) continue; try { await poeTrazido(d, me, x, p); n++; } catch (e) { if (!(e instanceof Err)) throw e; fora.push({ name: x.name, por: e.message }); } } if (!n && fora.length) bad(`Ninguém entrou. ${fora[0].por}`); return { fora };
  },
  'pay.save'(d, me, o) {
    member(d, o.from); member(d, o.to); if (o.from === o.to) bad('Escolha duas pessoas diferentes.');
    const cred = d.members.find(m => m.id === o.to), pend = doCasal(d, o.from).includes(me) && !doCasal(d, o.to).includes(me) && doCasal(d, o.to).some(i => d.members.find(m => m.id === i)?.uid); // quem deve avisa; quem recebe confirma
    if (![...doCasal(d, o.from), ...doCasal(d, o.to), d.meta.admin].includes(me)) throw new Err(403, `Só ${nome(d, o.from)} ou ${nome(d, o.to)} pode registrar esse pagamento.`);
    if (o.baseRev == null && !d.entries.some(e => e.id === o.id)) {
      cents(o.total); data(o.date);
      // quem recebe marcou "Já foi pago" e o aviso de quem pagou já estava lá: é o mesmo dinheiro, então confirma o aviso
      const av = doCasal(d, o.to).includes(me) && d.entries.find(e => e.kind === 'pay' && !e.del && e.pend && doCasal(d, o.from).includes(e.from) && doCasal(d, o.to).includes(e.to) && e.total === o.total);
      if (av) return confirmaPay(d, me, av.id, av.rev).then(() => ({ junto: true }));
      if (repetido(d, o.from, o.to, o.total) || (doCasal(d, o.from).includes(me) && falta(d, o.from, o.to) < 2 * o.total && iguais(d, o.from, o.to, o.total, null, true))) return { junto: true };
    }
    return upsert(d, me, o, { kind: 'pay', from: o.from, to: o.to, total: cents(o.total), date: data(o.date), pend: pend || undefined });
  },
  'pay.ok': (d, me, o) => confirmaPay(d, me, o.id, o.rev, o.mesmo === true, o.outro === true),
  'entry.delete': (d, me, o) => G.change(ekey(d, o.id), e => {
    if (!e) sumiu(); if (e.del) return null; if (e.kind === 'exp') aberto(d); if (!podeEditar(d, me, e)) semDireito(d, 'apagar', e);
    Object.assign(e, { del: Date.now(), delBy: me, rev: e.rev + 1 }); return nota(e, me, `apagou ${rotulo(d, e)}`);
  }),
  // restaurar conta como gasto novo, senão apagar e restaurar driblava o limite
  'entry.restore': (d, me, o, p) => G.change(ekey(d, o.id), e => {
    if (!e) sumiu(); if (!e.del) return null; if (e.kind === 'exp') aberto(d); if (!podeEditar(d, me, e)) semDireito(d, 'restaurar', e); if (e.kind === 'exp' && usoDe(d).gastos >= p.gastos) semPlano(`O grupo está no limite de ${p.gastos} gastos do plano grátis.${VEJA}`);
    delete e.del; delete e.delBy; e.rev++; return nota(e, me, `restaurou ${rotulo(d, e)}`);
  }),
  // Conversa em cada lançamento. "Tem erro" acende um aviso para todos até alguém resolver.
  'entry.comment': (d, me, o) => G.change(ekey(d, o.id), e => {
    if (!e) sumiu(); const txt = String(o.text || '').replace(/\s+/g, ' ').trim(); if (!txt) bad('Escreva o comentário.'); if ([...txt].length > 200) bad('O comentário está longo demais (até 200 letras).');
    e.com = [...(e.com || []), { by: me, t: Date.now(), txt, ...(o.flag === true && { flag: true }) }].slice(-100); if (o.flag === true) { e.flag = { by: me, t: Date.now() }; nota(e, me, `avisou que tem erro em ${rotulo(d, e)}`); } return e;
  }),
  'entry.solve': (d, me, o) => G.change(ekey(d, o.id), e => { if (!e) sumiu(); if (!e.flag) return null; if (e.flag.by !== me && !podeEditar(d, me, e)) semDireito(d, 'marcar como resolvido', e); delete e.flag; return nota(e, me, `marcou como resolvido: ${rotulo(d, e)}`); }),
  async 'member.add'(d, me, o, p) {
    const n = livre(d, o.name); if (ativos(d).length >= p.pessoas || d.members.length >= 340) bad(`Este grupo vai até ${p.pessoas} pessoas.${p.nivel || p.nome === 'gratis' ? (p.nivel === 'evento' || p.nivel === 'medida' ? ' Para um grupo maior, fale com a gente.' : ' O passe Evento cabe mais gente.') : ''}`);
    const m = { id: rid(6), name: n, color: d.members.length % CORES, pix: null, uid: null, at: Date.now() };
    await G.put(`${d.meta.id}/a/${m.id}`, convite()); await G.put(mkey(d, m.id), nota(m, me, `adicionou ${n} ao grupo`), { onlyIfNew: true });
  },
  // Vários de uma vez. Nome repetido ou estranho não derruba os outros: volta na lista do que faltou.
  async 'member.addn'(d, me, o, p) {
    if (!Array.isArray(o.names) || !o.names.length || o.names.length > 100) bad('Mande de 1 a 100 nomes.'); const fora = [], novos = [];
    for (const x of o.names) try { const n = livre(d, x); if (ativos(d).length >= p.pessoas || d.members.length >= 340) bad(`o grupo vai até ${p.pessoas} pessoas`); const m = { id: rid(6), name: n, color: d.members.length % CORES, pix: null, uid: null, at: Date.now() + novos.length }; novos.push(m); d.members.push(m); } catch (e) { if (!(e instanceof Err)) throw e; fora.push({ name: String(x).slice(0, 24), por: e.message }); }
    if (!novos.length) bad(`Ninguém foi adicionado. ${fora[0].por}`);
    await Promise.all(novos.flatMap(m => [G.put(`${d.meta.id}/a/${m.id}`, convite()), G.put(mkey(d, m.id), nota(m, me, `adicionou ${m.name} ao grupo`), { onlyIfNew: true })])); return { fora };
  },
  // Link do grupo: um só para todo mundo. Vale 7 dias, dá para trocar ou desligar.
  async 'link.on'(d, me, o) { soAdmG(d, me); const l = o.novo ? null : linkVale(d); await G.put(`${d.meta.id}/a/link`, { t: l?.t || rid(20), exp: Date.now() + 7 * DIA, aprova: o.aprova !== false }); },
  async 'link.off'(d, me) { soAdmG(d, me); await live().delete(`${d.meta.id}/a/link`); },
  async 'ped.ok'(d, me, o, p) {
    soAdmG(d, me); const q = d.ped.find(x => idPed(x) === o.id) || bad('Esse pedido não existe mais.'), key = `${d.meta.id}/p/${q.uid}`, c = await C.get('acc/' + q.uid);
    if (!c || c.deleted || c.blocked) { await live().delete(key); bad('Essa conta não existe mais.'); }
    await poe(d, c, q, p); await live().delete(key);
  },
  async 'ped.no'(d, me, o) { soAdmG(d, me); const q = d.ped.find(x => idPed(x) === o.id); if (q) await live().delete(`${d.meta.id}/p/${q.uid}`); },
  'member.rename'(d, me, o) { if (o.id !== me) soAdmG(d, me); member(d, o.id); const n = livre(d, o.name, o.id); return G.change(mkey(d, o.id), m => { const was = m.name; if (was === n) return null; m.name = n; return nota(m, me, `mudou o nome de ${was} para ${n}`); }); },
  async 'member.invite'(d, me, o) { soAdmG(d, me); const m = member(d, o.id); if (m.uid) bad(`${m.name} já entrou.`); await G.put(`${d.meta.id}/a/${m.id}`, convite()); },
  // Solta a pessoa da conta (entrou no lugar errado, trocou de conta) e gera outro convite
  async 'member.unlink'(d, me, o) {
    soAdmG(d, me); const m = member(d, o.id); if (m.id === me) bad('Você não pode se desligar por aqui.'); if (!m.uid) return;
    await C.change(`mem/${m.uid}/${d.meta.id}`, x => x && { ...x, left: Date.now() });
    await G.change(mkey(d, m.id), x => nota({ ...x, uid: null, pix: null, pixAt: null, foto: null }, me, `desligou a conta de ${m.name} do grupo`)); await G.put(`${d.meta.id}/a/${m.id}`, convite());
  },
  async 'member.remove'(d, me, o) {
    soAdmG(d, me); const m = member(d, o.id); if (m.id === me) bad('Quem administra não pode sair do grupo. Passe a administração antes.');
    if (d.entries.some(e => !e.del && ([e.payer, e.from, e.to].includes(m.id) || e.payers?.[m.id] || e.shares?.[m.id]))) bad(`${m.name} está em algum lançamento, então não dá para remover sem bagunçar a conta.`);
    if (m.uid) await C.change(`mem/${m.uid}/${d.meta.id}`, x => x && { ...x, left: Date.now() });
    await G.change(mkey(d, m.id), x => nota({ ...x, uid: null, pix: null, foto: null, gone: Date.now() }, me, `removeu ${m.name} do grupo`));
  },
  async 'member.leave'(d, me) {
    if (d.meta.admin === me) bad('Você administra o grupo. Passe a administração para alguém antes de sair.');
    if (saldo(d, me) !== 0) bad('Você ainda tem conta em aberto aqui. Acerte antes de sair.');
    const m = member(d, me); await C.change(`mem/${m.uid}/${d.meta.id}`, x => x && { ...x, left: Date.now() });
    await G.change(mkey(d, me), x => nota({ ...x, uid: null, pix: null, pixAt: null, foto: null }, me, 'saiu do grupo'));
  },
  'group.rename'(d, me, o) { soAdmG(d, me); const n = texto(o.name, 'grupo'); return G.change(`${d.meta.id}/meta`, g => nota({ ...g, name: n }, me, `mudou o nome do grupo para ${n}`)); },
  'group.info'(d, me, o) { soAdmG(d, me); if (!['role', 'viagem', 'casa'].includes(o.tipo)) bad('Tipo de grupo inválido.'); let ini, fim; if (o.tipo === 'viagem' && (o.ini || o.fim)) { ini = data(o.ini); fim = data(o.fim); if (fim < ini) bad('A volta não pode ser antes da ida.'); } return G.change(`${d.meta.id}/meta`, g => nota({ ...g, tipo: o.tipo, ini, fim }, me, 'mudou o tipo ou as datas do grupo')); },
  // Qualquer pessoa do grupo paga. O grupo é liberado na hora por 24 h, uma vez só, enquanto o Pix é conferido.
  async 'plan.ask'(d, me, o) { const P = await cobrando(); if (!P.on || !P.pix) bad('Os planos não estão ligados.'); if (!['avulso', 'anual', 'evento'].includes(o.k)) bad('Plano inválido.'); if (d.meta.pede) bad('Você já avisou. Falta a gente conferir o Pix.'); return G.change(`${d.meta.id}/meta`, g => g.pede ? null : nota({ ...g, pede: { k: o.k, t: Date.now(), v: P[o.k], by: me, base: g.ate || 0, nivel: g.nivel || null }, ...(!g.prov && { prov: Date.now(), nivel: subir(g, o.k), ate: Math.max(g.ate || 0, Date.now() + DIA) }) }, me, 'avisou que pagou o plano completo')); },
  'group.admin'(d, me, o) { soAdmG(d, me); const m = member(d, o.id); if (!m.uid) bad(`${m.name} ainda não entrou no app.`); return G.change(`${d.meta.id}/meta`, g => { if (g.admin !== me) soAdmG(d, null); return nota({ ...g, admin: m.id }, me, `passou a administração para ${m.name}`); }); },
  // ---- álbum do rolê: a imagem já subiu (inteira e miniatura), aqui entra só o registro
  async 'foto.add'(d, me, o) {
    const id = uid(o.id), k = `${d.meta.id}/f/${id}`, n = v => { if (!Number.isInteger(v) || v < 1 || v > 6000) bad('Foto inválida.'); return v; }, dt = Number.isInteger(o.dt) && o.dt > 9e11 && o.dt < Date.now() + DIA ? o.dt : Date.now();
    if (d.fotos.some(f => f.id === id)) return; if (d.fotos.filter(f => !f.del).length >= ALBUM) bad(`O álbum vai até ${ALBUM} fotos. Apague alguma para colocar outra.`);
    for (const x of [id, id + '-m']) if (!await photos().getMetadata(`${d.meta.id}/${uid(x)}`)) bad('A foto não chegou ao servidor. Tente de novo.');
    await G.put(k, { id, by: me, at: Date.now(), dt, w: n(o.w), h: n(o.h), l: {} }, { onlyIfNew: true });
  },
  'foto.like': (d, me, o) => G.change(`${d.meta.id}/f/${uid(o.id)}`, f => { if (!f || f.del) bad('Essa foto não está mais no álbum.'); if (!!f.l?.[me] === (o.on === true)) return null; const l = { ...f.l }; if (o.on === true) l[me] = Date.now(); else delete l[me]; return { ...f, l }; }),
  async 'foto.del'(d, me, o) {
    const id = uid(o.id), f = d.fotos.find(x => x.id === id && !x.del); if (!f) return; if (f.by !== me && d.meta.admin !== me) throw new Err(403, `Só ${nome(d, f.by)}, que colocou, ou quem administra pode apagar.`);
    await G.change(`${d.meta.id}/f/${id}`, x => ({ id, by: x.by, at: x.at, del: Date.now(), delBy: me })); for (const x of [id, id + '-m']) await apagaFoto(`${d.meta.id}/${x}`);
  },
  // ---- combinados: enquete e lista moram no mesmo lugar
  'comb.nova'(d, me, o) {
    const id = uid(o.id), t = frase(o.titulo, 80, 'o título'); if (d.comb.some(q => q.id === id)) return; if (d.comb.filter(q => !q.del).length >= 60) bad('Já tem muita enquete e lista aqui. Apague as antigas.');
    if (o.tipo === 'sorteio') {
      const quem = [...new Set(Array.isArray(o.quem) ? o.quem : [])]; quem.forEach(i => member(d, i)); if (quem.length < 2) bad('Escolha pelo menos duas pessoas.'); const n = Number.isInteger(o.n) ? o.n : 1; if (n < 1 || n > quem.length) bad('Quantidade inválida.'); const res = sorteia(quem).slice(0, n);
      return G.put(`${d.meta.id}/q/${id}`, nota({ id, tipo: 'sorteio', by: me, at: Date.now(), titulo: t, ops: [], quem, n, res, t: Date.now() }, me, `sorteou ${t}: ${res.map(i => nome(d, i)).join(', ')}`), { onlyIfNew: true });
    }
    if (!['enquete', 'lista'].includes(o.tipo)) bad('Tipo inválido.'); if (!Array.isArray(o.ops)) bad('Opções inválidas.'); const ops = semRep(o.ops); if (o.tipo === 'enquete' && ops.length < 2) bad('Coloque pelo menos duas opções diferentes.'); if (ops.length > (o.tipo === 'enquete' ? 12 : 100)) bad('Tem opção demais.');
    return G.put(`${d.meta.id}/q/${id}`, nota({ id, tipo: o.tipo, by: me, at: Date.now(), titulo: t, ops: ops.map(x => ({ id: rid(6), t: x, by: me })), ...(o.tipo === 'enquete' && { multi: o.multi === true, votos: {} }) }, me, `criou a ${o.tipo} ${t}`), { onlyIfNew: true });
  },
  // sorteia de novo: o resultado de antes continua aparecendo, para ninguém ficar tentando até dar o que quer
  'sor.denovo': (d, me, o) => comb(d, o, q => { if (q.tipo !== 'sorteio') bad('Isso não é um sorteio.'); dono(d, me, q, 'sortear de novo'); const quem = q.quem.filter(i => ativos(d).some(m => m.id === i)); if (quem.length < 2) bad('Sobrou pouca gente para sortear.'); const res = sorteia(quem).slice(0, Math.min(q.n, quem.length)); return nota({ ...q, quem, res, t: Date.now(), antes: [q.res, ...(q.antes || [])].slice(0, 5) }, me, `sorteou de novo ${q.titulo}: ${res.map(i => nome(d, i)).join(', ')}`); }),
  // o que ninguém pegou da lista é dividido no sorteio, começando por quem está com menos coisa
  'lis.sorteia': (d, me, o) => comb(d, o, q => { if (q.tipo !== 'lista') bad('Isso não é uma lista.'); const livres = sorteia(q.ops.filter(x => !x.ok && !x.q)); if (!livres.length) bad('Tudo já tem dono.'); const g = sorteia(ativos(d).map(m => m.id)), c = Object.fromEntries(g.map(i => [i, q.ops.filter(x => x.q === i).length])), vai = {}; for (const x of livres) { const i = g.reduce((a, b) => c[b] < c[a] ? b : a); c[i]++; vai[x.id] = i; } return nota({ ...q, ops: q.ops.map(x => vai[x.id] ? { ...x, q: vai[x.id] } : x) }, me, `sorteou quem fica com o que faltava em ${q.titulo}`); }),
  'comb.mais': (d, me, o) => comb(d, o, q => { if (q.tipo === 'sorteio') bad('Isso é um sorteio.'); if (q.fim) bad('Essa enquete já acabou.'); const n = semRep(Array.isArray(o.ops) ? o.ops : [o.ops]).filter(x => !q.ops.some(y => same(y.t, x))); if (!n.length) bad('Isso já está aqui.'); if (q.ops.length + n.length > (q.tipo === 'enquete' ? 12 : 100)) bad('Chegou no limite de opções.'); return { ...q, ops: [...q.ops, ...n.map(t => ({ id: rid(6), t, by: me }))] }; }),
  'enq.voto': (d, me, o) => comb(d, o, q => { if (q.tipo !== 'enquete') bad('Isso não é uma enquete.'); if (q.fim) bad('Essa enquete já acabou.'); const v = [...new Set(Array.isArray(o.v) ? o.v : [])].filter(x => q.ops.some(y => y.id === x)); if (v.length > 1 && !q.multi) bad('Aqui só dá para escolher uma.'); const votos = { ...q.votos }; if (v.length) votos[me] = v; else delete votos[me]; return { ...q, votos }; }),
  'enq.fim': (d, me, o) => comb(d, o, q => { if (q.tipo !== 'enquete') bad('Isso não é uma enquete.'); dono(d, me, q, 'encerrar'); return !!q.fim === (o.on === true) ? null : nota({ ...q, fim: o.on === true ? Date.now() : undefined }, me, `${o.on === true ? 'encerrou' : 'reabriu'} a enquete ${q.titulo}`); }),
  // lista: qualquer um pega, risca ou tira
  'lis.item': (d, me, o) => comb(d, o, q => { const i = q.ops.findIndex(x => x.id === o.i); if (q.tipo !== 'lista' || i < 0) bad('Esse item não está mais na lista.'); const x = { ...q.ops[i] }; if (o.tira === true) donoOp(d, me, q, x); if (o.tira === true) return { ...q, ops: q.ops.filter((_, k) => k !== i) }; if (typeof o.pego === 'boolean') { if (o.pego && x.q && x.q !== me) bad(`${nome(d, x.q)} já pegou esse.`); if (o.pego) x.q = me; else delete x.q; } if (typeof o.ok === 'boolean') { if (o.ok) x.ok = me; else delete x.ok; } return { ...q, ops: q.ops.map((y, k) => k === i ? x : y) }; }),
  // edita de uma vez: título, opções que mudaram e opções que saíram
  'comb.edita': (d, me, o) => comb(d, o, q => {
    const n = structuredClone(q), mud = Array.isArray(o.ops) ? o.ops.slice(0, 100) : [], tira = Array.isArray(o.tira) ? o.tira.slice(0, 100) : []; if (q.fim) bad('Essa enquete já acabou. Reabra para editar.');
    if (o.titulo !== undefined && arruma(o.titulo) !== q.titulo) { dono(d, me, q, 'mudar o título'); n.titulo = frase(o.titulo, 80, 'o título'); }
    for (const i of tira) { const x = q.ops.find(y => y.id === i); if (!x) continue; donoOp(d, me, q, x); n.ops = n.ops.filter(y => y.id !== i); for (const m of Object.keys(n.votos || {})) { n.votos[m] = n.votos[m].filter(y => y !== i); if (!n.votos[m].length) delete n.votos[m]; } }
    for (const { id: i, t } of mud) { const x = n.ops.find(y => y.id === i), v = arruma(t); if (!x || v === x.t) continue; donoOp(d, me, q, x); if (!v) bad('A opção ficou vazia. Para tirar, use o X.'); if ([...v].length > 60) bad('Cada opção vai até 60 letras.'); if (Object.entries(q.votos || {}).some(([m, l]) => m !== me && l.includes(i))) bad(`Já votaram em “${x.t}”. Tire essa opção e ponha outra, para o voto de ninguém mudar sozinho.`); x.t = v; }
    if (n.ops.some((a, k) => n.ops.findIndex(b => same(a.t, b.t)) !== k)) bad('Tem duas opções iguais.'); if (q.tipo === 'enquete' && n.ops.length < 2) bad('A enquete precisa de pelo menos duas opções.');
    return JSON.stringify(n) === JSON.stringify(q) ? null : nota(n, me, `editou a ${q.tipo} ${n.titulo}`);
  }),
  'comb.del': (d, me, o) => comb(d, o, q => { dono(d, me, q, 'apagar'); return nota({ ...q, del: Date.now(), delBy: me }, me, `apagou a ${q.tipo} ${q.titulo}`); }),
  // sorteio dos títulos da retrospectiva: um número só, para todo mundo do grupo ver os mesmos
  'retro.sorte': d => G.change(`${d.meta.id}/meta`, g => ({ ...g, sorte: ((g.sorte || 0) + 1) % 1e6 })),
  'group.close'(d, me, o) { soAdmG(d, me); return G.change(`${d.meta.id}/meta`, g => nota({ ...g, closed: o.on ? Date.now() : null, ...(!o.on && { reab: hojeBR() }) }, me, o.on ? 'encerrou o grupo' : 'reabriu o grupo')); },
};
const COM_SENHA = new Set(['group.admin', 'member.unlink']);

// Liga uma conta a um lugar do grupo. O registro mem/ é a trava: a mesma conta nunca ocupa dois lugares.
async function poe(d, c, { mid, name }, p) {
  const gid = d.meta.id; if (ativos(d).some(m => m.uid === c.id)) bad('Essa pessoa já está no grupo.');
  let m = mid ? member(d, mid) : null; if (m?.uid) bad(`Alguém já entrou como ${m.name}.`);
  if (!m) { const n = livre(d, name); if (ativos(d).length >= p.pessoas || d.members.length >= 340) bad(`Este grupo vai até ${p.pessoas} pessoas.${p.nivel || p.nome === 'gratis' ? (p.nivel === 'evento' || p.nivel === 'medida' ? ' Para um grupo maior, fale com a gente.' : ' O passe Evento cabe mais gente.') : ''}`); m = { id: rid(6), name: n, color: d.members.length % CORES, at: Date.now(), novo: true }; }
  let ok; const mem = `mem/${c.id}/${gid}`; await C.change(mem, x => { ok = !x || !!x.left; return ok ? { mid: m.id, at: Date.now() } : null; }); if (!ok) bad('Essa pessoa já está no grupo.');
  const dados = { uid: c.id, pix: c.pix || null, pixAt: c.pixAt || null, foto: c.foto || null };
  try {
    if (m.novo) { const { novo, ...x } = m; await G.put(mkey(d, m.id), nota({ ...x, ...dados }, m.id, 'entrou pelo link do grupo'), { onlyIfNew: true }); }
    else await G.change(mkey(d, m.id), x => { if (!x || x.uid || x.gone) throw new Err(409, 'Alguém já entrou nesse lugar.'); return nota({ ...x, ...dados }, m.id, 'entrou pelo link do grupo'); });
  } catch (e) { await C.change(mem, x => ({ ...x, left: Date.now() })); throw e; }
  if (!m.novo) await live().delete(`${gid}/a/${m.id}`); // o convite individual morre junto
}
// gente de um grupo em que eu também estou
async function daqui(u, gid, quem) { const s = await load(String(gid || '')); if (!ativos(s).some(m => m.uid === u.id)) naoAchei(); return [...new Set(Array.isArray(quem) ? quem.slice(0, 100) : [])].map(i => ativos(s).find(m => m.id === i)).filter(m => m && m.uid !== u.id); }
async function poeTrazido(d, me, x, p) {
  const c = x.uid ? await C.get('acc/' + x.uid) : null, conta = c && !c.deleted && !c.blocked && (await K.grupos(c.id)).length < 30 ? c : null, n = livre(d, x.name); if (ativos(d).length >= p.pessoas || d.members.length >= 340) bad(`Este grupo vai até ${p.pessoas} pessoas.`);
  const m = { id: rid(6), name: n, color: d.members.length % CORES, pix: null, uid: null, at: Date.now() + d.members.length, ...(conta && { uid: c.id, pix: c.pix || null, pixAt: c.pixAt || null, foto: c.foto || null }) }, mem = `mem/${c?.id}/${d.meta.id}`;
  if (conta) { let ok; await C.change(mem, y => { ok = !y || !!y.left; return ok ? { mid: m.id, at: Date.now() } : null; }); if (!ok) return; } else await G.put(`${d.meta.id}/a/${m.id}`, convite());
  await G.put(mkey(d, m.id), nota(m, me, `trouxe ${n} de outro grupo`), { onlyIfNew: true }); d.members.push(m);
}
async function entraNoGrupo(ctx, u, gid, inv) {
  const d = await load(gid), m = porConvite(d, inv); if (!m) throw new Err(404, `Esse convite não vale mais. Peça outro para quem administra o grupo.`);
  if (ativos(d).some(x => x.uid === u.id)) bad(`Você já está nesse grupo como ${ativos(d).find(x => x.uid === u.id).name}.`);
  await G.change(`${gid}/a/${m.id}`, a => { if (a?.inv !== inv || !vale(a)) throw new Err(409, 'Esse convite acabou de ser usado em outro celular.'); return { usado: Date.now(), por: u.id }; });
  await G.change(`${gid}/m/${m.id}`, x => { if (x.uid) throw new Err(409, 'Alguém já entrou nesse lugar.'); return nota({ ...x, uid: u.id, pix: u.pix || null, pixAt: u.pixAt || null, foto: u.foto || null }, m.id, 'entrou no grupo'); });
  await C.put(`mem/${u.id}/${gid}`, { mid: m.id, at: Date.now() });
}
// pagamento para confirmar, voto que falta e pedido para entrar
const esperam = (d, me) => d.entries.filter(e => e.kind === 'pay' && e.pend && !e.del && doCasal(d, e.to).includes(me)).length + d.comb.filter(q => q.tipo === 'enquete' && !q.del && !q.fim && !q.votos?.[me]).length + (d.meta.admin === me ? d.ped.length : 0);
const meusGrupos = async u => (await Promise.all((await K.grupos(u.id)).map(async g => { const d = await abreGrupo(g.gid); return d && { id: g.gid, name: d.meta.name, foto: d.meta.capa || null, closed: !!d.meta.closed, people: ativos(d).length, bal: saldo(d, g.mid), fazer: esperam(d, g.mid) }; }))).filter(Boolean).sort((a, b) => a.closed - b.closed || a.name.localeCompare(b.name));
const euTudo = async u => ({ user: K.publico(u), groups: await meusGrupos(u), ...publicoP(await cobrando()) });

// ---------- administração do app: conta, acesso e números. Não mostra gasto de grupo nenhum.
async function painelAdm() {
  const [accs, mems, sess, logs, grps, c] = await Promise.all([lerTodos(contas, await listar(contas, 'acc/')), lerTodos(contas, await listar(contas, 'mem/')), lerTodos(contas, await listar(contas, 'sess/')), listar(contas, 'log/'), listar(live, ''), K.cfg()]), P = await cobrando();
  const n = Date.now(), por = {}, gs = {};
  for (const [k, m] of mems) if (!m.left) (por[k.split('/')[1]] ||= { g: 0, d: 0, seen: 0 }).g++;
  for (const [k, s] of sess) if (s.exp > n) { const p = por[k.split('/')[1]] ||= { g: 0, d: 0, seen: 0 }; p.d++; p.seen = Math.max(p.seen, s.seen); }
  for (const k of grps) { const [g, t] = k.split('/'), o = gs[g] ||= { people: 0, entries: 0 }; if (t === 'm') o.people++; if (t === 'e') o.entries++; }
  const metas = await lerTodos(live, Object.keys(gs).map(g => g + '/meta'));
  return {
    open: c.open, plan: P, now: n,
    users: accs.map(([, u]) => u).filter(u => !u.deleted).map(u => ({ id: u.id, name: u.name, about: u.about, email: u.email, role: u.role, blocked: !!u.blocked, pede: u.pede || null, at: u.at, groups: por[u.id]?.g || 0, devices: por[u.id]?.d || 0, seen: por[u.id]?.seen || null })).sort((a, b) => (b.seen || b.at) - (a.seen || a.at)),
    groups: metas.map(([k, m]) => ({ id: m.id, name: m.name, at: m.at, closed: !!m.closed, plano: plano(m, P).nome, antigo: !!P.on && m.at < P.on, ate: m.ate || null, pede: m.pede || null, ...gs[m.id] })).sort((a, b) => b.at - a.at),
    events: (await lerTodos(contas, logs.sort().slice(0, 150))).map(([, e]) => e),
  };
}
const adm = {
  async 'user.link'(ctx, u, a) { const t = await K.novoLink(a.id); await K.evento(ctx, 'adm', `gerou link de senha nova para ${a.name}`, u); return { token: t, name: a.name }; },
  async 'user.logout'(ctx, u, a) { await K.derruba(a.id); await K.evento(ctx, 'adm', `desconectou ${a.name} de todos os aparelhos`, u); },
  async 'user.block'(ctx, u, a, o) { await C.change('acc/' + a.id, x => ({ ...x, blocked: o.on ? Date.now() : null })); if (o.on) await K.derruba(a.id); await K.evento(ctx, 'adm', `${o.on ? 'bloqueou' : 'desbloqueou'} ${a.name}`, u); },
  async 'user.role'(ctx, u, a, o) { await C.change('acc/' + a.id, x => ({ ...x, role: o.on ? 'admin' : 'user' })); await K.derruba(a.id); await K.evento(ctx, 'adm', `${o.on ? 'deu' : 'tirou'} administração ${o.on ? 'para' : 'de'} ${a.name}`, u); },
  'user.delete': (ctx, u, a) => K.apagaConta(ctx, a, u),
};

const FOTO = { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" };
const lerJpeg = async (req, max) => { const x = await req.arrayBuffer(), h = new Uint8Array(x, 0, Math.min(3, x.byteLength)); if (x.byteLength > max) bad('A foto ficou grande demais.'); if (h[0] !== 0xff || h[1] !== 0xd8 || h[2] !== 0xff) bad('Envie uma foto.'); return x; };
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
    mesmaOrigem(req, url); if (+(req.headers.get('content-length') || 0) > 2_100_000) throw new Err(413, 'Conteúdo grande demais.');
    if (p[2] !== 'photo') { if (!CHAVE_JSON(req)) bad('Formato inválido.'); const raw = await req.text(); if (raw.length > 100_000) bad('Conteúdo grande demais.'); try { b = JSON.parse(raw); } catch { bad('Formato inválido.'); } if (!b || typeof b !== 'object' || Array.isArray(b)) bad('Formato inválido.'); }
  }
  // o site público pergunta isto; fica em cache para não gastar função a cada visita
  if (rota === 'precos' && !post) { const { resp, ...x } = publicoP(await cobrando()); return json({ open: (await K.cfg()).open, ...x }, 200, { 'cache-control': 'public, max-age=300', 'netlify-cdn-cache-control': 'public, s-maxage=600' }); }
  const u = await K.quem(req);

  // ----- entrar e criar conta
  if (rota === 'me' && !post) { if (u) return json(await euTudo(u)); const c = await K.cfg(); return json({ anon: true, setup: c.setup, open: c.open, ...publicoP(await cobrando()) }); }
  if (rota === 'auth/setup' && post) { const n = await K.primeiroAdm(ctx, b); return json({ ...await euTudo(n), code: await K.novoCodigo(ctx, n) }, 201, await K.sessao(ctx, n)); }
  if (rota === 'auth/login' && post) { const n = await K.entra(ctx, b); if (u) await contas().delete(u.key); return json(await euTudo(n), 200, await K.sessao(ctx, n)); }
  if (rota === 'auth/ask' && post) { await K.pedeAcesso(ctx, b.email); return json({ ok: true }); }
  if (rota === 'auth/recover' && post) { const n = await K.recupera(ctx, b); return json({ ...await euTudo(n), code: await K.novoCodigo(ctx, n) }, 200, await K.sessao(ctx, n)); }
  if (rota === 'auth/link') {
    await K.limite('link-' + ctx.ip, 30, 60 * MIN); if (!post) { const n = await K.verLink(url.searchParams.get('t')); return json({ name: n.name, email: n.email }); }
    const n = await K.usaLink(ctx, b.token, b.password); return json(await euTudo(n), 200, await K.sessao(ctx, n));
  }
  if (rota === 'auth/signup' && post) {
    // no evento, todo mundo cria conta no mesmo wi-fi: com link válido o limite é por grupo, não por endereço
    if (b.link) { if (!porLink(await load(String(b.gid || '')), b.link)) throw new Err(404, 'Esse link não vale mais. Peça outro no grupo.'); await K.limite('criarg-' + b.gid, 600, 60 * MIN, undefined, 20); }
    else await K.limite('criar-' + ctx.ip, 40, 60 * MIN);
    if (b.link) { /* conferido acima */ } else if (b.inv) { if (!porConvite(await load(String(b.gid || '')), b.inv)) throw new Err(404, 'Esse convite não vale mais. Peça outro para quem administra o grupo.'); }
    else if (!(await K.cfg()).open) throw new Err(403, 'O cadastro é só por convite.');
    const n = await K.criaConta(ctx, b); if (b.inv && !b.link) await entraNoGrupo(ctx, n, b.gid, b.inv);
    return json(await euTudo(n), 201, await K.sessao(ctx, n));
  }

  // ----- quem chega num grupo sem ser dele
  if (p[0] === 'g' && !p[2] && !post) {
    const inv = url.searchParams.get('inv'), lk = url.searchParams.get('link'); if (inv || lk) await K.limite('conv-' + ctx.ip, 1600, 60 * MIN, undefined, 20); const d = await load(p[1]).catch(e => { if (e.status === 404 && !u) return null; throw e; }), m = u && d && ativos(d).find(x => x.uid === u.id);
    if (m) { if (!inv && !lk && url.searchParams.get('v') === d.v) return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } }); return json(view(d, m.id, u, await cobrando())); }
    const l = d && porLink(d, lk);
    // link do grupo: sem conta, só o nome do grupo. Os nomes de quem falta entrar só para quem já entrou na própria conta.
    if (l) { const p = u && d.ped.find(x => x.uid === u.id); return json({ locked: true, user: u ? { name: u.name, email: u.email } : null, name: d.meta.name, link: { aprova: l.aprova, adm: nome(d, d.meta.admin) }, ...(u && { nomes: ativos(d).filter(x => !x.uid).map(x => ({ id: x.id, name: x.name, color: x.color })), pedido: p ? { name: p.mid ? nome(d, p.mid) : p.name } : null }) }); }
    if (u && d && !inv && d.ped.some(x => x.uid === u.id)) { const p = d.ped.find(x => x.uid === u.id); return json({ locked: true, user: { name: u.name, email: u.email }, name: d.meta.name, link: { aprova: true, adm: nome(d, d.meta.admin) }, nomes: [], pedido: { name: p.mid ? nome(d, p.mid) : p.name } }); }
    const w = d && porConvite(d, inv); // sem convite válido, nem o nome do grupo aparece
    return json({ locked: true, user: u ? { name: u.name, email: u.email } : null, badInv: !!(inv || lk) && !w, ...(w && { name: d.meta.name, who: { id: w.id, name: w.name, color: w.color }, conta: resumo(d, w.id) }) });
  }
  if (!u) throw new Err(401, 'Sua sessão terminou. Entre de novo.');

  // ----- minha conta
  if (rota === 'auth/logout' && post) { await contas().delete(u.key); return json({ ok: true }, 200, K.cookie('', 0)); }
  if (rota === 'auth/confirm' && post) { await K.confirma(ctx, u, b.password); return json({ ok: true }); }
  if (rota === 'auth/password' && post) { K.precisaConfirmar(u); await K.trocaSenha(ctx, u, b.password); return json({ ok: true }, 200, await K.sessao(ctx, u)); }
  const eu = async (h = {}) => json(await euTudo(await C.get('acc/' + u.id)), 200, h);
  if (rota === 'auth/code' && post) { K.soAdm(u); K.precisaConfirmar(u); return json({ code: await K.novoCodigo(ctx, u) }); }
  if (rota === 'me' && post) { await K.trocaDados(ctx, u, b); return eu(); }
  if (rota === 'me/pix' && post) { K.precisaConfirmar(u); await K.salvaPix(ctx, u, b); return eu(); }
  if (p[0] === 'foto' && p[1] && !p[2] && !post) { const x = await leFoto('perfil/' + uid(p[1])); if (!x) naoAchei(); return new Response(x, { headers: FOTO }); }
  if (rota === 'me/semfoto' && post) { await K.salvaFoto(ctx, u, null); return eu(); }
  if (p[0] === 'me' && p[1] === 'foto' && p[2] === 'photo' && post) { await K.limite('perfil-' + u.id, 20, DIA, 'Você já trocou de foto muitas vezes hoje.'); const x = await lerJpeg(req, 300_000), id = rid(24); await guardaFoto('perfil/' + id, x); await K.salvaFoto(ctx, u, id); return eu(); }
  if (rota === 'me/devices' && !post) return json((await lerTodos(contas, await listar(contas, `sess/${u.id}/`))).map(([k, s]) => ({ id: K.sha(k).slice(0, 12), de: s.de, at: s.at, seen: s.seen, this: k === u.key })).sort((a, z) => z.seen - a.seen));
  if (rota === 'me/devices' && post) { if (b.all) await K.derruba(u.id, u.key); else for (const k of await listar(contas, `sess/${u.id}/`)) if (K.sha(k).slice(0, 12) === b.id) await contas().delete(k); await K.evento(ctx, 'sessao', 'desconectou outro aparelho', u); return json({ ok: true }); }
  if (rota === 'me/delete' && post) { K.precisaConfirmar(u); await K.apagaConta(ctx, u); return json({ ok: true }, 200, K.cookie('', 0)); }

  // ----- administrador do app
  if (p[0] === 'adm') {
    K.soAdm(u); K.precisaConfirmar(u);
    if (rota === 'adm' && !post) return json(await painelAdm());
    if (rota !== 'adm/op' || !post) naoAchei();
    if (b.op === 'cfg.open') { if (b.on === true && !(await cobrando()).nome) bad('Antes de abrir, preencha o responsável na aba Planos. A lei pede um contato para os dados das pessoas.'); await C.change('cfg', c => ({ ...c, open: b.on === true })); await K.evento(ctx, 'adm', b.on === true ? 'abriu o cadastro para qualquer pessoa' : 'fechou o cadastro, só por convite', u); return json({ ok: true, ...await painelAdm() }); }
    if (b.op === 'cfg.plan') {
      const n = (v, min, max, q) => { if (!Number.isInteger(v) || v < min || v > max) bad(`${q}: use um número de ${min} a ${max}.`); return v; }, din = (v, q) => { if (!Number.isInteger(v) || v < 100 || v > 100000) bad(`${q}: use um valor de R$ 1,00 a R$ 1.000,00.`); return v; };
      const x = b.plan || {}, r = { avulso: din(x.avulso, 'Preço por viagem'), anual: din(x.anual, 'Preço do ano'), evento: din(x.evento, 'Preço do evento'), gente: n(x.gente, 5, 60, 'Pessoas nos passes normais'), gentee: n(x.gentee, 10, 100, 'Pessoas no Evento'), dias: n(x.dias, 7, 300, 'Duração'), pessoas: n(x.pessoas, 2, 25, 'Pessoas'), gastos: n(x.gastos, 5, 3000, 'Gastos'), gastosg: n(x.gastosg, 3, 3000, 'Gastos do grupo maior'), fotos: n(x.fotos, 0, 1000, 'Fotos'), grupos: n(x.grupos, 1, 30, 'Grupos') };
      if (r.anual <= r.avulso) bad('O passe do ano precisa custar mais que o da viagem.'); if (r.evento <= r.avulso || r.gentee <= r.gente) bad('O Evento precisa custar mais e caber mais gente que o passe da viagem.');
      r.nome = String(x.nome || '').trim() ? texto(x.nome, 'conta') : ''; r.email = String(x.email || '').trim() ? K.email(x.email) : ''; if (!r.nome !== !r.email) bad('Preencha o nome e o e-mail do responsável.');
      r.zap = ''; if (String(x.zap || '').trim()) { r.zap = normalizePix('tel', x.zap) || ''; if (!r.zap) bad('Esse WhatsApp não parece certo. Use DDD e número.'); }
      r.pix = null; if (String(x.chave || '').trim()) { const key = normalizePix(x.tipo, x.chave); if (!key) bad('Essa chave Pix não parece válida.'); r.pix = { type: x.tipo, key, name: texto(x.titular, 'conta') }; }
      if (x.on === true && (!r.pix || !r.nome)) bad('Para ligar a cobrança, preencha a chave Pix e o responsável.');
      await C.change('cfg', c => ({ ...c, plan: { ...r, on: x.on === true ? c.plan?.on || Date.now() : null } })); await K.evento(ctx, 'adm', 'mudou preços, limites ou cobrança', u); return json({ ok: true, ...await painelAdm() });
    }
    if (b.op === 'group.plan') { // libera por um período, renova ou recusa o pedido
      if (!/^[a-z2-9]{16}$/.test(b.id || '')) naoAchei(); const P = await cobrando(), n = Date.now(); if (!['avulso', 'anual', 'evento', 'medida', 'nao', 'tira'].includes(b.k)) bad('Plano inválido.');
      if (b.k === 'medida' && (!Number.isInteger(b.pessoas) || b.pessoas < 2 || b.pessoas > 300 || !Number.isInteger(b.dias) || b.dias < 1 || b.dias > 730)) bad('Use de 2 a 300 pessoas e de 1 a 730 dias.');
      let ok; await G.change(b.id + '/meta', m => { if (!m) naoAchei(); ok = b.t === undefined || m.pede?.t === b.t; return ok ? b.k === 'nao' ? { ...m, pede: null, ate: m.pede?.base || null, nivel: m.pede?.nivel || null } : b.k === 'tira' ? { ...m, ate: null } : { ...m, pede: null, prov: null, ...(b.k === 'medida' && { teto: b.pessoas }), nivel: subir(m.pede ? { ate: m.pede.base, nivel: m.pede.nivel } : m, b.k), ...(m.pede && { por: m.pede.by }), ate: Math.max(n, m.pede ? m.pede.base : m.ate || 0) + (b.k === 'medida' ? b.dias : b.k === 'anual' ? 365 : b.k === 'evento' ? Math.max(120, P.dias) : P.dias) * DIA } : null; }); if (!ok) throw new Err(409, 'Esse pedido já foi resolvido.');
      await K.evento(ctx, 'adm', b.k === 'nao' ? 'recusou um pedido de plano' : b.k === 'tira' ? 'tirou o plano completo de um grupo' : 'liberou o plano completo de um grupo', u); return json({ ok: true, ...await painelAdm() });
    }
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
    if (!Array.isArray(b.members) || b.members.length > 99) bad('Lista de pessoas inválida.');
    if (b.tipo !== undefined && !['role', 'viagem', 'casa'].includes(b.tipo)) bad('Tipo de grupo inválido.'); if (b.tipo) d.meta.tipo = b.tipo;
    if (b.tipo === 'viagem' && (b.ini || b.fim)) { d.meta.ini = data(b.ini); d.meta.fim = data(b.fim); if (d.meta.fim < d.meta.ini) bad('A volta não pode ser antes da ida.'); }
    const P = await cobrando(), cabe = plano(d.meta, P).pessoas; const trazidos = b.de ? await daqui(u, b.de, b.quem) : []; if (b.members.length + trazidos.length + 1 > cabe) bad(`Dá para começar com até ${cabe} pessoas. ${P.on ? 'Crie o grupo e libere o passe Evento para chamar mais gente.' : ''}`);
    if (P.on) { const ms = await Promise.all((await K.grupos(u.id)).map(async g => { const m = await G.get(g.gid + '/meta'); return m && m.admin === g.mid && !m.closed && !livreDeLimite(m, P); })); if (ms.filter(Boolean).length >= P.grupos) bad(`O plano grátis vai até ${P.grupos} grupos abertos por pessoa. Encerre um ou libere o completo em um deles.`); }
    for (const [i, n] of [b.me || u.name.split(' ')[0], ...b.members].entries()) d.members.push({ id: rid(6), name: livre(d, n), color: i % CORES, pix: null, uid: null, at: t + i });
    const me = d.members[0]; Object.assign(me, { uid: u.id, pix: u.pix || null, pixAt: u.pixAt || null, foto: u.foto || null }); d.meta.admin = me.id;
    await Promise.all(d.members.flatMap((m, i) => [G.put(`${gid}/m/${m.id}`, m), i && G.put(`${gid}/a/${m.id}`, convite())]));
    await G.put(`${gid}/meta`, nota(d.meta, me.id, 'criou o grupo'), { onlyIfNew: true }); await C.put(`mem/${u.id}/${gid}`, { mid: me.id, at: t });
    for (const x of trazidos) try { await poeTrazido(d, me.id, x, { pessoas: cabe }); } catch (e) { if (!(e instanceof Err)) throw e; }
    return json({ id: gid }, 201);
  }
  if (p[0] !== 'g') naoAchei();
  const gid = p[1];
  if (p[2] === 'join' && post) { await K.limite('entrar-' + u.id, 20, 60 * MIN); await entraNoGrupo(ctx, u, gid, b.inv); const d = await load(gid); return json(view(d, ativos(d).find(m => m.uid === u.id).id, u, await cobrando())); }
  if (p[2] === 'pedir' && post) {
    await K.limite('pedir-' + u.id, 15, DIA, 'Você já pediu várias vezes hoje. Fale com quem administra o grupo.'); const d = await load(gid), l = porLink(d, b.link); if (!l) throw new Err(404, 'Esse link não vale mais. Peça outro no grupo.');
    if (ativos(d).some(m => m.uid === u.id)) bad('Você já está nesse grupo.'); const lim = plano(d.meta, await cobrando());
    const q = b.mid ? { mid: member(d, b.mid).id, name: null } : { mid: null, name: livre(d, b.name) }; if (q.mid && d.members.find(m => m.id === q.mid).uid) bad('Alguém já entrou com esse nome.');
    // assumir um nome que já tem conta aberta sempre passa por quem administra, mesmo com aprovação desligada
    if (!l.aprova && !q.mid) { await poe(d, u, q, lim); const n = await load(gid); return json(view(n, ativos(n).find(m => m.uid === u.id).id, u, await cobrando())); }
    if (d.ped.length >= 100 && !d.ped.some(x => x.uid === u.id)) bad('Tem muito pedido esperando. Fale com quem administra o grupo.');
    await G.put(`${gid}/p/${u.id}`, { uid: u.id, ...q, conta: u.name, about: u.about, at: Date.now() }); return json({ pedido: true });
  }
  // daqui para baixo, só quem é do grupo. Para os outros é como se ele não existisse.
  const d = await load(gid), me = ativos(d).find(m => m.uid === u.id)?.id; if (!me) naoAchei();
  if (p[2] === 'photo') {
    const key = `${gid}/${uid(p[3])}`;
    if (!post) { const x = await leFoto(key); if (!x) naoAchei(); return new Response(x, { headers: FOTO }); }
    if (url.searchParams.has('capa')) soAdmG(d, me); else if (url.searchParams.has('album')) { if (d.fotos.filter(f => !f.del).length >= ALBUM) bad(`O álbum vai até ${ALBUM} fotos. Apague alguma para colocar outra.`); } else { const lim = plano(d.meta, await cobrando()); if (usoDe(d).fotos >= lim.fotos) (lim.nome === 'gratis' ? semPlano : bad)(`Este grupo já usou as ${lim.fotos} fotos do plano.${lim.nome === 'gratis' ? VEJA : ''}`); }
    await K.limite('foto-' + u.id, 400, DIA, 'Você já mandou muitas fotos hoje.');
    await guardaFoto(key, await lerJpeg(req, 2_000_000)); return json({ ok: true });
  }
  if (p[2] === 'backup' && !post) return json({ ...view(d, me, u, await cobrando()), exportedAt: new Date().toISOString() });
  if (p[2] === 'verify' && post) { await K.limite('conferir-' + u.id, 20, 60 * MIN); const r = await repair(gid); return json({ ...view(await load(gid), me, u, await cobrando()), check: r }); }
  if (p[2] === 'op' && post) {
    if (!Object.hasOwn(ops, b.op)) bad('Ação desconhecida.'); if (COM_SENHA.has(b.op)) K.precisaConfirmar(u);
    await K.limite('op-' + u.id, 600, 10 * MIN, 'Muita coisa em pouco tempo. Espere alguns minutos.'); const cobra = await cobrando();
    const extra = await ops[b.op](d, me, b, plano(d.meta, cobra, ativos(d).length), u); if (b.op === 'member.leave') return json({ left: true });
    return json({ ...view(await load(gid), me, u, cobra), ...(extra?.fora && { fora: extra.fora }), ...(extra?.junto && { junto: true }) });
  }
  naoAchei();
}

export default async (req, context) => {
  try { return await handle(req, { req, ip: K.rede(context?.ip), url: new URL(req.url) }); }
  catch (e) {
    if (e instanceof Err) return json({ error: e.message, code: e.code }, e.status);
    console.error(e); return json({ error: 'O servidor falhou ao salvar. Tente de novo em instantes.' }, 500);
  }
};
export const config = { path: '/api/*', rateLimit: { windowLimit: 1200, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
