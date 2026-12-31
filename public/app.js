import { brl, computeShares, checkPayers, paidBy, balances, acertos, dividas, juntos, pixCode } from './calc.js';
import { app, bolha, janela, $, esc, store, hist, hora, Net, api, toast, confirma, copiar, mandar, barra, formularios, cliques, estaOcupado, quando, nomes, opcoes, menu, praCima, cara, deOutro } from './base.js';
import { casa, formEntrar, formCriar, fazLogin, lerCriar, lembra, AJUDA } from './conta.js';
import { entende } from './rapido.js';
import { numeros, demora } from './numeros.js';
import { historia, abreRetro, retroAberta } from './retro.js';
import { boasVindas } from './boas.js';
import { ic } from './icons.js';
import { linkFala } from './legal.js';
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
if (gid) { const h = location.hash.match(/^#eu-([a-z2-9]{20})$/); inv = store.get('racha_inv_' + gid, null); if (h) { inv = h[1]; store.set('racha_inv_' + gid, inv); hist.troca(location.pathname); } }
let lk = gid ? store.get('racha_lk_' + gid, null) : null; // link do grupo, igual para todo mundo
if (gid) { const h = location.hash.match(/^#entrar-([a-z2-9]{20})$/); if (h) { lk = h[1]; store.set('racha_lk_' + gid, lk); hist.troca(location.pathname); } }
const par = () => inv ? `?inv=${inv}` : lk ? `?link=${lk}` : '';
let confereInv = !!(inv || lk);
let online = true, F = null, P = null, filtro = 'todos', busca = '', entrando = null;

const JUNTO = 'Era o mesmo pagamento que já estava registrado. Contou uma vez só.', junto = d => { const j = !!d.junto; delete d.junto; return j; };
function setState(d) {
  if (!d) return; S = d; online = true;
  if (d.locked) return; inv = lk = null; store.set('racha_inv_' + gid, null); store.set('racha_lk_' + gid, null);
  store.set('racha_cache_' + gid, d);
  { const u = store.get('racha_eu', null), g = u?.groups.find(x => x.id === gid); if (g) { Object.assign(g, { name: S.name, foto: S.foto || null, closed: S.closed, people: ativos().length, bal: saldoG(S.me) }); store.set('racha_eu', u); } } // a lista de grupos já mostra o valor novo
}
const minha = o => !o.dono || o.dono === S?.me; // celular emprestado: a fila de uma conta nunca sobe em nome de outra
const saveOut = () => store.set('racha_fila_' + gid, out.length ? out : null);
const M = id => S.members.find(m => m.id === id) || { id, name: '?', color: 6 };
const eu = () => S.me, admin = () => S.admin === S.me, ativos = () => S.members.filter(m => !m.gone);
// "Eu (Gus)": diz de quem é o celular. A abreviação cresce se outra pessoa do grupo começa igual.
const sigla = id => {
  const n = [...M(id).name.trim().split(/\s+/)[0]], o = ativos().filter(m => m.id !== id).map(m => sem(m.name)); if (n.length <= 4) return n.join('');
  let k = 3; while (k < n.length && o.some(x => x.startsWith(sem(n.slice(0, k).join(''))))) k++; return n.slice(0, k).join('');
};
const sem = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); // busca sem depender de acento
const nm = id => id === S.me ? `Eu (${esc(sigla(id))})` : esc(M(id).name), mim = id => id === S.me ? `mim (${esc(sigla(id))})` : esc(M(id).name);
const vb = (id, ele, euV) => id === S.me ? euV : ele; // Ana pagou, eu paguei
// servidor + o que ainda está na fila deste celular
function entries() {
  const l = S.entries.map(e => e);
  for (const o of out) {
    if (!minha(o)) continue;
    const base = o.op === 'expense.save' ? { kind: 'exp', ...o, shares: computeShares(o.total, o.split).shares || {} } : { kind: 'pay', ...o, pend: o.from === S.me && !!M(o.to).claimed || undefined };
    const i = l.findIndex(e => e.id === o.id), e = { ...(i < 0 ? { by: S.me, at: Date.now(), rev: 0 } : l[i]), ...base, wait: true, err: o.err };
    if (i < 0) l.push(e); else if (o.baseRev != null) l[i] = e;
  }
  return l;
}
const vivos = () => entries().filter(e => !e.del);
// ---------- casal: os dois acertam como um só. Do meu lado, quem representa sou sempre eu.
let ultJ = null; const JJ = () => { if (ultJ?.k !== S) ultJ = { k: S, j: juntos(S.casais, S.me) }; return ultJ.j; };
const rep = id => JJ()[id] || id, dupla = id => (S.casais || []).find(c => c.includes(id)) || [id], amor = id => dupla(id).find(i => i !== id) || null, nos = id => rep(id) === S.me; // nós: eu ou quem acerta comigo
const nc = id => dupla(id).map(i => i === S.me ? 'eu' : M(i).name).sort((a, b) => (b === 'eu') - (a === 'eu')).join(' e ').replace(/^eu/, 'Eu'), fica = (id, um, dois) => amor(id) ? dois : um;
const ouC = id => nc(id).replace(' e ', ' ou '); // Ana ou Beto confirma
const saldoG = id => dupla(id).reduce((s, i) => s + conta().b[i].bal, 0), quemC = id => { const a = amor(id); return a ? `<span class="avs">${av(id, 'm')}${av(a, 'm')}</span>` : bola(id); };
let ultC = null; const conta = () => { const k = S; if (!out.length && ultC?.k === k) return ultC.r; const l = entries(), r = { b: balances(S.members.map(m => m.id), l), t: acertos(l, JJ()) }; ultC = out.length ? null : { k, r }; return r; };
// quanto `b` deve para `a` (negativo: `a` é quem deve)
const entre = (t, a0, b0) => { const a = rep(a0), b = rep(b0); return a === b ? 0 : entreR(t, a, b); }, entreR = (t, a, b) => t.reduce((s, x) => s + (x.from === b && x.to === a ? x.total : x.from === a && x.to === b ? -x.total : 0), 0);
const val = e => e.back ? -e.total : e.total, parte = (e, id) => (e.back ? -1 : 1) * (e.shares?.[id] || 0);
const pagou = (e, id) => e.kind === 'exp' ? paidBy(e)[id] || 0 : 0;
const canEdit = e => e.by === S.me || (admin() && !S.members.find(m => m.id === e.by && m.claimed && !m.gone));
const quemPagou = e => { const l = Object.entries(paidBy(e)).sort((a, b) => (b[0] === S.me) - (a[0] === S.me) || b[1] - a[1]).map(([i]) => nm(i)); return `${l.length > 3 ? `${l[0]} e mais ${l.length - 1}` : lista(l)} ${((v, q) => v[l.length < 2 ? q ? 0 : 1 : q ? 2 : 3])(e.back ? ['recebi de volta', 'recebeu de volta', 'recebemos de volta', 'receberam de volta'] : ['paguei', 'pagou', 'pagamos', 'pagaram'], S.me in paidBy(e))}`; };

async function mandaFoto(id, url, q = '') {
  const b = new Blob([Uint8Array.from(atob(url.split(',')[1]), c => c.charCodeAt(0))], { type: 'image/jpeg' }); let r;
  try { r = await fetch(`/api/g/${gid}/photo/${id}${q}`, { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: b, credentials: 'same-origin' }); } catch { throw new Net('Sem internet agora.'); }
  if (!r.ok) { const d = await r.json().catch(() => null), m = d?.error || 'A foto não subiu.'; const e = r.status >= 500 ? new Net(m) : new Error(m); e.status = r.status; throw e; }
}
// Diminui a foto no próprio celular: sobe rápido e continua legível
async function encolhe(file) { return (await tamanhos(file, [[1500, .72]]))[0]; }
async function tamanhos(file, l) {
  const u = URL.createObjectURL(file), i = new Image(); i.src = u;
  try { await i.decode(); } catch { throw new Error('Não deu para abrir essa foto.'); } finally { URL.revokeObjectURL(u); }
  return l.map(([lado, q]) => { const k = Math.min(1, lado / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); l.w ||= c.width; l.h ||= c.height; return c.toDataURL('image/jpeg', q); });
}
// ---------- álbum do rolê ----------
const fotoU = (id, mini) => `/api/g/${gid}/photo/${esc(id)}${mini ? '-m' : ''}`, album = () => S.fotos || [], comb = () => S.comb || [];
// foto do grupo: a capa do início e a bolinha na lista de grupos
let subindo = false; async function poeCapa(f) {
  if (subindo) return; subindo = true; toast('Subindo a foto do grupo…');
  try { const [g, m] = await tamanhos(f, [[1280, .78], [320, .76]]), id = newId(); await Promise.all([mandaFoto(id, g, '?capa'), mandaFoto(id + '-m', m, '?capa')]); if (await op({ op: 'group.foto', id }, 'Foto do grupo no lugar.')) ir('inicio'); } catch (e) { toast(e.message); } finally { subindo = false; }
}
// as mais curtidas primeiro; no empate, a mais antiga
const melhores = () => [...album()].sort((a, b) => b.l.length - a.l.length || a.dt - b.dt);
let sobe = null, ordemF = 'dia'; const pintaSobe = () => { const e = $('#sobe'); if (e) e.innerHTML = sobe ? `<p>Subindo ${sobe.n + 1 > sobe.t ? sobe.t : sobe.n + 1} de ${sobe.t}</p><div class="t"><i style="width:${Math.max(4, sobe.n / sobe.t * 100)}%"></i></div>` : ''; };
async function subirFotos(files) {
  const l = [...files].slice(0, 60); if (!l.length) return; if (sobe) { sobe.t += l.length; sobe.l.push(...l); return pintaSobe(); }
  sobe = { n: 0, t: l.length, l }; pintaSobe(); let ruins = 0, erro = '';
  while (sobe.l.length) {
    const f = sobe.l.shift();
    try { const t = [[1500, .76], [380, .7]], [g, m] = await tamanhos(f, t), id = newId(); await Promise.all([mandaFoto(id, g, '?album'), mandaFoto(id + '-m', m, '?album')]); setState(await api(`g/${gid}/op`, { op: 'foto.add', id, dt: f.lastModified || Date.now(), w: t.w, h: t.h })); if (rota()[0] === 'fotos') render(true, true); }
    catch (e) { ruins++; erro = e.message; if (e instanceof Net || e.status === 401 || e.status === 429 || /álbum vai até/.test(e.message)) { ruins += sobe.l.length; break; } }
    sobe.n++; pintaSobe();
  }
  const ok = sobe.t - ruins; sobe = null; if (['fotos', 'inicio'].includes(rota()[0])) render(true, true);
  toast(ruins ? `${ok ? `${ok} ${ok > 1 ? 'fotos subiram' : 'foto subiu'}. ` : ''}${ruins} não ${ruins > 1 ? 'foram' : 'foi'}: ${erro}` : ok > 1 ? `${ok} fotos no álbum.` : 'Foto no álbum.');
}
// a curtida aparece na hora e volta atrás se o servidor não aceitar
async function curte(id) {
  const f = album().find(x => x.id === id); if (!f) return; const on = !f.l.includes(S.me), pinta = () => { for (const b of app.querySelectorAll(`[data-a=curte][data-id="${id}"]`)) b.outerHTML = botaoC(album().find(x => x.id === id) || f); const t = $('#quemc'); if (t && rota()[1] === id) t.innerHTML = curtiram(album().find(x => x.id === id) || f); };
  f.l = on ? [...f.l, S.me] : f.l.filter(i => i !== S.me); pinta(); if (on) navigator.vibrate?.(12);
  try { setState(await api(`g/${gid}/op`, { op: 'foto.like', id, on })); pinta(); } catch (e) { f.l = on ? f.l.filter(i => i !== S.me) : [...f.l, S.me]; pinta(); toast(e.message); }
}
const curtiram = f => f.l.length ? `Curtiram: ${f.l.length > 3 ? `${f.l.length} pessoas` : lista([...f.l].sort((a, b) => (b === S.me) - (a === S.me)).map(nm))}` : 'Ninguém curtiu ainda';
const botaoC = f => { const eu = f.l.includes(S.me); return `<button class="curte" data-a="curte" data-id="${esc(f.id)}" aria-pressed="${eu}" aria-label="${eu ? 'Descurtir' : 'Curtir'}">${ic('curtir', 26)}<span class="num">${f.l.length || ''}</span></button>`; };
const enqAberta = () => comb().filter(q => q.tipo === 'enquete' && !q.fim && !q.votos[S.me]);
let foto = null; // foto nova do formulário aberto
let flushing = null;
function flush() { return flushing ||= (async () => {
  await null; // sem isto, com a fila vazia o finally roda antes da atribuição e a fila trava
  try {
    for (const o of [...out]) {
      if (o.err || !minha(o)) continue; const { err, cod, foto, dono, ...op } = o;
      try { if (foto) await mandaFoto(op.photo, foto); const d = await api(`g/${gid}/op`, op); o.junto = junto(d); setState(d); out = out.filter(x => x !== o); saveOut(); }
      catch (e) { if (e instanceof Net) { online = false; return; } if (e.status === 401 || e.status === 404) { await refresh(true); return; } if (e.status === 429) return; o.err = e.message; o.cod = e.code; saveOut(); }
    }
  } finally { flushing = null; }
})(); }
// Grava primeiro no celular, depois manda. Só sai da fila quando o servidor confirma.
async function lancar(op) {
  op.dono = S.me; out.push(op); const guardou = saveOut();
  if (flushing) await flushing;
  await flush();
  const o = out.find(x => x === op);
  if (!o) return op.junto ? 'junto' : 'ok';
  if (o.err) { out = out.filter(x => x !== o); saveOut(); throw Object.assign(new Error(o.err), { code: o.cod }); }
  if (!guardou) { out = out.filter(x => x !== o); throw new Error('Sem internet e sem espaço no celular para guardar. Tente de novo com sinal.'); }
  return 'fila';
}
async function refresh(force) {
  if (!gid) return;
  try {
    const d = await api(`g/${gid}` + ((inv || lk) && (confereInv || !S || S.locked) ? par() : S && !S.locked && !force ? `?v=${S.v}` : ''));
    confereInv = false; fresco = true;
    const volta = !online; online = true; if (d) setState(d);
    if (out.length && !S.locked) { await flush(); render(true); } else if (d || volta) render(true);
    tentaRetro();
  } catch (e) {
    if (e instanceof Net) { const muda = online; online = false; if (!S) { S = store.get('racha_cache_' + gid, null); } if (S) { fresco = true; if (muda) render(true); tentaRetro(); } else app.innerHTML = `<div class="casa"><h1>Sem internet</h1><p>Precisa de sinal para abrir o grupo pela primeira vez neste celular.</p><button class="btn az" data-a="recarrega">Tentar de novo</button></div>`; }
    else app.innerHTML = `<div class="casa"><h1>${e.status === 404 ? 'Esse grupo não existe mais' : 'Não deu para abrir'}</h1><p>${e.status === 404 ? 'Confira o link ou volte para os seus grupos.' : esc(e.message)}</p><a class="btn" href="/app">Meus grupos</a><button class="btn az" data-a="recarrega">Tentar de novo</button></div>`;
  }
}

// ---------- peças ----------
const ini = m => { const n = [...m.name.trim()], k = n[0].toUpperCase(), dup = S?.members?.some(x => x.id !== m.id && [...x.name.trim()][0].toUpperCase() === k); return esc(dup && n[1] ? k + n[1].toLowerCase() : k); };
const av = (id, c = '') => { const m = M(id); return `<span class="av c${+m.color || 0} ${c}" aria-hidden="true">${ini(m)}${cara(m.foto)}</span>`; };
const bola = id => av(id, 'm');
const sinal = v => v > 0 ? '+' + brl(v) : v < 0 ? '−' + brl(-v) : brl(0);
const TIPO = { role: 'Rolê', viagem: 'Viagem', casa: 'Casa' }, dm = d => d.split('-').reverse().slice(0, 2).join('/'), espera = () => vivos().filter(e => e.kind === 'pay' && e.pend);
const cor = v => v > 0 ? 'pos' : v < 0 ? 'neg' : 'mut';
const lista = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a.at(-1);
function mesa(ids, centro, fn) {
  const k = Math.ceil(ids.length / 2);
  const lado = (l, c) => l.length ? `<ul class="lado ${c}">${l.map(id => `<li>${fn(id)}</li>`).join('')}</ul>` : '';
  return `<div class="mesa">${lado(ids.slice(0, k), 'cima')}<div class="tampo">${centro}</div>${lado(ids.slice(k), 'baixo')}</div>`;
}
const nav = v => `<nav class="aba" aria-label="Seções"><ul>${[['inicio', 'Início'], ['gastos', 'Gastos'], ['novo', ''], ['acertos', 'Acertos'], ['galera', 'Galera']].map(([k, t]) => k === 'novo' ? `<li><a class="novo" href="#novo" aria-label="Novo gasto">${ic('mais', 30)}</a></li>` : `<li><a href="#${k}" ${v === k ? 'aria-current="page"' : ''}>${ic(k, 24)}${t}</a></li>`).join('')}</ul></nav>`;
const avisos = () => {
  const fila = out.filter(minha), er = fila.filter(o => o.err), w = fila.length - er.length; let h = '';
  if (w) h += `<div class="aviso">${ic('semnet')}<span class="cresce">${w === 1 ? '1 lançamento guardado' : w + ' lançamentos guardados'} neste celular. Sobe sozinho quando a internet voltar.</span><button class="txt" data-a="tentar">Tentar</button></div>`;
  else if (!online) h += `<div class="aviso">${ic('semnet')}<span>Sem internet. Você está vendo a última versão salva neste celular.</span></div>`;
  for (const o of er) h += `<div class="aviso erro"><span class="cresce"><b>${esc(o.desc || 'Pagamento')} (${brl(o.total)}) não foi aceito.</b> ${esc(o.err)}</span><button class="txt" data-a="descartar" data-id="${esc(o.id)}">Descartar</button></div>`;
  return h;
};
let visto = store.get('racha_visto_' + gid, null); // novidade é o que entrou desde a última vez que a pessoa abriu
const novo = e => { visto ??= Date.now(); return !e.wait && e.by !== S.me && e.at > visto; }; // na primeira vez nada é novidade
const selo = e => (e.pend ? '<span class="selo">Falta confirmar</span>' : '') + (e.flag ? '<span class="selo ruim">Tem erro?</span>' : '') + (novo(e) ? '<span class="selo">Novo</span>' : '') + reacs(e);
const paraQuem = e => { const l = Object.keys(e.shares || {}), t = ativos().length; return l.length >= t && ativos().every(m => l.includes(m.id)) ? 'para todos' : l.length > 3 ? `para ${l.length} pessoas` : `para ${lista(l.sort((a, b) => (a === S.me) - (b === S.me)).map(mim))}`; };
// ---------- reações: um toque, sem escrever nada
const REAC = { ri: '😂', morri: '💀', fogo: '🔥', palma: '👏', brinde: '🍻', raiva: '😡' }, conR = e => { const c = {}; for (const k of Object.values(e.r || {})) c[k] = (c[k] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]); };
const reacs = e => { const l = conR(e); return l.length ? `<span class="rs">${l.slice(0, 3).map(([k, n]) => `${REAC[k] || ''}${n > 1 ? `<b>${n}</b>` : ''}`).join(' ')}</span>` : ''; };
const barraR = e => { const c = Object.fromEntries(conR(e)), meu = e.r?.[S.me]; return `<div id="reac"><div class="reac" role="group" aria-label="Reagir">${Object.entries(REAC).map(([k, t]) => `<button data-a="reage" data-id="${esc(e.id)}" data-k="${k}" aria-pressed="${meu === k}" aria-label="${{ ri: 'Ri', morri: 'Morri', fogo: 'Fogo', palma: 'Palmas', brinde: 'Brinde', raiva: 'Raiva' }[k]}${c[k] ? `, ${c[k]}` : ''}">${t}${c[k] ? `<b>${c[k]}</b>` : ''}</button>`).join('')}</div>${Object.keys(e.r || {}).length ? `<p class="mut peq">${conR(e).map(([k]) => `${REAC[k]} ${lista(Object.entries(e.r).filter(x => x[1] === k).map(x => nm(x[0])))}`).join(' &nbsp; ')}</p>` : ''}</div>`; };
// ---------- teto do rolê: só existe se quem administra colocar
const teto = (es, link) => { if (!S.teto) return ''; const g = es.filter(e => e.kind === 'exp').reduce((s, e) => s + val(e), 0), p = g / S.teto, falta = S.teto - g, n = ativos().length; return `<${link ? 'a href="#dashboard"' : 'section'} class="tetob larg ${p > 1 ? 'passou' : p >= .8 ? 'quase' : ''}"><span class="linha"><b class="cresce">${p > 1 ? `Passou ${brl(-falta)} do teto` : falta ? `Dá para gastar mais ${brl(falta)}` : 'Bateu no teto'}</b><span class="num">${Math.round(p * 100)}%</span></span><span class="tr"><i style="width:${Math.min(100, Math.max(2, p * 100))}%"></i></span><span class="peq">${brl(g)} de ${brl(S.teto)}${falta > 0 && n > 1 ? `, sobra ${brl(Math.floor(falta / n))} para cada um` : ''}</span></${link ? 'a' : 'section'}>`; };
// ---------- contas que repetem
const recs = () => S.recs || [], recDe = e => e.rec && recs().find(r => r.id === e.rec), ultimoDia = d => d > 28 ? ` Em mês mais curto, no último dia.` : '';
const mural = e => { const ex = [quando(e.at), (e.photo || e.foto) && 'com foto', e.com?.length && `${e.com.length} ${e.com.length > 1 ? 'comentários' : 'comentário'}`, e.kind === 'exp' && !paidBy(e)[e.by] && `lançado por ${mim(e.by)}`].filter(Boolean).join(', '); return `${e.kind === 'exp' ? `<span class="peq corta">${quemPagou(e)} ${paraQuem(e)}</span>` : ''}<span class="mut peq corta">${e.wait ? 'Esperando internet' : ex}</span>`; };
function linhaE(e, p = S.me) {
  if (e.kind === 'pay') return `<li><a class="item" style="color:inherit;text-decoration:none" href="#gasto-${esc(e.id)}"><span class="cat pg">${ic('acertos')}</span><span class="cresce"><b class="corta">${nm(e.from)} ${vb(e.from, 'pagou', 'paguei')} para ${mim(e.to)}</b>${mural(e)}${selo(e)}</span><span class="num">${brl(e.total)}</span></a></li>`;
  const minha = e.shares[p] || 0, d = (e.back ? -1 : 1) * (pagou(e, p) - minha);
  const dir = pagou(e, p) || minha ? `<span class="peq ${cor(d)}">${d > 0 ? vb(p, 'recebe ', 'recebo ') + brl(d) : d < 0 ? vb(p, 'deve ', 'devo ') + brl(-d) : 'zerado'}</span>` : '<span class="peq mut">fora desta</span>';
  return `<li><a class="item" style="color:inherit;text-decoration:none" href="#gasto-${esc(e.id)}"><span class="cat">${ic(CATS[e.cat] ? e.cat : 'outros')}</span><span class="cresce"><b class="corta">${esc(e.desc)}</b>${mural(e)}${selo(e)}</span><span class="fim"><span class="num">${e.back ? '−' : ''}${brl(e.total)}</span><br>${dir}</span></a></li>`;
}
const porData = (a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.at - a.at;
const porDia = l => { let u = '', h = ''; for (const e of l.sort(porData)) { if (e.date !== u) { h += (u ? '</ul>' : '') + `<h3 class="dia">${dia(e.date)}</h3><ul class="lista">`; u = e.date; } h += linhaE(e); } return h + (u ? '</ul>' : ''); };
// quanto cada pessoa deve para você em um lançamento, calculado uma vez só (grupo grande abre rápido)
let feito = new WeakMap(), feitoJ = null; const comigo = (e, id) => { if (feitoJ !== JJ()) { feitoJ = JJ(); feito = new WeakMap(); } let m = feito.get(e); if (!m) { m = {}; for (const d of dividas(e, JJ())) if (d.to === S.me) m[d.from] = (m[d.from] || 0) + d.total; else if (d.from === S.me) m[d.to] = (m[d.to] || 0) - d.total; feito.set(e, m); } return m[rep(id)] || 0; };
// cada lançamento que entra na conta entre você e a pessoa
const itens = id => vivos().map(e => [e, comigo(e, id)]).filter(q => q[1]).sort((a, b) => porData(a[0], b[0])).map(([e, q]) => `<li class="n"><a class="liso cresce" href="#gasto-${esc(e.id)}">${e.kind === 'pay' ? 'Acerto' : esc(e.desc)}<br><span class="mut peq">${e.kind === 'pay' ? `${nm(e.from)} ${vb(e.from, 'pagou', 'paguei')}` : quemPagou(e)}</span></a><span class="num ${cor(q)}">${sinal(q)}</span></li>`).join('');
const confirmaPag = e => `<div class="par"><button class="btn az peqb" data-a="caiu" data-id="${esc(e.id)}" data-rev="${e.rev}">Caiu, confirmar</button>${e.flag ? '' : `<button class="btn peqb" data-a="naocaiu" data-id="${esc(e.id)}">Não caiu</button>`}</div>`;
// Aviso de pagamento e dívida andam separados: se alguém muda um gasto depois do aviso, a tela mostra o que o aviso cobre e o que falta.
const pende = (de, para) => espera().filter(e => rep(e.from) === rep(de) && rep(e.to) === rep(para)), somaP = l => l.reduce((s, e) => s + e.total, 0);
// o que acontece com a conta entre os dois quando os avisos forem confirmados: positivo, `de` ainda deve; negativo, passa a receber
const depois = (de, para) => entre(conta().t, para, de) - somaP(pende(de, para)) + somaP(pende(para, de));
const fraseP = (de, para) => { const v = depois(de, para), D = nos(de) ? mim(de) : esc(nc(de)), R = nos(para) ? fica(S.me, 'eu fico', 'a gente fica') : `${esc(nc(para))} ${fica(para, 'fica', 'ficam')}`; return v > 0 ? `Depois de confirmar, ainda ${de === S.me ? 'falta eu pagar' : 'faltam'} ${brl(v)}.` : v < 0 ? `A conta mudou depois do aviso. Ao confirmar, ${R} devendo ${brl(-v)} para ${D}.` : ''; };
// acerto entre duas outras pessoas: uma linha só. Quem administra toca para registrar que foi pago.
const linhaA = t => { const a = somaP(pende(t.from, t.to)), toca = admin() && !a, c = `${quemC(t.from)}<span class="cresce"><b class="corta">${esc(nc(t.from))}</b><small class="corta">${a ? `avisou ${brl(a)}, falta confirmar` : `para ${esc(nc(t.to))}`}</small></span><span class="num">${brl(t.total)}</span>`; return `<li>${toca ? `<a href="#pagar-${t.from}-${t.to}" aria-label="Registrar que ${esc(nc(t.from))} pagou ${esc(nc(t.to))}">${c}${ic('vai', 20)}</a>` : `<div>${c}</div>`}</li>`; };
const linhasA = (l, n = 5) => `<ul class="menu fino">${l.slice(0, n).map(linhaA).join('')}</ul>${l.length > n ? `<details class="dob"><summary>Ver os outros ${l.length - n}</summary><ul class="menu fino">${l.slice(n, 120).map(linhaA).join('')}</ul></details>` : ''}`;
function cartao(t) {
  if (t.from !== S.me && t.to !== S.me) return `<ul class="menu fino">${linhaA(t)}</ul>`;
  const devo = t.from === S.me, rec = t.to === S.me, meu = devo || rec, av = pende(t.from, t.to), a = somaP(av), falta = t.total - a, oidA = devo ? t.to : t.from, o = { name: nc(oidA) };
  const cv = M(t.from).inv, zap = `Oi ${nc(t.from)}! No racha do ${S.name} ${fica(t.from, 'falta você', 'falta vocês')} ${fica(S.me, 'me', 'nos')} passar ${brl(falta)}. ${cv ? 'Veja o que foi cada coisa, sem criar conta (o link é só seu, não repasse)' : 'Os detalhes estão aqui'}: ${location.origin}/g/${gid}${cv ? '#eu-' + cv : ''}${rec && falta > 0 && M(S.me).pix ? `\n\nPix copia e cola, já com o valor:\n${pixCode(M(S.me).pix, falta)}` : ''}`;
  const pagar = `#pagar-${t.from}-${t.to}`, bt = [];
  if (devo && falta > 0) bt.push(`<a class="btn az peqb" href="${pagar}">${a ? `Pagar ${brl(falta)}` : M(t.to).pix ? 'Pagar com Pix' : 'Pagar'}</a>`);
  if (devo && a) bt.push(`<a class="btn peqb" href="#gasto-${esc(av[0].id)}">Ver o aviso</a>`);
  if (devo && falta < 0 && t.total > 0 && av.length === 1 && av[0].by === S.me && av[0].from === S.me && !av[0].wait) bt.push(`<button class="btn peqb" data-a="ajusta" data-id="${esc(av[0].id)}" data-v="${t.total}">Corrigir para ${brl(t.total)}</button>`);
  if (!devo && falta > 0 && (rec || (admin() && !a))) bt.push(`<a class="btn peqb" href="${pagar}">${a ? 'Resto já pago' : 'Já foi pago'}</a>`);
  if (rec && falta > 0) bt.push(`<a class="btn peqb" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(zap)}">Cobrar no Whats</a>`);
  const aviso = e => `<p class="aviso">${devo ? `${e.from === S.me ? 'Eu avisei que paguei' : `${esc(M(e.from).name)} avisou que pagou`} ${brl(e.total)}. Falta ${esc(ouC(oidA))} confirmar.` : rec ? `${esc(M(e.from).name)} avisou que pagou ${brl(e.total)}. Confira no ${e.to === S.me ? 'seu banco' : `banco de ${esc(M(e.to).name)}`}.` : `Pagamento de ${brl(e.total)} esperando ${esc(ouC(t.to))} confirmar.`}</p>${rec && !e.wait ? confirmaPag(e) : ''}`;
  // tocar no nome abre a conta com a pessoa, item por item
  const oid = devo ? t.to : t.from, aqui = dupla(oid).some(i => location.hash === `#pessoa-${i}`);
  return `<div class="acerto fino">${aqui ? '' : `<a class="linha liso" href="#pessoa-${oid}" aria-label="Ver a conta com ${esc(o.name)}">${quemC(oid)}<span class="cresce"><b class="corta">${esc(o.name)}</b><small>${devo ? fica(S.me, 'eu devo', `eu e ${esc(M(amor(S.me))?.name)} devemos`) : fica(oid, 'me deve', 'me devem')}</small></span><span class="num ${devo ? 'neg' : 'pos'}">${brl(t.total)}</span>${ic('vai', 20)}</a>`}
  ${av.map(aviso).join('')}${a && falta ? `<p class="mut peq">${fraseP(t.from, t.to)}</p>` : ''}${bt.length ? `<div class="par">${bt.join('')}</div>` : ''}</div>`;
}
// aviso meu que ficou sem dívida, porque alguém mudou um gasto depois
const soltos = id => espera().filter(e => nos(e.from) && !nos(e.to) && (!id || rep(e.to) === rep(id)) && entre(conta().t, e.to, S.me) <= 0).map(e => `<div class="acerto"><div class="linha">${bola(e.to)}<b class="cresce">Eu avisei que paguei ${esc(M(e.to).name)}</b><span class="num">${brl(e.total)}</span></div><p class="mut peq">Falta ${esc(M(e.to).name)} confirmar. ${fraseP(S.me, e.to)} Se esse Pix não foi feito, apague o aviso.</p><a class="btn peqb" href="#gasto-${esc(e.id)}">Ver o aviso</a></div>`).join('');
// aviso de alguém para mim, sem dívida do outro lado
const recebidos = id => espera().filter(e => rep(e.from) === rep(id) && nos(e.to) && entre(conta().t, S.me, id) <= 0).map(e => `<div class="acerto"><div class="linha">${bola(id)}<b class="cresce">${esc(M(id).name)} avisou que pagou</b><span class="num pos">${brl(e.total)}</span></div><p class="mut peq">${fraseP(id, S.me)}</p>${e.wait ? '' : confirmaPag(e)}</div>`).join('');
// Mudou um gasto e já existia aviso entre a gente: diz na hora o que aconteceu com a conta
const fotoContas = () => { const t = conta().t; return Object.fromEntries(espera().filter(e => nos(e.from) || nos(e.to)).map(e => { const o = rep(nos(e.from) ? e.to : e.from); return [o, entre(t, o, S.me)]; })); };
function mudouConta(antes) {
  const t = conta().t, id = Object.keys(antes).find(o => (pende(S.me, o).length || pende(o, S.me).length) && entre(t, o, S.me) !== antes[o]); if (!id) return false;
  const v = depois(S.me, id), n = nc(id); toast(`A conta com ${n} mudou. Com o pagamento avisado, ${v > 0 ? `ainda falta eu pagar ${brl(v)}` : v < 0 ? `${n} fica me devendo ${brl(-v)}` : 'a gente fica quite'}.`, 'Ver', () => ir('pessoa-' + id)); return true;
}
// ---------- Pix copiado: fica guardado até a pessoa dizer se pagou ----------
// Ela vai para o banco e o celular pode fechar o app no meio. Na volta, a pergunta está esperando, com o mesmo código de
// lançamento, para nunca registrar duas vezes.
const kPix = 'racha_pix_' + gid, guardaPix = () => { if (P?.from === S.me && !P.id0 && P.total) store.set(kPix, { id: P.id, dono: S.me, to: P.to, nome: M(P.to).name, total: P.total, t: Date.now() }); };
function pixP() {
  const p = store.get(kPix, null); if (!p) return null; const falta = entre(conta().t, p.to, S.me) - somaP(pende(S.me, p.to));
  if (p.dono !== S.me || Date.now() - p.t > 4 * 864e5 || falta <= 0 || entries().some(e => e.id === p.id)) { store.set(kPix, null); return null; } return p;
}
const cxPix = () => { const p = pixP(); return p ? `<section class="acerto pixp"><div class="linha">${av(p.to, 'm')}<div class="cresce"><h2>Fez o Pix para ${esc(M(p.to).name)}?</h2><p class="peq">Copiei o código de <b>${brl(p.total)}</b> ${quando(p.t)}.</p></div></div><div class="par"><button class="btn pr" data-a="jafoi">Já paguei</button><button class="btn" data-a="pixdenovo">Copiar de novo</button></div><button class="txt" data-a="pixnao">Ainda não vou pagar</button></section>` : ''; };
let perguntou = 0; async function perguntaPix() { // só uma vez por cópia, quando a pessoa volta para o app
  const p = S && !S.locked && pixP(); if (!p || perguntou === p.t || Date.now() - p.t < 6000 || document.hidden || document.querySelector('dialog,.rt') || estaOcupado()) return; perguntou = p.t;
  if (await janela({ titulo: `Fez o Pix de ${brl(p.total)} para ${M(p.to).name}?`, texto: M(p.to).claimed ? `Se já pagou, eu aviso ${M(p.to).name} para confirmar.` : 'Se já pagou, fica registrado.', sim: 'Já paguei', nao: 'Ainda não' })) A.jafoi(); }
// ---------- telas ----------
const dicaRapida = t => {
  if (!t.trim()) return 'Escreva o que foi e o valor. Dá para dizer também “com Ana”, “menos Edu”, “Edu pagou” ou “ontem”.';
  const r = entende(t, ativos(), S.me, today()), n = r.who ? r.who.length : ativos().length; if (!r.total) return 'Falta o valor.';
  return `<b>${esc(r.desc || 'Sem nome')}</b>, ${brl(r.total)}, ${nm(r.payer)} ${vb(r.payer, 'pagou', 'paguei')}${r.date !== today() ? `, ${dia(r.date).toLowerCase()}` : ''}, dividido entre ${r.who && n <= 3 ? lista(r.who.map(nm)) : n}`;
};
// Mostra primeiro só o passe que serve para o tamanho do grupo. O resto fica em Outras opções.
function passes() {
  const p = S.plano, n = ativos().length, cada = v => brl(Math.ceil(v / n)); if (!p.pix) return '';
  const T = { avulso: ['Passe da viagem', `Vale ${p.dias} dias, para até ${p.gente} pessoas`], anual: ['Passe do ano', `Vale 12 meses, para até ${p.gente} pessoas`], evento: ['Evento', `Vale ${Math.max(120, p.dias)} dias, para ${p.gente + 1} a ${p.gentee} pessoas`] };
  const grande = n > p.gente, conta = k => k === 'evento' && !grande ? `Com ${p.gentee} pessoas, dá ${brl(Math.ceil(p.evento / p.gentee))} para cada.` : n > 1 ? `Rachando entre vocês ${n}, dá <b>${cada(p[k])}</b> para cada.` : '';
  const cx = (k, forte) => `<div class="acerto"><div class="linha"><div class="cresce"><h2>${T[k][0]}</h2><p class="mut peq">${T[k][1]}</p></div><span class="num" style="font-size:${forte ? 30 : 22}px">${brl(p[k])}</span></div>${conta(k) ? `<p>${conta(k)}</p>` : ''}<button class="btn ${forte ? 'am' : ''}" data-a="comprar" data-k="${k}">${forte ? 'Liberar o grupo' : 'Escolher este'}</button></div>`;
  const certo = grande ? 'evento' : S.tipo === 'casa' ? 'anual' : 'avulso', outros = (grande ? [] : ['avulso', 'anual', 'evento']).filter(k => k !== certo);
  return `<section><h2>Um paga, todo mundo usa</h2><ul class="tem"><li>${ic('ok', 20)}Gastos à vontade, com foto do recibo</li><li>${ic('ok', 20)}Paga uma vez só, não renova sozinho</li><li>${ic('ok', 20)}7 dias para desistir e receber de volta</li></ul>${cx(certo, true)}
  <button class="txt" data-a="pedegalera">${ic('manda', 20)} Perguntar no grupo quem topa rachar</button>
  <details><summary class="txt">Outras opções</summary><div class="acertos" style="margin-top:8px">${outros.map(k => cx(k)).join('')}${p.fala ? `<div class="acerto"><div class="linha"><div class="cresce"><h2>Evento gigante</h2><p class="mut peq">Mais de ${p.gentee} pessoas</p></div><b>Sob consulta</b></div><a class="btn" target="_blank" rel="noopener" href="${esc(linkFala(p.fala))}">Falar com a gente</a></div>` : ''}</div></details></section>`;
}
// uma enquete: a barra mostra quantos votaram em cada opção, e quem
const meuC = q => canEdit(q), meuO = (q, o) => meuC(q) || canEdit(o); let editaC = null; // qual cartão está sendo editado
const lapisC = q => !q.fim && (meuC(q) || q.ops.some(o => canEdit(o))) ? `<button class="btn peqb" data-a="editac" data-id="${esc(q.id)}">${ic('lapis', 18)} Editar</button>` : '';
function cxEdita(q) {
  const m = meuC(q); return `<section class="acerto"><form data-f="editacomb" data-id="${esc(q.id)}" class="form" style="gap:16px">${m ? `<label class="campo"><span>${q.tipo === 'lista' ? 'Nome da lista' : 'Pergunta'}</span><input type="text" id="et" maxlength="80" value="${esc(q.titulo)}" autocomplete="off"></label>` : `<h2>${esc(q.titulo)}</h2>`}
  <div class="campo"><span>${m ? q.tipo === 'lista' ? 'Itens' : 'Opções' : 'O que eu coloquei'}</span><div class="opcs">${q.ops.filter(o => meuO(q, o)).map(o => `<div class="opc" data-o="${o.id}"><input type="text" maxlength="60" value="${esc(o.t)}" aria-label="Opção" autocomplete="off"><button type="button" class="x" data-a="tirao" data-i="${o.id}" aria-label="Tirar ${esc(o.t)}">${ic('fecha', 20)}</button></div>`).join('')}</div></div>
  <div class="par"><button type="button" class="btn" data-a="editac" data-id="">Cancelar</button><button class="btn az" id="salvar">Salvar</button></div>${m ? `<button type="button" class="txt neg" data-a="delcomb" data-id="${esc(q.id)}">${ic('lixo', 20)} Apagar ${q.tipo === 'lista' ? 'a lista' : 'a enquete'}</button>` : ''}</form></section>`;
}
function cxEnq(q) {
  if (editaC === q.id) return cxEdita(q);
  const n = Object.keys(q.votos).length, c = Object.fromEntries(q.ops.map(o => [o.id, Object.keys(q.votos).filter(m => q.votos[m].includes(o.id))])), mx = Math.max(0, ...q.ops.map(o => c[o.id].length)), meu = q.votos[S.me] || [], meuQ = meuC(q), venc = q.ops.filter(o => mx && c[o.id].length === mx);
  return `<section class="acerto enq"><div><h2>${esc(q.titulo)}</h2><p class="mut peq">${nm(q.by)} ${q.by === S.me ? 'criei' : 'criou'} ${quando(q.at)}${q.multi ? ', dá para escolher mais de uma' : ''}</p></div>
  ${q.fim ? `<p class="deu">${!venc.length ? 'Ninguém votou.' : venc.length > 1 ? `Empate: <b>${lista(venc.map(o => esc(o.t)))}</b>` : `Ganhou <b>${esc(venc[0].t)}</b>`}</p>` : ''}
  <div class="ops">${q.ops.map(o => { const v = c[o.id]; return `<button data-a="vota" data-id="${esc(q.id)}" data-o="${o.id}" aria-pressed="${meu.includes(o.id)}" ${q.fim ? 'disabled' : ''}><i style="width:${n ? v.length / n * 100 : 0}%"></i><span class="cresce"><b>${esc(o.t)}</b>${v.length ? `<span class="peq">${v.length > 4 ? `${v.length} pessoas` : lista(v.map(nm))}</span>` : ''}</span><span class="num">${v.length || ''}</span></button>`; }).join('')}</div>
  <p class="mut peq">${n ? `${n} de ${ativos().length} ${n > 1 ? 'votaram' : 'votou'}.` : 'Ninguém votou ainda.'}</p>
  ${q.fim ? '' : `<form data-f="maisop" data-fica data-id="${esc(q.id)}" class="linha"><input type="text" id="mo-${esc(q.id)}" maxlength="60" enterkeyhint="send" placeholder="Outra opção" aria-label="Outra opção" autocomplete="off"><button class="btn">Pôr</button></form>`}
  <div class="par"><button class="btn peqb" data-a="mandacomb" data-id="${esc(q.id)}">${ic('manda', 20)} Mandar</button>${meuQ ? `<button class="btn peqb" data-a="fimenq" data-id="${esc(q.id)}">${q.fim ? 'Reabrir' : 'Encerrar'}</button>` : ''}${lapisC(q)}</div>${q.fim && meuQ ? `<button class="txt" data-a="delcomb" data-id="${esc(q.id)}">Apagar</button>` : ''}</section>`;
}
// ideias para pôr com um toque, conforme o nome da lista
const IDEIAS = [[/fazer|tarefa/i, ['Reservar o lugar', 'Dividir as caronas', 'Fazer as compras', 'Chamar a galera', 'Levar o lixo', 'Lavar a louça']], [/compra|mercado/i, ['Carne', 'Cerveja', 'Gelo', 'Água', 'Pão', 'Refrigerante', 'Papel higiênico', 'Sal grosso', 'Carvão']], [/./, ['Gelo', 'Carvão', 'Caixa de som', 'Protetor solar', 'Toalha', 'Carregador', 'Copo', 'Baralho', 'Repelente']]];
const sugere = q => IDEIAS.find(([r]) => r.test(q.titulo))[1].filter(t => !q.ops.some(o => sem(o.t).includes(sem(t)))).slice(0, 7);
// troca só a parte que mudou: quem está escrevendo não perde o teclado
function trocaCx(id) { const q = comb().find(x => x.id === id), v = $('#mo-' + id)?.closest('section'); if (!q || !v) return render(true, true); const t = document.createElement('div'); t.innerHTML = (q.tipo === 'lista' ? cxLista : cxEnq)(q); for (const s of ['ul', '.ops', '.linha .mut', '.sug']) { const a = v.querySelector(s), b = t.querySelector(s); if (a && b) a.replaceWith(b); else if (a && !b) a.remove(); } }
let filaC = Promise.resolve(); const poeItem = (id, t) => { filaC = filaC.then(async () => { try { setState(await api(`g/${gid}/op`, { op: 'comb.mais', id, ops: t.split(',').map(x => x.trim()).filter(Boolean) })); trocaCx(id); } catch (e) { toast(e.message); const i = $('#mo-' + id); if (i && !i.value) i.value = t; } }); };
function cxLista(q) {
  if (editaC === q.id) return cxEdita(q);
  const f = q.ops.filter(o => o.ok).length, l = [...q.ops].sort((a, b) => !!a.ok - !!b.ok);
  return `<section class="acerto lst"><div class="linha"><div class="cresce"><h2>${esc(q.titulo)}</h2><p class="mut peq">${q.ops.length ? `${f} de ${q.ops.length} ${f === 1 ? 'pronto' : 'prontos'}` : 'Lista vazia'}</p></div></div>
  <ul>${l.map(o => `<li class="${o.ok ? 'foi' : ''}"><button class="chk" data-a="risca" data-id="${esc(q.id)}" data-i="${o.id}" role="checkbox" aria-checked="${!!o.ok}" aria-label="${esc(o.t)}">${o.ok ? ic('ok', 20) : ''}</button><span class="it"><span>${esc(o.t)}</span>${o.q ? `<button class="quemp" data-a="pega" data-id="${esc(q.id)}" data-i="${o.id}" ${o.q === S.me && !o.ok ? '' : 'disabled'}>${bola(o.q)}${o.q === S.me ? 'Eu' : esc(M(o.q).name)}</button>` : o.ok ? '' : `<button class="quemp" data-a="pega" data-id="${esc(q.id)}" data-i="${o.id}">Deixa comigo</button>`}</span>${meuO(q, o) ? `<button class="x" data-a="tiraitem" data-id="${esc(q.id)}" data-i="${o.id}" aria-label="Tirar ${esc(o.t)}">${ic('fecha', 18)}</button>` : ''}</li>`).join('')}</ul>
  <form data-f="maisop" data-fica data-id="${esc(q.id)}" class="linha"><input type="text" id="mo-${esc(q.id)}" maxlength="60" enterkeyhint="send" placeholder="Escreva e toque em Pôr" aria-label="Pôr na lista" autocomplete="off"><button class="btn">Pôr</button></form>${(s => s.length ? `<div class="chips sug">${s.map(t => `<button data-a="poeitem" data-id="${esc(q.id)}" data-t="${t}">+ ${t}</button>`).join('')}</div>` : '')(sugere(q))}
  <div class="par"><button class="btn peqb" data-a="mandacomb" data-id="${esc(q.id)}">${ic('manda', 20)} Mandar</button>${lapisC(q)}</div>${ativos().length > 1 && q.ops.filter(o => !o.ok && !o.q).length > 1 ? `<button class="txt" data-a="sorlista" data-id="${esc(q.id)}">Sortear quem fica com o que falta</button>` : ''}</section>`;
}
const proxDias = () => [0, 1, 2, 3, 4].map(n => { const d = new Date(); d.setDate(d.getDate() + n); return (n === 0 ? 'Hoje' : n === 1 ? 'Amanhã' : cap(d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', ''))) + `, ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; });
const PRONTAS = [['Quem vai?', () => ['Tô dentro', 'Não vai dar', 'Talvez']], ['Que dia?', proxDias, 1], ['Que horas?', () => ['18h', '19h', '20h', '21h']], ['Onde comer?', () => ['Pizza', 'Hambúrguer', 'Japa', 'Churrasco']]];
async function novaLista(t) { const id = newId(); setState(await api(`g/${gid}/op`, { op: 'comb.nova', id, tipo: 'lista', titulo: t, ops: [] })); ir('combinados-lista', true); const c = $('#mo-' + id); c?.closest('section').scrollIntoView({ block: 'center' }); c?.focus({ preventScroll: true }); }
const menuListas = () => menu([['mercado', 'O que levar', 'Gelo, carvão, caixa de som', 'novalista', 'data-k="O que levar"'], ['lista', 'O que fazer', 'Reservas, caronas, louça', 'novalista', 'data-k="O que fazer"'], ['comida', 'Compras', 'A lista do mercado', 'novalista', 'data-k="Compras"']]);
// atalhos do início: tudo que o grupo tem, à vista, com o que está esperando a pessoa
function atalhos(es) {
  const q = numeros(es), v = enqAberta().length, li = comb().filter(x => x.tipo === 'lista'), falta = li.reduce((n, x) => n + x.ops.filter(o => !o.ok && !o.q).length, 0), nf = album().length;
  return `<nav class="atal" aria-label="Do grupo">${[['camera', 'Fotos', '#fotos', nf, 0, nf === 1 ? '1 foto' : `${nf} fotos`], ['enquete', 'Enquete', '#combinados-enquete', v, 1, v === 1 ? '1 para votar' : `${v} para votar`], ['lista', 'Lista', '#combinados-lista', falta, 0, `${falta} sem ninguém`], q.n ? ['grafico', 'Números', '#dashboard', 0, 0, ''] : null, temRetro(q) ? ['filme', S.closed ? 'Filme' : 'Retrô', '!retro', 0, 0, ''] : null].filter(Boolean).map(([i, t, h, n, forte, d]) => `${h[0] === '!' ? `<button data-a="${h.slice(1)}"` : `<a href="${h}"`} ${n ? `aria-label="${t}, ${d}"` : ''}><span class="bt">${ic(i, 26)}${n ? `<i class="${forte ? 'forte' : ''}">${n > 99 ? '99+' : n}</i>` : ''}</span>${t}${h[0] === '!' ? '</button>' : '</a>'}`).join('')}</nav>`;
}
// ---------- sorteio: o servidor escolhe, e o que saiu antes continua aparecendo
const SORT = ['Quem busca o gelo?', 'Quem lava a louça?', 'Quem dirige?', 'Quem escolhe a música?', 'Quem paga a próxima?']; let sor = null;
const cxSor = q => `<section class="acerto sor"><div><h2>${esc(q.titulo)}</h2><p class="mut peq">${nm(q.by)} ${vb(q.by, 'sorteou', 'sorteei')} ${quando(q.t)}, entre ${q.quem.length} pessoas</p></div><div class="sorr">${q.res.map((i, n) => `<span>${av(i, 'g')}<b>${q.res.length > 1 ? `${n + 1}. ` : ''}${nm(i)}</b></span>`).join('')}</div>${q.antes?.length ? `<p class="mut peq">Antes tinha dado ${q.antes.map(r => lista(r.map(nm))).join('; ')}.</p>` : ''}<div class="par"><button class="btn peqb" data-a="mandasor" data-id="${esc(q.id)}">${ic('manda', 20)} Mandar</button>${canEdit(q) ? `<button class="btn peqb" data-a="denovo" data-id="${esc(q.id)}">De novo</button>` : ''}</div>${canEdit(q) ? `<button class="txt" data-a="delcomb" data-id="${esc(q.id)}">Apagar</button>` : ''}</section>`;
function telaSor() {
  const ids = ativos().map(m => m.id), l = comb().filter(q => q.tipo === 'sorteio'); if (ids.length < 2) return `${barra('Sorteio')}<main class="pag sub"><p class="vazio">Chame mais gente para poder sortear.</p><a class="btn am" href="#galera">Chamar a galera</a></main>`;
  sor ||= { t: '', quem: ids, n: 1 }; sor.quem = sor.quem.filter(i => ids.includes(i)); sor.n = Math.max(1, Math.min(sor.n, sor.quem.length || 1));
  return `${barra('Sorteio')}<main class="pag sub" style="padding-top:8px"><form class="form" data-f="sorteia" autocomplete="off"><label class="campo"><span>Sortear o quê?</span><input type="text" id="sort" maxlength="80" placeholder="Quem busca o gelo?" value="${esc(sor.t)}" enterkeyhint="done"></label><div class="chips jafoi">${SORT.map(t => `<button type="button" style="padding-inline:14px" data-a="sort" data-t="${t}">${t}</button>`).join('')}</div>
  <section class="form pq"><h2>Quem entra?</h2><div class="quem gr" role="group"><button type="button" class="td" data-a="sorq" aria-pressed="${sor.quem.length === ids.length}">${ic('galera', 22)}Todo mundo</button>${ids.map(i => `<button type="button" data-a="sorq" data-id="${i}" aria-pressed="${sor.quem.length < ids.length && sor.quem.includes(i)}">${av(i, 'p')}${nm(i)}</button>`).join('')}</div></section>
  <div class="linha"><span class="cresce"><b>Quantos saem</b></span><span class="passo"><button type="button" data-a="sorn" data-k="-1" aria-label="Menos um">−</button><b>${sor.n}</b><button type="button" data-a="sorn" data-k="1" aria-label="Mais um">+</button></span></div><button class="btn am">Sortear</button></form>
  ${l.length ? `<section><h2 class="tit">Já sorteado</h2><div class="acertos">${l.map(cxSor).join('')}</div></section>` : ''}</main>`;
}
// roleta: os nomes passam rápido, vão freando e param em quem saiu
function roleta(q) {
  const d = document.createElement('dialog'); d.className = 'rol'; d.innerHTML = `<h2></h2><div class="rolj" aria-live="off"></div><p class="rolr" role="status"></p><div class="par" hidden><button type="button" class="btn">Fechar</button><button type="button" class="btn am">Mandar</button></div>`; d.querySelector('h2').textContent = q.titulo;
  const j = d.querySelector('.rolj'), mostra = i => { j.innerHTML = `${av(i, 'xg')}<b>${nm(i)}</b>`; }, [f, m] = d.querySelectorAll('.par button'), sai = () => { clearTimeout(t); d.close(); d.remove(); render(true, true); }; let t, n = 0;
  f.onclick = sai; m.onclick = () => { sai(); A.mandasor({ id: q.id }); }; d.oncancel = e => { e.preventDefault(); sai(); };
  const fim = () => { if (q.res.length > 1) j.innerHTML = `<div class="sorr meio">${q.res.map((i, k) => `<span>${av(i, 'g')}<b>${k + 1}. ${nm(i)}</b></span>`).join('')}</div>`; else mostra(q.res[0]); d.classList.add('foi'); d.querySelector('.rolr').textContent = q.res.length > 1 ? q.res.includes(S.me) ? 'Eu tô no meio!' : 'Escapei dessa.' : q.res[0] === S.me ? 'Sobrou para mim!' : 'Já era, sem reclamar.'; d.querySelector('.par').hidden = false; navigator.vibrate?.([20, 40, 60]); };
  document.body.append(d); d.showModal(); if (matchMedia('(prefers-reduced-motion:reduce)').matches) return fim();
  const l = q.quem, T = 24, k0 = Math.floor(Math.random() * l.length), gira = () => { if (n >= T) return fim(); mostra(l[(k0 + n) % l.length]); t = setTimeout(gira, 55 + Math.pow(n++ / T, 3) * 330); }; gira();
}
const V = {
  combinados(k) {
    if (k === 'sorteio') return telaSor(); const e = k === 'enquete', li = k === 'lista', l = comb().filter(q => q.tipo !== 'sorteio' && (!k || q.tipo === k)), ab = l.filter(q => !q.fim), fi = l.filter(q => q.fim);
    return `${barra(e ? 'Enquetes' : li ? 'Listas' : 'Enquetes e listas')}<main class="pag sub" style="padding-top:8px">${li ? '' : `<section><h2 class="tit">${ab.length ? 'Fazer outra' : 'O que a gente decide?'}</h2><div class="chips">${PRONTAS.map((p, n) => `<a href="#criar-enquete-${n}">${p[0]}</a>`).join('')}<a href="#criar-enquete">Outra…</a></div></section>`}${li ? ab.length ? '<a class="btn am" href="#criar-lista">Nova lista</a>' : menuListas() : k ? '' : '<a class="btn" href="#criar-lista">Nova lista</a>'}
    ${ab.length ? `<div class="acertos">${ab.map(q => q.tipo === 'enquete' ? cxEnq(q) : cxLista(q)).join('')}</div>` : ''}${fi.length ? `<section><h2 class="tit">Já decidido</h2><div class="acertos">${fi.map(cxEnq).join('')}</div></section>` : ''}${li || ativos().length < 2 ? '' : menu([['sorteio', 'Decidir no sorteio', (n => n ? `${n} ${n > 1 ? 'sorteios feitos' : 'sorteio feito'}` : 'Quem busca o gelo, quem lava a louça')(comb().filter(q => q.tipo === 'sorteio').length), '#combinados-sorteio']])}</main>`;
  },
  criar(k, n) {
    if (k === 'lista') return `${barra('Nova lista')}<main class="pag sub" style="padding-top:8px"><p class="mut">Toque numa e já comece a preencher.</p>${menuListas()}<form data-f="outralista" class="campo"><label for="ctit">Outro nome</label><div class="linha"><input type="text" id="ctit" maxlength="80" placeholder="Playlist, quartos…" autocomplete="off" enterkeyhint="done"><button class="btn">Criar</button></div></form></main>`;
    return `${barra('Nova enquete')}<main class="pag sub" style="padding-top:8px"><form data-f="criacomb" class="form"><div class="campo"><span>Começar por uma pronta</span><div class="chips">${PRONTAS.map((p, i) => `<button type="button" style="padding-inline:16px" data-a="pronta" data-i="${i}">${p[0]}</button>`).join('')}</div></div><label class="campo"><span>O que a gente decide?</span><input type="text" id="ctit" maxlength="80" placeholder="Onde a gente janta?" value="${esc(PRONTAS[n]?.[0] || '')}" autocomplete="off" enterkeyhint="next"></label>
    <div class="campo"><span>Opções</span>${opcoes.html('cops', PRONTAS[n] ? [...PRONTAS[n][1](), 'Mais uma'] : ['Pizza', 'Sushi'], 12, PRONTAS[n]?.[1]())}</div><label class="varias"><input type="checkbox" id="cmul" ${PRONTAS[n]?.[2] ? 'checked' : ''}><span>Pode escolher mais de uma</span></label><button class="btn am">Criar enquete</button></form></main>`;
  },
  fotos() {
    const all = album(), l = ordemF === 'top' ? melhores() : all, d = x => { const t = new Date(x.dt); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; }, gr = [];
    for (const f of l) { const k = ordemF === 'top' ? 'top' : d(f); if (gr.at(-1)?.[0] !== k) gr.push([k, []]); gr.at(-1)[1].push(f); }
    const cel = f => `<li><a href="#foto-${esc(f.id)}" aria-label="Foto de ${esc(M(f.by).name)}, ${f.l.length} ${f.l.length === 1 ? 'curtida' : 'curtidas'}"><img src="${fotoU(f.id, 1)}" alt="" loading="lazy" decoding="async">${f.l.length ? `<span>${ic('curtir', 15)}${f.l.length}</span>` : ''}</a></li>`;
    return `${barra('Fotos do rolê')}<main class="pag sub" style="padding-top:8px"><label class="btn am" for="fotosn">${ic('camera')} Colocar fotos</label><input type="file" id="fotosn" accept="image/*" multiple class="some"><div id="sobe" class="sobe barras" aria-live="polite"></div>
    ${all.length ? `<div class="chips"><button style="padding-inline:16px" data-a="ordemf" data-k="dia" aria-pressed="${ordemF === 'dia'}">Por dia</button><button style="padding-inline:16px" data-a="ordemf" data-k="top" aria-pressed="${ordemF === 'top'}">Mais curtidas</button></div>${gr.map(([k, fs]) => `<section>${k === 'top' ? '' : `<h3 class="dia">${dia(k)}</h3>`}<ul class="grade">${fs.map(cel).join('')}</ul></section>`).join('')}<p class="mut peq">Só quem é do grupo vê. As mais curtidas entram no filme do rolê.</p>` : '<p class="vazio">Nenhuma foto ainda. Suba as suas e curta as melhores: elas entram no filme do rolê quando o grupo encerrar.</p>'}
    ${temRetro(numeros(vivos())) && all.length ? `<button class="btn" data-a="retro">${ic('filme')} ${S.closed ? 'Ver o filme do rolê' : 'Ver a prévia do filme'}</button>` : ''}</main>`;
  },
  foto(id) {
    const l = ordemF === 'top' ? melhores() : album(), i = l.findIndex(f => f.id === id), f = l[i]; if (!f) return sumiu();
    const b = (k, t, c) => l[k] ? `<button class="redondo ${c}" data-a="vaifoto" data-id="${esc(l[k].id)}" aria-label="${t}">${ic(c === 'an' ? 'volta' : 'vai', 28)}</button>` : ''; for (const k of [i + 1, i - 1]) if (l[k]) new Image().src = fotoU(l[k].id);
    return `<div class="fotov"><header><button class="redondo" data-a="voltar" aria-label="Voltar">${ic('volta', 28)}</button><span class="cresce num">${i + 1} de ${l.length}</span><button class="redondo" data-a="mandafoto" data-id="${esc(id)}" aria-label="Mandar ou salvar">${ic('manda', 24)}</button>${admin() ? `<button class="redondo" data-a="viracapa" data-id="${esc(id)}" aria-label="Usar como foto do grupo">${ic('galera', 24)}</button>` : ''}${f.by === S.me || admin() ? `<button class="redondo" data-a="delfoto" data-id="${esc(id)}" aria-label="Apagar">${ic('lixo', 24)}</button>` : ''}</header>
    <div class="palco" style="background-image:url('${fotoU(id, 1)}')"><img src="${fotoU(id)}" alt="Foto de ${esc(M(f.by).name)}" width="${+f.w}" height="${+f.h}" draggable="false">${b(i - 1, 'Anterior', 'an')}${b(i + 1, 'Próxima', 'pr')}</div>
    <footer>${av(f.by, 'm')}<span class="cresce"><b class="corta">${nm(f.by)}</b><span class="peq corta" id="quemc">${curtiram(f)}</span></span>${botaoC(f)}</footer></div>`;
  },
  capa() {
    if (!S.foto) return sumiu(); return `<div class="fotov"><header><button class="redondo" data-a="voltar" aria-label="Voltar">${ic('volta', 28)}</button><span class="cresce corta">${esc(S.name)}</span>${admin() ? `<label class="redondo" for="fotocapa" aria-label="Trocar a foto do grupo">${ic('camera', 24)}</label><input type="file" id="fotocapa" accept="image/*" class="some"><button class="redondo" data-a="semcapa" aria-label="Tirar a foto do grupo">${ic('lixo', 24)}</button>` : ''}</header><div class="palco"><img src="${fotoU(S.foto)}" alt="Foto do grupo" draggable="false"></div><footer></footer></div>`;
  },
  inicio() {
    const { t } = conta(), v = saldoG(S.me), es = vivos(), meuP = amor(S.me);
    const cm = Object.fromEntries(S.members.map(m => [m.id, entre(t, S.me, m.id)])); // a conta de cada um com você, não com o grupo
    const outros0 = ativos().filter(m => !nos(m.id) && rep(m.id) === m.id).sort((x, y) => Math.abs(cm[y.id]) - Math.abs(cm[x.id])), restam = Math.max(0, outros0.length - 6), outros = outros0.length > 8 ? outros0.slice(0, 6) : outros0;
    const ord = S.members.filter(m => outros.includes(m)).map(m => m.id), devo = t.filter(x => x.from === S.me), rec = t.filter(x => x.to === S.me), conf = espera().filter(e => nos(e.to) && !e.wait);
    // o que falta fazer, do mais urgente para o menos. Cada item some sozinho quando fica pronto.
    const semConta = ativos().filter(m => !m.claimed), fazer = [
      S.pedidos?.length && ['#galera', `${S.pedidos.length === 1 ? esc(S.pedidos[0].conta) + ' quer entrar' : S.pedidos.length + ' pessoas querem entrar'} no grupo`, 'Aprove ou recuse', 'galera'],
      ativos().length === 1 && ['#galera', 'Chame a galera', 'Mande um link só no grupo do Whats', 'galera'],
      !M(S.me).pix && ['!meupix', 'Cadastre o seu Pix', 'Quem me deve paga em um toque', 'eu'],
      ...enqAberta().slice(0, 2).map(q => ['#combinados-enquete', `Vote: ${esc(q.titulo)}`, `${Object.keys(q.votos).length} de ${ativos().length} já votaram`, 'enquete']),
      admin() && !S.foto && !S.closed && ativos().length > 1 && !store.get('racha_capa_' + gid, null) && ['!sugerecapa', 'Coloque uma foto do grupo', 'Aparece aqui em cima para todo mundo', 'camera'],
      ...comb().filter(q => q.tipo === 'sorteio' && q.res.includes(S.me) && Date.now() - q.t < 2 * 864e5).slice(0, 2).map(q => ['#combinados-sorteio', `Caiu para mim: ${esc(q.titulo)}`, `Sorteado ${quando(q.t)}`, 'sorteio']),
      admin() && !S.closed && S.fim && S.fim < today() && ['!encerra', 'A viagem acabou? Feche com o filme', 'Trava os gastos e junta fotos e números', 'filme'],
      admin() && semConta.length && ['#galera', `Chame ${semConta.length > 2 ? `as ${semConta.length} pessoas que faltam` : lista(semConta.map(m => esc(m.name)))}`, 'Quem não entrou não vê o que deve', 'manda'],
    ].filter(Boolean);
    const centro = !es.length ? `<h1>Mesa vazia</h1><p>${ativos().length === 1 ? 'Chame a galera e lance o primeiro gasto.' : 'Registre o primeiro gasto aqui embaixo.'}</p>`
      : v ? `<p>No total, ${meuP ? `eu e ${esc(M(meuP).name)} ${v > 0 ? 'recebemos' : 'devemos'}` : `${nm(S.me).replace('Eu', 'eu')} ${v > 0 ? 'recebo' : 'devo'}`}</p><div class="val">${brl(Math.abs(v))}</div>` : `<p>${devo.length ? 'O que eu devo e recebo empata' : `${nm(S.me)} estou quite`}</p><div class="val">R$ 0,00</div>`;
    const ult = es.sort((x, y) => y.at - x.at).slice(0, Math.min(8, Math.max(4, es.filter(novo).length))), nv = es.filter(novo).length, er = es.filter(e => e.flag);
    return `<section class="mar ${S.foto ? 'comcapa' : ''}">${S.foto ? `<div class="capa"><a href="#capa" aria-label="Ver a foto do grupo"><img src="${fotoU(S.foto)}" alt="" decoding="async"></a>` : ''}<div class="topo"><a class="redondo" href="/app" aria-label="Meus grupos">${ic('volta')}</a><div class="cresce"><h1 class="corta">${esc(S.name)}</h1>${S.ini ? `<p class="peq">${dm(S.ini)} a ${dm(S.fim)}</p>` : ''}</div>${es.some(e => e.kind === 'exp') ? `<a class="redondo" href="#dashboard" aria-label="Dashboard">${ic('grafico')}</a>` : ''}<a class="redondo" href="/app#conta" aria-label="Minha conta">${ic('eu')}</a></div>${S.foto ? '</div>' : ''}
    ${mesa(ord, centro, id => `<button data-a="ir" data-h="pessoa-${id}" aria-label="Painel de ${esc(nc(id))}, ${cm[id] > 0 ? 'me deve ' + brl(cm[id]) : cm[id] < 0 ? 'eu devo ' + brl(-cm[id]) : 'quite comigo'}">${av(id)}<span><span class="corta">${esc(nc(id))}</span>${cm[id] ? `<span class="rot">${cm[id] > 0 ? fica(id, 'me deve', 'me devem') : 'eu devo'}</span><b>${brl(Math.abs(cm[id]))}</b>` : '<b>quite</b>'}</span></button>`)}${outros0.length > 8 ? `<a class="btn cheio vermais" href="#galera">Ver as outras ${restam} pessoas</a>` : ''}</section>
    <main class="pag ini">${atalhos(es)}${avisos()}${cxPix()}${teto(es, 1)}${S.closed ? `<div class="aviso">${ic('ok')}<span>${t.length ? 'Grupo encerrado. Falta só acertar o que ficou.' : 'Grupo encerrado e todo mundo quite.'}</span></div><a class="btn" href="/app#novo-${gid}">${ic('repete', 20)} Novo rolê com essa galera</a>` : ''}
    ${(p => p?.nome === 'gratis' && !p.pede && (p.uso.gastos >= p.gastos * .7) ? `<a class="aviso liso" href="#plano"><span class="cresce">${p.uso.gastos >= p.gastos ? 'Acabaram os gastos do plano grátis.' : `Restam ${p.gastos - p.uso.gastos} gastos no plano grátis.`} <b>Ver passes</b></span>${ic('vai', 20)}</a>` : '')(S.plano)}
    ${S.closed && temRetro(numeros(es)) ? `<button class="chamaret" data-a="retro"><h2>O filme do rolê tá pronto</h2><p>${album().length ? 'As melhores fotos, os' : 'Os'} números e os títulos de todo mundo.</p><span class="btn pr">Assistir</span></button>` : temRetro(numeros(es)) && !store.get('racha_ret_' + gid, null) ? `<button class="chamaret tirinha" data-a="retro"><span class="cresce"><b>Saiu a retrospectiva</b><small>Quem mais gastou e o meu título</small></span><span class="btn pr">Ver</span></button>` : ''}
    ${conf.length ? `<section><div class="cab"><h2>${meuP ? 'Caiu na conta?' : 'Caiu na sua conta?'}</h2></div><div class="acertos">${conf.map(e => `<div class="acerto"><div class="linha">${av(e.from, 'm')}<b class="cresce">${esc(M(e.from).name)} disse que pagou${e.to === S.me ? '' : ` ${esc(M(e.to).name)}`}</b><span class="num pos">${brl(e.total)}</span></div><p class="mut peq">Olhe no banco antes de confirmar. Só depois disso a dívida some.${(f => f && ' ' + f)(fraseP(e.from, S.me))}</p>${e.flag ? '<p class="peq neg">Eu avisei que não caiu.</p>' : ''}${confirmaPag(e)}</div>`).join('')}</div></section>` : ''}
    ${S.closed ? '' : `<form data-f="rapido" class="rapido"><label for="rap"><h2>O que eu paguei?</h2></label><div class="linha"><input type="text" id="rap" maxlength="160" placeholder="cerveja 80" autocomplete="off" enterkeyhint="go"><button class="btn am" aria-label="Registrar">${ic('mais')}</button></div><p class="mut peq" id="rapd">${dicaRapida('')}</p></form>`}
    ${er.length ? `<div class="aviso erro"><span class="cresce">${er.length === 1 ? `Avisaram que tem erro em <b>${esc(er[0].desc || 'um acerto')}</b>.` : `Tem ${er.length} lançamentos marcados com erro.`}</span><a class="txt" href="#${er.length === 1 ? 'gasto-' + esc(er[0].id) : 'gastos'}">Ver</a></div>` : ''}
    ${fazer.length ? `<section><h2 class="tit">Para fazer</h2>${menu(fazer.map(([h, t, x, i]) => [i, t, x, h[0] === '!' ? h.slice(1) : h]))}</section>` : ''}
    ${devo.length || soltos() ? `<section><div class="cab"><h2>${devo.length ? 'Eu devo' : 'Esperando confirmação'}</h2>${devo.length > 1 ? `<span class="num neg">${brl(devo.reduce((n, x) => n + x.total, 0))}</span>` : ''}</div><div class="acertos">${devo.map(cartao).join('')}${soltos()}</div></section>` : ''}
    ${rec.length ? `<section><div class="cab"><h2>Me devem</h2>${rec.length > 1 ? `<span class="num pos">${brl(rec.reduce((n, x) => n + x.total, 0))}</span>` : ''}</div><div class="acertos">${rec.slice(0, 3).map(cartao).join('')}</div>${rec.length > 3 ? `<a class="btn cheio" style="margin-top:12px" href="#acertos">Ver os ${rec.length}</a>` : ''}</section>` : es.length && !devo.length ? `<p class="vazio">Nada para eu acertar agora.</p>` : ''}
    ${ult.length ? `<section><div class="cab"><h2>Últimos lançamentos</h2><a class="txt" href="#gastos">Ver tudo</a></div>${nv ? `<p class="mut">${nv} ${nv > 1 ? 'novidades' : 'novidade'} desde a sua última visita.</p>` : ''}<ul class="lista">${ult.map(e => linhaE(e)).join('')}</ul></section>` : ''}
    ${album().length ? `<section class="doRole"><div class="cab"><h2>Fotos do rolê</h2><a class="txt" href="#fotos">Ver todas</a></div><a class="tira" href="#fotos" aria-label="Fotos do rolê">${album().slice(-4).reverse().map(f => `<img src="${fotoU(f.id, 1)}" alt="" loading="lazy" decoding="async">`).join('')}</a></section>` : ''}
    <div class="par"><a class="btn" href="#pessoa-${S.me}">Meu painel</a><a class="btn" href="#ajuda">Como funciona</a></div></main>${nav('inicio')}`;
  },
  gastos() {
    const all = vivos(), ex = all.filter(e => e.kind === 'exp'), tot = ex.reduce((s, e) => s + val(e), 0), minha = ex.reduce((s, e) => s + parte(e, S.me), 0);
    return `<section class="mar"><div class="topo"><h1>Gastos</h1></div><div class="linha"><div class="cresce"><p>Total do grupo</p><h1 class="num" style="font-size:32px">${brl(tot)}</h1></div><div class="fim"><p>Eu consumi</p><h1 class="num" style="font-size:22px">${brl(minha)}</h1></div></div></section>
    <main class="pag" style="gap:16px">${avisos()}<input type="search" id="busca" placeholder="Buscar gasto ou pessoa" aria-label="Buscar" value="${esc(busca)}">
    <div class="chips ico">${[['todos', 'Todos'], ['meus', 'Que eu entrei'], ['paguei', 'Que eu paguei'], ['acertos', 'Acertos']].map(([k, t]) => `<button style="padding-inline:16px" data-a="filtro" data-k="${k}" aria-pressed="${filtro === k}">${t}</button>`).join('')}</div>
    <div id="res">${resultado()}</div>
    ${ex.length ? `<a class="btn" href="#dashboard">${ic('grafico')} Ver dashboard</a>` : ''}
    ${S.entries.some(e => e.del) ? `<a class="txt" href="#lixeira">${ic('lixo', 20)} Lixeira</a>` : ''}</main>${nav('gastos')}`;
  },
  acertos() {
    const { b, t } = conta(), pg = vivos().filter(e => e.kind === 'pay').sort(porData), soma = Object.values(b).reduce((s, x) => s + x.bal, 0);
    const meus = t.filter(x => x.from === S.me || x.to === S.me), resto = t.filter(x => !meus.includes(x));
    const pago = meus.filter(x => x.from === S.me), rec = meus.filter(x => x.to === S.me), sm = l => l.reduce((n, x) => n + x.total, 0), sc = (t, l) => l.length ? `<section><div class="cab"><h2>${t}</h2><span class="num">${brl(sm(l))}</span></div><div class="acertos">${l.slice(0, 40).map(cartao).join('')}</div>${l.length > 40 ? `<p class="mut" style="margin-top:12px">E mais ${l.length - 40}. Todos estão em Galera.</p>` : ''}</section>` : '', casais = (S.casais || []).length;
    return `<section class="mar"><div class="topo"><h1>Acertos</h1>${t.length ? `<button class="redondo" data-a="resumo" aria-label="Mandar resumo no grupo">${ic('manda')}</button>` : ''}</div><p>${meus.length ? 'O que falta entre mim e a galera.' : t.length ? 'Os meus acertos estão em dia.' : 'Todo mundo está quite.'}</p></section>
    <main class="pag">${avisos()}${cxPix()}${sc('Eu devo', pago)}${sc('Me devem', rec)}
    ${resto.length ? `<section><div class="cab"><h2>Entre os outros</h2></div>${admin() ? '<p class="mut peq" style="margin-bottom:10px">Toque para registrar que já foi pago.</p>' : ''}${linhasA(resto)}</section>` : ''}
    <details class="dob gr"><summary><b>Saldo de cada um com o grupo</b><small>Tem que somar zero</small></summary><ul class="contas">${ativos().slice().sort((x, y) => b[y.id].bal - b[x.id].bal).map(m => `<li style="font-weight:500;font-size:17px"><span>${nm(m.id)}</span><span class="num ${cor(b[m.id].bal)}">${sinal(b[m.id].bal)}</span></li>`).join('')}<li><span>Soma</span><span class="num">${brl(soma)}</span></li></ul></details>
    ${pg.length ? `<section><div class="cab"><h2>Pagamentos registrados</h2></div>${porDia(pg.slice(0, 4))}${pg.length > 4 ? `<details class="dob"><summary>Ver os outros ${pg.length - 4}</summary>${porDia(pg.slice(4))}</details>` : ''}</section>` : ''}</main>${nav('acertos')}`;
  },
  galera() {
    const { b, t } = conta(), falta = ativos().filter(m => !m.claimed);
    return `<section class="mar"><div class="topo"><h1>Galera</h1><a class="redondo" href="#grupo" aria-label="Configurar grupo">${ic('ajuste')}</a></div><p>${ativos().length === 1 ? 'Só eu' : `${ativos().length} pessoas`} em ${esc(S.name)}</p></section>
    <main class="pag">${avisos()}${admin() && S.pedidos?.length ? `<section><h2 class="tit">Querem entrar</h2><div class="acertos">${S.pedidos.map(p => `<div class="acerto"><div><b>${esc(p.conta)}</b>${p.mid ? `, no lugar de <b>${esc(M(p.mid).name)}</b>` : p.name !== p.conta ? `, como <b>${esc(p.name)}</b>` : ''}<br><span class="mut peq">${esc(p.about)}, pediu ${quando(p.at)}</span></div><p class="mut peq">Aprove só se você conhece a pessoa. Ela vai ver todos os gastos.</p><div class="par"><button class="btn az peqb" data-a="pedok" data-id="${p.id}">Aprovar</button><button class="btn peqb" data-a="pedno" data-id="${p.id}">Recusar</button></div></div>`).join('')}</div></section>` : ''}
    <ul class="lista">${ativos().map(m => `<li><button class="item" data-a="ir" data-h="pessoa-${m.id}">${av(m.id)}<span class="cresce"><b class="corta">${esc(m.name)}${m.id === S.me ? ' (eu)' : ''}</b><span class="mut peq">${amor(m.id) ? `Junto com ${mim(amor(m.id))}` : m.id === S.admin ? 'Administra o grupo' : m.claimed ? 'Pagou ' + brl(b[m.id].paid) : 'Ainda não entrou'}</span></span>${(v => `<span class="fim">${v ? `<span class="peq mut">${v > 0 ? m.id === S.me ? 'eu recebo' : 'me deve' : 'eu devo'}</span><br><span class="num ${cor(v)}">${brl(Math.abs(v))}</span>` : `<span class="mut">${(nos(m.id) && m.id !== S.me) || (!nos(m.id) && rep(m.id) !== m.id) ? '' : 'quite'}</span>`}</span>`)(m.id === S.me ? saldoG(m.id) : nos(m.id) || rep(m.id) !== m.id ? 0 : entre(t, S.me, m.id))}${ic('vai', 20)}</button></li>`).join('')}</ul>
    ${admin() ? `<section class="acerto"><h2>Chamar mais gente</h2>${S.link ? `<p>Um link só para todo mundo. ${S.link.aprova ? 'Você aprova cada um que entrar.' : 'Quem abrir entra direto, sem você aprovar.'} Vale até ${hora(S.link.exp).slice(0, 5)}.</p><button class="btn am" data-a="linkman">${ic('manda', 20)} Mandar no WhatsApp</button><div class="par"><button class="btn peqb" data-a="linkcop">Copiar</button><button class="btn peqb" data-a="linkqr">Mostrar QR Code</button></div><details><summary class="txt">Opções do link</summary><div class="col"><button class="btn peqb" data-a="linkon" data-ap="${S.link.aprova ? 0 : 1}">${S.link.aprova ? 'Deixar entrar sem aprovar' : 'Voltar a aprovar cada um'}</button><button class="btn peqb" data-a="linkon" data-novo="1">Trocar o link</button><button class="btn verm peqb" data-a="linkoff">Desligar o link</button></div></details>` : `<p>Mande um link só no grupo do WhatsApp. Cada um entra com a própria conta e você aprova.</p><button class="btn am" data-a="linkon">Criar link do grupo</button>`}</section>` : ''}
    <form data-f="addm" class="campo"><span>Adicionar pelo nome</span>${nomes.html('nomem', 'Nome da pessoa', ativos().map(m => m.name))}<button class="btn az">Adicionar ao grupo</button><div class="par"><button type="button" class="txt" data-a="degrupo">Trazer de outro grupo</button>${navigator.contacts?.select ? '<button type="button" class="txt" data-a="contatos">Dos contatos</button>' : ''}</div></form>
    ${falta.length ? admin() ? `<section><h2>Falta entrar</h2><p class="mut" style="margin:4px 0 6px">O convite individual já mostra quanto a pessoa deve, sem criar conta. Mande só no privado: vale 7 dias e uma vez.</p><ul class="lista">${falta.map(m => `<li class="linha" style="padding:10px 0">${av(m.id, 'm')}<b class="cresce corta">${esc(m.name)}</b><button class="btn peqb" data-a="acesso" data-id="${m.id}">${ic('manda', 20)} Convidar</button></li>`).join('')}</ul></section>` : `<p class="mut">Ainda não ${falta.length === 1 ? 'entrou' : 'entraram'}: ${lista(falta.map(m => esc(m.name)))}. ${nm(S.admin)} manda o convite de cada um.</p>` : ''}
</main>${nav('galera')}`;
  },
  pessoa(id) {
    const m = S.members.find(x => x.id === id); if (!m) return sumiu();
    const { b, t } = conta(), x = b[id], rp = rep(id), am = amor(id), meuPar = id !== S.me && nos(id), es = vivos().filter(e => [e.from, e.to].includes(id) || pagou(e, id) || e.shares?.[id]).sort(porData), v = id === S.me;
    const cd = v ? 0 : entre(t, S.me, id), dd = v ? '' : itens(id), nd = v || meuPar ? [] : t.filter(q => (q.from === rp && q.to === S.me) || (q.to === rp && q.from === S.me)), jt = am ? `<section class="acerto casal"><div class="linha">${quemC(id)}<div class="cresce"><h2>${v || meuPar ? `Acerto junto com ${esc(M(v ? am : id).name)}` : `${esc(nc(id))} acertam juntos`}</h2><p class="mut peq">${v || meuPar ? 'O que um deve o outro pode pagar. Entre a gente, fica zerado.' : 'Pode pagar ou cobrar qualquer um dos dois.'}</p></div></div>${v || meuPar || admin() ? `<button class="btn peqb" data-a="separa" data-id="${id}">Separar as contas</button>` : ''}</section>` : '';
    const cs = {}; for (const e of es) if (e.shares?.[id]) cs[e.cat] = (cs[e.cat] || 0) + parte(e, id);
    const cl = Object.entries(cs).sort((p, q) => q[1] - p[1]), mx = cl[0]?.[1] || 1, seus = meuPar ? [] : t.filter(q => (q.from === rp || q.to === rp) && !nd.includes(q));
    return `${barra(v ? `Meu painel (${esc(sigla(id))})` : esc(m.name))}<main class="pag sub" style="padding-top:8px">
    ${jt}${v || meuPar ? '' : `<section><div class="linha" style="margin-bottom:10px">${av(id, 'g')}<div><p class="mut">${cd > 0 ? fica(id, 'Me deve', 'Me devem') : cd < 0 ? `${nm(S.me)} devo` : 'Comigo'}</p><div class="num ${cor(cd)}" style="font-size:36px;line-height:1.1;font-weight:750">${cd ? brl(Math.abs(cd)) : 'Quite'}</div></div></div>
    ${nd.length || soltos(id) || recebidos(id) ? `<div class="acertos" style="margin-bottom:12px">${nd.map(cartao).join('')}${soltos(id)}${recebidos(id)}</div>` : ''}
    ${dd ? `<h2>O que foi cada coisa</h2><ul class="contas">${dd}<li><span>${cd > 0 ? `${esc(nc(id))} ${fica(id, 'me deve', 'me devem')}` : cd < 0 ? `${nm(S.me)} devo` : 'Quite'}</span><span class="num ${cor(cd)}">${brl(Math.abs(cd))}</span></li></ul>` : ''}</section>
    <h2>Com o grupo todo</h2>`}
    <div class="linha">${v ? av(id, 'g') : ''}<div><p class="mut">${x.bal > 0 ? 'Tem a receber' : x.bal < 0 ? 'Está devendo' : 'Está quite'}</p><div class="num ${cor(x.bal)}" style="font-size:36px;line-height:1.1;font-weight:750">${brl(Math.abs(x.bal))}</div></div></div>
    <section><h2>De onde vem esse saldo</h2><ul class="contas"><li><span>Pagou em gastos</span><span class="num">+${brl(x.paid)}</span></li><li><span>Consumiu</span><span class="num">−${brl(x.used)}</span></li>${x.sent ? `<li><span>Já pagou em acertos</span><span class="num">+${brl(x.sent)}</span></li>` : ''}${x.got ? `<li><span>Já recebeu em acertos</span><span class="num">−${brl(x.got)}</span></li>` : ''}<li><span>Saldo</span><span class="num ${cor(x.bal)}">${sinal(x.bal)}</span></li></ul></section>
    ${seus.length ? `<section><div class="cab"><h2>${v ? 'Para ficar quite' : 'Com o resto da galera'}</h2></div>${v ? `<div class="acertos">${seus.slice(0, 40).map(cartao).join('')}</div>` : linhasA(seus)}</section>` : ''}
    ${cl.length ? `<section><h2 style="margin-bottom:14px">No que gastou</h2><div class="barras">${cl.map(([c, q]) => `<div><div class="linha"><span class="cresce">${CATS[c] || 'Outros'}</span><span class="num">${brl(q)}</span></div><div class="t"><i style="width:${Math.max(2, q / mx * 100)}%"></i></div></div>`).join('')}</div></section>` : ''}
    <section><h2>Lançamentos</h2>${es.length ? `<ul class="lista">${es.slice(0, 6).map(e => linhaE(e, id)).join('')}</ul>${es.length > 6 ? `<details class="dob"><summary>Ver os outros ${es.length - 6}</summary><ul class="lista">${es.slice(6).map(e => linhaE(e, id)).join('')}</ul></details>` : ''}` : '<p class="vazio">Nada lançado ainda.</p>'}</section>
    ${!v && !am && !amor(S.me) && !S.closed ? `<button class="btn" data-a="juntac" data-id="${id}">${ic('casal', 20)} Somos um casal, acertar junto</button>` : ''}${admin() && !v ? `<section><div class="cab"><h2>Administrar ${esc(m.name)}</h2></div><form data-f="renomeia" data-id="${id}" class="linha" style="margin-bottom:12px"><input type="text" id="ren" aria-label="Nome" maxlength="24" value="${esc(m.name)}" required><button class="btn">Renomear</button></form><div class="par">${m.claimed ? `<button class="btn peqb" data-a="passaadm" data-id="${id}">Tornar administrador</button><button class="btn peqb" data-a="desliga" data-id="${id}">Entrou a pessoa errada</button>` : `<button class="btn am peqb" data-a="acesso" data-id="${id}">Mandar convite</button>`}<button class="btn verm peqb" data-a="remover" data-id="${id}">Remover do grupo</button></div></section>` : ''}</main>`;
  },
  gasto(id) {
    const e = entries().find(x => x.id === id); if (!e) return sumiu();
    const hs = S.log.filter(l => l.e === id), acoes = e.del ? (canEdit(e) ? `<button class="btn az" data-a="restaurar" data-id="${esc(id)}">${ic('desfaz')} Restaurar</button>` : '')
      : e.wait ? '' : S.closed && e.kind === 'exp' ? '<p class="mut peq">Grupo encerrado: os gastos não mudam mais.</p>' : canEdit(e) ? `<div class="par"><a class="btn" href="#${e.kind === 'exp' ? 'editar-' + esc(id) : `mudar-${esc(id)}`}">${ic('lapis')} Editar</a><button class="btn verm" data-a="apagar" data-id="${esc(id)}">${ic('lixo')} Apagar</button></div>` : `<p class="mut peq">Só ${nm(e.by)}, que lançou, pode mudar. Achou algo errado? Avise em Conversa.</p>`;
    const corpo = e.kind === 'pay' ? `${e.pend ? `<p class="aviso">${nos(e.to) ? 'Confira no banco se caiu.' : `Esperando ${esc(M(e.to).name)} confirmar que recebeu.`} Até lá, a dívida continua valendo.${(f => f && ' ' + f)(fraseP(e.from, e.to))}</p>` : ''}<div class="linha">${av(e.from)}<span class="cresce"><b>${nm(e.from)} ${vb(e.from, 'pagou', 'paguei')} para ${mim(e.to)}</b></span></div>`
      : `<section><h2>${e.back ? 'Quanto volta para cada um' : 'Quem entrou e quanto'}</h2><ul class="gente">${Object.entries(e.shares).sort((a, b) => b[1] - a[1]).map(([i, v]) => `<li>${av(i, 'm')}<span class="cresce">${nm(i)}${e.split.mode === 'parts' ? ` <span class="mut peq">${e.split.parts[i]} ${e.split.parts[i] > 1 ? 'partes' : 'parte'}</span>` : ''}</span><span class="num">${brl(v)}</span></li>`).join('')}</ul></section>
      ${e.split.mode === 'items' ? `<section><h2>Itens</h2><ul class="lista">${e.split.items.map(i => `<li class="linha" style="padding:12px 0"><span class="cresce">${esc(i.name || 'Item')}<br><span class="mut peq">${lista(i.who.map(nm))}</span></span><span class="num">${brl(i.cents)}</span></li>`).join('')}${(r => r > 0 ? `<li class="linha" style="padding:12px 0"><span class="cresce">Taxa e diferença<br><span class="mut peq">na proporção do consumo</span></span><span class="num">${brl(r)}</span></li>` : '')(e.total - e.split.items.reduce((s, i) => s + i.cents, 0))}</ul></section>` : ''}`;
    return `${barra(e.kind === 'pay' ? 'Acerto' : esc(e.desc))}<main class="pag sub" style="padding-top:8px">${e.del ? `<div class="aviso erro">${ic('lixo')}<span>Na lixeira. Não conta no saldo de ninguém.</span></div>` : ''}${e.wait ? `<div class="aviso">${ic('semnet')}<span>Guardado neste celular, esperando internet.</span></div>` : ''}
    <div>${e.back ? '<p><b>Devolução</b></p>' : ''}<div class="num" style="font-size:44px;line-height:1.1;font-weight:750">${brl(e.total)}</div><p class="mut">${e.kind === 'exp' ? `${quemPagou(e)}, ` : ''}${dia(e.date).toLowerCase()}</p></div>${e.payers ? `<section><h2>${e.back ? 'Quem recebeu' : 'Quem pagou'}</h2><ul class="gente">${Object.entries(e.payers).sort((a, b) => b[1] - a[1]).map(([i, v]) => `<li>${av(i, 'm')}<span class="cresce">${nm(i)}</span><span class="num">${brl(v)}</span></li>`).join('')}</ul></section>` : ''}${e.obs ? `<p class="obs">${esc(e.obs)}</p>` : ''}${e.del || e.wait ? '' : barraR(e)}${(r => r ? `<section class="acerto fino"><div class="linha">${ic('repete')}<div class="cresce"><b>Repete todo mês</b><p class="mut peq">Próxima em ${dm(r.prox)}, de ${brl(r.total)}</p></div>${canEdit(r) ? `<button class="txt" data-a="pararec" data-id="${esc(r.id)}">Parar</button>` : ''}</div></section>` : '')(recDe(e))}${corpo}${e.photo || e.foto ? `<section><h2 style="margin-bottom:10px">Comprovante</h2><img class="foto" alt="Foto do comprovante" src="${e.foto ? e.foto : `/api/g/${gid}/photo/${esc(e.photo)}`}"></section>` : ''}${acoes}
    ${e.wait ? '' : `<section><div class="cab"><h2>Conversa</h2>${e.flag ? '<span class="selo ruim">Tem erro?</span>' : ''}</div>${e.com?.length ? `<ul class="conversa">${e.com.map(c => `<li class="${c.by === S.me ? 'eu' : ''}"><b>${nm(c.by)}</b>${c.flag ? ' <span class="selo ruim">Tem erro?</span>' : ''}<br>${esc(c.txt)}<br><span class="mut peq">${quando(c.t)}</span></li>`).join('')}</ul>` : '<p class="vazio">Ficou com dúvida? Pergunte aqui, todo mundo do grupo vê.</p>'}<form data-f="comenta" data-id="${esc(id)}" class="form" style="gap:10px"><input type="text" id="com" maxlength="200" placeholder="Escreva um comentário" aria-label="Comentário" autocomplete="off" required><div class="par"><button class="btn peqb">Comentar</button>${e.flag ? (e.flag.by === S.me || canEdit(e) ? `<button type="button" class="btn peqb" data-a="resolve" data-id="${esc(id)}">Marcar como resolvido</button>` : '') : `<button class="btn verm peqb" value="erro">Avisar que tem erro</button>`}</div></form></section>`}
    ${!e.del && !e.wait ? `<button class="btn" data-a="avisa" data-id="${esc(id)}">${ic('manda')} Mandar no grupo do WhatsApp</button>${e.kind === 'exp' && !S.closed ? `<button class="btn" data-a="repete" data-id="${esc(id)}">${ic('copia')} Lançar outro igual hoje</button>` : ''}` : ''}
    ${hs.length ? `<section><h2>Histórico</h2><ul class="lista">${hs.map(logL).join('')}</ul></section>` : ''}</main>`;
  },
  dashboard(ano, mm) {
    const tds = vivos(), meses = [...new Set(tds.filter(e => e.kind === 'exp').map(e => e.date.slice(0, 7)))].sort().reverse(), mes = meses.includes(`${ano}-${mm}`) ? `${ano}-${mm}` : null, q = numeros(tds, mes), D = dash.d = { q, mes, tempo: demora(tds, today(), JJ()) };
    if (!q.ex.length) return `${barra('Dashboard')}<main class="pag sub"><p class="vazio">Quando tiver gasto lançado, os gráficos aparecem aqui.</p><a class="btn am" href="#novo">Lançar o primeiro gasto</a></main>`;
    const k = dash.quem, base = k === 'usou' ? q.usou : q.pagou, ps = S.members.filter(m => !m.gone || base[m.id]).map(m => [m.id, base[m.id] || 0]).sort((a, b) => b[1] - a[1]); D.ps = ps;
    const pct = v => q.total > 0 && v > 0 ? pcento(v / q.total) : '', mxp = Math.max(1, ...ps.map(x => x[1])), mxc = Math.max(1, ...q.cats.map(x => x[1])), mxt = Math.max(1, ...D.tempo.map(x => x.media));
    const lin = (ini, nome, sub, v, vs, larg, cls, h) => `<li><${h ? `a href="#${h}"` : 'div'} class="rk">${ini}<span class="cresce"><span class="rkl"><b class="corta">${nome}</b><span class="num">${v}</span></span><span class="trilho"><i class="${cls}" style="width:${Math.max(0, Math.min(100, larg))}%"></i></span><span class="mut peq rkl"><span>${sub}</span><span>${vs}</span></span></span></${h ? 'a' : 'div'}></li>`;
    const g3 = (id, nome) => `<div class="g3" id="${id}" role="img" aria-label="${nome}. Os valores estão na lista logo abaixo."></div><p class="g3d" id="${id}d" aria-live="polite">${dash.anda ? 'Arraste para girar. Toque para ver o valor.' : ''}</p>`;
    const mais = Object.entries(q.usou).sort((a, b) => b[1] - a[1])[0], frente = Object.entries(q.pagou).sort((a, b) => b[1] - a[1])[0], lento = D.tempo.find(x => x.media >= .5), pico = q.dias.l.reduce((a, b) => b[1] > a[1] ? b : a, ['', 0]), per = q.dias.por === 'dia' ? dia : mesNome;
    const des = [mais?.[1] > 0 && ['galera', 'Mais gastou', nm(mais[0]), brl(mais[1])], frente?.[1] > 0 && ['acertos', 'Mais pagou na hora', nm(frente[0]), brl(frente[1])], q.cats[0]?.[1] > 0 && [q.cats[0][0], 'Maior categoria', CATS[q.cats[0][0]] || 'Outros', brl(q.cats[0][1])], lento && ['hist', 'Mais demora para pagar', nm(lento.id), `${nd(lento.media)} em média`]].filter(Boolean);
    return `${barra('Dashboard', `<button class="redondo" data-a="dmanda" aria-label="Mandar o resumo no grupo">${ic('manda')}</button>`)}<main class="pag sub dash v-${dash.aba}">
    ${meses.length > 1 ? `<div class="chips ico larg">${[['', 'Tudo'], ...meses.map(m => [m, mesNome(m)])].map(([m, t]) => `<button style="padding-inline:16px" data-a="dper" data-k="${m}" aria-pressed="${(mes || '') === m}">${t}</button>`).join('')}</div>` : ''}
    <section class="dcusto larg"><div><p>Custo total${mes ? ` em ${mesNome(mes).toLowerCase()}` : ''}</p><div class="val">${brl(q.total)}</div><p class="peq">${q.n} ${q.n === 1 ? 'gasto' : 'gastos'}${q.ex.length > q.n ? `, já com ${q.ex.length - q.n} ${q.ex.length - q.n > 1 ? 'devoluções' : 'devolução'}` : ''}</p></div><dl><div><dt>Por pessoa</dt><dd>${brl(Math.round(q.total / Math.max(1, q.pessoas)))}</dd></div><div><dt>Por dia</dt><dd>${brl(Math.round(q.total / Math.max(1, q.corridos)))}</dd></div><div><dt>Eu (${esc(sigla(S.me))}) gastei</dt><dd>${brl(q.usou[S.me] || 0)}</dd></div></dl></section>
    ${mes ? '' : teto(tds)}${temRetro(numeros(tds)) ? `<button class="retrob larg" data-a="retro"><i><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg></i><span>${store.get('racha_ret_' + gid, null) ? 'Ver a retrospectiva de novo' : 'Ver a retrospectiva'}<small>Com botão de brincar e cartas para postar</small></span>${ic('vai', 20)}</button>` : ''}
    <ul class="destaques larg">${des.map(([i, t, n, v]) => `<li><span class="cat">${ic(i)}</span><span><span class="mut peq">${t}</span><b class="corta">${n}</b><span class="num">${v}</span></span></li>`).join('')}</ul>
    <div class="seg larg abasd" role="group" aria-label="O que ver">${[['p', 'Pessoas'], ['c', 'Em quê'], ['t', 'Demora'], ['d', 'Por dia']].map(([k, t]) => `<button data-a="dabad" data-k="${k}" aria-pressed="${dash.aba === k}">${t}</button>`).join('')}</div>
    <section class="cx dv dv-p"><h2>Quem mais gastou</h2><div class="seg dois" role="group">${[['usou', 'Consumiu'], ['pagou', 'Pagou na hora']].map(([x, t]) => `<button data-a="dquem" data-k="${x}" aria-pressed="${k === x}">${t}</button>`).join('')}</div><p class="mut peq">${k === 'usou' ? 'A parte de cada um nos gastos, não importa quem passou o cartão.' : 'Quem tirou do próprio bolso na hora, antes de acertar.'}</p>${g3('gp', 'Gráfico de quanto cada pessoa gastou')}<ol class="rank">${ps.map(([i, v]) => lin(av(i, 'm'), nm(i), pct(v), brl(v), '', v / mxp * 100, 'c' + (+M(i).color || 0), 'pessoa-' + i)).join('')}</ol></section>
    <section class="cx dv dv-c"><h2>No que foi mais gasto</h2>${q.cats.some(x => x[1] > 0) ? g3('gc', 'Gráfico de gastos por categoria') : ''}<ol class="rank">${q.cats.map(([c, v]) => lin(`<span class="cat">${ic(CATS[c] ? c : 'outros')}</span>`, CATS[c] || 'Outros', (t => !t || t.v <= 0 ? '' : t.quem.length > 2 ? `Empate entre ${t.quem.length}, ${brl(t.v)} cada` : `Mais: ${lista(t.quem.map(nm))}, ${brl(t.v)}`)(q.topo[c]), brl(v), pct(v), v / mxc * 100, 'k-' + (CATS[c] ? c : 'outros'))).join('')}</ol></section>
    <section class="cx dv dv-t"><h2>Quem demora mais para pagar</h2>${D.tempo.length ? `<p class="mut peq">Média de dias entre o gasto e o pagamento, desde o começo do grupo. O que está aberto conta até hoje, e valor maior pesa mais.</p>${D.tempo.some(x => x.media >= .05) ? g3('gt', 'Gráfico de quantos dias cada pessoa leva para pagar') : '<p>Por enquanto ninguém demorou: tudo é de hoje ou foi pago no mesmo dia.</p>'}<ol class="rank">${D.tempo.map(x => lin(av(x.id, 'm'), nm(x.id), x.aberto ? `${vb(x.id, 'Deve', 'Devo')} ${brl(x.aberto)}${x.dias ? `, desde ${dm(x.desde)}` : ', de hoje'}` : 'Tudo pago', nd(x.media), '', x.media / mxt * 100, 'c' + (+M(x.id).color || 0), 'pessoa-' + x.id)).join('')}</ol>` : '<p class="vazio">Ninguém deve nada para ninguém ainda.</p>'}</section>
    <section class="cx dv dv-d"><h2>${q.dias.por === 'dia' ? 'Gasto por dia' : 'Gasto por mês'}</h2><p class="mut peq">${pico[1] > 0 ? `O mais caro foi ${per(pico[0]).toLowerCase()}, com ${brl(pico[1])}.` : ''}</p>${pico[1] > 0 ? g3('gd', 'Gráfico de gastos ao longo do tempo') : ''}<details ${innerWidth >= 860 ? 'open' : ''}><summary class="txt">Ver os valores</summary><ul class="contas">${q.dias.l.filter(x => x[1]).reverse().map(([d, v]) => `<li class="n"><span>${per(d)}</span><span class="num">${brl(v)}</span></li>`).join('')}</ul></details></section>
    <section class="cx larg"><h2>Maiores gastos</h2><ul class="lista">${q.maiores.slice(0, 5).map(e => linhaE(e)).join('')}</ul></section></main>`;
  },
  resumo(...a) { return V.dashboard(...a); }, // endereço antigo
  ajuda() {
    const p = [['Registre na hora', 'Pagou alguma coisa? No início, escreva “cerveja 80” e salve. Já fica dividido entre todos. Se foi uma cerveja só para dois, toque nos dois em Para quem é.'],
      ['Todo mundo vê', 'O gasto aparece para o grupo inteiro, com quem lançou e quando. Para avisar na hora, toque em Avisar no Whats depois de salvar.'],
      ['Achou erro?', 'Abra o gasto e toque em Avisar que tem erro. Só quem lançou consegue mudar, então ninguém mexe no gasto do outro.'],
      ['Seu saldo', 'Positivo é dinheiro que você tem a receber. Negativo é o que você deve. Em Meu painel tem a conta aberta, item por item.'],
      ['Acertar no final', 'Você paga direto para quem pagou por você. Se os dois se devem, o app já desconta e mostra só a diferença. Toque na pessoa para ver item por item.'],
      ['Pagar', 'Toque em Pagar com Pix, copie o código, pague no banco e volte para avisar. Quem recebe confirma que caiu, e aí a dívida some. O app não movimenta dinheiro, só anota.']];
    return `${barra('Como funciona')}<main class="pag sub" style="padding-top:8px;gap:20px"><button class="btn am" data-a="tutorial">Ver o tutorial</button>${p.map(([t, x]) => `<section><h2>${t}</h2><p style="margin-top:4px">${x}</p></section>`).join('')}<section class="acerto"><h2>Deixe na tela do celular</h2><p>${/Android/.test(navigator.userAgent) ? 'No Chrome, toque nos três pontinhos e em Adicionar à tela inicial.' : 'No Safari, toque em Compartilhar e em Adicionar à Tela de Início.'} Ele abre como um app. Vai pedir para entrar mais uma vez.</p></section><p class="mut">Nada se perde: apagar só manda para a lixeira, tudo fica no histórico e, sem internet, o gasto espera no celular até o sinal voltar.</p></main>`;
  },
  lixeira() { const l = S.entries.filter(e => e.del).sort((a, b) => b.del - a.del); return `${barra('Lixeira')}<main class="pag sub" style="padding-top:8px"><p class="mut">Nada daqui conta no saldo. Toque para ver e restaurar.</p>${l.length ? `<ul class="lista">${l.map(e => linhaE(e)).join('')}</ul>` : '<p class="vazio">Lixeira vazia.</p>'}</main>`; },
  historico() { return `${barra('Histórico')}<main class="pag sub" style="padding-top:8px"><p class="mut">Tudo o que cada um fez no grupo, do mais novo para o mais antigo.</p><ul class="lista">${S.log.map(logL).join('')}</ul></main>`; },
  grupo() {
    const m = M(S.me), pl = S.plano, a = admin(), del = S.entries.filter(e => e.del).length;
    return `${barra('Configurar grupo')}<main class="pag sub" style="padding-top:8px">
    ${a ? `<section class="pcapa"><label for="fotocapa">${S.foto ? `<img src="${fotoU(S.foto)}" alt="">` : ''}<span>${ic('camera', 20)} ${S.foto ? 'Trocar a foto' : 'Colocar foto do grupo'}</span></label><input type="file" id="fotocapa" accept="image/*" class="some">${S.foto ? '<button class="txt" data-a="semcapa">Tirar a foto</button>' : ''}</section><form data-f="grupo" class="cartaof"><label class="campo"><span>Nome do grupo</span><input type="text" id="gn" maxlength="40" value="${esc(S.name)}" required></label><div class="campo"><span>Tipo</span><div class="seg tres" role="group" id="gtipo" data-v="${S.tipo}">${Object.entries(TIPO).map(([k, t]) => `<button type="button" data-a="gtipo" data-k="${k}" aria-pressed="${S.tipo === k}">${t}</button>`).join('')}</div></div><div class="par" id="gdatas" ${S.tipo === 'viagem' ? '' : 'hidden'}><label class="campo"><span>Ida</span><input type="date" id="gini" value="${esc(S.ini || '')}"></label><label class="campo"><span>Volta</span><input type="date" id="gfim" value="${esc(S.fim || '')}"></label></div><button class="btn az">Salvar</button></form>` : ''}
    <form data-f="eunome" class="cartaof"><label class="campo" for="meun"><span>Meu nome neste grupo</span></label><div class="linha"><input type="text" id="meun" maxlength="24" value="${esc(m.name)}" required><button class="btn">Salvar</button></div></form>
    <section><h2 class="tit">Pessoas</h2>${menu([['galera', 'Galera e convites', `${ativos().length} ${ativos().length === 1 ? 'pessoa' : 'pessoas'}`, '#galera'], a && ativos().length > 1 && ['escudo', 'Passar a administração', 'Outra pessoa cuida do grupo', 'escolheadm'], ativos().length > 2 && ['casal', 'Casal acerta junto', (S.casais || []).length ? (S.casais || []).map(c => esc(nc(c[0]))).join('; ') : 'Um paga pelos dois', '#casal'], pl && !pl.antigo && ['ok', pl.nome === 'gratis' ? 'Plano grátis' : 'Plano completo', pl.nome === 'gratis' ? `${pl.uso.gastos} de ${pl.gastos} gastos usados` : `Vale até ${hora(pl.ate).slice(0, 5)}`, '#plano'], ['eu', 'Minha conta e meu Pix', '', '/app#conta']])}</section>
    <section><h2 class="tit">Se quiser usar</h2>${menu([a && ['teto', 'Teto de gastos', S.teto ? `${brl(S.teto)} para o grupo todo` : 'Avisa quando estiver acabando', 'mudateto'], ['repete', 'Contas que repetem', recs().length ? `${recs().length} todo mês` : 'Aluguel, internet, streaming', '#repete'], ativos().length > 1 && ['sorteio', 'Sortear alguém', 'Quem lava a louça, quem dirige', '#combinados-sorteio'], ['galera', 'Novo rolê com essa galera', 'Todo mundo entra sem convite', '/app#novo-' + gid]])}</section>
    <section><h2 class="tit">Dados</h2>${menu([['hist', 'Histórico', 'Quem lançou, mudou ou apagou', '#historico'], ['lixo', 'Lixeira', del ? `${del} ${del === 1 ? 'lançamento apagado' : 'lançamentos apagados'}` : 'Vazia', '#lixeira'], ['escudo', 'Conferir backup', 'Compara com a cópia de segurança', 'verificar'], ['baixa', 'Baixar planilha', 'Abre no Excel ou no Google', 'exportar']])}</section>
    ${a ? `<section class="acerto"><h2>${S.closed ? 'Grupo encerrado' : 'Acabou o rolê?'}</h2><p>${S.closed ? 'Os gastos estão travados. Dá para reabrir quando quiser.' : 'Trava os gastos, deixa só os pagamentos e abre o filme do rolê.'}</p><button class="btn ${S.closed ? '' : 'am'}" data-a="encerra">${S.closed ? 'Reabrir grupo' : 'Encerrar grupo'}</button></section>` : `<button class="btn verm" data-a="sairg">Sair do grupo</button>`}</main>`;
  },
  repete() { const l = recs(); return `${barra('Contas que repetem')}<main class="pag sub" style="padding-top:8px"><p class="mut">Entram sozinhas no dia, com a mesma divisão. Mudou o valor? Edite o gasto do mês e escolha mudar os próximos também.</p>${l.length ? `<div class="acertos">${l.map(r => `<div class="acerto"><div class="linha"><span class="cat">${ic(CATS[r.cat] ? r.cat : 'outros')}</span><div class="cresce"><b class="corta">${esc(r.desc)}</b><p class="mut peq">Todo dia ${r.dia}, próxima ${dm(r.prox)}${r.by === S.me ? '' : `. De ${esc(M(r.by).name)}`}</p></div><span class="num">${brl(r.total)}</span></div>${r.saiu ? `<p class="peq neg">${esc(M(r.saiu).name)} saiu do grupo, então parou de entrar. Lance de novo com quem ficou.</p>` : ''}${canEdit(r) ? `<button class="btn peqb" data-a="pararec" data-id="${esc(r.id)}">Parar de repetir</button>` : ''}</div>`).join('')}</div>` : '<p class="vazio">Nenhuma ainda. Ao lançar um gasto, abra Repete e escolha Todo mês.</p>'}${S.closed ? '' : '<button class="btn am" data-a="novarec">Lançar uma conta que repete</button>'}</main>`; },
  casal() {
    const l = S.casais || [], livre = ativos().filter(m => !amor(m.id)), pode = admin() || !amor(S.me); parC = parC.filter(i => livre.some(m => m.id === i)); if (!admin() && pode && !parC.includes(S.me)) parC = [S.me, ...parC].slice(0, 2);
    return `${barra('Casal acerta junto')}<main class="pag sub" style="padding-top:8px"><p class="mut">Na hora de acertar, os dois viram um só: um pode pagar ou receber pelos dois. Os gastos não mudam, e dá para separar quando quiser.</p>
    ${l.length ? `<div class="acertos">${l.map(c => `<div class="acerto"><div class="linha">${quemC(c[0])}<b class="cresce">${esc(nc(c[0]))}</b></div>${admin() || c.includes(S.me) ? `<button class="btn peqb" data-a="separa" data-id="${c[0]}">Separar as contas</button>` : ''}</div>`).join('')}</div>` : ''}
    ${pode && livre.length > 1 ? `<section><h2 class="tit">Quem é o casal?</h2><div class="quem gr" role="group">${livre.map(m => `<button data-a="parc" data-id="${m.id}" aria-pressed="${parC.includes(m.id)}">${av(m.id, 'p')}${nm(m.id)}</button>`).join('')}</div></section><button class="btn am" data-a="juntac" ${parC.length === 2 ? '' : 'disabled'}>${parC.length === 2 ? `Juntar ${lista(parC.map(mim))}` : 'Toque em duas pessoas'}</button>` : ''}</main>`;
  },
  plano() {
    const p = S.plano; if (!p) return sumiu(); const g = p.nome === 'gratis', u = p.uso, tenho = p.pede;
    const uso = (t, a, m) => `<div><div class="linha"><span class="cresce">${t}</span><span class="num ${a >= m ? 'neg' : ''}">${a} de ${m}</span></div><div class="t"><i style="width:${Math.min(100, a / Math.max(1, m) * 100)}%"></i></div></div>`;
    return `${barra(g ? 'Plano grátis' : 'Plano completo')}<main class="pag sub" style="padding-top:8px">${p.antigo ? '<p>Este grupo é de antes dos planos e tem tudo liberado, sem pagar.</p>' : g ? `<section><h2 class="tit">O que já foi usado</h2><div class="barras">${uso('Gastos', u.gastos, p.gastos)}${uso('Fotos', u.fotos, p.fotos)}</div><p class="mut" style="margin-top:12px">Chegou no limite? Ver a conta, pagar e confirmar continuam funcionando.</p></section>` : `<p>Tudo liberado até <b>${new Date(p.ate).toLocaleDateString('pt-BR')}</b>, para até ${p.pessoas} pessoas. Depois disso nada é apagado, o grupo só volta aos limites do grátis.</p>${p.por === S.me ? '<button class="btn" data-a="rachaplano">Rachar o valor do passe com a galera</button>' : ''}`}
    ${p.antigo ? '' : p.pede ? `<p class="aviso">${g ? `Pagamento de ${brl(p.pede.v)} avisado ${quando(p.pede.t)}. Falta a gente conferir o Pix.` : `Já está liberado enquanto a gente confere o Pix de ${brl(p.pede.v)}.`}</p>` : passes()}</main>`;
  },
  novo() {
    const p = S.plano; if (p?.nome === 'gratis' && p.uso.gastos >= p.gastos) return `${barra('Novo gasto')}<main class="pag sub"><div><h2 style="font-size:26px">Vocês já lançaram ${p.uso.gastos} gastos</h2><p style="margin-top:8px">É o limite do plano grátis para ${p.uso.pessoas > p.pequeno ? `grupo com mais de ${p.pequeno} pessoas` : 'um grupo'}. Libere para continuar anotando sem perder nada do que já está aqui.</p></div>${passes()}<a class="btn" href="#acertos">Só acertar o que já tem</a></main>`;
    if (!F || F.id0) F = rascunho(); return formGasto(); },
  editar(id) { const e = S.entries.find(x => x.id === id && x.kind === 'exp' && !x.del); if (!F || F.id !== id) { if (!e) return sumiu(); F = deEntrada(e); } return formGasto(); },
  pagar(de, para) { const s = conta().t.find(x => x.from === de && x.to === para); if (!P || P.from !== de || P.to !== para || P.id0) { const g = de === S.me && pixP(); P = { id: g && g.to === para ? g.id : newId(), from: de, to: para, total: g && g.to === para ? g.total : Math.max(0, (s?.total || 0) - somaP(pende(de, para))), date: today() }; } return formPagar(); },
  mudar(id) { const e = S.entries.find(x => x.id === id && x.kind === 'pay' && !x.del); if (!e) return sumiu(); if (!P || P.id !== id) P = { id, id0: 1, baseRev: e.rev, from: e.from, to: e.to, total: e.total, date: e.date }; return formPagar(); },
};
let parC = [];
const logL = l => `<li style="padding:12px 0">${l.e ? `<a style="color:inherit;text-decoration:none" href="#gasto-${esc(l.e)}">` : ''}<b>${esc(M(l.by).name)}${l.by === S.me ? ' (eu)' : ''}</b> ${esc(l.txt)}${l.e ? '</a>' : ''}<br><span class="mut peq">${hora(l.t)}</span></li>`;
const sumiu = () => `${barra('Não encontrado')}<main class="pag"><p>Isso não existe mais no grupo.</p><a class="btn" href="#inicio">Ir para o início</a></main>`;
function resultado() {
  const q = sem(busca.trim());
  const l = vivos().filter(e => (filtro === 'acertos' ? e.kind === 'pay' : filtro === 'meus' ? e.shares?.[S.me] : filtro === 'paguei' ? pagou(e, S.me) : true) && (!q || [e.desc, CATS[e.cat], ...(e.kind === 'exp' ? Object.keys(paidBy(e)) : [e.from, e.to]).map(i => M(i).name), e.obs || ''].map(x => sem(x || '')).join(' ').includes(q)));
  return l.length ? porDia(l) : `<p class="vazio">${q || filtro !== 'todos' ? 'Nada encontrado com esse filtro.' : 'Nenhum gasto ainda. Toque no + para lançar o primeiro.'}</p>`;
}

// ---------- dashboard ----------
const dash = { aba: 'p', quem: 'usou', d: null, vivos: [], vez: 0, anda: true }, mesNome = m => cap(new Date(m + '-15T12:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }));
const pcento = f => f < .005 ? 'menos de 1%' : Math.round(f * 100) + '%';
const nd = v => { const n = v < 10 ? Math.round(v * 10) / 10 : Math.round(v); return n === 0 ? 'no mesmo dia' : `${n.toLocaleString('pt-BR')} ${n < 2 ? 'dia' : 'dias'}`; };
const curto = c => { const r = c / 100; return r >= 9995e2 ? (r / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi' : r >= 1e4 ? Math.round(r / 1e3) + ' mil' : r >= 1e3 ? (r / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : r >= 1 ? String(Math.round(r)) : r > 0 ? '<1' : '0'; };
const fimDash = () => { dash.vez++; for (const g of dash.vivos) g.fim(); dash.vivos = []; };
// O 3D só baixa aqui, na primeira vez. Se não abrir (sem sinal, celular antigo), as listas já mostram tudo.
async function montaDash(anima) {
  const vez = dash.vez, D = dash.d; if (!D?.q.ex.length) return; let m;
  try { m = await import('./grafico3d.js'); } catch { m = null; } if (vez !== dash.vez) return;
  const cor = c => { const e = document.createElement('i'); e.className = c; e.hidden = true; app.append(e); const v = getComputedStyle(e).backgroundColor; e.remove(); return v; }, { q } = D;
  const por = (id, tipo, l, frase) => {
    const el = $('#' + id); if (!el || (m && !el.offsetParent)) return; const d = $(`#${id}d`), dica = l.length > 8 && tipo === 'barras' ? d.textContent : 'Arraste para girar. Toque para ver o valor.';
    try { if (!m) throw 0; dash.vivos.push(m.grafico(el, { tipo, dados: l, anima, aoTocar: i => { d.innerHTML = i == null ? dica : frase(l[i]); d.classList.toggle('on', i != null); } })); } catch { dash.anda = false; el.remove(); d.remove(); }
  };
  const quem = i => i === S.me ? 'Eu' : sigla(i), oito = l => l.slice(0, 8);
  por('gp', 'barras', oito(D.ps.filter(x => x[1] > 0)).map(([i, v]) => ({ v, i, cor: cor('c' + (+M(i).color || 0)), rot: quem(i), val: curto(v) })), x => `<b>${nm(x.i)}</b> ${dash.quem === 'usou' ? vb(x.i, 'consumiu', 'consumi') : vb(x.i, 'pagou', 'paguei')} <b>${brl(x.v)}</b>${q.total > 0 && x.v > 0 ? `, ${pcento(x.v / q.total)} do total` : ''}`);
  const pos = q.cats.filter(x => x[1] > 0), sp = pos.reduce((s, x) => s + x[1], 0); por('gc', 'rosca', pos.map(([c, v]) => ({ v, c, cor: cor('k-' + (CATS[c] ? c : 'outros')), val: v / sp >= .07 ? Math.round(v / sp * 100) + '%' : '' })), x => `<b>${CATS[x.c] || 'Outros'}</b>: <b>${brl(x.v)}</b>, ${pcento(x.v / sp)} dos gastos`);
  por('gt', 'barras', oito(D.tempo).map(t => ({ v: t.media, t, cor: cor('c' + (+M(t.id).color || 0)), rot: quem(t.id), val: t.media < .05 ? '0' : (t.media < 10 ? Math.round(t.media * 10) / 10 : Math.round(t.media)).toLocaleString('pt-BR') + ' d' })), x => `<b>${nm(x.t.id)}</b>: ${nd(x.v)}${x.v >= .05 ? ' em média' : ''}${x.t.aberto ? `, ainda ${vb(x.t.id, 'deve', 'devo')} <b>${brl(x.t.aberto)}</b>` : ''}`);
  const L = q.dias.l, mx = L.reduce((a, b, i) => b[1] > L[a][1] ? i : a, 0), cd = cor('k-dia'), poucos = L.length <= 7, rd = k => q.dias.por === 'dia' ? dm(k) : new Date(k + '-15T12:00').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  por('gd', 'barras', L.map(([k, v], i) => ({ v, k, cor: cd, val: (poucos && v > 0) || i === mx ? curto(v) : '', rot: poucos || i === 0 || i === L.length - 1 ? rd(k) : '' })), x => `<b>${q.dias.por === 'dia' ? dia(x.k) : mesNome(x.k)}</b>: <b>${brl(x.v)}</b>`);
}
// muda de claro para escuro, ou gira o tablet (abas viram os quatro juntos): desenha de novo
for (const m of ['(prefers-color-scheme:dark)', '(min-width:860px)']) matchMedia(m).addEventListener?.('change', () => { if (S && !S.locked && ['dashboard', 'resumo'].includes(rota()[0])) render(true, true); });
// Retrospectiva: abre sozinha na primeira vez que a pessoa entra no dashboard deste grupo, quando já tem história para contar.
// Espera o servidor responder, para nunca contar com número velho.
let fresco = false; const temRetro = q => q && q.n >= 3 && q.total > 0;
function tentaRetro() {
  if (!fresco || !S || S.locked || retroAberta() || !['dashboard', 'resumo'].includes(rota()[0]) || document.querySelector('dialog,.rt') || store.get((S.closed ? 'racha_fim_' : 'racha_ret_') + gid, null) || !temRetro(numeros(vivos()))) return false;
  mostraRetro(); return true;
}
function mostraRetro() {
  store.set('racha_ret_' + gid, Date.now()); if (S.closed) store.set('racha_fim_' + gid, 1); const es = vivos(), tom = c => { const e = document.createElement('i'); e.className = c; e.hidden = true; document.body.append(e); const v = getComputedStyle(e).backgroundColor; e.remove(); return v; };
  const H = historia({ S, es, fim: !!S.closed, fotos: melhores().map(f => ({ u: fotoU(f.id), m: fotoU(f.id, 1), by: f.by, l: f.l.length })), dm, curto, mem: store.get('racha_sorte', {}), guarda: m => store.set('racha_sorte', m), sorteia: async () => { const d = await api(`g/${gid}/op`, { op: 'retro.sorte' }); setState(d); return d.sorte; }, av: i => av(i, 'm'), tempo: demora(es, today(), juntos(S.casais)), nm, sigla, vb, brl, esc, nd, pcento, cats: CATS, cru: i => M(i).name, cor: i => tom('c' + (+M(i).color || 0)), corCat: c => tom('k-' + (CATS[c] ? c : 'outros')), ini: i => { const n = [...M(i).name.trim()], k = n[0].toUpperCase(); return S.members.some(m => m.id !== i && [...m.name.trim()][0].toUpperCase() === k) && n[1] ? k + n[1].toLowerCase() : k; }, diaC: d => { const [y, m, x] = d.split('-').map(Number); return new Date(y, m - 1, x).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }); } });
  abreRetro(H, { painel: () => { if (!['dashboard', 'resumo'].includes(rota()[0])) ir('dashboard'); }, brl, toast, zoa: !!store.get('racha_zoa', false), guardaZoa: z => store.set('racha_zoa', z || null), aoFim: () => { if (['dashboard', 'resumo'].includes(rota()[0])) { render(true, true); fimDash(); montaDash(true); } else render(true, true); } });
}
function mandaDash() {
  const { q, mes, tempo } = dash.d || {}; if (!q?.ex.length) return toast('Ainda não tem gasto para mandar.'); const n = i => M(i).name, top = o => Object.entries(o).sort((a, b) => b[1] - a[1]).filter(x => x[1] > 0).slice(0, 3).map(([i, v], k) => `${k + 1}. ${n(i)}, ${brl(v)}`).join('\n');
  mandar(`*${S.name}, resumo${mes ? ` de ${mesNome(mes).toLowerCase()}` : ''}*\nCusto total: ${brl(q.total)} em ${q.n} ${q.n === 1 ? 'gasto' : 'gastos'}\n\n*Quem mais gastou*\n${top(q.usou)}\n\n*Quem mais pagou na hora*\n${top(q.pagou)}\n\n*No que foi*\n${q.cats.filter(x => x[1] > 0).slice(0, 4).map(([c, v]) => `${CATS[c] || 'Outros'}, ${brl(v)}`).join('\n')}${tempo[0]?.media >= .5 ? `\n\nQuem mais demora para pagar: ${n(tempo[0].id)}, ${nd(tempo[0].media)} em média` : ''}\n`, `${location.origin}/g/${gid}#dashboard`, 'Resumo copiado. Cole no grupo.');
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
  const f = { ...rascunho(), id0: 1, id: e.id, baseRev: e.rev, rec: e.rec || null, desc: e.desc, cat: e.cat, auto: false, back: !!e.back, obs: e.obs || '', date: e.date, payer: e.payer, multi: !!e.payers, pays: { ...e.payers }, photo: e.photo || null, total: e.total, mode: e.split.mode, vals: {}, items: [{ name: '', cents: 0, who: [] }], who: Object.keys(e.shares), parts: {} };
  const s = structuredClone(e.split); if (s.who) f.who = s.who; if (s.parts) f.parts = s.parts; else for (const i of f.who) f.parts[i] = 1; if (s.vals) f.vals = s.vals; if (s.items) f.items = s.items; return f;
}
const splitDe = f => f.mode === 'equal' ? { mode: 'equal', who: f.who } : f.mode === 'parts' ? { mode: 'parts', parts: f.parts } : f.mode === 'exact' ? { mode: 'exact', vals: f.vals } : { mode: 'items', items: f.items.filter(i => i.cents > 0) };
const guarda = () => { if (!F.id0) store.set('racha_rasc_' + gid, F); };
// quem saiu do grupo só aparece se já estava no gasto
const doForm = () => S.members.filter(m => !m.gone || F.who.includes(m.id) || F.parts[m.id] || F.vals[m.id] || F.pays[m.id] || F.payer === m.id);
const erroPag = () => F.multi && F.total ? checkPayers(F.total, F.pays) : null;
// o que o grupo já lançou mais de uma vez vira atalho; o resto fica com os clássicos
function maisUsados() { const n = new Map(); for (const e of vivos()) if (e.kind === 'exp' && !e.back && e.desc.length <= 18) { const k = sem(e.desc), v = n.get(k) || [e.desc, e.cat, 0, 0]; v[2]++; v[3] = Math.max(v[3], e.at); n.set(k, v); } const l = [...n.values()].filter(v => v[2] > 1).sort((a, b) => b[2] - a[2] || b[3] - a[3]).slice(0, 5); for (const c of [['Mercado', 'mercado'], ['Cerveja', 'bebida'], ['Uber', 'transporte'], ['Almoço', 'comida'], ['Gelo', 'bebida']]) if (l.length < 6 && !l.some(x => sem(x[0]) === sem(c[0]))) l.push(c); return l; }
function formGasto() {
  const ms = doForm(), r = computeShares(F.total, splitDe(F)), sh = r.shares || {}, n = nm;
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
  <label class="campo"><span>O que foi</span><input type="text" id="desc" maxlength="60" placeholder="${F.back ? 'Caução do apê, reembolso…' : 'Mercado, gelo, Uber…'}" value="${esc(F.desc)}" enterkeyhint="done"></label><p class="dica" id="ddesc" style="margin-top:-16px"></p><div class="chips jafoi" id="jafoi" ${F.desc || F.id0 ? 'hidden' : ''}>${(F.id0 ? [] : maisUsados()).map(([d, c]) => `<button type="button" data-a="usad" data-t="${esc(d)}" data-c="${c}">${ic(c, 18)}${esc(d)}</button>`).join('')}</div>
  <section class="form pq" id="pq"><h2>${F.back ? 'Volta para quem?' : 'Para quem é?'}</h2>${F.mode === 'equal' ? `${ms.length > 15 ? '<input type="search" id="achar" placeholder="Achar pessoa" aria-label="Achar pessoa">' : ''}<div class="quem gr" role="group"><button type="button" class="td" data-a="todos" aria-pressed="${todos}">${ic('galera', 22)}Todo mundo</button>${ms.map(m => `<button type="button" data-a="tog" data-id="${m.id}" aria-pressed="${F.who.includes(m.id) && (!todos || ms.length < 3 || m.id === S.me)}">${av(m.id, 'p')}${n(m.id)}</button>`).join('')}</div><button type="button" class="txt" data-a="modo" data-k="parts">Dividir por partes, valor ou item</button>` : `<div class="seg tres" role="group">${[['parts', 'Partes'], ['exact', 'Valor'], ['items', 'Itens']].map(([k, t]) => `<button type="button" data-a="modo" data-k="${k}" aria-pressed="${F.mode === k}">${t}</button>`).join('')}</div>${corpo}<button type="button" class="txt" data-a="modo" data-k="equal">Voltar para divisão igual</button>`}</section>
  <section>${foto || F.photo ? `<div class="linha"><img class="mini" alt="Foto escolhida" src="${foto || `/api/g/${gid}/photo/${esc(F.photo)}`}"><label class="btn peqb" for="foto">Trocar</label><button type="button" class="btn verm peqb" data-a="tirafoto">Tirar</button></div>` : `<label class="btn" for="foto">${ic('camera')} Colocar recibo ou print</label>`}<input type="file" id="foto" accept="image/*" class="some"></section>
  <div class="linhas">
  ${lin('pagou', F.back ? 'Recebeu' : 'Pagou', rq, () => `${F.multi ? `<ul class="gente">${ms.map(m => `<li>${av(m.id, 'm')}<label class="cresce corta" for="p-${m.id}">${n(m.id)}</label><input type="text" class="din" inputmode="numeric" id="p-${m.id}" data-pay="${m.id}" placeholder="0,00" value="${din(F.pays[m.id])}" autocomplete="off"></li>`).join('')}</ul><p class="sit neg" id="spag">${erroPag() || ''}</p>` : `<div class="quem">${ms.map(m => `<button type="button" data-a="payer" data-id="${m.id}" aria-pressed="${F.payer === m.id}">${av(m.id, 'p')}${n(m.id)}</button>`).join('')}</div>`}<button type="button" class="txt" data-a="multi">${F.multi ? 'Foi uma pessoa só' : 'Foi mais de um'}</button>`)}
  ${lin('data', 'Quando', F.date ? dia(F.date) : 'Escolha', () => `<div class="quem">${[0, 1, 2].map(n => { const d = new Date(); d.setDate(d.getDate() - n); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; return `<button type="button" style="padding-inline:16px" data-a="nodia" data-k="${k}" aria-pressed="${F.date === k}">${['Hoje', 'Ontem', 'Anteontem'][n]}</button>`; }).join('')}</div><input type="date" id="data" aria-label="Outro dia" value="${F.date}" required>`)}
  ${F.back || S.closed ? '' : lin('rep', 'Repete', F.rep || (F.rec && recs().some(r => r.id === F.rec)) ? 'Todo mês' : 'Não', () => F.rec && recs().some(r => r.id === F.rec) ? '<p class="mut peq">Este gasto já entra sozinho todo mês. Para parar, abra Contas que repetem em Configurar grupo.</p>' : `<div class="seg dois" role="group"><button type="button" data-a="repmes" aria-pressed="${!F.rep}">Só dessa vez</button><button type="button" data-a="repmes" data-k="1" aria-pressed="${!!F.rep}">Todo mês</button></div>${F.rep ? `<p class="mut peq">Entra sozinho todo dia ${+F.date.slice(8)}, igual a este.${ultimoDia(+F.date.slice(8))}</p>` : ''}`)}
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
  if (F.mode === 'equal') { const k = v.filter(x => x > mn).length; return `<span class="pos">${brl(mn)} ${n > 1 ? `para cada um dos ${n}` : `para ${mim(Object.keys(r.shares)[0])}`}</span>${k ? `<br><span class="mut peq">${k === 1 ? '1 pessoa paga' : k + ' pessoas pagam'} 1 centavo a mais para fechar</span>` : ''}`; }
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
  return `${barra(P.id0 ? 'Editar acerto' : eupago ? `Pagar ${esc(nc(P.to))}` : 'Registrar pagamento')}<main class="pag sub" style="padding-top:8px"><form class="form" data-f="pagar"><div class="linha depara" style="justify-content:center">${av(P.from)}<b>${nm(P.from)}</b><span class="mut">${vb(P.from, 'paga', 'pago')} para</span><b>${nos(P.to) ? mim(P.to) : esc(nc(P.to))}</b>${amor(P.to) ? quemC(P.to) : av(P.to)}</div>
  <label class="total"><span>R$</span><input type="text" id="ptotal" inputmode="numeric" placeholder="0,00" aria-label="Valor pago" value="${din(P.total)}" autocomplete="off"></label>
  ${eupago && !P.id0 ? px ? `<section class="form" style="gap:12px"><h2>1. Faça o Pix</h2><p class="mut">Copie o código e cole em “Pix copia e cola” no app do banco. Confira se aparece ${esc(px.name)} antes de confirmar.</p>${Date.now() - (M(P.to).pixAt || 0) < 3 * 864e5 && P.total >= 10000 ? `<p class="aviso">${esc(M(P.to).name)} mudou a chave Pix ${hora(M(P.to).pixAt)}. Confirme com a pessoa antes de mandar um valor alto.</p>` : ''}<button type="button" class="btn am" data-a="copix" ${P.total ? '' : 'disabled'} id="copix">${ic('copia')} Copiar código Pix</button><button type="button" class="btn" data-a="cochave">Copiar só a chave: <span class="corta">${esc(px.key)}</span></button></section><h2>2. Avise aqui</h2>` : `<p class="aviso">${amor(P.to) ? 'Nenhum dos dois cadastrou' : `${esc(M(P.to).name)} ainda não cadastrou`} o Pix no app. Peça para preencher em Minha conta, ou pague como preferir e registre aqui.</p>` : ''}
  <details class="dob"><summary>Data: ${dia(P.date).toLowerCase()}</summary><input type="date" id="pdata" value="${P.date}" aria-label="Data do pagamento"></details>
  <button class="btn az" id="salvar">${P.id0 ? 'Salvar alterações' : eupago ? M(P.to).claimed ? `Já paguei, avisar ${esc(nc(P.to))}` : 'Já paguei, registrar' : 'Registrar como pago'}</button></form></main>`;
}

let cad = false; // convidado: primeiro vê a conta, depois decide se cria cadastro
function contaConv() {
  const w = S.who, l = S.conta, paga = l.filter(t => t.deve), tot = l.reduce((s, t) => s + (t.deve ? -t.total : t.total), 0);
  return `<section class="mar"><div class="topo"><h1 class="corta">${esc(S.name)}</h1></div><div class="tampo"><p>Oi, ${esc(w.name)}. ${tot < 0 ? 'Você deve' : tot > 0 ? 'Você recebe' : 'Você está quite'}</p><div class="val">${brl(Math.abs(tot))}</div></div></section><main class="pag sub">${l.map((t, i) => `<div class="acerto"><div class="linha">${bolha(t.name, t.color, 'm')}<b class="cresce">${t.deve ? `Você paga ${esc(t.name)}` : `${esc(t.name)} paga você`}</b><span class="num ${t.deve ? 'neg' : 'pos'}">${brl(t.total)}</span></div><ul class="contas itens">${t.itens.map(x => `<li class="n"><span>${esc(x.desc)}</span><span class="num ${cor(-x.v)}">${sinal(-x.v)}</span></li>`).join('')}</ul>${t.pix ? `<p class="mut peq">No banco, confira se aparece ${esc(t.pix.name)}.</p><button class="btn am" data-a="pixconv" data-i="${i}">${ic('copia')} Copiar Pix de ${brl(t.total)}</button>` : ''}</div>`).join('')}
  <section class="acerto"><h2>Quer lançar gastos também?</h2><p>Crie a sua conta para avisar que pagou, lançar o que você comprou e ver o grupo inteiro.</p><button class="btn az" data-a="semconta">Entrar no grupo</button></section></main>`;
}
let sou = null; // no link do grupo: qual nome da lista a pessoa escolheu
function portaLink() {
  const u = S.user, cx = c => `<section class="mar porta"><h1>${esc(S.name)}</h1><div class="tampo cart">${c}</div></section>`;
  if (!u) return cx(entrando ? `<h1>Entrar</h1>${formEntrar()}<button class="sublin" data-a="outro" data-k="">Ainda não tenho conta</button>` : `<h1>Chamaram você</h1><p>Crie a sua conta para entrar no grupo.</p>${formCriar('Continuar')}<button class="sublin" data-a="outro" data-k="1">Já tenho conta</button>`);
  if (S.pedido) return cx(`<h1>Pedido enviado</h1><p>Você pediu para entrar como <b>${esc(S.pedido.name)}</b>. Falta ${esc(S.link.adm)} aprovar.</p><button class="btn pr" data-a="recarrega">Conferir agora</button><button class="sublin" data-a="trocaconta">Trocar de conta</button>`);
  return cx(`<h1>Quem é você?</h1>${S.nomes.length ? `<p>Se o seu nome já está aqui, toque nele.</p><div class="quem sou">${S.nomes.map(n => `<button type="button" data-a="sou" data-id="${esc(n.id)}" aria-pressed="${sou === n.id}">${bolha(n.name, n.color, 'p')}${esc(n.name)}</button>`).join('')}</div>` : ''}<form data-f="pedir" class="porta-f" novalidate>${sou ? '' : `<label class="campo"><span>${S.nomes.length ? 'Não está? Escreva o seu nome' : 'Seu nome no grupo'}</span><input type="text" id="pnome" maxlength="24" value="${esc(u.name.split(' ')[0])}" autocomplete="off"></label>`}<p class="erro" role="alert"></p><button class="btn pr">${S.link.aprova || sou ? 'Pedir para entrar' : 'Entrar no grupo'}</button></form><button class="sublin" data-a="trocaconta">Trocar de conta</button>`);
}
function lobby() {
  if (S.who && S.conta?.length && !cad) return contaConv();
  if (S.link) return portaLink();
  const u = S.user, w = S.who, mesaP = (cor, letra, c) => `<div class="mesa"><ul class="lado cima"><li style="width:auto"><span class="av g c${+cor || 0}" aria-hidden="true">${esc(letra)}</span></li></ul><div class="tampo cart">${c}</div></div>`;
  if (w && u) return `<section class="mar porta"><h1>${esc(S.name)}</h1>${mesaP(w.color, w.name[0], `<h1>Entrar como ${esc(w.name)}?</h1><p>Vai ficar na sua conta, ${esc(u.email)}.</p><button class="btn pr" data-a="aceita">Entrar no grupo</button><p class="erro" id="ja" role="alert"></p><button class="sublin" data-a="trocaconta">Não sou eu, trocar de conta</button>`)}</section>`;
  if (w) return `<section class="mar porta"><h1>${esc(S.name)}</h1>${mesaP(w.color, w.name[0], entrando ? `<h1>Oi, ${esc(w.name)}</h1><p>Entre com a sua conta.</p>${formEntrar()}<button class="sublin" data-a="outro" data-k="">Ainda não tenho conta</button>` : `<h1>Oi, ${esc(w.name)}</h1><p>Esse convite é só seu. Crie a sua conta.</p>${formCriar('Criar conta e entrar')}<button class="sublin" data-a="outro" data-k="1">Já tenho conta</button>`)}</section>`;
  if (u) return `<section class="mar porta"><div class="tampo cart"><h1>Você não está nesse grupo</h1><p>${S.badInv ? 'Esse convite não vale mais. Peça outro para quem administra o grupo.' : `Você entrou como ${esc(u.email)}. Peça um convite para quem administra o grupo.`}</p><a class="btn pr" href="/app">Ver meus grupos</a></div></section>`;
  return `<section class="mar porta"><h1>Racha Aí</h1><div class="tampo cart"><h1>Entrar</h1>${formEntrar()}</div><p>${S.badInv ? 'Esse convite não vale mais ou já foi usado. Peça outro para quem administra o grupo.' : 'Primeira vez? Abra o convite que mandaram para você.'}</p></section>`;
}

// ---------- navegação ----------
const rota = () => { const [v, ...a] = (location.hash.slice(1) || 'inicio').split('-'); return Object.hasOwn(V, v) ? [v, ...(v === 'gasto' || v === 'editar' || v === 'mudar' || v === 'foto' ? [a.join('-')] : a)] : ['inicio']; };
let atual = '', yFotos = 0;
function render(mesma, forcar) {
  if (!S) return;
  if (S.locked) { if (mesma && !forcar && $('.porta')) return; const id = document.activeElement?.id, vs = [...app.querySelectorAll('.porta-f input')].map(i => [i.id, i.value]); app.innerHTML = lobby(); if (mesma) for (const [i, v] of vs) if ($('#' + i)) $('#' + i).value = v; if (id && $('#' + id)) $('#' + id).focus(); return; }
  const [v, ...a] = rota(), nova = location.hash !== atual; if (nova && atual === '#fotos') yFotos = scrollY;
  const comForm = ['novo', 'editar', 'pagar', 'mudar', 'grupo', 'criar', 'casal'].includes(v) || (v === 'combinados' && (editaC || a[0] === 'sorteio'));
  if (mesma && !forcar && !nova && (comForm || (app.contains(document.activeElement) && document.activeElement.matches('input,select,textarea')))) return; // não mexe enquanto a pessoa digita
  if (nova) { editaC = null; if (!['novo', 'editar'].includes(v)) { F = null; foto = null; } if (!['pagar', 'mudar'].includes(v)) P = null; }
  const y = scrollY, dig = nova ? [] : ['rap', 'com', 'nomem', ...[...app.querySelectorAll('[id^=mo-]')].map(e => e.id)].map(i => [i, $('#' + i)?.value]).filter(x => x[1]); fimDash(); app.innerHTML = V[v](...a); if (v === 'dashboard' || v === 'resumo') { if (!tentaRetro() && !retroAberta()) montaDash(nova); } for (const [i, x] of dig) if ($('#' + i)) { $('#' + i).value = x; if (i === 'rap') $('#rapd').innerHTML = dicaRapida(x); } if (v === 'fotos') pintaSobe(); if (nova) { const de = atual; atual = location.hash; scrollTo(0, v === 'fotos' && de.startsWith('#foto-') ? yFotos : 0); if (v === 'novo' && F && !F.total) $('#total')?.focus(); } else scrollTo(0, y);
  document.title = S.name + ' | Racha Aí';
  // conta como visto só o que ficou mesmo na tela por uns segundos
  clearTimeout(vendo); if (v === 'inicio' || v === 'gastos') { const m = Math.max(0, ...S.entries.map(e => e.at)); vendo = setTimeout(() => { if (!document.hidden) store.set('racha_visto_' + gid, Math.max(m, store.get('racha_visto_' + gid, 0))); }, 2500); }
}
let vendo;
const ir = (h, troca) => { if (troca) { hist.troca('#' + h); render(); } else location.hash = h; };
const voltar = () => { if (hist.n > 0) history.back(); else ir('inicio', true); };
addEventListener('hashchange', () => render());
// Sair para a lista: se a pessoa veio dela, volta para a mesma página, que já está pronta. Senão, troca de página sem empilhar.
let saindo; addEventListener('pagehide', () => clearTimeout(saindo));
if (gid) app.addEventListener('click', e => {
  const a = e.target.closest('a[href]'), h = a?.getAttribute('href'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (h === '/app') { e.preventDefault(); if (hist.de !== 'lista') return location.replace('/app'); saindo = setTimeout(() => location.replace('/app'), 1500); history.go(-(hist.n + 1)); }
  else if (h.startsWith('/app#')) hist.marca('grupo');
  else if (a.closest('nav') && h === '#' + rota()[0]) { e.preventDefault(); if (scrollY > 30) praCima(); else refresh(); } // tocar na aba em que já está: sobe a tela; no topo, atualiza
  // abas não empilham: o voltar do celular vai da aba para o início, e do início para a lista
  else if (a.closest('nav') && h !== '#novo' && ['gastos', 'acertos', 'galera'].includes(rota()[0])) { e.preventDefault(); if (h === '#inicio' && hist.i) history.back(); else ir(h.slice(1), true); }
});

// Mensagem pronta para o grupo do WhatsApp: todo mundo fica sabendo na hora
function avisa(e) {
  const l = `${location.origin}/g/${gid}#gasto-${e.id}`, v = e.kind === 'exp' ? Object.values(e.shares) : [], ig = v.length && Math.max(...v) - Math.min(...v) <= 1, q = i => M(i).name;
  mandar(e.kind === 'pay' ? `*Racha ${S.name}*\n${q(e.from)} pagou ${brl(e.total)} para ${q(e.to)}.\n` : `*Racha ${S.name}*\n${e.back ? 'Devolução: ' : ''}${e.desc}, ${brl(e.total)}\n${Object.keys(paidBy(e)).map(q).join(' e ')} ${e.back ? 'recebeu' : 'pagou'}. ${ig ? `${v.length === ativos().length ? 'Para todos' : `Para ${Object.keys(e.shares).map(q).join(', ')}`}: ${brl(Math.min(...v))} cada.` : Object.entries(e.shares).map(([i, x]) => `${q(i)} ${brl(x)}`).join(', ') + '.'}\n`, l, 'Mensagem copiada. Cole no grupo.');
}
async function op(o, msg) { try { const d = await api(`g/${gid}/op`, o), j = junto(d); setState(d); render(true, true); if (j || msg) toast(j ? JUNTO : msg); return true; } catch (e) { if (e.status === 401) await refresh(true); if (e.code === 'plano') toast(e.message, 'Ver passes', () => ir('plano')); else toast(e instanceof Net ? e.message + ' Isso precisa de sinal.' : e.message); return false; } }

const urlLink = () => `${location.origin}/g/${gid}#entrar-${S.link.t}`;
const junta = l => { if (!nomes.poe('nomem', l.join('\n'))) toast('Todos já estão aqui.'); };
const A = {
  sugerecapa: () => { store.set('racha_capa_' + gid, 1); ir('grupo'); }, semcapa: async () => { if (await confirma('Tirar a foto do grupo?', 'Some da tela de todo mundo.', 'Tirar', true) && await op({ op: 'group.foto', id: null }, 'Foto tirada.') && rota()[0] === 'capa') ir('inicio', true); },
  viracapa: async d => { if (!await confirma('Usar como foto do grupo?', 'Aparece no início para todo mundo.', 'Usar')) return; try { await poeCapa(await (await fetch(fotoU(d.id), { credentials: 'same-origin' })).blob()); } catch { toast('Não deu para abrir a foto. Tente de novo.'); } },
  reage: async d => { const e = S.entries.find(x => x.id === d.id); if (!e) return; const k = e.r?.[S.me] === d.k ? null : d.k, antes = e.r; e.r = { ...e.r }; if (k) e.r[S.me] = k; else delete e.r[S.me]; const pinta = () => { const x = $('#reac'), y = S.entries.find(z => z.id === d.id); if (x && y && rota()[1] === d.id) x.outerHTML = barraR(y); }; pinta(); if (k) navigator.vibrate?.(12); try { setState(await api(`g/${gid}/op`, { op: 'entry.react', id: d.id, k })); } catch (x) { e.r = antes; toast(x.message); } pinta(); },
  nodia: d => { F.date = d.k; F.ab = F.ab.filter(k => k !== 'data'); redesenha(); },
  repmes: d => { F.rep = !!d.k; redesenha(); }, novarec: () => { F = { ...rascunho(), id: newId(), rep: true, ab: ['rep'], cat: 'casa' }; guarda(); ir('novo'); },
  pararec: async d => { const r = recs().find(x => x.id === d.id); if (r && await confirma(`Parar de repetir ${r.desc}?`, 'O que já entrou continua valendo. Só não entra mais nos próximos meses.', 'Parar')) op({ op: 'rec.para', id: d.id }, 'Não repete mais.'); },
  mudateto: async () => { const e = document.createElement('div'); e.innerHTML = `<input type="text" inputmode="numeric" class="cheio" placeholder="0,00" aria-label="Teto em reais" value="${din(S.teto)}">${S.teto ? '<button type="button" class="txt">Tirar o teto</button>' : ''}`; const i = e.firstChild; i.oninput = () => { i.value = din(cents(i.value)); }; const manda = async v => setState(await api(`g/${gid}/op`, { op: 'group.teto', v })); let tirou; if (S.teto) e.lastChild.onclick = () => { tirou = true; i.value = ''; e.closest('form').requestSubmit(); }; setTimeout(() => i.focus(), 60); if (await janela({ titulo: 'Teto de gastos', texto: 'Quanto o grupo todo quer gastar no máximo. Só avisa, não trava nada.', sim: 'Salvar', extra: e }, async () => { const v = cents(i.value); if (!v && !tirou) throw new Error('Coloque o valor.'); await manda(v || null); })) { render(true, true); toast(S.teto ? 'Teto salvo. Aparece no início.' : 'Teto tirado.'); } },
  parc: d => { if (!admin() && d.id === S.me) return; parC = parC.includes(d.id) ? parC.filter(i => i !== d.id) : [...parC, d.id].slice(admin() ? -2 : 0); if (!admin()) parC = [S.me, ...parC.filter(i => i !== S.me).slice(-1)]; render(true, true); },
  juntac: async d => { const [a, b] = d.id ? [S.me, d.id] : parC, n = [a, b].map(i => i === S.me ? 'eu' : M(i).name).sort((x, y) => (y === 'eu') - (x === 'eu')); if (await confirma(`Juntar ${n.join(' e ')}?`, 'Na hora de acertar, os dois viram um só. O grupo inteiro vê assim. Dá para separar depois.', 'Juntar')) { if (await op({ op: 'casal.on', a, b }, 'Agora os dois acertam junto.')) { parC = []; render(true, true); scrollTo(0, 0); } } },
  separa: async d => { if (await confirma(`Separar ${nc(d.id).replace('Eu', 'eu')}?`, 'Cada um volta a ver só o que é seu. Se um já pagou pelo outro, isso aparece como acerto entre os dois.', 'Separar')) op({ op: 'casal.off', a: d.id }, 'Contas separadas.'); },
  sort: d => { sor.t = d.t; $('#sort').value = d.t; }, sorn: d => { sor.n = Math.max(1, Math.min(sor.quem.length, sor.n + +d.k)); render(true, true); }, sorq: d => { const ids = ativos().map(m => m.id); sor.quem = !d.id ? ids : sor.quem.length === ids.length ? [d.id] : sor.quem.includes(d.id) ? sor.quem.filter(i => i !== d.id) : [...sor.quem, d.id]; if (!sor.quem.length) sor.quem = ids; render(true, true); },
  denovo: async d => { const q = comb().find(x => x.id === d.id); if (!await confirma('Sortear de novo?', 'O resultado de antes continua aparecendo para todo mundo.', 'Sortear')) return; try { setState(await api(`g/${gid}/op`, { op: 'sor.denovo', id: q.id })); roleta(comb().find(x => x.id === q.id)); } catch (e) { toast(e.message); } },
  mandasor: d => { const q = comb().find(x => x.id === d.id); mandar(`*${S.name}*\n🎲 ${q.titulo}\n${q.res.map((i, n) => `${q.res.length > 1 ? `${n + 1}. ` : ''}*${M(i).name}*`).join('\n')}\n\nSorteado entre ${q.quem.length} pessoas no Racha Aí:`, `${location.origin}/g/${gid}#combinados-sorteio`, 'Resultado copiado. Cole no grupo.'); },
  sorlista: async d => { if (await confirma('Sortear o que falta?', 'Cada coisa sem dono vai para alguém, dividido por igual. Dá para trocar depois.', 'Sortear')) op({ op: 'lis.sorteia', id: d.id }, 'Sorteado. Cada um já tem a sua parte.'); },
  // link do grupo e pedidos para entrar
  linkon: d => op({ op: 'link.on', aprova: d.ap ? d.ap === '1' : S.link?.aprova !== false, ...(d.novo && { novo: true }) }, d.novo ? 'Link novo. O antigo parou de valer.' : d.ap ? d.ap === '1' ? 'Agora eu aprovo cada um.' : 'Quem abrir o link entra direto.' : null).then(ok => { if (ok && !d.novo && !d.ap) toast('Link criado.', 'Mandar no Whats', () => A.linkman()); }),
  linkman: () => S.link && mandar(`Entra no racha do ${S.name}! Cria a sua conta e já vê quem deve quanto:`, urlLink(), 'Link copiado. Cole no grupo.'),
  linkcop: () => S.link && copiar(urlLink(), 'Link copiado.'),
  linkoff: async () => { if (await confirma('Desligar o link?', 'Quem ainda não entrou não consegue mais usar. Dá para criar outro quando quiser.', 'Desligar', true)) op({ op: 'link.off' }, 'Link desligado.'); },
  linkqr: async () => { if (!S.link) return; try { const { default: qr } = await import('./qr.js'), q = qr(0, 'M'), e = document.createElement('div'); q.addData(urlLink()); q.make(); e.className = 'qr'; e.innerHTML = q.createSvgTag({ cellSize: 6, margin: 18, scalable: true }); await janela({ titulo: 'Aponte a câmera', texto: `Para entrar em ${S.name}.`, sim: 'Fechar', nao: '', extra: e }); } catch { toast('Não deu para abrir o QR Code. Tente de novo.'); } },
  pedok: d => { const p = S.pedidos?.find(x => x.id === d.id); op({ op: 'ped.ok', id: d.id }, p ? `${p.conta.split(' ')[0]} entrou no grupo.` : 'Aprovado.'); },
  pedno: async d => { const p = S.pedidos?.find(x => x.id === d.id); if (await confirma(`Recusar ${p?.conta || 'o pedido'}?`, 'A pessoa pode pedir de novo pelo link.', 'Recusar', true)) op({ op: 'ped.no', id: d.id }, 'Pedido recusado.'); },
  contatos: async () => { try { const l = await navigator.contacts.select(['name'], { multiple: true }), n = l.map(c => c.name?.[0]?.trim().split(/\s+/)[0]).filter(Boolean); if (n.length) junta(n); } catch { /* a pessoa fechou a lista */ } },
  degrupo: async () => { let gs = store.get('racha_eu', null)?.groups || []; if (gs.length < 2) try { gs = (await api('me')).groups; } catch (e) { return toast(e.message); } const r = await deOutro(gs.filter(g => g.id !== gid), { menos: ativos().map(m => m.name.toLowerCase()) }); if (!r) return; try { const d = admin() ? await api(`g/${gid}/op`, { op: 'member.traz', de: r.de, quem: r.l.map(m => m.id) }) : await api(`g/${gid}/op`, { op: 'member.addn', names: r.l.map(m => m.name) }), f = d.fora || []; delete d.fora; setState(d); render(true, true); toast(f.length ? `Faltou ${f[0].name}: ${f[0].por}` : `${r.l.length} ${r.l.length > 1 ? 'pessoas entraram' : 'pessoa entrou'}.`); } catch (e) { toast(e.message); } },
  caiu: async d => {
    const e = S.entries.find(x => x.id === d.id); if (!e) return; const ja = vivos().find(x => x.kind === 'pay' && !x.pend && x.id !== e.id && x.from === e.from && x.to === e.to && x.total === e.total && Date.now() - x.at < 6048e5); let extra;
    if (ja) { extra = document.createElement('button'); extra.type = 'button'; extra.className = 'btn az cheio'; extra.textContent = 'É o mesmo Pix, juntar'; extra.onclick = () => { const w = extra.closest('dialog'); w.close(); w.remove(); op({ op: 'pay.ok', id: d.id, rev: +d.rev, mesmo: true }); }; }
    if (await janela({ titulo: ja ? 'Já tem um pagamento igual' : `Recebeu ${brl(e.total)} de ${M(e.from).name}?`, texto: ja ? `${brl(e.total)} de ${M(e.from).name} já foi registrado ${quando(ja.at)}. É o mesmo Pix ou caiu outro?` : 'Confirme só se o dinheiro já está na sua conta.', sim: ja ? 'Caiu outro' : 'Recebi', extra })) op({ op: 'pay.ok', id: d.id, rev: +d.rev, ...(ja && { outro: true }) }, 'Confirmado. A dívida foi abatida.');
  },
  ajusta: async d => { const e = S.entries.find(x => x.id === d.id); if (e && await confirma(`Mudar o aviso para ${brl(+d.v)}?`, `Só se o Pix ainda não foi feito. Se os ${brl(e.total)} já foram, cancele: quando ${M(e.to).name} confirmar, a diferença volta como crédito.`, 'Mudar aviso')) op({ op: 'pay.save', id: e.id, baseRev: e.rev, from: e.from, to: e.to, total: +d.v, date: e.date }, 'Aviso corrigido. Agora é só pagar esse valor.'); },
  // copia um gasto que se repete (gelo de todo dia, Uber da volta), com a mesma divisão e a data de hoje
  repete: d => {
    const e = S.entries.find(x => x.id === d.id); if (!e) return; const ok = new Set(ativos().map(m => m.id)), so = o => Object.fromEntries(Object.entries(o).filter(([i]) => ok.has(i))), f = deEntrada(e); delete f.id0; delete f.baseRev;
    F = { ...f, me: S.me, id: newId(), rec: null, date: today(), photo: null, payer: S.me, multi: false, pays: {}, who: f.who.filter(i => ok.has(i)), parts: so(f.parts), vals: so(f.vals), items: f.items.map(i => ({ ...i, who: i.who.filter(x => ok.has(x)) })) }; foto = null; guarda(); ir('novo');
  },
  dabad: d => { dash.aba = d.k; render(true, true); }, dper: d => ir(d.k ? 'dashboard-' + d.k : 'dashboard', true), dquem: d => { dash.quem = d.k; render(true, true); }, dmanda: () => mandaDash(), retro: () => mostraRetro(), meupix: () => boasVindas({ user: S.user, so: 'pix', aoSalvar: () => refresh(true) }), tutorial: () => boasVindas({ so: 'tutorial' }),
  curte: d => curte(d.id), vaifoto: d => ir('foto-' + d.id, true), ordemf: d => { ordemF = d.k; render(true, true); }, novalista: async d => { try { await novaLista(d.k); } catch (e) { toast(e.message); } }, poeitem: d => poeItem(d.id, d.t),
  pronta: d => { const [t, f, m] = PRONTAS[d.i]; $('#ctit').value = t; opcoes.poe('cops', f()); $('#cmul').checked = !!m; },
  delfoto: async d => { if (await confirma('Apagar essa foto?', 'Ela some do álbum de todo mundo, e não dá para recuperar.', 'Apagar', true)) { const l = ordemF === 'top' ? melhores() : album(), i = l.findIndex(f => f.id === d.id), p = l[i + 1] || l[i - 1]; if (await op({ op: 'foto.del', id: d.id }, 'Foto apagada.')) p ? ir('foto-' + p.id, true) : voltar(); } },
  mandafoto: async d => { try { const b = await (await fetch(fotoU(d.id), { credentials: 'same-origin' })).blob(), f = new File([b], 'role.jpg', { type: 'image/jpeg' }); if (navigator.canShare?.({ files: [f] })) try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = 'role.jpg'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 8000); } catch { toast('Não deu para abrir a foto. Tente de novo.'); } },
  vota: d => { const q = comb().find(x => x.id === d.id); if (!q || q.fim) return; const m = q.votos[S.me] || [], v = m.includes(d.o) ? m.filter(i => i !== d.o) : q.multi ? [...m, d.o] : [d.o]; const antes = { ...q.votos }; if (v.length) q.votos[S.me] = v; else delete q.votos[S.me]; render(true, true); op({ op: 'enq.voto', id: d.id, v }).then(ok => { if (!ok) { q.votos = antes; render(true, true); } }); },
  fimenq: async d => { const q = comb().find(x => x.id === d.id); if (q.fim || await confirma('Encerrar a enquete?', 'Ninguém mais vota. Dá para reabrir.', 'Encerrar')) op({ op: 'enq.fim', id: d.id, on: !q.fim }); },
  delcomb: async d => { const q = comb().find(x => x.id === d.id); if (await confirma(`Apagar ${{ lista: 'a lista', enquete: 'a enquete', sorteio: 'o sorteio' }[q.tipo]}?`, `“${q.titulo}” some para todo mundo.`, 'Apagar', true)) op({ op: 'comb.del', id: d.id }, 'Apagado.'); },
  editac: d => { editaC = d.id || null; render(true, true); if (editaC) $('[data-f=editacomb]')?.scrollIntoView({ block: 'nearest' }); }, tirao: d => { $(`.opc[data-o="${d.i}"]`)?.remove(); },
  risca: d => { const o = comb().find(x => x.id === d.id)?.ops.find(x => x.id === d.i); if (o) op({ op: 'lis.item', id: d.id, i: d.i, ok: !o.ok }); }, pega: d => { const o = comb().find(x => x.id === d.id)?.ops.find(x => x.id === d.i); if (o) op({ op: 'lis.item', id: d.id, i: d.i, pego: o.q !== S.me }); },
  tiraitem: d => { const t = comb().find(x => x.id === d.id)?.ops.find(x => x.id === d.i)?.t; op({ op: 'lis.item', id: d.id, i: d.i, tira: true }).then(ok => ok && toast(`${t} saiu da lista.`, 'Desfazer', () => op({ op: 'comb.mais', id: d.id, ops: [t] }))); },
  mandacomb: d => { const q = comb().find(x => x.id === d.id), c = o => Object.values(q.votos || {}).filter(v => v.includes(o.id)).length; mandar(`*${S.name}*\n${q.titulo}\n\n${q.ops.map(o => q.tipo === 'lista' ? `${o.ok ? '✅' : '⬜'} ${o.t}${o.q ? ` (${M(o.q).name})` : ''}` : `• ${o.t}${c(o) ? `: ${c(o)}` : ''}`).join('\n')}\n\n${q.tipo === 'lista' ? 'Escolha o que é seu aqui:' : q.fim ? 'Resultado:' : 'Vote aqui:'}`, `${location.origin}/g/${gid}#combinados`, 'Mensagem copiada. Cole no grupo.'); },
  naocaiu: d => op({ op: 'entry.comment', id: d.id, text: 'Esse pagamento ainda não caiu na minha conta.', flag: true }, 'Avisado. A dívida continua valendo.'),
  rachaplano: d => { F = { ...rascunho(), id: newId(), total: S.plano[d?.k || 'avulso'], desc: 'Passe do Racha Aí', payer: S.me, who: ativos().map(m => m.id), mode: 'equal', cat: 'outros', auto: false }; guarda(); if (location.hash === '#novo') render(true, true); else ir('novo'); }, comprar: async d => { const p = S.plano, v = p[d.k], e = document.createElement('div'); e.innerHTML = `<p class="mut peq">1. Copie o código e pague no app do banco. Confira se aparece <b></b>.</p><button type="button" class="btn am cheio" style="margin:12px 0">Copiar código Pix</button><p class="mut peq">2. Pagou? Toque em Já paguei e o grupo é liberado na hora.</p>`; e.querySelector('b').textContent = p.pix.name; e.querySelector('button').onclick = () => copiar(pixCode(p.pix, v), 'Código Pix copiado. Cole no app do banco.');
    if (await janela({ titulo: `Pagar ${brl(v)}`, texto: d.k === 'evento' ? `Passe Evento, até ${p.gentee} pessoas.` : d.k === 'anual' ? 'Passe do ano, 12 meses.' : `Passe da viagem, ${p.dias} dias.`, sim: 'Já paguei', nao: 'Voltar', extra: e }, async () => { setState(await api(`g/${gid}/op`, { op: 'plan.ask', k: d.k })); })) { render(true, true); toast(S.plano.nome === 'completo' ? 'Liberado para o grupo todo. Bora lançar.' : 'Avisado. Falta a gente conferir o Pix.', 'Rachar o valor', () => A.rachaplano({ k: d.k })); } },
  pedegalera: () => { const p = S.plano, n = ativos().length, k = n > p.gente ? 'evento' : S.tipo === 'casa' ? 'anual' : 'avulso'; mandar(`O grátis do nosso racha está acabando. Para liberar para todo mundo custa ${brl(p[k])}, dá ${brl(Math.ceil(p[k] / n))} para cada um dos ${n}. Eu pago e lanço no racha?`, `${location.origin}/g/${gid}`, 'Mensagem copiada. Cole no grupo.'); },
  semconta: () => { cad = !cad; render(false, true); scrollTo(0, 0); }, pixconv: d => { const t = S.conta[d.i]; copiar(pixCode(t.pix, t.total), 'Código Pix copiado. Cole no app do banco.'); },
  recarrega: () => location.reload(), voltar, ir: d => ir(d.h), tentar: async () => { await refresh(true); toast(out.some(minha) ? 'Ainda sem internet.' : 'Tudo salvo no servidor.'); },
  descartar: d => { out = out.filter(o => o.id !== d.id); saveOut(); render(true, true); },
  abre: d => { F.ab = F.ab.includes(d.k) ? F.ab.filter(k => k !== d.k) : [...F.ab, d.k]; redesenha(); if (F.ab.includes(d.k)) $(`[data-k=${d.k}].linb`)?.scrollIntoView({ block: 'nearest' }); },
  avisa: d => avisa(entries().find(e => e.id === d.id)), resolve: d => op({ op: 'entry.solve', id: d.id }, 'Marcado como resolvido.'),
  ...AJUDA(async () => { location.href = '/app#conta'; }),
  outro: d => { entrando = !!d.k; render(false, true); }, aceita: async () => { try { setState(await api(`g/${gid}/join`, { inv })); atual = ''; render(false, true); toast('Você entrou no grupo.'); } catch (e) { $('#ja').textContent = e.message; } }, trocaconta: async () => { try { await api('auth/logout', {}); await refresh(true); render(false, true); } catch (e) { toast(e.message); } },
  encerra: async () => { const f = !S.closed; if (!f || await confirma('Encerrar o grupo?', 'Ninguém mais lança, edita ou apaga gasto, e o filme do rolê fica pronto para todo mundo. Os pagamentos continuam liberados, e você pode reabrir.', 'Encerrar')) { const filme = f && temRetro(numeros(vivos())); if (await op({ op: 'group.close', on: f }, filme ? null : f ? 'Grupo encerrado.' : 'Grupo reaberto.') && filme) mostraRetro(); } },
  sairg: async () => { if (await confirma('Sair do grupo?', 'Para voltar, você vai precisar de um convite novo.', 'Sair', true)) try { await api(`g/${gid}/op`, { op: 'member.leave' }); store.set('racha_cache_' + gid, null); store.set('racha_eu', null); location.replace('/app'); } catch (e) { toast(e.message); } },
  gtipo: d => { const g = $('#gtipo'); g.dataset.v = d.k; for (const b of g.children) b.setAttribute('aria-pressed', b.dataset.k === d.k); $('#gdatas').hidden = d.k !== 'viagem'; },
  escolheadm: async () => { const l = ativos().filter(m => m.claimed && m.id !== S.me); if (!l.length) return toast('Ninguém mais entrou no app ainda.'); const e = document.createElement('div'); e.innerHTML = `<select aria-label="Quem vai administrar">${l.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join('')}</select>`; if (await janela({ titulo: 'Quem vai administrar?', texto: 'Você deixa de administrar este grupo. Só essa pessoa pode devolver.', sim: 'Passar', extra: e })) op({ op: 'group.admin', id: e.firstChild.value }, 'Administração passada.'); },
  passaadm: async d => { if (await confirma(`Passar a administração para ${M(d.id).name}?`, 'Você deixa de administrar este grupo. Só essa pessoa pode devolver.', 'Passar')) op({ op: 'group.admin', id: d.id }, 'Administração passada.'); },
  desliga: async d => { if (await confirma(`Desligar a conta de ${M(d.id).name}?`, 'Use se outra pessoa entrou no lugar dela. A conta perde o acesso a este grupo e você manda um convite novo.', 'Desligar', true)) op({ op: 'member.unlink', id: d.id }, 'Desligado. Agora mande um convite novo.'); },
  acesso: async d => { if (!M(d.id).inv && !await op({ op: 'member.invite', id: d.id })) return; const m = M(d.id); if (m.inv) mandar(`${m.name}, esse é o seu convite para o racha do ${S.name}. Ele já entra como você, então não repassa:`, `${location.origin}/g/${gid}#eu-${m.inv}`, `Convite de ${m.name} copiado. Mande só para essa pessoa.`); },
  filtro: d => { filtro = d.k; render(true, true); },
  resumo: () => mandar(`*${S.name}, acertos*\n${(t => t.slice(0, 60).map(x => `${nc(x.from).replace('Eu', M(S.me).name)} ${fica(x.from, 'paga', 'pagam')} ${brl(x.total)} para ${nc(x.to).replace('Eu', M(S.me).name)}`).join('\n') + (t.length > 60 ? `\ne mais ${t.length - 60}. Veja o seu no link.` : ''))(conta().t)}\n\n${location.origin}/g/${gid}`, null, 'Resumo copiado. Cole no grupo.'),
  todos: () => { F.who = doForm().map(m => m.id); redesenha(); },
  // Eu já venho marcado. Com "Todo mundo", tocar em alguém deixa só eu e essa pessoa; tocar em mim me tira.
  tog: d => { const ms = doForm(), t = F.who.length === ms.length && ms.length > 2 && d.id !== S.me; F.who = t ? [S.me, d.id] : F.who.includes(d.id) ? F.who.filter(i => i !== d.id) : [...F.who, d.id]; redesenha(); },
  menos: d => { F.parts[d.id] = Math.max(0, (F.parts[d.id] || 0) - 1); redesenha(); }, maisp: d => { F.parts[d.id] = Math.min(20, (F.parts[d.id] || 0) + 1); redesenha(); },
  usad: d => { F.desc = d.t; F.cat = CATS[d.c] ? d.c : 'outros'; F.auto = false; guarda(); redesenha(); if (!F.total) $('#total')?.focus(); },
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
  jafoi: async () => { const p = pixP(); if (!p) return render(true, true); try { const r = await lancar({ op: 'pay.save', id: p.id, from: S.me, to: p.to, total: p.total, date: today() }); store.set(kPix, null); P = null; if (rota()[0] === 'pagar') voltar(); else render(true, true); toast(r === 'junto' ? JUNTO : r === 'ok' ? M(p.to).claimed ? `Avisado. Quando ${ouC(p.to)} confirmar, a dívida some.` : 'Pagamento registrado.' : 'Sem internet. Ficou guardado e sobe sozinho.'); } catch (e) { toast(e.message); } },
  pixdenovo: () => { const p = pixP(); if (!p) return render(true, true); if (!M(p.to).pix) return ir(`pagar-${S.me}-${p.to}`); store.set(kPix, { ...p, t: Date.now() }); copiar(pixCode(M(p.to).pix, p.total), 'Código Pix copiado. Cole no app do banco.'); render(true, true); }, pixnao: () => { store.set(kPix, null); render(true, true); },
  copix: () => { if (!P.total) return; guardaPix(); $('#salvar')?.classList.add('chama'); return copiar(pixCode(M(P.to).pix, P.total), 'Código Pix copiado. Cole no app do banco.'); }, cochave: () => { guardaPix(); $('#salvar')?.classList.add('chama'); copiar(M(P.to).pix.key, 'Chave copiada.'); },
  apagar: async d => { const antes = fotoContas(); if (await op({ op: 'entry.delete', id: d.id })) { voltar(); if (!mudouConta(antes)) toast('Foi para a lixeira.', 'Desfazer', () => op({ op: 'entry.restore', id: d.id }, 'Restaurado.')); } },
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
  else if (t.id === 'desc') { F.desc = t.value; if ($('#jafoi')) $('#jafoi').hidden = !!t.value; if ($('#ddesc').textContent) $('#ddesc').textContent = problema(t.value, REGRA.gasto) || ''; if (F.auto) { const c = ADIV.find(([, r]) => r.test(t.value))?.[0] || 'outros'; if (c !== F.cat) { F.cat = c; const l = $('[data-k=cat].linb b'); if (l) l.innerHTML = `<span class="linha" style="gap:8px">${ic(c, 20)}${CATS[c]}</span>`; if ($('#cats')) $('#cats').innerHTML = cats(); } } guarda(); }
  else if (t.id === 'obs') { F.obs = t.value; guarda(); }
  else if (t.id === 'data') { F.date = t.value; guarda(); }
  else if (t.id === 'ptotal') { P.total = money(); if ($('#copix')) $('#copix').disabled = !P.total; }
  else if (t.id === 'pdata') P.date = t.value;
  else if (t.id === 'achar') { const q = sem(t.value.trim()); for (const b of app.querySelectorAll('.quem.gr [data-a=tog]')) b.hidden = !!q && !sem(M(b.dataset.id).name).includes(q); }
  else if (t.id === 'rap') $('#rapd').innerHTML = dicaRapida(t.value);
  else if (t.id === 'busca') { busca = t.value; $('#res').innerHTML = resultado(); }
});

// foto grande: arrastar troca, dois toques curtem
let toq = null, ultT = 0; app.addEventListener('pointerdown', e => { toq = e.target.closest('.palco') && !e.target.closest('button') ? { x: e.clientX, y: e.clientY } : null; });
app.addEventListener('pointerup', e => { if (!toq) return; const dx = e.clientX - toq.x, dy = e.clientY - toq.y; toq = null; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) return $(`.palco .${dx < 0 ? 'pr' : 'an'}`)?.click(); if (Math.abs(dx) + Math.abs(dy) > 12) return; const n = Date.now(); if (n - ultT < 320) { ultT = 0; const b = $('.fotov .curte'); if (b?.getAttribute('aria-pressed') === 'false') b.click(); } else ultT = n; });
app.addEventListener('change', async e => { if (e.target.id === 'fotocapa') { const f = e.target.files[0]; e.target.value = ''; return f && poeCapa(f); } if (e.target.id === 'fotosn') { const l = [...e.target.files]; e.target.value = ''; return subirFotos(l); } if (e.target.id !== 'foto' || !e.target.files[0]) return; const f = F; try { const u = await encolhe(e.target.files[0]); if (F === f) { foto = u; F.photo = null; redesenha(); } } catch (x) { toast(x.message); } });

async function dentro() { // já com sessão: aceita o convite, se houver, e abre o grupo
  let d = await api(`g/${gid}` + par()); if (d.locked && d.who) d = await api(`g/${gid}/join`, { inv });
  setState(d); entrando = null; if (!d.locked) await flush(); atual = ''; render(false, true); scrollTo(0, 0);
}
const E = {
  async entrar() { const d = await fazLogin(); lembra(d.user); await dentro(); },
  async criarconta() { const d = await api('auth/signup', { ...lerCriar(), gid, ...(inv ? { inv } : { link: lk }) }); lembra(d.user); await dentro(); boasVindas({ user: d.user, aoSalvar: () => refresh(true), aoFim: tentaRetro }); },
  rapido() { const r = entende($('#rap').value, ativos(), S.me, today()); if (!r.desc && !r.total) return $('#rap').focus(); F = { ...rascunho(), id: newId(), total: r.total, desc: r.desc, payer: r.payer, date: r.date, who: r.who || ativos().map(m => m.id), mode: 'equal', multi: false, pays: {}, back: false, obs: '', ab: [], cat: ADIV.find(([, x]) => x.test(r.desc))?.[0] || 'outros', auto: true }; guarda(); ir('novo'); },
  async sorteia() { sor.t = $('#sort').value.trim(); if (!sor.t) { $('#sort').focus(); return toast('Escreva o que vai ser sorteado, ou toque numa ideia.'); } if (sor.quem.length < 2) return toast('Escolha pelo menos duas pessoas.'); const id = newId(); setState(await api(`g/${gid}/op`, { op: 'comb.nova', id, tipo: 'sorteio', titulo: sor.t, quem: sor.quem, n: sor.n })); sor = null; render(true, true); roleta(comb().find(q => q.id === id)); },
  async criacomb() { const id = newId(), t = $('#ctit').value.trim(), l = opcoes.ler('cops'); if (!t) { $('#ctit').focus(); return toast('Escreva a pergunta.'); } if (l.length < 2) { $('#cops input:placeholder-shown')?.focus(); return toast('Coloque pelo menos duas opções.'); } setState(await api(`g/${gid}/op`, { op: 'comb.nova', id, tipo: 'enquete', titulo: t, ops: l, multi: $('#cmul').checked })); ir('combinados-enquete', true); toast('Enquete no ar.', 'Avisar no Whats', () => A.mandacomb({ id })); },
  async editacomb(f) { const q = comb().find(x => x.id === f.dataset.id); if (!q) { editaC = null; return render(true, true); } const l = [...f.querySelectorAll('.opc')].map(x => ({ id: x.dataset.o, t: x.querySelector('input').value.trim() })), tira = q.ops.filter(o => meuO(q, o) && !l.some(x => x.id === o.id)).map(o => o.id); setState(await api(`g/${gid}/op`, { op: 'comb.edita', id: q.id, ...(meuC(q) && { titulo: $('#et').value }), ops: l.filter(x => q.ops.find(o => o.id === x.id)?.t !== x.t), tira })); editaC = null; render(true, true); toast('Salvo.'); },
  outralista: () => { const t = $('#ctit').value.trim(); if (!t) return $('#ctit').focus(); return novaLista(t); },
  maisop(f) { const i = f.querySelector('input'), t = i.value.trim(); if (!t) return i.focus(); i.value = ''; i.focus({ preventScroll: true }); poeItem(f.dataset.id, t); },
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
    let adiante = false; if (F.id0 && F.rec) { const r = recs().find(x => x.id === F.rec), v = S.entries.find(e => e.id === F.id); if (r && canEdit(r) && v && (v.total !== F.total || v.desc !== F.desc || v.payer !== F.payer || JSON.stringify(v.split) !== JSON.stringify(s))) { adiante = await janela({ titulo: 'Mudar os próximos meses também?', texto: `${r.desc} entra sozinho todo dia ${r.dia}.`, sim: 'Mudar os próximos', nao: 'Só este' }); if (!F) return; } }
    const pid = foto ? newId() : F.photo, repetiu = F.rep && !F.back, somaG = () => vivos().filter(e => e.kind === 'exp').reduce((n, e) => n + val(e), 0), gAntes = somaG();
    const aqui = location.hash, eraNovo = !F.id0, idg = F.id, antes = fotoContas(), res = await lancar({ op: 'expense.save', id: F.id, ...(F.id0 && { baseRev: F.baseRev }), desc: F.desc, ...(F.back && { back: true }), ...(F.obs.trim() && { obs: F.obs.trim() }), cat: F.cat, date: F.date, payer: F.payer, ...(F.multi && { payers: F.pays }), ...(pid && { photo: pid }), ...(foto && { foto }), total: F.total, split: s, ...(F.rep && !F.back && { rep: true }), ...(adiante && { adiante: true }) }); const passou = S.teto && somaG() > S.teto && gAntes <= S.teto; foto = null;
    if (eraNovo) store.set('racha_rasc_' + gid, null); if (location.hash === aqui) { F = null; if (eraNovo) ir('inicio', true); else voltar(); } else render(true);
    if (res !== 'ok') toast('Sem internet. Ficou guardado neste celular e sobe sozinho.'); else if (mudouConta(antes)); else if (passou) toast('Salvo. Com esse, o grupo passou do teto.', 'Ver', () => ir('dashboard')); else if (repetiu) toast('Salvo. Agora entra sozinho todo mês.', 'Ver', () => ir('repete')); else if (eraNovo) toast('Salvo. A galera já vê no app.', 'Avisar no Whats', () => { const e = entries().find(x => x.id === idg); if (e) avisa(e); }); else toast('Gasto salvo.');
  },
  async pagar() {
    if (!P.total) { $('#ptotal').focus(); return toast('Coloque o valor pago.'); } if (!P.date) return toast('Escolha a data.');
    { const e = P.id0 && S.entries.find(x => x.id === P.id); if (e && !e.pend && e.total !== P.total && !await confirma(`Mudar de ${brl(e.total)} para ${brl(P.total)}?`, `Esse pagamento já foi confirmado. Mude só se o valor do Pix estava errado. Se foi o gasto que mudou, corrija o gasto e deixe o pagamento como está: a diferença entra sozinha na conta.${P.from === S.me && M(P.to).claimed ? ` Se mudar, ${M(P.to).name} vai ter que confirmar de novo.` : ''}`, 'Mudar mesmo assim')) return; if (!P) return; }
    const falta = P.from === S.me && M(P.to).claimed ? ouC(P.to) : '', aqui = location.hash, res = await lancar({ op: 'pay.save', id: P.id, ...(P.id0 && { baseRev: P.baseRev }), from: P.from, to: P.to, total: P.total, date: P.date }); if (store.get(kPix, null)?.id === P?.id) store.set(kPix, null); if (location.hash === aqui) { P = null; voltar(); } else render(true);
    toast(res === 'junto' ? JUNTO : res === 'ok' ? falta ? `Avisado. Quando ${falta} confirmar, a dívida some.` : 'Pagamento registrado.' : 'Sem internet. Ficou guardado neste celular e sobe sozinho.');
  },
  async addm() { const l = nomes.ler('nomem'); if (!l.length) { $('#nomem').focus(); return toast('Escreva pelo menos um nome que ainda não está no grupo.'); } const d = await api(`g/${gid}/op`, { op: 'member.addn', names: l }), f = d.fora || []; delete d.fora; nomes.limpa('nomem'); setState(d); render(true, true); toast(f.length ? `${l.length - f.length} de ${l.length} entraram. Faltou ${f[0].name}: ${f[0].por}` : l.length > 1 ? `${l.length} pessoas adicionadas.` : 'Pessoa adicionada.'); },
  async pedir() { if (!sou && !$('#pnome').value.trim()) { $('#pnome').focus(); throw new Error('Escreva o seu nome.'); } const d = await api(`g/${gid}/pedir`, { link: lk, ...(sou ? { mid: sou } : { name: $('#pnome').value }) }); sou = null; if (d.pedido) await refresh(true); else { setState(d); atual = ''; toast('Você entrou no grupo.'); } render(false, true); }, renomeia: f => op({ op: 'member.rename', id: f.dataset.id, name: $('#ren').value }, 'Nome trocado.'),
  async grupo() { const n = $('#gn').value.trim(), t = $('#gtipo').dataset.v, v = t === 'viagem', ini = v ? $('#gini').value : '', fim = v ? $('#gfim').value : ''; if (v && !!ini !== !!fim) throw new Error('Preencha a ida e a volta, ou deixe as duas vazias.');
    if (n !== S.name) setState(await api(`g/${gid}/op`, { op: 'group.rename', name: n })); if (t !== S.tipo || ini !== (S.ini || '') || fim !== (S.fim || '')) setState(await api(`g/${gid}/op`, { op: 'group.info', tipo: t, ...(ini && { ini, fim }) })); render(true, true); toast('Salvo.'); },
  eunome: () => op({ op: 'member.rename', id: S.me, name: $('#meun').value }, 'Nome trocado.'),
};

if (gid) formularios(E, x => { if (x.status === 401) refresh(true); });

// ---------- início ----------
if (!gid) casa();
else {
  const c = store.get('racha_cache_' + gid, null); if (c) { S = c; render(); }
  else { const g = store.get('racha_eu', null)?.groups.find(x => x.id === gid); if (g) app.innerHTML = `<section class="mar"><div class="topo"><a class="redondo" href="/app" aria-label="Meus grupos">${ic('volta')}</a><h1 class="corta">${esc(g.name)}</h1></div></section><p class="espera" style="padding-top:20vh">Abrindo…</p>`; }
  refresh().then(() => { if (!atual && !S?.locked) render(false, true); setTimeout(perguntaPix, 500); });
  // procura novidade a cada 12 s enquanto a pessoa mexe, depois vai espaçando; 10 min parado, espera a pessoa voltar. Cada consulta custa crédito.
  let mexeu = Date.now(), olhou = Date.now(); for (const x of ['pointerdown', 'keydown', 'scroll']) addEventListener(x, () => { const n = Date.now(), dormia = n - mexeu > 12e4; mexeu = n; if (dormia && !estaOcupado()) { olhou = n; refresh(); } }, { passive: true });
  setInterval(() => { const n = Date.now(); if (document.hidden || estaOcupado() || !S || (S.locked && !S.pedido) || n - olhou < ((p => p < 3e4 ? 11500 : p < 12e4 ? 3e4 : p < 6e5 ? 9e4 : 1 / 0)(n - mexeu))) return; olhou = n; refresh(); }, 4000);
  addEventListener('online', () => refresh()); document.addEventListener('visibilitychange', () => { if (!document.hidden && !estaOcupado()) refresh().then(() => setTimeout(perguntaPix, 300)); }); addEventListener('pageshow', e => { if (e.persisted) setTimeout(perguntaPix, 600); });
}
// Guarda o app no celular: abre na hora e também sem sinal. Os dados continuam vindo do servidor.
if ('serviceWorker' in navigator) {
  const tinha = !!navigator.serviceWorker.controller; let foi = false, olhei = Date.now();
  navigator.serviceWorker.register('/sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - olhei > 36e5) { olhei = Date.now(); r.update().catch(() => {}); } })).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!tinha || foi) return; foi = true; if (performance.now() < 12000 && !estaOcupado() && !document.querySelector('dialog') && ![...app.querySelectorAll('input:not([type=hidden]),textarea')].some(i => i === document.activeElement || (i.value && i.value !== i.defaultValue))) location.reload(); else toast('Saiu uma versão nova do app.', 'Atualizar', () => location.reload()); });
}
