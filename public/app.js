import { brl, computeShares, checkPayers, paidBy, balances, acertos, entreDois, pixCode } from './calc.js';
import { app, $, esc, store, hora, Net, api, toast, confirma, copiar, mandar, barra, formularios, cliques, estaOcupado, quando } from './base.js';
import { casa, formEntrar, formCriar, fazLogin, lerCriar, lembra, AJUDA } from './conta.js';
import { entende } from './rapido.js';
import { ic } from './icons.js';
import { problema, duvidoso, REGRA } from './texto.js';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const newId = () => crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const cap = s => s[0].toUpperCase() + s.slice(1);
const dia = d => { if (d === today()) return 'Hoje'; const [y, m, x] = d.split('-').map(Number), t = new Date(y, m - 1, x), n = new Date(); n.setHours(0, 0, 0, 0); if (Math.round((n - t) / 864e5) === 1) return 'Ontem'; return cap(t.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', ...(y !== n.getFullYear() && { year: 'numeric' }) })); };
const CATS = { mercado: 'Mercado', comida: 'Comida', bebida: 'Bebida', casa: 'Casa', transporte: 'Transporte', festa: 'Festa', passeio: 'Passeio', outros: 'Outros' };
const ADIV = [['bebida', /cerv|beb|gelo|vodk|gin|whisk|chopp?|bar\b|energ|drink|vinho|espumante|corote|cacha/i], ['transporte', /uber|gasol|combust|ped[aá]g|estacion|[oô]nibus|99\b|posto|carro|alcool|etanol/i], ['casa', /alug|airbnb|casa|apto|ap\b|hotel|luz|[aá]gua\b|limpeza|reserva/i], ['mercado', /mercad|carne|carv|churras|feira|p[aã]o|padaria|atacad|angeloni|bistek|fort\b/i], ['comida', /ifood|pizza|lanche|almo|janta|restaur|a[cç]a[ií]|hamb|burg|sushi|caf[eé]|sorvete|pastel|comida|mc\b/i], ['festa', /festa|ingress|balada|fogos|virada|camarote|show|r[eé]veillon/i], ['passeio', /barco|passeio|parque|bondinho|tirolesa|ilha|trilha|jet/i]];

// ---------- dados ----------
const gid = location.pathname.match(/^\/g\/([a-z2-9]+)/)?.[1];
let S = null;            // estado que veio do servidor
let out = gid ? store.get('racha_fila_' + gid, []) : []; // lançamentos esperando a internet
let inv = null; // link pessoal: identifica a pessoa sem perguntar quem é
if (gid) { const h = location.hash.match(/^#eu-([a-z2-9]{20})$/); inv = store.get('racha_inv_' + gid, null); if (h) { inv = h[1]; store.set('racha_inv_' + gid, inv); history.replaceState(null, '', location.pathname); } }
let confereInv = !!inv;
let online = true, F = null, P = null, filtro = 'todos', busca = '', entrando = null;

function setState(d) {
  if (!d) return; S = d; online = true;
  if (d.locked) return; inv = null; store.set('racha_inv_' + gid, null);
  store.set('racha_cache_' + gid, d);
}
const saveOut = () => store.set('racha_fila_' + gid, out.length ? out : null);
const M = id => S.members.find(m => m.id === id) || { id, name: '?', color: 6 };
const eu = () => S.me, admin = () => S.admin === S.me, ativos = () => S.members.filter(m => !m.gone);
const nm = id => id === S.me ? 'Você' : esc(M(id).name);
// servidor + o que ainda está na fila deste celular
function entries() {
  const l = S.entries.map(e => e);
  for (const o of out) {
    const base = o.op === 'expense.save' ? { kind: 'exp', ...o, shares: computeShares(o.total, o.split).shares || {} } : { kind: 'pay', ...o };
    const i = l.findIndex(e => e.id === o.id), e = { ...(i < 0 ? { by: S.me, at: Date.now(), rev: 0 } : l[i]), ...base, wait: true, err: o.err };
    if (i < 0) l.push(e); else if (o.baseRev != null) l[i] = e;
  }
  return l;
}
const vivos = () => entries().filter(e => !e.del);
const conta = () => { const l = entries(); return { b: balances(S.members.map(m => m.id), l), t: acertos(l) }; };
// quanto `b` deve para `a` (negativo: `a` é quem deve)
const entre = (t, a, b) => t.reduce((s, x) => s + (x.from === b && x.to === a ? x.total : x.from === a && x.to === b ? -x.total : 0), 0);
const val = e => e.back ? -e.total : e.total, parte = (e, id) => (e.back ? -1 : 1) * (e.shares?.[id] || 0);
const pagou = (e, id) => e.kind === 'exp' ? paidBy(e)[id] || 0 : 0;
const canEdit = e => e.by === S.me || (admin() && !S.members.find(m => m.id === e.by && m.claimed && !m.gone));
const quemPagou = e => { const l = Object.entries(paidBy(e)).sort((a, b) => (b[0] === S.me) - (a[0] === S.me) || b[1] - a[1]).map(([i]) => nm(i)); return `${l.length > 3 ? `${l[0]} e mais ${l.length - 1}` : lista(l)} ${e.back ? l.length > 1 ? 'receberam de volta' : 'recebeu de volta' : l.length > 1 ? 'pagaram' : 'pagou'}`; };

async function mandaFoto(id, url) {
  const b = new Blob([Uint8Array.from(atob(url.split(',')[1]), c => c.charCodeAt(0))], { type: 'image/jpeg' }); let r;
  try { r = await fetch(`/api/g/${gid}/photo/${id}`, { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: b, credentials: 'same-origin' }); } catch { throw new Net('Sem internet agora.'); }
  if (!r.ok) { const d = await r.json().catch(() => null), m = d?.error || 'A foto não subiu.'; const e = r.status >= 500 ? new Net(m) : new Error(m); e.status = r.status; throw e; }
}
// Diminui a foto no próprio celular: sobe rápido e continua legível
async function encolhe(file) {
  const u = URL.createObjectURL(file), i = new Image(); i.src = u;
  try { await i.decode(); } catch { throw new Error('Não deu para abrir essa foto.'); } finally { URL.revokeObjectURL(u); }
  const k = Math.min(1, 1500 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .72);
}
let foto = null; // foto nova do formulário aberto
let flushing = null;
function flush() { return flushing ||= (async () => {
  await null; // sem isto, com a fila vazia o finally roda antes da atribuição e a fila trava
  try {
    for (const o of [...out]) {
      if (o.err) continue; const { err, foto, ...op } = o;
      try { if (foto) await mandaFoto(op.photo, foto); setState(await api(`g/${gid}/op`, op)); out = out.filter(x => x !== o); saveOut(); }
      catch (e) { if (e instanceof Net) { online = false; return; } if (e.status === 401 || e.status === 404) { await refresh(true); return; } if (e.status === 429) return; o.err = e.message; saveOut(); }
    }
  } finally { flushing = null; }
})(); }
// Grava primeiro no celular, depois manda. Só sai da fila quando o servidor confirma.
async function lancar(op) {
  out.push(op); const guardou = saveOut();
  if (flushing) await flushing;
  await flush();
  const o = out.find(x => x === op);
  if (!o) return 'ok';
  if (o.err) { out = out.filter(x => x !== o); saveOut(); throw new Error(o.err); }
  if (!guardou) { out = out.filter(x => x !== o); throw new Error('Sem internet e sem espaço no celular para guardar. Tente de novo com sinal.'); }
  return 'fila';
}
async function refresh(force) {
  if (!gid) return;
  try {
    const d = await api(`g/${gid}` + (inv && (confereInv || !S || S.locked) ? `?inv=${inv}` : S && !S.locked && !force ? `?v=${S.v}` : ''));
    confereInv = false;
    const volta = !online; online = true; if (d) setState(d);
    if (out.length && !S.locked) { await flush(); render(true); } else if (d || volta) render(true);
  } catch (e) {
    if (e instanceof Net) { const muda = online; online = false; if (!S) { S = store.get('racha_cache_' + gid, null); } if (S) { if (muda) render(true); } else app.innerHTML = `<div class="casa"><h1>Sem internet</h1><p>Precisa de sinal para abrir o grupo pela primeira vez neste celular.</p><button class="btn az" data-a="recarrega">Tentar de novo</button></div>`; }
    else app.innerHTML = `<div class="casa"><h1>${e.status === 404 ? 'Esse grupo não existe mais' : 'Não deu para abrir'}</h1><p>${e.status === 404 ? 'Confira o link ou volte para os seus grupos.' : esc(e.message)}</p><a class="btn" href="/">Meus grupos</a><button class="btn az" data-a="recarrega">Tentar de novo</button></div>`;
  }
}

// ---------- peças ----------
const ini = m => { const n = [...m.name.trim()], k = n[0].toUpperCase(), dup = S?.members?.some(x => x.id !== m.id && [...x.name.trim()][0].toUpperCase() === k); return esc(dup && n[1] ? k + n[1].toLowerCase() : k); };
const av = (id, c = '') => { const m = M(id); return `<span class="av c${+m.color || 0} ${c}" aria-hidden="true">${ini(m)}</span>`; };
const sinal = v => v > 0 ? '+' + brl(v) : v < 0 ? '−' + brl(-v) : brl(0);
const cor = v => v > 0 ? 'pos' : v < 0 ? 'neg' : 'mut';
const lista = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a.at(-1);
function mesa(ids, centro, fn) {
  const k = Math.ceil(ids.length / 2);
  const lado = (l, c) => l.length ? `<ul class="lado ${c}">${l.map(id => `<li>${fn(id)}</li>`).join('')}</ul>` : '';
  return `<div class="mesa">${lado(ids.slice(0, k), 'cima')}<div class="tampo">${centro}</div>${lado(ids.slice(k), 'baixo')}</div>`;
}
const nav = v => `<nav class="aba" aria-label="Seções"><ul>${[['inicio', 'Início'], ['gastos', 'Gastos'], ['novo', ''], ['acertos', 'Acertos'], ['galera', 'Galera']].map(([k, t]) => k === 'novo' ? `<li><a class="novo" href="#novo" aria-label="Novo gasto">${ic('mais', 30)}</a></li>` : `<li><a href="#${k}" ${v === k ? 'aria-current="page"' : ''}>${ic(k, 24)}${t}</a></li>`).join('')}</ul></nav>`;
const avisos = () => {
  const er = out.filter(o => o.err), w = out.length - er.length; let h = '';
  if (w) h += `<div class="aviso">${ic('semnet')}<span class="cresce">${w === 1 ? '1 lançamento guardado' : w + ' lançamentos guardados'} neste celular. Sobe sozinho quando a internet voltar.</span><button class="txt" data-a="tentar">Tentar</button></div>`;
  else if (!online) h += `<div class="aviso">${ic('semnet')}<span>Sem internet. Você está vendo a última versão salva neste celular.</span></div>`;
  for (const o of er) h += `<div class="aviso erro"><span class="cresce"><b>${esc(o.desc || 'Pagamento')} (${brl(o.total)}) não foi aceito.</b> ${esc(o.err)}</span><button class="txt" data-a="descartar" data-id="${esc(o.id)}">Descartar</button></div>`;
  return h;
};
let visto = store.get('racha_visto_' + gid, null); // novidade é o que entrou desde a última vez que a pessoa abriu
const novo = e => { visto ??= Date.now(); return !e.wait && e.by !== S.me && e.at > visto; }; // na primeira vez nada é novidade
const selo = e => (e.flag ? '<span class="selo ruim">Tem erro?</span>' : '') + (novo(e) ? '<span class="selo">Novo</span>' : '');
const paraQuem = e => { const l = Object.keys(e.shares || {}), t = ativos().length; return l.length >= t && ativos().every(m => l.includes(m.id)) ? 'para todos' : l.length > 3 ? `para ${l.length} pessoas` : `para ${lista(l.sort((a, b) => (b === S.me) - (a === S.me)).map(i => i === S.me ? 'você' : esc(M(i).name)))}`; };
const mural = (e, m) => { const eu = e.by === S.me, ex = [quando(e.at), (e.photo || e.foto) && 'com foto', e.com?.length && `${e.com.length} ${e.com.length > 1 ? 'comentários' : 'comentário'}`, e.kind === 'exp' && !paidBy(e)[e.by] && `lançado por ${eu ? 'você' : esc(M(e.by).name)}`].filter(Boolean).join(', '); return `${e.kind === 'exp' ? `<span class="peq corta">${quemPagou(e)} ${paraQuem(e)}</span>` : ''}<span class="mut peq corta">${e.wait ? 'Esperando internet' : ex}</span>`; };
function linhaE(e, p = S.me) {
  if (e.kind === 'pay') return `<li><a class="item" style="color:inherit;text-decoration:none" href="#gasto-${esc(e.id)}"><span class="cat pg">${ic('acertos')}</span><span class="cresce"><b class="corta">${nm(e.from)} pagou para ${e.to === S.me ? 'você' : esc(M(e.to).name)}</b>${mural(e)}${selo(e)}</span><span class="num">${brl(e.total)}</span></a></li>`;
  const minha = e.shares[p] || 0, d = (e.back ? -1 : 1) * (pagou(e, p) - minha);
  const dir = pagou(e, p) || minha ? `<span class="peq ${cor(d)}">${d > 0 ? 'recebe ' + brl(d) : d < 0 ? 'deve ' + brl(-d) : 'zerado'}</span>` : '<span class="peq mut">fora desta</span>';
  return `<li><a class="item" style="color:inherit;text-decoration:none" href="#gasto-${esc(e.id)}"><span class="cat">${ic(CATS[e.cat] ? e.cat : 'outros')}</span><span class="cresce"><b class="corta">${esc(e.desc)}</b>${mural(e)}${selo(e)}</span><span class="fim"><span class="num">${e.back ? '−' : ''}${brl(e.total)}</span><br>${dir}</span></a></li>`;
}
const porData = (a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.at - a.at;
const porDia = l => { let u = '', h = ''; for (const e of l.sort(porData)) { if (e.date !== u) { h += (u ? '</ul>' : '') + `<h3 class="dia">${dia(e.date)}</h3><ul class="lista">`; u = e.date; } h += linhaE(e); } return h + (u ? '</ul>' : ''); };
// cada lançamento que entra na conta entre você e a pessoa
const itens = id => vivos().map(e => [e, entreDois(e, S.me, id)]).filter(q => q[1]).sort((a, b) => porData(a[0], b[0])).map(([e, q]) => `<li class="n"><a class="liso cresce" href="#gasto-${esc(e.id)}">${e.kind === 'pay' ? 'Acerto' : esc(e.desc)}<br><span class="mut peq">${e.kind === 'pay' ? `${nm(e.from)} pagou` : quemPagou(e)}</span></a><span class="num ${cor(q)}">${sinal(q)}</span></li>`).join('');
function cartao(t) {
  const devo = t.from === S.me, rec = t.to === S.me, meu = devo || rec;
  const frase = devo ? `Você paga ${esc(M(t.to).name)}` : rec ? `${esc(M(t.from).name)} paga você` : `${esc(M(t.from).name)} paga ${esc(M(t.to).name)}`;
  const zap = `Oi ${M(t.from).name}! No racha do ${S.name} falta você me passar ${brl(t.total)}. Os detalhes estão aqui: ${location.origin}/g/${gid}`;
  return `<div class="acerto"><div class="linha">${av(t.from, 'm')}<span class="cresce"><b>${frase}</b></span><span class="num ${devo ? 'neg' : rec ? 'pos' : ''}">${brl(t.total)}</span></div>
  ${meu || admin() ? `<div class="par">${devo ? `<a class="btn az peqb" href="#pagar-${t.from}-${t.to}">${M(t.to).pix ? 'Pagar com Pix' : 'Pagar'}</a>` : `<a class="btn peqb" href="#pagar-${t.from}-${t.to}">Já foi pago</a>`}${rec ? `<a class="btn peqb" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(zap)}">Cobrar no Whats</a>` : ''}</div>` : ''}${meu && location.hash !== `#pessoa-${devo ? t.to : t.from}` ? `<details ${devo ? 'open' : ''}><summary class="txt">O que foi cada coisa</summary><ul class="contas itens">${itens(devo ? t.to : t.from)}</ul></details>` : ''}</div>`;
}
// ---------- telas ----------
const dicaRapida = t => {
  if (!t.trim()) return 'Escreva o que foi e o valor. Dá para dizer também “com Ana”, “menos Edu”, “Edu pagou” ou “ontem”.';
  const r = entende(t, ativos(), S.me, today()), n = r.who ? r.who.length : ativos().length; if (!r.total) return 'Falta o valor.';
  return `<b>${esc(r.desc || 'Sem nome')}</b>, ${brl(r.total)}, ${nm(r.payer)} pagou${r.date !== today() ? `, ${dia(r.date).toLowerCase()}` : ''}, dividido entre ${r.who && n <= 3 ? lista(r.who.map(nm)) : n}`;
};
const V = {
  inicio() {
    const { b, t } = conta(), v = b[S.me].bal, es = vivos();
    const cm = Object.fromEntries(S.members.map(m => [m.id, entre(t, S.me, m.id)])); // a conta de cada um com você, não com o grupo
    const outros = ativos().filter(m => m.id !== S.me).sort((x, y) => Math.abs(cm[y.id]) - Math.abs(cm[x.id])).filter((m, i) => i < 8 || cm[m.id]);
    const ord = S.members.filter(m => outros.includes(m)).map(m => m.id), devo = t.filter(x => x.from === S.me), rec = t.filter(x => x.to === S.me);
    const centro = !es.length ? `<h1>Mesa vazia</h1><p>Registre o primeiro gasto aqui embaixo.</p>`
      : v ? `<p>${v > 0 ? 'No total, você recebe' : 'No total, você deve'}</p><div class="val">${brl(Math.abs(v))}</div>` : `<p>${devo.length ? 'O que você deve e recebe empata' : 'Você está quite'}</p><div class="val">R$ 0,00</div>`;
    const ult = es.sort((x, y) => y.at - x.at).slice(0, 8), nv = es.filter(novo).length, er = es.filter(e => e.flag);
    return `<section class="mar"><div class="topo"><a class="redondo" href="/" aria-label="Meus grupos">${ic('volta')}</a><h1 class="corta">${esc(S.name)}</h1><a class="redondo" href="/#conta" aria-label="Minha conta">${ic('eu')}</a></div>
    ${mesa(ord, centro, id => `<button data-a="ir" data-h="pessoa-${id}" aria-label="Painel de ${esc(M(id).name)}, ${cm[id] > 0 ? 'te deve ' + brl(cm[id]) : cm[id] < 0 ? 'você deve ' + brl(-cm[id]) : 'quite com você'}">${av(id)}<span><span class="corta">${esc(M(id).name)}</span>${cm[id] ? `<span class="rot">${cm[id] > 0 ? 'te deve' : 'você deve'}</span><b>${brl(Math.abs(cm[id]))}</b>` : '<b>quite</b>'}</span></button>`)}</section>
    <main class="pag">${avisos()}${S.closed ? `<div class="aviso">${ic('ok')}<span>Grupo encerrado. Falta só acertar o que ficou.</span></div>` : ''}
    ${devo.length ? `<section><div class="cab"><h2>Você precisa pagar</h2></div><div class="acertos">${devo.map(cartao).join('')}</div></section>` : ''}
    ${S.closed ? '' : `<form data-f="rapido" class="rapido"><label for="rap"><h2>O que você pagou?</h2></label><div class="linha"><input type="text" id="rap" maxlength="160" placeholder="cerveja 80" autocomplete="off" enterkeyhint="go"><button class="btn am" aria-label="Registrar">${ic('mais')}</button></div><p class="mut peq" id="rapd">${dicaRapida('')}</p></form>`}
    ${er.length ? `<div class="aviso erro"><span class="cresce">${er.length === 1 ? `Avisaram que tem erro em <b>${esc(er[0].desc || 'um acerto')}</b>.` : `Tem ${er.length} lançamentos marcados com erro.`}</span><a class="txt" href="#${er.length === 1 ? 'gasto-' + esc(er[0].id) : 'gastos'}">Ver</a></div>` : ''}
    ${ult.length ? `<section><div class="cab"><h2>O que a galera registrou</h2><a class="txt" href="#gastos">Ver tudo</a></div>${nv ? `<p class="mut">${nv} ${nv > 1 ? 'novidades' : 'novidade'} desde a sua última visita.</p>` : ''}<ul class="lista">${ult.map(e => linhaE(e)).join('')}</ul></section>` : ''}
    ${rec.length ? `<section><div class="cab"><h2>Quem te deve</h2></div><div class="acertos">${rec.map(cartao).join('')}</div></section>` : es.length && !devo.length ? `<p class="vazio">Você não tem nada para acertar agora.</p>` : ''}
    <div class="par"><a class="btn" href="#pessoa-${S.me}">Meu painel</a><a class="btn" href="#ajuda">Como funciona</a></div></main>${nav('inicio')}`;
  },
  gastos() {
    const all = vivos(), ex = all.filter(e => e.kind === 'exp'), tot = ex.reduce((s, e) => s + val(e), 0), minha = ex.reduce((s, e) => s + parte(e, S.me), 0);
    return `<section class="mar"><div class="topo"><h1>Gastos</h1></div><div class="linha"><div class="cresce"><p>Total do grupo</p><h1 class="num" style="font-size:32px">${brl(tot)}</h1></div><div class="fim"><p>Você consumiu</p><h1 class="num" style="font-size:22px">${brl(minha)}</h1></div></div></section>
    <main class="pag" style="gap:16px">${avisos()}<input type="search" id="busca" placeholder="Buscar gasto ou pessoa" aria-label="Buscar" value="${esc(busca)}">
    <div class="chips ico">${[['todos', 'Todos'], ['meus', 'Que eu entrei'], ['paguei', 'Que eu paguei'], ['acertos', 'Acertos']].map(([k, t]) => `<button style="padding-inline:16px" data-a="filtro" data-k="${k}" aria-pressed="${filtro === k}">${t}</button>`).join('')}</div>
    <div id="res">${resultado()}</div>
    ${ex.length ? `<a class="btn" href="#resumo">Ver resumo do grupo</a>` : ''}
    ${S.entries.some(e => e.del) ? `<a class="txt" href="#lixeira">${ic('lixo', 20)} Lixeira</a>` : ''}</main>${nav('gastos')}`;
  },
  acertos() {
    const { b, t } = conta(), pg = vivos().filter(e => e.kind === 'pay').sort(porData), soma = Object.values(b).reduce((s, x) => s + x.bal, 0);
    const meus = t.filter(x => x.from === S.me || x.to === S.me), resto = t.filter(x => !meus.includes(x));
    return `<section class="mar"><div class="topo"><h1>Acertos</h1></div><p>${t.length ? `Com ${t.length === 1 ? '1 pagamento' : t.length + ' pagamentos'} todo mundo fica quite.` : 'Todo mundo está quite.'}</p></section>
    <main class="pag">${avisos()}${meus.length ? `<section><div class="cab"><h2>Os seus</h2></div><div class="acertos">${meus.map(cartao).join('')}</div></section>` : ''}
    ${resto.length ? `<section><div class="cab"><h2>Do resto da galera</h2></div><div class="acertos">${resto.map(cartao).join('')}</div></section>` : ''}
    ${t.length ? `<button class="btn" data-a="resumo">${ic('manda')} Mandar resumo no grupo</button>` : ''}
    <section><div class="cab"><h2>Saldo de cada um com o grupo</h2></div><ul class="contas">${ativos().slice().sort((x, y) => b[y.id].bal - b[x.id].bal).map(m => `<li style="font-weight:500;font-size:17px"><span>${nm(m.id)}</span><span class="num ${cor(b[m.id].bal)}">${sinal(b[m.id].bal)}</span></li>`).join('')}<li><span>Soma, tem que dar zero</span><span class="num">${brl(soma)}</span></li></ul></section>
    ${pg.length ? `<section><div class="cab"><h2>Pagamentos registrados</h2></div>${porDia(pg)}</section>` : ''}</main>${nav('acertos')}`;
  },
  galera() {
    const { b, t } = conta(), falta = ativos().filter(m => !m.claimed);
    return `<section class="mar"><div class="topo"><h1>Galera</h1><a class="redondo" href="#grupo" aria-label="Configurar grupo">${ic('ajuste')}</a></div><p>${ativos().length} pessoas em ${esc(S.name)}</p></section>
    <main class="pag">${avisos()}${falta.length ? admin() ? `<section><h2>Falta entrar</h2><p class="mut" style="margin:4px 0 6px">Cada convite já identifica a pessoa, vale 7 dias e só funciona uma vez. Mande no privado.</p><ul class="lista">${falta.map(m => `<li class="linha" style="padding:10px 0">${av(m.id, 'm')}<b class="cresce corta">${esc(m.name)}</b><button class="btn am peqb" data-a="acesso" data-id="${m.id}">${ic('manda', 20)} Convidar</button></li>`).join('')}</ul></section>` : `<p class="mut">Ainda não ${falta.length === 1 ? 'entrou' : 'entraram'}: ${lista(falta.map(m => esc(m.name)))}. ${nm(S.admin)} manda o convite de cada um.</p>` : ''}
    <ul class="lista">${ativos().map(m => `<li><button class="item" data-a="ir" data-h="pessoa-${m.id}">${av(m.id)}<span class="cresce"><b class="corta">${esc(m.name)}${m.id === S.me ? ' (você)' : ''}</b><span class="mut peq">${m.id === S.admin ? 'Administra o grupo' : m.claimed ? 'Pagou ' + brl(b[m.id].paid) : 'Ainda não entrou'}</span></span>${(v => `<span class="fim">${v ? `<span class="peq mut">${m.id === S.me ? v > 0 ? 'você recebe' : 'você deve' : v > 0 ? 'te deve' : 'você deve'}</span><br><span class="num ${cor(v)}">${brl(Math.abs(v))}</span>` : '<span class="mut">quite</span>'}</span>`)(m.id === S.me ? b[m.id].bal : entre(t, S.me, m.id))}${ic('vai', 20)}</button></li>`).join('')}</ul>
    <form data-f="addm" class="campo"><label for="nomem">Adicionar pessoa</label><div class="linha"><input type="text" id="nomem" maxlength="24" placeholder="Nome" autocomplete="off" required><button class="btn">Adicionar</button></div></form>
    <section><div class="cab"><h2>Segurança dos dados</h2></div><p class="mut" style="margin-bottom:12px">Cada lançamento é salvo no servidor com uma cópia de cada alteração. Apagar só manda para a lixeira.</p><div class="par"><button class="btn peqb" data-a="verificar">${ic('escudo')} Conferir backup</button><button class="btn peqb" data-a="exportar">${ic('baixa')} Baixar cópia</button><a class="btn peqb" href="#historico">${ic('hist')} Histórico</a></div></section></main>${nav('galera')}`;
  },
  pessoa(id) {
    const m = S.members.find(x => x.id === id); if (!m) return sumiu();
    const { b, t } = conta(), x = b[id], es = vivos().filter(e => [e.from, e.to].includes(id) || pagou(e, id) || e.shares?.[id]).sort(porData), v = id === S.me;
    const cd = v ? 0 : entre(t, S.me, id), dd = v ? '' : itens(id), nd = t.filter(q => (q.from === id && q.to === S.me) || (q.to === id && q.from === S.me));
    const cs = {}; for (const e of es) if (e.shares?.[id]) cs[e.cat] = (cs[e.cat] || 0) + parte(e, id);
    const cl = Object.entries(cs).sort((p, q) => q[1] - p[1]), mx = cl[0]?.[1] || 1, seus = t.filter(q => (q.from === id || q.to === id) && !nd.includes(q));
    return `${barra(v ? 'Seu painel' : esc(m.name), v ? '' : '')}<main class="pag sub" style="padding-top:8px">
    ${v ? '' : `<section><div class="linha" style="margin-bottom:10px">${av(id, 'g')}<div><p class="mut">${cd > 0 ? 'Te deve' : cd < 0 ? 'Você deve' : 'Com você'}</p><div class="num ${cor(cd)}" style="font-size:36px;line-height:1.1;font-weight:750">${cd ? brl(Math.abs(cd)) : 'Quite'}</div></div></div>
    ${dd ? `<ul class="contas">${dd}<li><span>${cd > 0 ? `${esc(m.name)} te deve` : cd < 0 ? 'Você deve' : 'Quite'}</span><span class="num ${cor(cd)}">${brl(Math.abs(cd))}</span></li></ul>` : ''}${nd.length ? `<div class="acertos" style="margin-top:12px">${nd.map(cartao).join('')}</div>` : ''}</section>
    <h2>Com o grupo todo</h2>`}
    <div class="linha">${v ? av(id, 'g') : ''}<div><p class="mut">${x.bal > 0 ? 'Tem a receber' : x.bal < 0 ? 'Está devendo' : 'Está quite'}</p><div class="num ${cor(x.bal)}" style="font-size:36px;line-height:1.1;font-weight:750">${brl(Math.abs(x.bal))}</div></div></div>
    <section><h2>De onde vem esse saldo</h2><ul class="contas"><li><span>Pagou em gastos</span><span class="num">+${brl(x.paid)}</span></li><li><span>Consumiu</span><span class="num">−${brl(x.used)}</span></li>${x.sent ? `<li><span>Já pagou em acertos</span><span class="num">+${brl(x.sent)}</span></li>` : ''}${x.got ? `<li><span>Já recebeu em acertos</span><span class="num">−${brl(x.got)}</span></li>` : ''}<li><span>Saldo</span><span class="num ${cor(x.bal)}">${sinal(x.bal)}</span></li></ul></section>
    ${seus.length ? `<section><div class="cab"><h2>${v ? 'Para ficar quite' : 'Com o resto da galera'}</h2></div><div class="acertos">${seus.map(cartao).join('')}</div></section>` : ''}
    ${cl.length ? `<section><h2 style="margin-bottom:14px">No que gastou</h2><div class="barras">${cl.map(([c, q]) => `<div><div class="linha"><span class="cresce">${CATS[c] || 'Outros'}</span><span class="num">${brl(q)}</span></div><div class="t"><i style="width:${Math.max(2, q / mx * 100)}%"></i></div></div>`).join('')}</div></section>` : ''}
    <section><h2>Lançamentos</h2>${es.length ? `<ul class="lista">${es.map(e => linhaE(e, id)).join('')}</ul>` : '<p class="vazio">Nada lançado ainda.</p>'}</section>
    ${admin() && !v ? `<section><div class="cab"><h2>Administrar ${esc(m.name)}</h2></div><form data-f="renomeia" data-id="${id}" class="linha" style="margin-bottom:12px"><input type="text" id="ren" aria-label="Nome" maxlength="24" value="${esc(m.name)}" required><button class="btn">Renomear</button></form><div class="par">${m.claimed ? `<button class="btn peqb" data-a="passaadm" data-id="${id}">Tornar administrador</button><button class="btn peqb" data-a="desliga" data-id="${id}">Entrou a pessoa errada</button>` : `<button class="btn am peqb" data-a="acesso" data-id="${id}">Mandar convite</button>`}<button class="btn verm peqb" data-a="remover" data-id="${id}">Remover do grupo</button></div></section>` : ''}</main>`;
  },
  gasto(id) {
    const e = entries().find(x => x.id === id); if (!e) return sumiu();
    const hs = S.log.filter(l => l.e === id), acoes = e.del ? (canEdit(e) ? `<button class="btn az" data-a="restaurar" data-id="${esc(id)}">${ic('desfaz')} Restaurar</button>` : '')
      : e.wait ? '' : S.closed && e.kind === 'exp' ? '<p class="mut peq">Grupo encerrado: os gastos não mudam mais.</p>' : canEdit(e) ? `<div class="par"><a class="btn" href="#${e.kind === 'exp' ? 'editar-' + esc(id) : `mudar-${esc(id)}`}">${ic('lapis')} Editar</a><button class="btn verm" data-a="apagar" data-id="${esc(id)}">${ic('lixo')} Apagar</button></div>` : `<p class="mut peq">Só ${nm(e.by)}, que lançou, pode mudar. Achou algo errado? Avise em Conversa.</p>`;
    const corpo = e.kind === 'pay' ? `<div class="linha">${av(e.from)}<span class="cresce"><b>${nm(e.from)} pagou para ${e.to === S.me ? 'você' : esc(M(e.to).name)}</b></span></div>`
      : `<section><h2>${e.back ? 'Quanto volta para cada um' : 'Quem entrou e quanto'}</h2><ul class="gente">${Object.entries(e.shares).sort((a, b) => b[1] - a[1]).map(([i, v]) => `<li>${av(i, 'm')}<span class="cresce">${nm(i)}${e.split.mode === 'parts' ? ` <span class="mut peq">${e.split.parts[i]} ${e.split.parts[i] > 1 ? 'partes' : 'parte'}</span>` : ''}</span><span class="num">${brl(v)}</span></li>`).join('')}</ul></section>
      ${e.split.mode === 'items' ? `<section><h2>Itens</h2><ul class="lista">${e.split.items.map(i => `<li class="linha" style="padding:12px 0"><span class="cresce">${esc(i.name || 'Item')}<br><span class="mut peq">${lista(i.who.map(nm))}</span></span><span class="num">${brl(i.cents)}</span></li>`).join('')}${(r => r > 0 ? `<li class="linha" style="padding:12px 0"><span class="cresce">Taxa e diferença<br><span class="mut peq">na proporção do consumo</span></span><span class="num">${brl(r)}</span></li>` : '')(e.total - e.split.items.reduce((s, i) => s + i.cents, 0))}</ul></section>` : ''}`;
    return `${barra(e.kind === 'pay' ? 'Acerto' : esc(e.desc))}<main class="pag sub" style="padding-top:8px">${e.del ? `<div class="aviso erro">${ic('lixo')}<span>Na lixeira. Não conta no saldo de ninguém.</span></div>` : ''}${e.wait ? `<div class="aviso">${ic('semnet')}<span>Guardado neste celular, esperando internet.</span></div>` : ''}
    <div>${e.back ? '<p><b>Devolução</b></p>' : ''}<div class="num" style="font-size:44px;line-height:1.1;font-weight:750">${brl(e.total)}</div><p class="mut">${e.kind === 'exp' ? `${quemPagou(e)}, ` : ''}${dia(e.date).toLowerCase()}</p></div>${e.payers ? `<section><h2>${e.back ? 'Quem recebeu' : 'Quem pagou'}</h2><ul class="gente">${Object.entries(e.payers).sort((a, b) => b[1] - a[1]).map(([i, v]) => `<li>${av(i, 'm')}<span class="cresce">${nm(i)}</span><span class="num">${brl(v)}</span></li>`).join('')}</ul></section>` : ''}${e.obs ? `<p class="obs">${esc(e.obs)}</p>` : ''}${corpo}${e.photo || e.foto ? `<section><h2 style="margin-bottom:10px">Comprovante</h2><img class="foto" alt="Foto do comprovante" src="${e.foto ? e.foto : `/api/g/${gid}/photo/${esc(e.photo)}`}"></section>` : ''}${acoes}
    ${e.wait ? '' : `<section><div class="cab"><h2>Conversa</h2>${e.flag ? '<span class="selo ruim">Tem erro?</span>' : ''}</div>${e.com?.length ? `<ul class="conversa">${e.com.map(c => `<li class="${c.by === S.me ? 'eu' : ''}"><b>${nm(c.by)}</b>${c.flag ? ' <span class="selo ruim">Tem erro?</span>' : ''}<br>${esc(c.txt)}<br><span class="mut peq">${quando(c.t)}</span></li>`).join('')}</ul>` : '<p class="vazio">Ficou com dúvida? Pergunte aqui, todo mundo do grupo vê.</p>'}<form data-f="comenta" data-id="${esc(id)}" class="form" style="gap:10px"><input type="text" id="com" maxlength="200" placeholder="Escreva um comentário" aria-label="Comentário" autocomplete="off" required><div class="par"><button class="btn peqb">Comentar</button>${e.flag ? (e.flag.by === S.me || canEdit(e) ? `<button type="button" class="btn peqb" data-a="resolve" data-id="${esc(id)}">Marcar como resolvido</button>` : '') : `<button class="btn verm peqb" value="erro">Avisar que tem erro</button>`}</div></form></section>`}
    ${!e.del && !e.wait ? `<button class="btn" data-a="avisa" data-id="${esc(id)}">${ic('manda')} Mandar no grupo do WhatsApp</button>` : ''}
    ${hs.length ? `<section><h2>Histórico</h2><ul class="lista">${hs.map(logL).join('')}</ul></section>` : ''}</main>`;
  },
  resumo() {
    const ex = vivos().filter(e => e.kind === 'exp'), tot = ex.reduce((s, e) => s + val(e), 0), { b } = conta(), soma = {}, ds = {};
    for (const e of ex) { soma[e.cat] = (soma[e.cat] || 0) + val(e); ds[e.date] = (ds[e.date] || 0) + val(e); }
    const barras = (l, f) => { const mx = Math.max(1, ...l.map(x => x[1])); return `<div class="barras">${l.map(([k, v]) => `<div><div class="linha"><span class="cresce">${f(k)}</span><span class="num">${brl(v)}</span></div><div class="t"><i style="width:${Math.max(0, v / mx * 100)}%"></i></div></div>`).join('')}</div>`; };
    const ord = o => Object.entries(o).sort((x, y) => y[1] - x[1]), ps = k => ativos().map(m => [m.id, b[m.id][k]]).sort((x, y) => y[1] - x[1]);
    return `${barra('Resumo do grupo')}<main class="pag sub" style="padding-top:8px">${ex.length ? `<div><p class="mut">Total em ${ex.length} ${ex.length > 1 ? 'gastos' : 'gasto'}</p><div class="num" style="font-size:40px;line-height:1.1;font-weight:750">${brl(tot)}</div></div>
    <section><h2 class="tit">No que foi</h2>${barras(ord(soma), k => CATS[k] || 'Outros')}</section><section><h2 class="tit">Quem consumiu</h2>${barras(ps('used'), nm)}</section><section><h2 class="tit">Quem pagou as contas</h2>${barras(ps('paid'), nm)}</section><section><h2 class="tit">Por dia</h2>${barras(Object.entries(ds).sort((x, y) => x[0] < y[0] ? 1 : -1), dia)}</section>` : '<p class="vazio">Quando tiver gasto lançado, o resumo aparece aqui.</p>'}</main>`;
  },
  ajuda() {
    const p = [['Registre na hora', 'Pagou alguma coisa? No início, escreva “cerveja 80” e salve. Já fica dividido entre todos. Se foi uma cerveja só para dois, toque nos dois em Para quem é.'],
      ['Todo mundo vê', 'O gasto aparece para o grupo inteiro, com quem lançou e quando. Para avisar na hora, toque em Avisar no Whats depois de salvar.'],
      ['Achou erro?', 'Abra o gasto e toque em Avisar que tem erro. Só quem lançou consegue mudar, então ninguém mexe no gasto do outro.'],
      ['Seu saldo', 'Positivo é dinheiro que você tem a receber. Negativo é o que você deve. Em Meu painel tem a conta aberta, item por item.'],
      ['Acertar no final', 'Você paga direto para quem pagou por você. Se os dois se devem, o app já desconta e mostra só a diferença. Toque na pessoa para ver item por item.'],
      ['Pagar', 'Toque em Pagar com Pix, copie o código, pague no banco e volte para registrar. O app não movimenta dinheiro, só anota.']];
    return `${barra('Como funciona')}<main class="pag sub" style="padding-top:8px;gap:20px">${p.map(([t, x]) => `<section><h2>${t}</h2><p style="margin-top:4px">${x}</p></section>`).join('')}<section class="acerto"><h2>Deixe na tela do celular</h2><p>${/Android/.test(navigator.userAgent) ? 'No Chrome, toque nos três pontinhos e em Adicionar à tela inicial.' : 'No Safari, toque em Compartilhar e em Adicionar à Tela de Início.'} Ele abre como um app. Vai pedir para entrar mais uma vez.</p></section><p class="mut">Nada se perde: apagar só manda para a lixeira, tudo fica no histórico e, sem internet, o gasto espera no celular até o sinal voltar.</p></main>`;
  },
  lixeira() { const l = S.entries.filter(e => e.del).sort((a, b) => b.del - a.del); return `${barra('Lixeira')}<main class="pag sub" style="padding-top:8px"><p class="mut">Nada daqui conta no saldo. Toque para ver e restaurar.</p>${l.length ? `<ul class="lista">${l.map(e => linhaE(e)).join('')}</ul>` : '<p class="vazio">Lixeira vazia.</p>'}</main>`; },
  historico() { return `${barra('Histórico')}<main class="pag sub" style="padding-top:8px"><p class="mut">Tudo o que cada um fez no grupo, do mais novo para o mais antigo.</p><ul class="lista">${S.log.map(logL).join('')}</ul></main>`; },
  grupo() {
    const m = M(S.me);
    return `${barra('Configurar grupo')}<main class="pag sub"><form data-f="eunome" class="campo"><label for="meun">Seu nome neste grupo</label><div class="linha"><input type="text" id="meun" maxlength="24" value="${esc(m.name)}" required><button class="btn">Salvar</button></div></form>
    ${admin() ? `<form data-f="grupo" class="campo"><label for="gn">Nome do grupo</label><div class="linha"><input type="text" id="gn" maxlength="40" value="${esc(S.name)}" required><button class="btn">Salvar</button></div></form>
    <section class="acerto"><h2>${S.closed ? 'Grupo encerrado' : 'Acabou o rolê?'}</h2><p>${S.closed ? 'Os gastos estão travados. Dá para reabrir quando quiser.' : 'Encerrar trava os gastos e deixa só os pagamentos, para ninguém mudar a conta depois.'}</p><button class="btn" data-a="encerra">${S.closed ? 'Reabrir grupo' : 'Encerrar grupo'}</button></section>
    <p class="mut">Para passar a administração, abra a pessoa em Galera.</p>` : `<button class="btn verm" data-a="sairg">Sair do grupo</button>`}
    <a class="btn" href="/#conta">${ic('eu')} Minha conta e Pix</a></main>`;
  },
  novo() { if (!F || F.id0) F = rascunho(); return formGasto(); },
  editar(id) { const e = S.entries.find(x => x.id === id && x.kind === 'exp' && !x.del); if (!F || F.id !== id) { if (!e) return sumiu(); F = deEntrada(e); } return formGasto(); },
  pagar(de, para) { const s = conta().t.find(x => x.from === de && x.to === para); if (!P || P.from !== de || P.to !== para || P.id0) P = { id: newId(), from: de, to: para, total: s?.total || 0, date: today() }; return formPagar(); },
  mudar(id) { const e = S.entries.find(x => x.id === id && x.kind === 'pay' && !x.del); if (!e) return sumiu(); if (!P || P.id !== id) P = { id, id0: 1, baseRev: e.rev, from: e.from, to: e.to, total: e.total, date: e.date }; return formPagar(); },
};
const logL = l => `<li style="padding:12px 0">${l.e ? `<a style="color:inherit;text-decoration:none" href="#gasto-${esc(l.e)}">` : ''}<b>${nm(l.by)}</b> ${esc(l.txt)}${l.e ? '</a>' : ''}<br><span class="mut peq">${hora(l.t)}</span></li>`;
const sumiu = () => `${barra('Não encontrado')}<main class="pag"><p>Isso não existe mais no grupo.</p><a class="btn" href="#inicio">Ir para o início</a></main>`;
function resultado() {
  const q = busca.trim().toLowerCase();
  const l = vivos().filter(e => (filtro === 'acertos' ? e.kind === 'pay' : filtro === 'meus' ? e.shares?.[S.me] : filtro === 'paguei' ? pagou(e, S.me) : true) && (!q || [e.desc, CATS[e.cat], ...(e.kind === 'exp' ? Object.keys(paidBy(e)) : [e.from, e.to]).map(i => M(i).name)].join(' ').toLowerCase().includes(q)));
  return l.length ? porDia(l) : `<p class="vazio">${q || filtro !== 'todos' ? 'Nada encontrado com esse filtro.' : 'Nenhum gasto ainda. Toque no + para lançar o primeiro.'}</p>`;
}

// ---------- formulário de gasto ----------
const din = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '';
const cents = s => +String(s).replace(/\D/g, '').slice(0, 9) || 0;
function rascunho() {
  const ids = ativos().map(m => m.id), d = store.get('racha_rasc_' + gid, null);
  if (d && !d.id0 && d.me === S.me) { d.who = d.who.filter(i => ids.includes(i)); d.pays ||= {}; d.ab ||= []; if (ids.includes(d.payer)) return d; }
  return { me: S.me, id: newId(), desc: '', cat: 'outros', auto: true, date: today(), payer: S.me, back: false, obs: '', ab: [], multi: false, pays: {}, photo: null, total: 0, mode: 'equal', who: ids, parts: Object.fromEntries(ids.map(i => [i, 1])), vals: {}, items: [{ name: '', cents: 0, who: [] }] };
}
function deEntrada(e) {
  const f = { ...rascunho(), id0: 1, id: e.id, baseRev: e.rev, desc: e.desc, cat: e.cat, auto: false, back: !!e.back, obs: e.obs || '', date: e.date, payer: e.payer, multi: !!e.payers, pays: { ...e.payers }, photo: e.photo || null, total: e.total, mode: e.split.mode, vals: {}, items: [{ name: '', cents: 0, who: [] }], who: Object.keys(e.shares), parts: {} };
  const s = structuredClone(e.split); if (s.who) f.who = s.who; if (s.parts) f.parts = s.parts; else for (const i of f.who) f.parts[i] = 1; if (s.vals) f.vals = s.vals; if (s.items) f.items = s.items; return f;
}
const splitDe = f => f.mode === 'equal' ? { mode: 'equal', who: f.who } : f.mode === 'parts' ? { mode: 'parts', parts: f.parts } : f.mode === 'exact' ? { mode: 'exact', vals: f.vals } : { mode: 'items', items: f.items.filter(i => i.cents > 0) };
const guarda = () => { if (!F.id0) store.set('racha_rasc_' + gid, F); };
// quem saiu do grupo só aparece se já estava no gasto
const doForm = () => S.members.filter(m => !m.gone || F.who.includes(m.id) || F.parts[m.id] || F.vals[m.id] || F.pays[m.id] || F.payer === m.id);
const erroPag = () => F.multi && F.total ? checkPayers(F.total, F.pays) : null;
function formGasto() {
  const ms = doForm(), r = computeShares(F.total, splitDe(F)), sh = r.shares || {}, n = id => id === S.me ? 'Você' : esc(M(id).name);
  let corpo = '';
  if (F.mode === 'parts') corpo = `<p class="mut">Quem consumiu em dobro leva 2 partes. Quem não entra fica com 0.</p><ul class="gente">${ms.map(m => `<li>${av(m.id, 'm')}<span class="cresce corta">${n(m.id)}</span><span class="passo"><button type="button" data-a="menos" data-id="${m.id}" aria-label="Tirar parte de ${esc(m.name)}">−</button><b>${F.parts[m.id] || 0}</b><button type="button" data-a="maisp" data-id="${m.id}" aria-label="Dar parte para ${esc(m.name)}">+</button></span><span class="num saida" data-sh="${m.id}">${brl(sh[m.id] || 0)}</span></li>`).join('')}</ul>`;
  if (F.mode === 'exact') corpo = `<p class="mut">Digite quanto é de cada um. Deixe vazio quem não entra.</p><ul class="gente">${ms.map(m => `<li>${av(m.id, 'm')}<label class="cresce corta" for="v-${m.id}">${n(m.id)}</label><input type="text" class="din" inputmode="numeric" id="v-${m.id}" data-val="${m.id}" placeholder="0,00" value="${din(F.vals[m.id])}" autocomplete="off"></li>`).join('')}</ul><button type="button" class="btn" data-a="resto">Dividir o que falta entre quem está vazio</button>`;
  if (F.mode === 'items') corpo = `<p class="mut">Coloque cada item e toque em quem consumiu. O que faltar para o total, como os 10%, é dividido na proporção do consumo.</p>${F.items.map((it, i) => `<div class="itemc"><div class="l1"><input type="text" id="in-${i}" data-in="${i}" maxlength="40" placeholder="Item" aria-label="Nome do item" value="${esc(it.name)}" autocomplete="off"><input type="text" class="din" id="iv-${i}" inputmode="numeric" data-iv="${i}" placeholder="0,00" aria-label="Valor do item" value="${din(it.cents)}" autocomplete="off"><button type="button" class="redondo" data-a="tirai" data-i="${i}" aria-label="Remover item">${ic('fecha')}</button></div><div class="quem">${ms.map(m => `<button type="button" data-a="togi" data-i="${i}" data-id="${m.id}" aria-pressed="${it.who.includes(m.id)}">${av(m.id, 'p')}${n(m.id)}</button>`).join('')}<button type="button" style="padding-left:12px" data-a="todosi" data-i="${i}">Todos</button></div></div>`).join('')}<button type="button" class="btn" data-a="maisi">${ic('mais')} Outro item</button><div class="par"><button type="button" class="btn peqb" data-a="somai" data-t="0">Total = soma dos itens</button><button type="button" class="btn peqb" data-a="somai" data-t="10">Soma + 10%</button></div>${`<ul class="contas" id="prev">${previa(sh)}</ul>`}`;
  const ab = k => F.ab.includes(k), lin = (k, t, v, c) => `<section class="lin ${ab(k) ? 'aberta' : ''}"><button type="button" class="linb" data-a="abre" data-k="${k}" aria-expanded="${ab(k)}"><span class="mut">${t}</span><b class="cresce corta">${v}</b>${ic('vai', 20)}</button>${ab(k) ? `<div class="linc">${c()}</div>` : ''}</section>`;
  const pg = Object.keys(F.pays), rq = F.multi ? pg.length ? `${pg.length} ${pg.length > 1 ? 'pessoas' : 'pessoa'}` : 'Escolha' : n(F.payer);
  const todos = F.who.length === ms.length;
  const extras = [F.back && 'Devolução', F.obs && 'Observação'].filter(Boolean);
  return `${barra(F.id0 ? 'Editar gasto' : 'Novo gasto', F.id0 ? '' : '<button class="txt" data-a="limpar" style="padding-right:8px">Limpar</button>')}<main style="padding:8px 18px 0"><form class="form" data-f="gasto" autocomplete="off">
  ${F.back ? '<p class="aviso">Devolução: dinheiro que voltou para alguém e é de todos.</p>' : ''}<label class="total"><span>R$</span><input type="text" id="total" inputmode="numeric" placeholder="0,00" aria-label="Valor total" value="${din(F.total)}" autocomplete="off"></label>
  <label class="campo"><span>O que foi</span><input type="text" id="desc" maxlength="60" placeholder="${F.back ? 'Caução do apê, reembolso…' : 'Mercado, gelo, Uber…'}" value="${esc(F.desc)}" enterkeyhint="done"></label><p class="dica" id="ddesc" style="margin-top:-16px"></p>
  <section class="form pq" id="pq"><h2>${F.back ? 'Volta para quem?' : 'Para quem é?'}</h2>${F.mode === 'equal' ? `<div class="quem gr" role="group"><button type="button" class="td" data-a="todos" aria-pressed="${todos}">${ic('galera', 22)}Todo mundo</button>${ms.map(m => `<button type="button" data-a="tog" data-id="${m.id}" aria-pressed="${!todos && F.who.includes(m.id)}">${av(m.id, 'p')}${n(m.id)}</button>`).join('')}</div><button type="button" class="txt" data-a="modo" data-k="parts">Dividir por partes, valor ou item</button>` : `<div class="seg tres" role="group">${[['parts', 'Partes'], ['exact', 'Valor'], ['items', 'Itens']].map(([k, t]) => `<button type="button" data-a="modo" data-k="${k}" aria-pressed="${F.mode === k}">${t}</button>`).join('')}</div>${corpo}<button type="button" class="txt" data-a="modo" data-k="equal">Voltar para divisão igual</button>`}</section>
  <section>${foto || F.photo ? `<div class="linha"><img class="mini" alt="Foto escolhida" src="${foto || `/api/g/${gid}/photo/${esc(F.photo)}`}"><label class="btn peqb" for="foto">Trocar</label><button type="button" class="btn verm peqb" data-a="tirafoto">Tirar</button></div>` : `<label class="btn" for="foto">${ic('camera')} Colocar recibo ou print</label>`}<input type="file" id="foto" accept="image/*" class="some"></section>
  <div class="linhas">
  ${lin('pagou', F.back ? 'Recebeu' : 'Pagou', rq, () => `${F.multi ? `<ul class="gente">${ms.map(m => `<li>${av(m.id, 'm')}<label class="cresce corta" for="p-${m.id}">${n(m.id)}</label><input type="text" class="din" inputmode="numeric" id="p-${m.id}" data-pay="${m.id}" placeholder="0,00" value="${din(F.pays[m.id])}" autocomplete="off"></li>`).join('')}</ul><p class="sit neg" id="spag">${erroPag() || ''}</p>` : `<div class="quem">${ms.map(m => `<button type="button" data-a="payer" data-id="${m.id}" aria-pressed="${F.payer === m.id}">${av(m.id, 'p')}${n(m.id)}</button>`).join('')}</div>`}<button type="button" class="txt" data-a="multi">${F.multi ? 'Foi uma pessoa só' : 'Foi mais de um'}</button>`)}
  ${lin('data', 'Quando', F.date ? dia(F.date) : 'Escolha', () => `<input type="date" id="data" aria-label="Data" value="${F.date}" required>`)}
  ${lin('cat', 'Categoria', `<span class="linha" style="gap:8px">${ic(F.cat, 20)}${CATS[F.cat]}</span>`, () => `<div class="quem cts" role="group" aria-label="Categoria" id="cats">${cats()}</div>`)}
  ${lin('mais', 'Mais', extras.length ? extras.join(', ') : 'Observação, devolução', () => `<input type="text" id="obs" maxlength="200" placeholder="Observação" aria-label="Observação" value="${esc(F.obs)}" autocomplete="off"><div class="seg dois" role="group"><button type="button" data-a="tipo" aria-pressed="${!F.back}">Gasto</button><button type="button" data-a="tipo" data-k="1" aria-pressed="${!!F.back}">Devolução</button></div><p class="mut peq">Devolução é dinheiro que voltou e é de todos, como caução ou reembolso.</p>`)}
  </div>
  <div class="pe"><p class="sit" id="sit" aria-live="polite">${situacao(r)}</p><button class="btn az cheio" id="salvar">${F.id0 ? 'Salvar alterações' : 'Salvar gasto'}</button></div></form></main>`;
}
const cats = () => Object.entries(CATS).map(([k, t]) => `<button type="button" data-a="cat" data-k="${k}" aria-pressed="${F.cat === k}">${ic(k, 20)}${t}</button>`).join('');
const previa = sh => Object.entries(sh).map(([i, v]) => `<li style="font-weight:500;font-size:17px"><span>${nm(i)}</span><span class="num">${brl(v)}</span></li>`).join('');
function situacao(r) {
  if (r.error) return `<span class="${r.rest || F.total ? 'neg' : 'mut'}">${esc(r.error)}</span>`;
  const v = Object.values(r.shares), n = v.length, mn = Math.min(...v), mx = Math.max(...v);
  if (F.mode === 'equal') { const k = v.filter(x => x > mn).length; return `<span class="pos">${brl(mn)} ${n > 1 ? `para cada um dos ${n}` : `para ${nm(Object.keys(r.shares)[0])}`}</span>${k ? `<br><span class="mut peq">${k === 1 ? '1 pessoa paga' : k + ' pessoas pagam'} 1 centavo a mais para fechar</span>` : ''}`; }
  if (F.mode === 'items' && r.rest > 0) return `<span class="pos">Fechou, com ${brl(r.rest)} de taxa dividida</span>`;
  return `<span class="pos">Fechou certinho, ${n} ${n > 1 ? 'pessoas' : 'pessoa'}</span>`;
}
function reconta() { // atualiza só os números, sem tirar o teclado da tela
  guarda(); const r = computeShares(F.total, splitDe(F)), sh = r.shares || {};
  $('#sit').innerHTML = situacao(r); if ($('#spag')) $('#spag').textContent = erroPag() || ''; app.querySelectorAll('[data-sh]').forEach(x => x.textContent = sh[x.dataset.sh] ? brl(sh[x.dataset.sh]) : F.mode === 'parts' ? brl(0) : ''); if ($('#prev')) $('#prev').innerHTML = previa(sh);
}
const redesenha = () => { guarda(); const y = scrollY, c = [...app.querySelectorAll('.chips')].map(x => x.scrollLeft); render(true, true); scrollTo(0, y); app.querySelectorAll('.chips').forEach((x, i) => x.scrollLeft = c[i] || 0); };

function formPagar() {
  const px = M(P.to).pix, eupago = P.from === S.me;
  return `${barra(P.id0 ? 'Editar acerto' : eupago ? `Pagar ${esc(M(P.to).name)}` : 'Registrar pagamento')}<main class="pag sub" style="padding-top:8px"><form class="form" data-f="pagar"><div class="linha" style="justify-content:center">${av(P.from)}<b>${nm(P.from)}</b><span class="mut">paga</span><b>${P.to === S.me ? 'você' : esc(M(P.to).name)}</b>${av(P.to)}</div>
  <label class="total"><span>R$</span><input type="text" id="ptotal" inputmode="numeric" placeholder="0,00" aria-label="Valor pago" value="${din(P.total)}" autocomplete="off"></label>
  ${eupago && !P.id0 ? px ? `<section class="form" style="gap:12px"><h2>1. Faça o Pix</h2><p class="mut">Copie o código e cole em “Pix copia e cola” no app do banco. Confira se aparece ${esc(px.name)} antes de confirmar.</p>${Date.now() - (M(P.to).pixAt || 0) < 3 * 864e5 && P.total >= 10000 ? `<p class="aviso">${esc(M(P.to).name)} mudou a chave Pix ${hora(M(P.to).pixAt)}. Confirme com a pessoa antes de mandar um valor alto.</p>` : ''}<button type="button" class="btn am" data-a="copix" ${P.total ? '' : 'disabled'} id="copix">${ic('copia')} Copiar código Pix</button><button type="button" class="btn" data-a="cochave">Copiar só a chave: <span class="corta">${esc(px.key)}</span></button></section><h2>2. Registre aqui</h2>` : `<p class="aviso">${esc(M(P.to).name)} ainda não cadastrou o Pix no app. Peça para preencher em Minha conta, ou pague como preferir e registre aqui.</p>` : ''}
  <label class="campo"><span>Data</span><input type="date" id="pdata" value="${P.date}" required></label>
  <button class="btn az" id="salvar">${P.id0 ? 'Salvar alterações' : eupago ? 'Já paguei, registrar' : 'Registrar como pago'}</button></form></main>`;
}

function lobby() {
  const u = S.user, w = S.who, mesaP = (cor, letra, c) => `<div class="mesa"><ul class="lado cima"><li style="width:auto"><span class="av g c${+cor || 0}" aria-hidden="true">${esc(letra)}</span></li></ul><div class="tampo cart">${c}</div></div>`;
  if (w && u) return `<section class="mar porta"><h1>${esc(S.name)}</h1>${mesaP(w.color, w.name[0], `<h1>Entrar como ${esc(w.name)}?</h1><p>Vai ficar na sua conta, ${esc(u.email)}.</p><button class="btn pr" data-a="aceita">Entrar no grupo</button><p class="erro" id="ja" role="alert"></p><button class="sublin" data-a="trocaconta">Não sou eu, trocar de conta</button>`)}</section>`;
  if (w) return `<section class="mar porta"><h1>${esc(S.name)}</h1>${mesaP(w.color, w.name[0], entrando ? `<h1>Oi, ${esc(w.name)}</h1><p>Entre com a sua conta.</p>${formEntrar()}<button class="sublin" data-a="outro" data-k="">Ainda não tenho conta</button>` : `<h1>Oi, ${esc(w.name)}</h1><p>Esse convite é só seu. Crie a sua conta.</p>${formCriar('Criar conta e entrar')}<button class="sublin" data-a="outro" data-k="1">Já tenho conta</button>`)}</section>`;
  if (u) return `<section class="mar porta"><div class="tampo cart"><h1>Você não está nesse grupo</h1><p>${S.badInv ? 'Esse convite não vale mais. Peça outro para quem administra o grupo.' : `Você entrou como ${esc(u.email)}. Peça um convite para quem administra o grupo.`}</p><a class="btn pr" href="/">Ver meus grupos</a></div></section>`;
  return `<section class="mar porta"><h1>Racha Aí</h1><div class="tampo cart"><h1>Entrar</h1>${formEntrar()}</div><p>${S.badInv ? 'Esse convite não vale mais ou já foi usado. Peça outro para quem administra o grupo.' : 'Primeira vez? Abra o convite que mandaram para você.'}</p></section>`;
}

// ---------- navegação ----------
const rota = () => { const [v, ...a] = (location.hash.slice(1) || 'inicio').split('-'); return Object.hasOwn(V, v) ? [v, ...(v === 'gasto' || v === 'editar' || v === 'mudar' ? [a.join('-')] : a)] : ['inicio']; };
let atual = '';
function render(mesma, forcar) {
  if (!S) return;
  if (S.locked) { if (mesma && !forcar && $('.porta')) return; const id = document.activeElement?.id, vs = [...app.querySelectorAll('.porta-f input')].map(i => [i.id, i.value]); app.innerHTML = lobby(); if (mesma) for (const [i, v] of vs) if ($('#' + i)) $('#' + i).value = v; if (id && $('#' + id)) $('#' + id).focus(); return; }
  const [v, ...a] = rota(), nova = location.hash !== atual;
  const comForm = ['novo', 'editar', 'pagar', 'mudar', 'grupo'].includes(v);
  if (mesma && !forcar && !nova && (comForm || (app.contains(document.activeElement) && document.activeElement.matches('input,select')))) return; // não mexe enquanto a pessoa digita
  if (nova) { if (!['novo', 'editar'].includes(v)) { F = null; foto = null; } if (!['pagar', 'mudar'].includes(v)) P = null; }
  const y = scrollY, dig = nova ? [] : ['rap', 'com'].map(i => [i, $('#' + i)?.value]).filter(x => x[1]); app.innerHTML = V[v](...a); for (const [i, x] of dig) if ($('#' + i)) { $('#' + i).value = x; if (i === 'rap') $('#rapd').innerHTML = dicaRapida(x); } if (nova) { atual = location.hash; scrollTo(0, 0); if (v === 'novo' && !F.total) $('#total')?.focus(); } else scrollTo(0, y);
  document.title = S.name + ' | Racha Aí';
  // conta como visto só o que ficou mesmo na tela por uns segundos
  clearTimeout(vendo); if (v === 'inicio' || v === 'gastos') { const m = Math.max(0, ...S.entries.map(e => e.at)); vendo = setTimeout(() => { if (!document.hidden) store.set('racha_visto_' + gid, Math.max(m, store.get('racha_visto_' + gid, 0))); }, 2500); }
}
let passos = 0, vendo;
const ir = (h, troca) => { if (troca) { history.replaceState(null, '', '#' + h); render(); } else location.hash = h; };
const voltar = () => { if (passos > 0) history.back(); else ir('inicio', true); };
addEventListener('hashchange', () => { passos++; render(); });
addEventListener('popstate', () => { passos = Math.max(0, passos - 2); });

// Mensagem pronta para o grupo do WhatsApp: todo mundo fica sabendo na hora
function avisa(e) {
  const l = `${location.origin}/g/${gid}#gasto-${e.id}`, v = e.kind === 'exp' ? Object.values(e.shares) : [], ig = v.length && Math.max(...v) - Math.min(...v) <= 1, q = i => M(i).name;
  mandar(e.kind === 'pay' ? `*Racha ${S.name}*\n${q(e.from)} pagou ${brl(e.total)} para ${q(e.to)}.\n` : `*Racha ${S.name}*\n${e.back ? 'Devolução: ' : ''}${e.desc}, ${brl(e.total)}\n${Object.keys(paidBy(e)).map(q).join(' e ')} ${e.back ? 'recebeu' : 'pagou'}. ${ig ? `${v.length === ativos().length ? 'Para todos' : `Para ${Object.keys(e.shares).map(q).join(', ')}`}: ${brl(Math.min(...v))} cada.` : Object.entries(e.shares).map(([i, x]) => `${q(i)} ${brl(x)}`).join(', ') + '.'}\n`, l, 'Mensagem copiada. Cole no grupo.');
}
async function op(o, msg) { try { setState(await api(`g/${gid}/op`, o)); render(true, true); if (msg) toast(msg); return true; } catch (e) { if (e.status === 401) await refresh(true); toast(e instanceof Net ? e.message + ' Isso precisa de sinal.' : e.message); return false; } }

const A = {
  recarrega: () => location.reload(), voltar, ir: d => ir(d.h), tentar: async () => { await refresh(true); toast(out.length ? 'Ainda sem internet.' : 'Tudo salvo no servidor.'); },
  descartar: d => { out = out.filter(o => o.id !== d.id); saveOut(); render(true, true); },
  abre: d => { F.ab = F.ab.includes(d.k) ? F.ab.filter(k => k !== d.k) : [...F.ab, d.k]; redesenha(); if (F.ab.includes(d.k)) $(`[data-k=${d.k}].linb`)?.scrollIntoView({ block: 'nearest' }); },
  avisa: d => avisa(entries().find(e => e.id === d.id)), resolve: d => op({ op: 'entry.solve', id: d.id }, 'Marcado como resolvido.'),
  ...AJUDA(async () => { location.href = '/#conta'; }),
  outro: d => { entrando = !!d.k; render(false, true); }, aceita: async () => { try { setState(await api(`g/${gid}/join`, { inv })); atual = ''; render(false, true); toast('Você entrou no grupo.'); } catch (e) { $('#ja').textContent = e.message; } }, trocaconta: async () => { try { await api('auth/logout', {}); await refresh(true); render(false, true); } catch (e) { toast(e.message); } },
  encerra: async () => { const f = !S.closed; if (!f || await confirma('Encerrar o grupo?', 'Ninguém mais lança, edita ou apaga gasto. Os pagamentos continuam liberados, e você pode reabrir.', 'Encerrar')) op({ op: 'group.close', on: f }, f ? 'Grupo encerrado.' : 'Grupo reaberto.'); },
  sairg: async () => { if (await confirma('Sair do grupo?', 'Para voltar, você vai precisar de um convite novo.', 'Sair', true)) try { await api(`g/${gid}/op`, { op: 'member.leave' }); store.set('racha_cache_' + gid, null); location.href = '/'; } catch (e) { toast(e.message); } },
  passaadm: async d => { if (await confirma(`Passar a administração para ${M(d.id).name}?`, 'Você deixa de administrar este grupo. Só essa pessoa pode devolver.', 'Passar')) op({ op: 'group.admin', id: d.id }, 'Administração passada.'); },
  desliga: async d => { if (await confirma(`Desligar a conta de ${M(d.id).name}?`, 'Use se outra pessoa entrou no lugar dela. A conta perde o acesso a este grupo e você manda um convite novo.', 'Desligar', true)) op({ op: 'member.unlink', id: d.id }, 'Desligado. Agora mande um convite novo.'); },
  acesso: async d => { if (!M(d.id).inv && !await op({ op: 'member.invite', id: d.id })) return; const m = M(d.id); if (m.inv) mandar(`${m.name}, esse é o seu convite para o racha do ${S.name}. Ele já entra como você, então não repassa:`, `${location.origin}/g/${gid}#eu-${m.inv}`, `Convite de ${m.name} copiado. Mande só para essa pessoa.`); },
  filtro: d => { filtro = d.k; render(true, true); },
  resumo: () => mandar(`*${S.name}, acertos*\n${conta().t.map(x => `${M(x.from).name} paga ${brl(x.total)} para ${M(x.to).name}`).join('\n')}\n\n${location.origin}/g/${gid}`, null, 'Resumo copiado. Cole no grupo.'),
  todos: () => { F.who = doForm().map(m => m.id); redesenha(); },
  // com "Todo mundo" marcado, tocar em alguém começa a escolha por essa pessoa
  tog: d => { const t = F.who.length === doForm().length; F.who = t ? [d.id] : F.who.includes(d.id) ? F.who.filter(i => i !== d.id) : [...F.who, d.id]; redesenha(); },
  menos: d => { F.parts[d.id] = Math.max(0, (F.parts[d.id] || 0) - 1); redesenha(); }, maisp: d => { F.parts[d.id] = Math.min(20, (F.parts[d.id] || 0) + 1); redesenha(); },
  payer: d => { F.payer = d.id; redesenha(); }, tipo: d => { F.back = !!d.k; redesenha(); }, multi: () => { F.multi = !F.multi; if (!F.multi) { const m = Object.entries(F.pays).sort((a, b) => b[1] - a[1])[0]; if (m) F.payer = m[0]; F.pays = {}; } redesenha(); }, tirafoto: () => { foto = null; F.photo = null; redesenha(); }, cat: d => { F.cat = d.k; F.auto = false; redesenha(); }, modo: d => { F.mode = d.k; redesenha(); },
  resto: () => {
    const v = doForm().filter(m => !F.vals[m.id]).map(m => m.id), r = F.total - Object.values(F.vals).reduce((a, b) => a + b, 0);
    if (r <= 0) return toast('Não falta nada para dividir.'); if (!v.length) return toast('Todo mundo já tem valor. Apague o de alguém para completar.');
    Object.assign(F.vals, computeShares(r, { mode: 'equal', who: v }).shares); redesenha();
  },
  togi: d => { const w = F.items[d.i].who; F.items[d.i].who = w.includes(d.id) ? w.filter(i => i !== d.id) : [...w, d.id]; redesenha(); },
  todosi: d => { const ms = doForm(), it = F.items[d.i]; it.who = it.who.length === ms.length ? [] : ms.map(m => m.id); redesenha(); },
  maisi: () => { F.items.push({ name: '', cents: 0, who: [] }); redesenha(); $('#in-' + (F.items.length - 1))?.focus(); },
  tirai: d => { F.items.splice(d.i, 1); if (!F.items.length) F.items.push({ name: '', cents: 0, who: [] }); redesenha(); },
  somai: d => { const s = F.items.reduce((a, i) => a + i.cents, 0); if (!s) return toast('Coloque o valor dos itens primeiro.'); F.total = Math.round(s * (100 + +d.t) / 100); redesenha(); },
  limpar: () => { foto = null; store.set('racha_rasc_' + gid, null); F = null; render(false, true); scrollTo(0, 0); },
  copix: () => P.total && copiar(pixCode(M(P.to).pix, P.total), 'Código Pix copiado. Cole no app do banco.'), cochave: () => copiar(M(P.to).pix.key, 'Chave copiada.'),
  apagar: async d => { if (await op({ op: 'entry.delete', id: d.id })) { voltar(); toast('Foi para a lixeira.', 'Desfazer', () => op({ op: 'entry.restore', id: d.id }, 'Restaurado.')); } },
  restaurar: d => op({ op: 'entry.restore', id: d.id }, 'Restaurado.'),
  remover: async d => { const n = M(d.id).name; if (await confirma(`Remover ${n} do grupo?`, 'Só dá para remover quem não está em nenhum gasto.', 'Remover', true) && await op({ op: 'member.remove', id: d.id }, `${n} saiu do grupo.`)) ir('galera', true); },
  verificar: async () => { toast('Conferindo…'); try { const d = await api(`g/${gid}/verify`, {}); setState(d); render(true, true); const c = d.check; toast(`${c.entries} ${c.entries === 1 ? 'lançamento conferido' : 'lançamentos conferidos'}. ${c.restored ? c.restored + ' recuperado do backup.' : 'Tudo no lugar.'}`); } catch (e) { toast(e.message); } },
  exportar: async () => {
    try {
      const d = await api(`g/${gid}/backup`), q = s => { s = String(s); if (/^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; }, r = c => (c / 100).toFixed(2).replace('.', ','), ms = d.members;
      const csv = '\ufeff' + [['Data', 'Tipo', 'Descrição', 'Categoria', 'Pagou', 'Recebeu', 'Foto', 'Total', 'Situação', ...ms.map(m => 'Parte de ' + m.name)], ...d.entries.slice().sort((a, b) => a.date < b.date ? -1 : 1).map(e => [e.date.split('-').reverse().join('/'), e.kind === 'exp' ? 'Gasto' : 'Acerto', e.desc || '', CATS[e.cat] || '', e.kind === 'exp' ? Object.entries(paidBy(e)).map(([i, v]) => M(i).name + (e.payers ? ' ' + brl(v) : '')).join(' + ') : M(e.from).name, e.to ? M(e.to).name : '', e.photo ? 'Sim' : '', r(e.total), e.del ? 'Na lixeira' : 'Vale', ...ms.map(m => e.shares?.[m.id] ? r(e.shares[m.id]) : '')])].map(l => l.map(q).join(';')).join('\r\n');
      const nome = `racha-${today()}.csv`, f = new File([csv], nome, { type: 'text/csv' });
      if (navigator.canShare?.({ files: [f] })) try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Cópia baixada. Abre no Excel ou no Google Planilhas.');
    } catch (e) { toast(e.message); }
  },
};
if (gid) cliques(A);

app.addEventListener('input', e => {
  if (!gid) return; const t = e.target, d = t.dataset;
  const money = () => { const c = cents(t.value); t.value = din(c); t.setSelectionRange?.(t.value.length, t.value.length); return c; };
  if (t.id === 'total') { F.total = money(); reconta(); }
  else if (d.val) { F.vals[d.val] = money(); reconta(); }
  else if (d.pay) { const v = money(); if (v) F.pays[d.pay] = v; else delete F.pays[d.pay]; reconta(); }
  else if (d.iv) { F.items[d.iv].cents = money(); reconta(); }
  else if (d.in) { F.items[d.in].name = t.value; guarda(); }
  else if (t.id === 'desc') { F.desc = t.value; if ($('#ddesc').textContent) $('#ddesc').textContent = problema(t.value, REGRA.gasto) || ''; if (F.auto) { const c = ADIV.find(([, r]) => r.test(t.value))?.[0] || 'outros'; if (c !== F.cat) { F.cat = c; const l = $('[data-k=cat].linb b'); if (l) l.innerHTML = `<span class="linha" style="gap:8px">${ic(c, 20)}${CATS[c]}</span>`; if ($('#cats')) $('#cats').innerHTML = cats(); } } guarda(); }
  else if (t.id === 'obs') { F.obs = t.value; guarda(); }
  else if (t.id === 'data') { F.date = t.value; guarda(); }
  else if (t.id === 'ptotal') { P.total = money(); if ($('#copix')) $('#copix').disabled = !P.total; }
  else if (t.id === 'pdata') P.date = t.value;
  else if (t.id === 'rap') $('#rapd').innerHTML = dicaRapida(t.value);
  else if (t.id === 'busca') { busca = t.value; $('#res').innerHTML = resultado(); }
});

app.addEventListener('change', async e => { if (e.target.id !== 'foto' || !e.target.files[0]) return; const f = F; try { const u = await encolhe(e.target.files[0]); if (F === f) { foto = u; F.photo = null; redesenha(); } } catch (x) { toast(x.message); } });

async function dentro() { // já com sessão: aceita o convite, se houver, e abre o grupo
  let d = await api(`g/${gid}` + (inv ? `?inv=${inv}` : '')); if (d.locked && d.who) d = await api(`g/${gid}/join`, { inv });
  setState(d); entrando = null; if (!d.locked) await flush(); atual = ''; render(false, true); scrollTo(0, 0);
}
const E = {
  async entrar() { const d = await fazLogin(); lembra(d.user); await dentro(); },
  async criarconta() { const d = await api('auth/signup', { ...lerCriar(), gid, inv }); lembra(d.user); await dentro(); },
  rapido() { const r = entende($('#rap').value, ativos(), S.me, today()); if (!r.desc && !r.total) return $('#rap').focus(); F = { ...rascunho(), id: newId(), total: r.total, desc: r.desc, payer: r.payer, date: r.date, who: r.who || ativos().map(m => m.id), mode: 'equal', multi: false, pays: {}, back: false, obs: '', ab: [], cat: ADIV.find(([, x]) => x.test(r.desc))?.[0] || 'outros', auto: true }; guarda(); ir('novo'); },
  comenta: (f, b) => { const text = $('#com').value; $('#com').value = ''; return op({ op: 'entry.comment', id: f.dataset.id, text, flag: b?.value === 'erro' }, b?.value === 'erro' ? 'Avisado. Aparece para todo mundo.' : null).then(ok => { if (!ok && $('#com')) $('#com').value = text; }); },
  async gasto() {
    F.desc = F.desc.trim(); const s = splitDe(F), r = computeShares(F.total, s);
    if (!F.total) { $('#total').focus(); return toast('Coloque o valor do gasto.'); }
    const pd = problema(F.desc, REGRA.gasto); if (pd) { $('#ddesc').textContent = pd; $('#desc').focus(); $('#desc').scrollIntoView({ block: 'center' }); return; }
    if (!F.vago && duvidoso(F.desc) && !S.entries.some(e => e.desc?.toLowerCase() === F.desc.toLowerCase())) { if (!await confirma(`Só “${F.desc}”?`, 'A galera vai entender o que foi esse gasto? Se der, escreva um pouco mais.', 'Salvar assim')) return $('#desc')?.focus(); if (!F) return; F.vago = true; } if (r.error) { $('#pq').scrollIntoView({ block: 'center' }); return toast(r.error); } if (!F.date) return toast('Escolha a data.');
    if (erroPag()) { if (!F.ab.includes('pagou')) A.abre({ k: 'pagou' }); return toast(erroPag()); }
    if (!F.alto && F.total >= 300000 && !await confirma(`${brl(F.total)} mesmo?`, 'É um valor alto. Confira se não escapou um zero.', 'Está certo')) return $('#total')?.focus(); if (!F) return; F.alto = true;
    const igual = !F.id0 && !F.pode && vivos().find(e => e.kind === 'exp' && e.id !== F.id && e.total === F.total && e.date === F.date);
    if (igual) { if (!await confirma('Gasto repetido?', `${M(igual.by).name} já lançou ${igual.desc}, ${brl(igual.total)}, no mesmo dia. Se for outro gasto, pode salvar.`, 'É outro, salvar')) return; if (!F) return; F.pode = true; }
    const pid = foto ? newId() : F.photo;
    const aqui = location.hash, eraNovo = !F.id0, idg = F.id, res = await lancar({ op: 'expense.save', id: F.id, ...(F.id0 && { baseRev: F.baseRev }), desc: F.desc, ...(F.back && { back: true }), ...(F.obs.trim() && { obs: F.obs.trim() }), cat: F.cat, date: F.date, payer: F.payer, ...(F.multi && { payers: F.pays }), ...(pid && { photo: pid }), ...(foto && { foto }), total: F.total, split: s }); foto = null;
    if (eraNovo) store.set('racha_rasc_' + gid, null); if (location.hash === aqui) { F = null; if (eraNovo) ir('inicio', true); else voltar(); } else render(true);
    if (res !== 'ok') toast('Sem internet. Ficou guardado neste celular e sobe sozinho.'); else if (eraNovo) toast('Salvo. A galera já vê no app.', 'Avisar no Whats', () => { const e = entries().find(x => x.id === idg); if (e) avisa(e); }); else toast('Gasto salvo.');
  },
  async pagar() {
    if (!P.total) { $('#ptotal').focus(); return toast('Coloque o valor pago.'); } if (!P.date) return toast('Escolha a data.');
    const aqui = location.hash, res = await lancar({ op: 'pay.save', id: P.id, ...(P.id0 && { baseRev: P.baseRev }), from: P.from, to: P.to, total: P.total, date: P.date }); if (location.hash === aqui) { P = null; voltar(); } else render(true);
    toast(res === 'ok' ? 'Pagamento registrado.' : 'Sem internet. Ficou guardado neste celular e sobe sozinho.');
  },
  addm: () => op({ op: 'member.add', name: $('#nomem').value }, admin() ? 'Pessoa adicionada. Mande o convite dela.' : 'Pessoa adicionada.'), renomeia: f => op({ op: 'member.rename', id: f.dataset.id, name: $('#ren').value }, 'Nome trocado.'),
  grupo: () => op({ op: 'group.rename', name: $('#gn').value }, 'Nome do grupo trocado.'),
  eunome: () => op({ op: 'member.rename', id: S.me, name: $('#meun').value }, 'Nome trocado.'),
};

if (gid) formularios(E, x => { if (x.status === 401) refresh(true); });

// ---------- início ----------
if (!gid) casa();
else {
  const c = store.get('racha_cache_' + gid, null); if (c) { S = c; render(); }
  refresh().then(() => { if (!atual && !S?.locked) render(false, true); });
  // procura novidade a cada 12 s enquanto a pessoa mexe; parado, a cada 1 min. Economiza o plano grátis.
  let mexeu = Date.now(), olhou = Date.now(); for (const x of ['pointerdown', 'keydown', 'scroll']) addEventListener(x, () => { mexeu = Date.now(); }, { passive: true });
  setInterval(() => { const n = Date.now(); if (document.hidden || estaOcupado() || !S || S.locked || n - olhou < (n - mexeu < 12e4 ? 11500 : 6e4)) return; olhou = n; refresh(); }, 4000);
  addEventListener('online', () => refresh()); document.addEventListener('visibilitychange', () => { if (!document.hidden && !estaOcupado()) refresh(); });
}
