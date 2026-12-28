import { brl, computeShares, checkPayers, paidBy, balances, settle, pixCode } from './calc.js';
import { ic } from './icons.js';

const app = document.getElementById('app'), $ = s => app.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const newId = () => crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const cap = s => s[0].toUpperCase() + s.slice(1);
const dia = d => { if (d === today()) return 'Hoje'; const [y, m, x] = d.split('-').map(Number), t = new Date(y, m - 1, x), n = new Date(); n.setHours(0, 0, 0, 0); if (Math.round((n - t) / 864e5) === 1) return 'Ontem'; return cap(t.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', ...(y !== n.getFullYear() && { year: 'numeric' }) })); };
const hora = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const CATS = { mercado: 'Mercado', comida: 'Comida', bebida: 'Bebida', casa: 'Casa', transporte: 'Transporte', festa: 'Festa', passeio: 'Passeio', outros: 'Outros' };
const ADIV = [['bebida', /cerv|beb|gelo|vodk|gin|whisk|chopp?|bar\b|energ|drink|vinho|espumante|corote|cacha/i], ['transporte', /uber|gasol|combust|ped[aá]g|estacion|[oô]nibus|99\b|posto|carro|alcool|etanol/i], ['casa', /alug|airbnb|casa|apto|ap\b|hotel|luz|[aá]gua\b|limpeza|reserva/i], ['mercado', /mercad|carne|carv|churras|feira|p[aã]o|padaria|atacad|angeloni|bistek|fort\b/i], ['comida', /ifood|pizza|lanche|almo|janta|restaur|a[cç]a[ií]|hamb|burg|sushi|caf[eé]|sorvete|pastel|comida|mc\b/i], ['festa', /festa|ingress|balada|fogos|virada|camarote|show|r[eé]veillon/i], ['passeio', /barco|passeio|parque|bondinho|tirolesa|ilha|trilha|jet/i]];

// ---------- dados ----------
const gid = location.pathname.match(/^\/g\/([a-z2-9]+)/)?.[1];
let S = null;            // estado que veio do servidor
let out = gid ? store.get('racha_fila_' + gid, []) : []; // lançamentos esperando a internet
let inv = null; // link pessoal: identifica a pessoa sem perguntar quem é
if (gid) { const h = location.hash.match(/^#eu-([a-z2-9]{14})$/); inv = store.get('racha_inv_' + gid, null); if (h) { inv = h[1]; store.set('racha_inv_' + gid, inv); history.replaceState(null, '', location.pathname); } }
let confereInv = !!inv;
let online = true, F = null, P = null, busy = false, filtro = 'todos', busca = '', entrando = null;

class Net extends Error {}
async function api(path, body) {
  let r; const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
  try { r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', headers: body && { 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: ctl.signal, credentials: 'same-origin' }); }
  catch { throw new Net('Sem internet agora.'); } finally { clearTimeout(t); }
  if (r.status === 204) return null;
  const d = await r.json().catch(() => null);
  if (!r.ok || !d) { const m = d?.error || 'O servidor não respondeu direito. Tente de novo.'; const e = r.status >= 500 || r.status === 429 && !d ? new Net(m) : new Error(m); e.status = r.status; throw e; }
  return d;
}
function setState(d) {
  if (!d) return; S = d; online = true;
  if (d.locked) return;
  store.set('racha_cache_' + gid, d);
  const g = store.get('racha_grupos', []).filter(x => x.id !== gid); store.set('racha_grupos', [{ id: gid, name: d.name }, ...g].slice(0, 20));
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
const conta = () => { const b = balances(S.members.map(m => m.id), entries()); return { b, t: settle(Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.bal]))) }; };
const pagou = (e, id) => e.kind === 'exp' ? paidBy(e)[id] || 0 : 0;
const canEdit = e => admin() || [e.by, e.from, e.to].includes(S.me) || pagou(e, S.me) > 0;
const quemPagou = e => { const l = Object.entries(paidBy(e)).sort((a, b) => b[1] - a[1]).map(([i]) => nm(i)); return `${l.length > 3 ? `${l[0]} e mais ${l.length - 1}` : lista(l)} ${l.length > 1 ? 'pagaram' : 'pagou'}`; };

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
      catch (e) { if (e instanceof Net) { online = false; return; } if (e.status === 401) { await refresh(true); return; } if (e.status === 429) return; o.err = e.message; saveOut(); }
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
    const d = await api(`g/${gid}` + (inv && (confereInv || !S || S.locked || force) ? `?inv=${inv}` : S && !S.locked && !force ? `?v=${S.v}` : ''));
    confereInv = false;
    if (d && !d.locked && d.invOf && d.invOf !== d.me) { const q = d.members.find(m => m.id === d.invOf); store.set('racha_inv_' + gid, inv = null); if (q) setTimeout(() => toast(`Esse link é de ${q.name}. Neste celular você já está como ${d.members.find(m => m.id === d.me).name}.`), 300); }
    const volta = !online; online = true; if (d) setState(d);
    if (out.length && !S.locked) { await flush(); render(true); } else if (d || volta) render(true);
  } catch (e) {
    if (e instanceof Net) { const muda = online; online = false; if (!S) { S = store.get('racha_cache_' + gid, null); } if (S) { if (muda) render(true); } else app.innerHTML = `<div class="casa"><h1>Sem internet</h1><p>Precisa de sinal para abrir o grupo pela primeira vez neste celular.</p><button class="btn az" data-a="recarrega">Tentar de novo</button></div>`; }
    else app.innerHTML = `<div class="casa"><h1>Não deu para abrir</h1><p>${esc(e.message)}</p><button class="btn az" data-a="recarrega">Tentar de novo</button></div>`;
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
const barra = (t, extra = '') => `<header class="barra"><button class="redondo" data-a="voltar" aria-label="Voltar">${ic('volta', 28)}</button><h1 class="corta">${t}</h1>${extra}</header>`;
const nav = v => `<nav class="aba" aria-label="Seções"><ul>${[['inicio', 'Início'], ['gastos', 'Gastos'], ['novo', ''], ['acertos', 'Acertos'], ['galera', 'Galera']].map(([k, t]) => k === 'novo' ? `<li><a class="novo" href="#novo" aria-label="Novo gasto">${ic('mais', 30)}</a></li>` : `<li><a href="#${k}" ${v === k ? 'aria-current="page"' : ''}>${ic(k, 24)}${t}</a></li>`).join('')}</ul></nav>`;
const avisos = () => {
  const er = out.filter(o => o.err), w = out.length - er.length; let h = '';
  if (w) h += `<div class="aviso">${ic('semnet')}<span class="cresce">${w === 1 ? '1 lançamento guardado' : w + ' lançamentos guardados'} neste celular. Sobe sozinho quando a internet voltar.</span><button class="txt" data-a="tentar">Tentar</button></div>`;
  else if (!online) h += `<div class="aviso">${ic('semnet')}<span>Sem internet. Você está vendo a última versão salva neste celular.</span></div>`;
  for (const o of er) h += `<div class="aviso erro"><span class="cresce"><b>${esc(o.desc || 'Pagamento')} (${brl(o.total)}) não foi aceito.</b> ${esc(o.err)}</span><button class="txt" data-a="descartar" data-id="${esc(o.id)}">Descartar</button></div>`;
  return h;
};
function linhaE(e, p = S.me) {
  if (e.kind === 'pay') return `<li><a class="item" style="color:inherit;text-decoration:none" href="#gasto-${esc(e.id)}"><span class="cat pg">${ic('acertos')}</span><span class="cresce"><b class="corta">${nm(e.from)} pagou ${e.to === S.me ? 'você' : esc(M(e.to).name)}</b><span class="mut peq">Acerto${e.wait ? ', esperando internet' : ''}</span></span><span class="num">${brl(e.total)}</span></a></li>`;
  const minha = e.shares[p] || 0, d = pagou(e, p) - minha;
  const dir = pagou(e, p) || minha ? `<span class="peq ${cor(d)}">${d > 0 ? 'recebe ' + brl(d) : d < 0 ? 'deve ' + brl(-d) : 'zerado'}</span>` : '<span class="peq mut">fora desta</span>';
  return `<li><a class="item" style="color:inherit;text-decoration:none" href="#gasto-${esc(e.id)}"><span class="cat">${ic(CATS[e.cat] ? e.cat : 'outros')}</span><span class="cresce"><b class="corta">${esc(e.desc)}</b><span class="mut peq corta">${quemPagou(e)}${e.photo || e.foto ? ', com foto' : ''}${e.wait ? ', esperando internet' : ''}</span></span><span class="fim"><span class="num">${brl(e.total)}</span><br>${dir}</span></a></li>`;
}
const porData = (a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.at - a.at;
const porDia = l => { let u = '', h = ''; for (const e of l.sort(porData)) { if (e.date !== u) { h += (u ? '</ul>' : '') + `<h3 class="dia">${dia(e.date)}</h3><ul class="lista">`; u = e.date; } h += linhaE(e); } return h + (u ? '</ul>' : ''); };
function cartao(t) {
  const devo = t.from === S.me, rec = t.to === S.me, meu = devo || rec;
  const frase = devo ? `Você paga ${esc(M(t.to).name)}` : rec ? `${esc(M(t.from).name)} paga você` : `${esc(M(t.from).name)} paga ${esc(M(t.to).name)}`;
  const zap = `Oi ${M(t.from).name}! No racha do ${S.name} falta você me passar ${brl(t.total)}. Os detalhes estão aqui: ${location.origin}/g/${gid}`;
  return `<div class="acerto"><div class="linha">${av(t.from, 'm')}<span class="cresce"><b>${frase}</b></span><span class="num ${devo ? 'neg' : rec ? 'pos' : ''}">${brl(t.total)}</span></div>
  ${meu || admin() ? `<div class="par">${devo ? `<a class="btn az peqb" href="#pagar-${t.from}-${t.to}">${M(t.to).pix ? 'Pagar com Pix' : 'Pagar'}</a>` : `<a class="btn peqb" href="#pagar-${t.from}-${t.to}">Já foi pago</a>`}${rec ? `<a class="btn peqb" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(zap)}">Cobrar no Whats</a>` : ''}</div>` : ''}</div>`;
}
let tt; function toast(msg, acao, fn) {
  const t = document.getElementById('toast'); clearTimeout(tt); t.innerHTML = `<div><span></span>${acao ? '<button></button>' : ''}</div>`; t.querySelector('span').textContent = msg;
  if (acao) { const b = t.querySelector('button'); b.textContent = acao; b.onclick = () => { t.innerHTML = ''; fn(); }; } tt = setTimeout(() => t.innerHTML = '', acao ? 8000 : 4000);
}

// ---------- telas ----------
const V = {
  inicio() {
    const { b, t } = conta(), v = b[S.me].bal, es = vivos();
    const outros = ativos().filter(m => m.id !== S.me).sort((x, y) => Math.abs(b[y.id].bal) - Math.abs(b[x.id].bal)).slice(0, 8);
    const ord = S.members.filter(m => outros.includes(m)).map(m => m.id), meus = t.filter(x => x.from === S.me || x.to === S.me);
    const centro = !es.length ? `<h1>Mesa vazia</h1><p>Lance o primeiro gasto e a conta aparece aqui.</p><a class="btn pr" style="margin-top:10px" href="#novo">Lançar gasto</a>`
      : v ? `<p>${v > 0 ? 'Você tem a receber' : 'Você está devendo'}</p><div class="val">${brl(Math.abs(v))}</div>` : `<p>Você está quite</p><div class="val">R$ 0,00</div>`;
    const ult = es.sort((x, y) => y.at - x.at).slice(0, 6);
    return `<section class="mar"><div class="topo"><h1 class="corta">${esc(S.name)}</h1><a class="redondo" href="#conta" aria-label="Minha conta">${ic('eu')}</a></div>
    ${mesa(ord, centro, id => `<button data-a="ir" data-h="pessoa-${id}" aria-label="Painel de ${esc(M(id).name)}, saldo ${sinal(b[id].bal)}">${av(id)}<span><span class="corta">${esc(M(id).name)}</span><b>${b[id].bal ? sinal(b[id].bal) : 'quite'}</b></span></button>`)}</section>
    <main class="pag">${avisos()}
    ${meus.length ? `<section><div class="cab"><h2>Para você acertar</h2></div><div class="acertos">${meus.map(cartao).join('')}</div></section>` : es.length ? `<p class="vazio">Você não tem nada para acertar agora.</p>` : ''}
    ${ult.length ? `<section><div class="cab"><h2>Últimos lançamentos</h2><a class="txt" href="#gastos">Ver todos</a></div><ul class="lista">${ult.map(e => linhaE(e)).join('')}</ul></section>` : ''}
    <a class="btn" href="#pessoa-${S.me}">Ver meu painel completo</a></main>${nav('inicio')}`;
  },
  gastos() {
    const all = vivos(), ex = all.filter(e => e.kind === 'exp'), tot = ex.reduce((s, e) => s + e.total, 0), minha = ex.reduce((s, e) => s + (e.shares[S.me] || 0), 0);
    return `<section class="mar"><div class="topo"><h1>Gastos</h1></div><div class="linha"><div class="cresce"><p>Total do grupo</p><h1 class="num" style="font-size:32px">${brl(tot)}</h1></div><div class="fim"><p>Sua parte</p><h1 class="num" style="font-size:22px">${brl(minha)}</h1></div></div></section>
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
    <section><div class="cab"><h2>Saldo de cada um</h2></div><ul class="contas">${ativos().slice().sort((x, y) => b[y.id].bal - b[x.id].bal).map(m => `<li style="font-weight:500;font-size:17px"><span>${nm(m.id)}</span><span class="num ${cor(b[m.id].bal)}">${sinal(b[m.id].bal)}</span></li>`).join('')}<li><span>Soma, tem que dar zero</span><span class="num">${brl(soma)}</span></li></ul></section>
    ${pg.length ? `<section><div class="cab"><h2>Pagamentos registrados</h2></div>${porDia(pg)}</section>` : ''}</main>${nav('acertos')}`;
  },
  galera() {
    const { b } = conta(), falta = ativos().filter(m => !m.claimed);
    return `<section class="mar"><div class="topo"><h1>Galera</h1><a class="redondo" href="#conta" aria-label="Minha conta">${ic('eu')}</a></div><p>${ativos().length} pessoas em ${esc(S.name)}</p></section>
    <main class="pag">${avisos()}${falta.length ? admin() ? `<section><h2>Falta entrar</h2><p class="mut" style="margin:4px 0 6px">Cada link já identifica a pessoa. Mande no privado, um para cada.</p><ul class="lista">${falta.map(m => `<li class="linha" style="padding:10px 0">${av(m.id, 'm')}<b class="cresce corta">${esc(m.name)}</b><button class="btn am peqb" data-a="acesso" data-id="${m.id}">${ic('manda', 20)} Mandar link</button></li>`).join('')}</ul></section>` : `<p class="mut">Ainda não ${falta.length === 1 ? 'entrou' : 'entraram'}: ${lista(falta.map(m => esc(m.name)))}. ${nm(S.admin)} manda o link de acesso de cada um.</p>` : ''}
    <ul class="lista">${ativos().map(m => `<li><button class="item" data-a="ir" data-h="pessoa-${m.id}">${av(m.id)}<span class="cresce"><b class="corta">${esc(m.name)}${m.id === S.me ? ' (você)' : ''}</b><span class="mut peq">${m.id === S.admin ? 'Administra o grupo' : m.claimed ? 'Pagou ' + brl(b[m.id].paid) : 'Ainda não entrou'}</span></span><span class="num ${cor(b[m.id].bal)}">${sinal(b[m.id].bal)}</span>${ic('vai', 20)}</button></li>`).join('')}</ul>
    <form data-f="addm" class="campo"><label for="nomem">Adicionar pessoa</label><div class="linha"><input type="text" id="nomem" maxlength="24" placeholder="Nome" autocomplete="off" required><button class="btn">Adicionar</button></div></form>
    <section><div class="cab"><h2>Segurança dos dados</h2></div><p class="mut" style="margin-bottom:12px">Cada lançamento é salvo no servidor com uma cópia de cada alteração. Apagar só manda para a lixeira.</p><div class="par"><button class="btn peqb" data-a="verificar">${ic('escudo')} Conferir backup</button><button class="btn peqb" data-a="exportar">${ic('baixa')} Baixar cópia</button><a class="btn peqb" href="#historico">${ic('hist')} Histórico</a></div></section></main>${nav('galera')}`;
  },
  pessoa(id) {
    const m = S.members.find(x => x.id === id); if (!m) return sumiu();
    const { b, t } = conta(), x = b[id], es = vivos().filter(e => [e.from, e.to].includes(id) || pagou(e, id) || e.shares?.[id]).sort(porData), v = id === S.me;
    const cs = {}; for (const e of es) if (e.shares?.[id]) cs[e.cat] = (cs[e.cat] || 0) + e.shares[id];
    const cl = Object.entries(cs).sort((p, q) => q[1] - p[1]), mx = cl[0]?.[1] || 1, seus = t.filter(q => q.from === id || q.to === id);
    return `${barra(v ? 'Seu painel' : esc(m.name), v ? '' : '')}<main class="pag sub" style="padding-top:8px">
    <div class="linha">${av(id, 'g')}<div><p class="mut">${x.bal > 0 ? 'Tem a receber' : x.bal < 0 ? 'Está devendo' : 'Está quite'}</p><div class="num ${cor(x.bal)}" style="font-size:36px;line-height:1.1;font-weight:750">${brl(Math.abs(x.bal))}</div></div></div>
    <section><h2>De onde vem esse saldo</h2><ul class="contas"><li><span>Pagou em gastos</span><span class="num">+${brl(x.paid)}</span></li><li><span>Consumiu</span><span class="num">−${brl(x.used)}</span></li>${x.sent ? `<li><span>Já pagou em acertos</span><span class="num">+${brl(x.sent)}</span></li>` : ''}${x.got ? `<li><span>Já recebeu em acertos</span><span class="num">−${brl(x.got)}</span></li>` : ''}<li><span>Saldo</span><span class="num ${cor(x.bal)}">${sinal(x.bal)}</span></li></ul></section>
    ${seus.length ? `<section><div class="cab"><h2>Para ficar quite</h2></div><div class="acertos">${seus.map(cartao).join('')}</div></section>` : ''}
    ${cl.length ? `<section><h2 style="margin-bottom:14px">No que gastou</h2><div class="barras">${cl.map(([c, q]) => `<div><div class="linha"><span class="cresce">${CATS[c] || 'Outros'}</span><span class="num">${brl(q)}</span></div><div class="t"><i style="width:${Math.max(2, q / mx * 100)}%"></i></div></div>`).join('')}</div></section>` : ''}
    <section><h2>Lançamentos</h2>${es.length ? `<ul class="lista">${es.map(e => linhaE(e, id)).join('')}</ul>` : '<p class="vazio">Nada lançado ainda.</p>'}</section>
    ${admin() && !v ? `<section><div class="cab"><h2>Administrar ${esc(m.name)}</h2></div><form data-f="renomeia" data-id="${id}" class="linha" style="margin-bottom:12px"><input type="text" id="ren" aria-label="Nome" maxlength="24" value="${esc(m.name)}" required><button class="btn">Renomear</button></form><div class="par">${m.claimed ? `<button class="btn peqb" data-a="liberar" data-id="${id}">Esqueceu a senha</button>` : `<button class="btn am peqb" data-a="acesso" data-id="${id}">Mandar link</button>`}<button class="btn verm peqb" data-a="remover" data-id="${id}">Remover do grupo</button></div></section>` : ''}</main>`;
  },
  gasto(id) {
    const e = entries().find(x => x.id === id); if (!e) return sumiu();
    const hs = S.log.filter(l => l.e === id), acoes = e.del ? (canEdit(e) || e.delBy === S.me ? `<button class="btn az" data-a="restaurar" data-id="${esc(id)}">${ic('desfaz')} Restaurar</button>` : '')
      : e.wait ? '' : canEdit(e) ? `<div class="par"><a class="btn" href="#${e.kind === 'exp' ? 'editar-' + esc(id) : `mudar-${esc(id)}`}">${ic('lapis')} Editar</a><button class="btn verm" data-a="apagar" data-id="${esc(id)}">${ic('lixo')} Apagar</button></div>` : `<p class="mut peq">Só quem lançou, quem pagou ou ${nm(S.admin)} pode mudar.</p>`;
    const corpo = e.kind === 'pay' ? `<div class="linha">${av(e.from)}<span class="cresce"><b>${nm(e.from)} pagou ${e.to === S.me ? 'você' : esc(M(e.to).name)}</b></span></div>`
      : `<section><h2>Quem entrou e quanto</h2><ul class="gente">${Object.entries(e.shares).sort((a, b) => b[1] - a[1]).map(([i, v]) => `<li>${av(i, 'm')}<span class="cresce">${nm(i)}${e.split.mode === 'parts' ? ` <span class="mut peq">${e.split.parts[i]} ${e.split.parts[i] > 1 ? 'partes' : 'parte'}</span>` : ''}</span><span class="num">${brl(v)}</span></li>`).join('')}</ul></section>
      ${e.split.mode === 'items' ? `<section><h2>Itens</h2><ul class="lista">${e.split.items.map(i => `<li class="linha" style="padding:12px 0"><span class="cresce">${esc(i.name || 'Item')}<br><span class="mut peq">${lista(i.who.map(nm))}</span></span><span class="num">${brl(i.cents)}</span></li>`).join('')}${(r => r > 0 ? `<li class="linha" style="padding:12px 0"><span class="cresce">Taxa e diferença<br><span class="mut peq">na proporção do consumo</span></span><span class="num">${brl(r)}</span></li>` : '')(e.total - e.split.items.reduce((s, i) => s + i.cents, 0))}</ul></section>` : ''}`;
    return `${barra(e.kind === 'pay' ? 'Acerto' : esc(e.desc))}<main class="pag sub" style="padding-top:8px">${e.del ? `<div class="aviso erro">${ic('lixo')}<span>Na lixeira. Não conta no saldo de ninguém.</span></div>` : ''}${e.wait ? `<div class="aviso">${ic('semnet')}<span>Guardado neste celular, esperando internet.</span></div>` : ''}
    <div><div class="num" style="font-size:44px;line-height:1.1;font-weight:750">${brl(e.total)}</div><p class="mut">${e.kind === 'exp' ? `${quemPagou(e)}, ` : ''}${dia(e.date).toLowerCase()}</p></div>${e.payers ? `<section><h2>Quem pagou</h2><ul class="gente">${Object.entries(e.payers).sort((a, b) => b[1] - a[1]).map(([i, v]) => `<li>${av(i, 'm')}<span class="cresce">${nm(i)}</span><span class="num">${brl(v)}</span></li>`).join('')}</ul></section>` : ''}${corpo}${e.photo || e.foto ? `<section><h2 style="margin-bottom:10px">Comprovante</h2><img class="foto" alt="Foto do comprovante" src="${e.foto ? e.foto : `/api/g/${gid}/photo/${esc(e.photo)}`}"></section>` : ''}${acoes}
    ${hs.length ? `<section><h2>Histórico</h2><ul class="lista">${hs.map(logL).join('')}</ul></section>` : ''}</main>`;
  },
  resumo() {
    const ex = vivos().filter(e => e.kind === 'exp'), tot = ex.reduce((s, e) => s + e.total, 0), { b } = conta(), soma = {}, ds = {};
    for (const e of ex) { soma[e.cat] = (soma[e.cat] || 0) + e.total; ds[e.date] = (ds[e.date] || 0) + e.total; }
    const barras = (l, f) => { const mx = Math.max(1, ...l.map(x => x[1])); return `<div class="barras">${l.map(([k, v]) => `<div><div class="linha"><span class="cresce">${f(k)}</span><span class="num">${brl(v)}</span></div><div class="t"><i style="width:${v / mx * 100}%"></i></div></div>`).join('')}</div>`; };
    const ord = o => Object.entries(o).sort((x, y) => y[1] - x[1]), ps = k => ativos().map(m => [m.id, b[m.id][k]]).sort((x, y) => y[1] - x[1]);
    return `${barra('Resumo do grupo')}<main class="pag sub" style="padding-top:8px">${ex.length ? `<div><p class="mut">Total em ${ex.length} ${ex.length > 1 ? 'gastos' : 'gasto'}</p><div class="num" style="font-size:40px;line-height:1.1;font-weight:750">${brl(tot)}</div></div>
    <section><h2 class="tit">No que foi</h2>${barras(ord(soma), k => CATS[k] || 'Outros')}</section><section><h2 class="tit">Quem consumiu</h2>${barras(ps('used'), nm)}</section><section><h2 class="tit">Quem pagou as contas</h2>${barras(ps('paid'), nm)}</section><section><h2 class="tit">Por dia</h2>${barras(Object.entries(ds).sort((x, y) => x[0] < y[0] ? 1 : -1), dia)}</section>` : '<p class="vazio">Quando tiver gasto lançado, o resumo aparece aqui.</p>'}</main>`;
  },
  lixeira() { const l = S.entries.filter(e => e.del).sort((a, b) => b.del - a.del); return `${barra('Lixeira')}<main class="pag sub" style="padding-top:8px"><p class="mut">Nada daqui conta no saldo. Toque para ver e restaurar.</p>${l.length ? `<ul class="lista">${l.map(e => linhaE(e)).join('')}</ul>` : '<p class="vazio">Lixeira vazia.</p>'}</main>`; },
  historico() { return `${barra('Histórico')}<main class="pag sub" style="padding-top:8px"><p class="mut">Tudo o que cada um fez no grupo, do mais novo para o mais antigo.</p><ul class="lista">${S.log.map(logL).join('')}</ul></main>`; },
  conta() {
    const m = M(S.me), p = m.pix || {};
    return `${barra('Minha conta')}<main class="pag sub" style="padding-top:8px"><form class="form" data-f="perfil"><label class="campo"><span>Seu nome</span><input type="text" id="pnome" maxlength="24" value="${esc(m.name)}" required></label>
    <div><h2>Seu Pix</h2><p class="mut" style="margin-top:4px">Quem te deve copia o código já com o valor certo. A chave aparece só para quem está no grupo.</p></div>
    <label class="campo"><span>Tipo de chave</span><select id="ptipo">${[['tel', 'Celular'], ['cpf', 'CPF'], ['email', 'E-mail'], ['rand', 'Chave aleatória']].map(([k, t]) => `<option value="${k}" ${p.type === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="campo"><span>Chave</span><input type="text" id="pchave" value="${esc(p.type === 'tel' ? p.key.slice(3) : p.key || '')}" autocomplete="off" autocapitalize="none" placeholder="Ex.: 47 99999-0000"></label>
    <label class="campo"><span>Nome do titular</span><input type="text" id="ptit" maxlength="60" value="${esc(p.name || '')}" placeholder="Como está no banco" autocomplete="off"></label>
    <button class="btn az">Salvar</button></form>
    <form class="form" data-f="senha"><h2>Trocar senha</h2><input type="text" autocomplete="username" value="${esc(m.name)}" hidden><label class="campo"><span>Senha atual</span><input type="password" id="s0" autocomplete="current-password" required></label><label class="campo"><span>Senha nova</span><input type="password" id="s1" autocomplete="new-password" minlength="4" required></label><button class="btn">Trocar senha</button></form>
    ${admin() ? `<form data-f="grupo" class="campo"><label for="gn">Nome do grupo</label><div class="linha"><input type="text" id="gn" maxlength="40" value="${esc(S.name)}" required><button class="btn">Salvar</button></div></form>` : ''}
    <button class="btn verm" data-a="sair">${ic('sair')} Sair deste celular</button></main>`;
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
  if (d && !d.id0 && d.me === S.me) { d.who = d.who.filter(i => ids.includes(i)); d.pays ||= {}; if (ids.includes(d.payer)) return d; }
  return { me: S.me, id: newId(), desc: '', cat: 'outros', auto: true, date: today(), payer: S.me, multi: false, pays: {}, photo: null, total: 0, mode: 'equal', who: ids, parts: Object.fromEntries(ids.map(i => [i, 1])), vals: {}, items: [{ name: '', cents: 0, who: [] }] };
}
function deEntrada(e) {
  const f = { ...rascunho(), id0: 1, id: e.id, baseRev: e.rev, desc: e.desc, cat: e.cat, auto: false, date: e.date, payer: e.payer, multi: !!e.payers, pays: { ...e.payers }, photo: e.photo || null, total: e.total, mode: e.split.mode, vals: {}, items: [{ name: '', cents: 0, who: [] }], who: Object.keys(e.shares), parts: {} };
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
  if (F.mode === 'equal') corpo = `<div class="cab" style="margin:0"><span class="mut">Toque em quem entra</span><button type="button" class="txt" data-a="todos">${F.who.length === ms.length ? 'Tirar todos' : 'Marcar todos'}</button></div><ul class="gente">${ms.map(m => `<li><button type="button" class="tog" data-a="tog" data-id="${m.id}" aria-pressed="${F.who.includes(m.id)}"><span class="marca">${ic('ok', 18)}</span>${av(m.id, 'm')}<span class="cresce corta">${n(m.id)}</span><span class="num" data-sh="${m.id}">${sh[m.id] ? brl(sh[m.id]) : ''}</span></button></li>`).join('')}</ul>`;
  if (F.mode === 'parts') corpo = `<p class="mut">Quem consumiu em dobro leva 2 partes. Quem não entra fica com 0.</p><ul class="gente">${ms.map(m => `<li>${av(m.id, 'm')}<span class="cresce corta">${n(m.id)}</span><span class="passo"><button type="button" data-a="menos" data-id="${m.id}" aria-label="Tirar parte de ${esc(m.name)}">−</button><b>${F.parts[m.id] || 0}</b><button type="button" data-a="maisp" data-id="${m.id}" aria-label="Dar parte para ${esc(m.name)}">+</button></span><span class="num saida" data-sh="${m.id}">${brl(sh[m.id] || 0)}</span></li>`).join('')}</ul>`;
  if (F.mode === 'exact') corpo = `<p class="mut">Digite quanto é de cada um. Deixe vazio quem não entra.</p><ul class="gente">${ms.map(m => `<li>${av(m.id, 'm')}<label class="cresce corta" for="v-${m.id}">${n(m.id)}</label><input type="text" class="din" inputmode="numeric" id="v-${m.id}" data-val="${m.id}" placeholder="0,00" value="${din(F.vals[m.id])}" autocomplete="off"></li>`).join('')}</ul><button type="button" class="btn" data-a="resto">Dividir o que falta entre quem está vazio</button>`;
  if (F.mode === 'items') corpo = `<p class="mut">Coloque cada item e toque em quem consumiu. O que faltar para o total, como os 10%, é dividido na proporção do consumo.</p>${F.items.map((it, i) => `<div class="itemc"><div class="l1"><input type="text" id="in-${i}" data-in="${i}" maxlength="40" placeholder="Item" aria-label="Nome do item" value="${esc(it.name)}" autocomplete="off"><input type="text" class="din" id="iv-${i}" inputmode="numeric" data-iv="${i}" placeholder="0,00" aria-label="Valor do item" value="${din(it.cents)}" autocomplete="off"><button type="button" class="redondo" data-a="tirai" data-i="${i}" aria-label="Remover item">${ic('fecha')}</button></div><div class="quem">${ms.map(m => `<button type="button" data-a="togi" data-i="${i}" data-id="${m.id}" aria-pressed="${it.who.includes(m.id)}">${av(m.id, 'p')}${n(m.id)}</button>`).join('')}<button type="button" style="padding-left:12px" data-a="todosi" data-i="${i}">Todos</button></div></div>`).join('')}<button type="button" class="btn" data-a="maisi">${ic('mais')} Outro item</button><div class="par"><button type="button" class="btn peqb" data-a="somai" data-t="0">Total = soma dos itens</button><button type="button" class="btn peqb" data-a="somai" data-t="10">Soma + 10%</button></div>${`<ul class="contas" id="prev">${previa(sh)}</ul>`}`;
  return `${barra(F.id0 ? 'Editar gasto' : 'Novo gasto', F.id0 ? '' : '<button class="txt" data-a="limpar" style="padding-right:8px">Limpar</button>')}<main style="padding:8px 18px 0"><form class="form" data-f="gasto" autocomplete="off">
  <label class="total"><span>R$</span><input type="text" id="total" inputmode="numeric" placeholder="0,00" aria-label="Valor total" value="${din(F.total)}" autocomplete="off"></label>
  <label class="campo"><span>O que foi</span><input type="text" id="desc" maxlength="60" placeholder="Mercado, gelo, Uber…" value="${esc(F.desc)}" enterkeyhint="done"></label>
  <div class="chips ico" role="group" aria-label="Categoria" id="cats">${cats()}</div>
  <div class="campo"><div class="cab" style="margin:0"><span class="leg">Quem pagou</span><button type="button" class="txt" data-a="multi">${F.multi ? 'Foi uma pessoa só' : 'Foi mais de um'}</button></div>${F.multi ? `<ul class="gente" style="font-weight:400">${ms.map(m => `<li>${av(m.id, 'm')}<label class="cresce corta" for="p-${m.id}">${n(m.id)}</label><input type="text" class="din" inputmode="numeric" id="p-${m.id}" data-pay="${m.id}" placeholder="0,00" value="${din(F.pays[m.id])}" autocomplete="off"></li>`).join('')}</ul><p class="sit neg" id="spag">${erroPag() || ''}</p>` : `<div class="chips" role="group">${ms.map(m => `<button type="button" data-a="payer" data-id="${m.id}" aria-pressed="${F.payer === m.id}">${av(m.id, 'p')}${n(m.id)}</button>`).join('')}</div>`}</div>
  <label class="campo"><span>Data</span><input type="date" id="data" value="${F.date}" required></label>
  <div class="campo"><span class="leg">Comprovante</span>${foto || F.photo ? `<div class="linha"><img class="mini" alt="Foto escolhida" src="${foto || `/api/g/${gid}/photo/${esc(F.photo)}`}"><label class="btn peqb" for="foto">Trocar</label><button type="button" class="btn verm peqb" data-a="tirafoto">Tirar</button></div>` : `<label class="btn" for="foto">${ic('camera')} Colocar foto</label>`}<input type="file" id="foto" accept="image/*" class="some"></div>
  <section class="form" style="gap:14px"><h2>Como dividir</h2><div class="seg" role="group">${[['equal', 'Igual'], ['parts', 'Partes'], ['exact', 'Valor'], ['items', 'Itens']].map(([k, t]) => `<button type="button" data-a="modo" data-k="${k}" aria-pressed="${F.mode === k}">${t}</button>`).join('')}</div>${corpo}</section>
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
  ${eupago && !P.id0 ? px ? `<section class="form" style="gap:12px"><h2>1. Faça o Pix</h2><p class="mut">Copie o código e cole em “Pix copia e cola” no app do banco. Confira se aparece ${esc(px.name)} antes de confirmar.</p><button type="button" class="btn am" data-a="copix" ${P.total ? '' : 'disabled'} id="copix">${ic('copia')} Copiar código Pix</button><button type="button" class="btn" data-a="cochave">Copiar só a chave: <span class="corta">${esc(px.key)}</span></button></section><h2>2. Registre aqui</h2>` : `<p class="aviso">${esc(M(P.to).name)} ainda não cadastrou o Pix no app. Peça para preencher em Minha conta, ou pague como preferir e registre aqui.</p>` : ''}
  <label class="campo"><span>Data</span><input type="date" id="pdata" value="${P.date}" required></label>
  <button class="btn az" id="salvar">${P.id0 ? 'Salvar alterações' : eupago ? 'Já paguei, registrar' : 'Registrar como pago'}</button></form></main>`;
}

function lobby() {
  const m = !entrando && S.who, campo = 'background:#fff;color:#1a1a1a;border-color:#1a1a1a;text-align:center', novo = m && !m.claimed;
  const erro = '<p id="erro" role="alert" style="font-size:16px;color:#8f1505;font-weight:650"></p>', f = c => `<form data-f="entrar" style="display:grid;gap:10px;width:100%;max-width:290px;margin-top:10px">${c}<button class="btn pr" id="entrar">${novo ? 'Criar senha e entrar' : 'Entrar'}</button>${erro}</form>`;
  const pw = `<input type="password" id="pw" aria-label="Senha" placeholder="${novo ? 'Senha com 4 ou mais caracteres' : 'Senha'}" minlength="4" autocomplete="${novo ? 'new-password' : 'current-password'}" required style="${campo}">`;
  if (m) { S.members = [m]; return `<section class="mar porta"><h1>${esc(S.name)}</h1><div class="mesa"><ul class="lado cima"><li style="width:auto">${av(m.id, 'g')}</li></ul><div class="tampo"><h1>Oi, ${esc(m.name)}</h1><p>${novo ? 'Esse acesso é só seu. Crie uma senha.' : 'Digite a sua senha.'}</p>${f(`<input type="text" autocomplete="username" value="${esc(m.name)}" hidden>${pw}`)}<button data-a="outro" style="text-decoration:underline;min-height:44px">Não sou ${esc(m.name)}</button></div></div>${novo ? `<p>Este celular fica conectado. Em outro, entre com ${esc(m.name)} e a sua senha.</p>` : ''}</section>`; }
  return `<section class="mar porta"><h1>${esc(S.name)}</h1><div class="tampo" style="padding-block:32px"><h1>Entrar</h1>${f(`<input type="text" id="usr" aria-label="Seu nome no grupo" placeholder="Seu nome no grupo" autocomplete="username" autocapitalize="words" maxlength="24" value="${esc(store.get('racha_nome_' + gid, ''))}" required style="${campo}">${pw}`)}</div><p>${S.badInv ? `Esse link de acesso não vale mais. Peça um novo para ${esc(S.admin)}.` : `Primeira vez? Abra o link que ${esc(S.admin)} mandou só para você.`}</p></section>`;
}

let nomes = ['', '', ''];
function capa() {
  const gs = store.get('racha_grupos', []);
  return `<section class="mar"><div class="topo"><h1>Racha Aí</h1></div><div class="tampo"><h1>Divida a conta com a galera</h1><p>Cada um entra com o próprio nome e vê quanto deve e quanto recebe.</p></div></section><main class="casa">
  ${gs.length ? `<section><h2>Seus grupos</h2><ul class="lista">${gs.map(g => `<li><a class="item" style="color:inherit;text-decoration:none" href="/g/${esc(g.id)}"><b class="cresce">${esc(g.name)}</b>${ic('vai')}</a></li>`).join('')}</ul></section>` : ''}
  <form class="form" data-f="criar"><h2>Criar um grupo</h2><label class="campo"><span>Nome do grupo</span><input type="text" id="gnome" maxlength="40" placeholder="Praia, churrasco, república…" required></label><label class="campo"><span>Seu nome</span><input type="text" id="gme" maxlength="24" required></label><label class="campo"><span>Sua senha</span><input type="password" id="gpw" minlength="4" autocomplete="new-password" required></label>
  <div class="campo"><span>Quem mais participa</span><div id="gs" style="display:grid;gap:8px">${nomes.map((n, i) => `<input type="text" data-n="${i}" id="n-${i}" maxlength="24" placeholder="Nome" aria-label="Nome da pessoa ${i + 1}" value="${esc(n)}">`).join('')}</div><button type="button" class="txt" data-a="maisnome">${ic('mais', 20)} Mais uma pessoa</button></div><button class="btn az" id="salvar">Criar grupo</button></form></main>`;
}

// ---------- navegação ----------
const rota = () => { const [v, ...a] = (location.hash.slice(1) || 'inicio').split('-'); return Object.hasOwn(V, v) ? [v, ...(v === 'gasto' || v === 'editar' || v === 'mudar' ? [a.join('-')] : a)] : ['inicio']; };
let atual = '';
function render(mesma, forcar) {
  if (!gid) { app.innerHTML = capa(); return; }
  if (!S) return;
  if (S.locked) { const pw = $('#pw'); if (mesma && pw && !forcar) return; app.innerHTML = lobby(); if (!$('#usr') || $('#usr').value) $('#pw')?.focus(); else $('#usr').focus(); return; }
  const [v, ...a] = rota(), nova = location.hash !== atual;
  const comForm = ['novo', 'editar', 'pagar', 'mudar', 'conta'].includes(v);
  if (mesma && !forcar && !nova && (comForm || (app.contains(document.activeElement) && document.activeElement.matches('input,select')))) return; // não mexe enquanto a pessoa digita
  if (nova) { if (!['novo', 'editar'].includes(v)) { F = null; foto = null; } if (!['pagar', 'mudar'].includes(v)) P = null; }
  const y = scrollY; app.innerHTML = V[v](...a); if (nova) { atual = location.hash; scrollTo(0, 0); if (v === 'novo' && !F.total) $('#total')?.focus(); } else scrollTo(0, y);
  document.title = S.name + ' | Racha Aí';
}
let passos = 0;
const ir = (h, troca) => { if (troca) { history.replaceState(null, '', '#' + h); render(); } else location.hash = h; };
const voltar = () => { if (passos > 0) history.back(); else ir('inicio', true); };
addEventListener('hashchange', () => { passos++; render(); });
addEventListener('popstate', () => { passos = Math.max(0, passos - 2); });

const copiar = async (t, msg) => { try { await navigator.clipboard.writeText(t); toast(msg); } catch { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); toast(ok ? msg : 'Não deu para copiar.'); } };
const mandar = async (text, url, msg) => { if (navigator.share) try { await navigator.share(url ? { text, url } : { text }); return; } catch (e) { if (e.name === 'AbortError') return; } copiar(url ? text + ' ' + url : text, msg); };
async function op(o, msg) { try { setState(await api(`g/${gid}/op`, o)); render(true, true); if (msg) toast(msg); return true; } catch (e) { if (e.status === 401) await refresh(true); toast(e instanceof Net ? e.message + ' Isso precisa de sinal.' : e.message); return false; } }

const A = {
  recarrega: () => location.reload(), voltar, ir: d => ir(d.h), tentar: async () => { await refresh(true); toast(out.length ? 'Ainda sem internet.' : 'Tudo salvo no servidor.'); },
  descartar: d => { out = out.filter(o => o.id !== d.id); saveOut(); render(true, true); },
  outro: () => { entrando = true; render(false, true); },
  acesso: d => { const m = M(d.id); mandar(`${m.name}, esse é o seu acesso ao racha do ${S.name}. O link já entra como você, então não repassa:`, `${location.origin}/g/${gid}#eu-${m.inv}`, `Link de ${m.name} copiado. Mande só para essa pessoa.`); },
  filtro: d => { filtro = d.k; render(true, true); },
  resumo: () => mandar(`*${S.name}, acertos*\n${conta().t.map(x => `${M(x.from).name} paga ${brl(x.total)} para ${M(x.to).name}`).join('\n')}\n\n${location.origin}/g/${gid}`, null, 'Resumo copiado. Cole no grupo.'),
  todos: () => { const ms = doForm(); F.who = F.who.length === ms.length ? [] : ms.map(m => m.id); redesenha(); },
  tog: d => { F.who = F.who.includes(d.id) ? F.who.filter(i => i !== d.id) : [...F.who, d.id]; redesenha(); },
  menos: d => { F.parts[d.id] = Math.max(0, (F.parts[d.id] || 0) - 1); redesenha(); }, maisp: d => { F.parts[d.id] = Math.min(20, (F.parts[d.id] || 0) + 1); redesenha(); },
  payer: d => { F.payer = d.id; redesenha(); }, multi: () => { F.multi = !F.multi; if (!F.multi) { const m = Object.entries(F.pays).sort((a, b) => b[1] - a[1])[0]; if (m) F.payer = m[0]; F.pays = {}; } redesenha(); }, tirafoto: () => { foto = null; F.photo = null; redesenha(); }, cat: d => { F.cat = d.k; F.auto = false; redesenha(); }, modo: d => { F.mode = d.k; redesenha(); },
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
  liberar: d => confirma(`${M(d.id).name} vai sair de todos os celulares e precisar de um link novo.`, 'Criar link', () => op({ op: 'member.reset', id: d.id }, `Pronto. Agora mande o link novo para ${M(d.id).name}.`)),
  remover: d => confirma(`Remover ${M(d.id).name} do grupo?`, 'Remover', async () => { const n = M(d.id).name; if (await op({ op: 'member.remove', id: d.id }, `${n} saiu do grupo.`)) ir('galera', true); }),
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
  sair: () => { const f = async () => { try { await api(`g/${gid}/logout`, {}); } catch (e) { if (e instanceof Net) return toast('Sem internet. Tente sair quando tiver sinal.'); } for (const k of ['cache', 'rasc', 'fila']) store.set(`racha_${k}_${gid}`, null); out = []; S = null; entrando = null; confereInv = false; history.replaceState(null, '', location.pathname); await refresh(true); render(false, true); }; out.length ? confirma('Há lançamentos esperando internet neste celular. Se sair agora, eles se perdem.', 'Sair mesmo assim', f) : f(); },
  maisnome: () => { nomes.push(''); const i = nomes.length - 1; $('#gs').insertAdjacentHTML('beforeend', `<input type="text" data-n="${i}" id="n-${i}" maxlength="24" placeholder="Nome" aria-label="Nome da pessoa ${i + 1}">`); $('#n-' + i).focus(); },
};
const confirma = (t, b, fn) => toast(t, b, fn);
app.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { A[b.dataset.a]?.(b.dataset); } });

app.addEventListener('input', e => {
  const t = e.target, d = t.dataset;
  const money = () => { const c = cents(t.value); t.value = din(c); t.setSelectionRange?.(t.value.length, t.value.length); return c; };
  if (t.id === 'total') { F.total = money(); reconta(); }
  else if (d.val) { F.vals[d.val] = money(); reconta(); }
  else if (d.pay) { const v = money(); if (v) F.pays[d.pay] = v; else delete F.pays[d.pay]; reconta(); }
  else if (d.iv) { F.items[d.iv].cents = money(); reconta(); }
  else if (d.in) { F.items[d.in].name = t.value; guarda(); }
  else if (t.id === 'desc') { F.desc = t.value; if (F.auto) { const c = ADIV.find(([, r]) => r.test(t.value))?.[0] || 'outros'; if (c !== F.cat) { F.cat = c; $('#cats').innerHTML = cats(); $('#cats [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); } } guarda(); }
  else if (t.id === 'data') { F.date = t.value; guarda(); }
  else if (t.id === 'ptotal') { P.total = money(); if ($('#copix')) $('#copix').disabled = !P.total; }
  else if (t.id === 'pdata') P.date = t.value;
  else if (t.id === 'busca') { busca = t.value; $('#res').innerHTML = resultado(); }
  else if (d.n) nomes[d.n] = t.value;
});

app.addEventListener('change', async e => { if (e.target.id !== 'foto' || !e.target.files[0]) return; const f = F; try { const u = await encolhe(e.target.files[0]); if (F === f) { foto = u; F.photo = null; redesenha(); } } catch (x) { toast(x.message); } });

const E = {
  async entrar() {
    const m = !entrando && S.who;
    try { setState(await api(`g/${gid}/login`, { ...(m ? { inv } : { user: $('#usr').value }), password: $('#pw').value })); entrando = null; store.set('racha_nome_' + gid, M(S.me).name); await flush(); atual = ''; render(false, true); scrollTo(0, 0); }
    catch (e) { if (e.status === 409) { setState(await api(`g/${gid}?inv=${inv}`)); render(false, true); } if ($('#erro')) $('#erro').textContent = e.message; $('#pw')?.select(); }
  },
  async gasto() {
    F.desc = F.desc.trim(); const s = splitDe(F), r = computeShares(F.total, s);
    if (!F.total) { $('#total').focus(); return toast('Coloque o valor do gasto.'); }
    if (!F.desc) { $('#desc').focus(); return toast('Escreva o que foi o gasto.'); } if (r.error) return toast(r.error); if (!F.date) return toast('Escolha a data.');
    if (erroPag()) return toast(erroPag());
    const igual = !F.id0 && !F.pode && vivos().find(e => e.kind === 'exp' && e.id !== F.id && e.total === F.total && e.date === F.date);
    if (igual) return toast(`${M(igual.by).name} já lançou ${igual.desc}, ${brl(igual.total)}, no mesmo dia. É outro gasto?`, 'Salvar', () => { if (F) { F.pode = true; $('form[data-f=gasto]')?.requestSubmit(); } });
    const pid = foto ? newId() : F.photo;
    const aqui = location.hash, novo = !F.id0, res = await lancar({ op: 'expense.save', id: F.id, ...(F.id0 && { baseRev: F.baseRev }), desc: F.desc, cat: F.cat, date: F.date, payer: F.payer, ...(F.multi && { payers: F.pays }), ...(pid && { photo: pid }), ...(foto && { foto }), total: F.total, split: s }); foto = null;
    if (novo) store.set('racha_rasc_' + gid, null); if (location.hash === aqui) { F = null; if (novo) ir('gastos', true); else voltar(); } else render(true);
    toast(res === 'ok' ? 'Gasto salvo.' : 'Sem internet. Ficou guardado neste celular e sobe sozinho.');
  },
  async pagar() {
    if (!P.total) { $('#ptotal').focus(); return toast('Coloque o valor pago.'); } if (!P.date) return toast('Escolha a data.');
    const aqui = location.hash, res = await lancar({ op: 'pay.save', id: P.id, ...(P.id0 && { baseRev: P.baseRev }), from: P.from, to: P.to, total: P.total, date: P.date }); if (location.hash === aqui) { P = null; voltar(); } else render(true);
    toast(res === 'ok' ? 'Pagamento registrado.' : 'Sem internet. Ficou guardado neste celular e sobe sozinho.');
  },
  addm: () => op({ op: 'member.add', name: $('#nomem').value }, admin() ? 'Pessoa adicionada. Mande o link de acesso dela.' : 'Pessoa adicionada.'), renomeia: f => op({ op: 'member.rename', id: f.dataset.id, name: $('#ren').value }, 'Nome trocado.'),
  grupo: () => op({ op: 'group.rename', name: $('#gn').value }, 'Nome do grupo trocado.'),
  perfil: () => op({ op: 'me.update', name: $('#pnome').value, pixType: $('#ptipo').value, pixKey: $('#pchave').value, pixName: $('#ptit').value }, 'Salvo.'),
  async senha() { setState(await api(`g/${gid}/password`, { old: $('#s0').value, password: $('#s1').value })); render(true, true); toast('Senha trocada. Os outros celulares precisam entrar de novo.'); },
  async criar() { const d = await api('groups', { name: $('#gnome').value, members: [$('#gme').value, ...nomes.filter(n => n.trim())], password: $('#gpw').value }); location.href = '/g/' + d.id + '#galera'; },
};
app.addEventListener('submit', async e => {
  e.preventDefault(); if (busy) return; const f = e.target; if (!E[f.dataset.f]) return; busy = true;
  const b = f.querySelector('#salvar') || e.submitter, t = b?.innerHTML; if (b) { b.disabled = true; if (b.id === 'salvar') b.textContent = 'Salvando…'; }
  document.activeElement?.blur();
  try { await E[f.dataset.f](f); } catch (x) { if (x.status === 401) await refresh(true); toast(x.message); } finally { busy = false; if (b?.isConnected) { b.disabled = false; b.innerHTML = t; } }
});

// ---------- início ----------
if (!gid) render();
else {
  const c = store.get('racha_cache_' + gid, null); if (c) { S = c; render(); }
  refresh().then(() => { if (!atual && !S?.locked) render(false, true); });
  setInterval(() => { if (!document.hidden && !busy && S && !S.locked) refresh(); }, 20000);
  addEventListener('online', () => refresh()); document.addEventListener('visibilitychange', () => { if (!document.hidden && !busy) refresh(); });
}
