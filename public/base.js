// Peças usadas por todas as telas
import { ic } from './icons.js'; import { nomesDe } from './texto.js';
export const app = document.getElementById('app'), $ = s => app.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"'`]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' })[c]);
export const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }, limpa(tudo) { try { for (const k of Object.keys(localStorage)) if (k.startsWith('racha_') && (tudo || !k.startsWith('racha_fila_'))) localStorage.removeItem(k); } catch {} }, // o que espera internet só sai se a pessoa mandar
  fila() { try { return Object.keys(localStorage).some(k => k.startsWith('racha_fila_')); } catch { return false; } } };
export const hora = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const quando = t => { if (!t) return 'nunca'; const m = Math.round((Date.now() - t) / 6e4); return m < 3 ? 'agora' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : hora(t); };

// Histórico: cada entrada sabe quantos passos deu nesta página, de onde a página foi aberta (lista ou grupo)
// e se logo atrás dela está o início. É o que deixa a seta voltar de verdade, sem recarregar nem empilhar.
const deOnde = (() => { try { const [d, t] = (sessionStorage.getItem('racha_de') || '').split('|'); sessionStorage.removeItem('racha_de'); return Date.now() - t < 15000 ? d : ''; } catch { return ''; } })();
if (typeof history.state?.n !== 'number') history.replaceState({ n: 0, de: deOnde }, '');
let H = history.state;
addEventListener('hashchange', e => { if (typeof history.state?.n !== 'number') history.replaceState({ n: H.n + 1, de: H.de, i: /^(#inicio)?$/.test(new URL(e.oldURL).hash) }, ''); H = history.state; });
export const hist = { get n() { return H.n; }, get de() { return H.de; }, get i() { return !!H.i; }, troca(url) { history.replaceState(H, '', url); }, marca(de) { try { sessionStorage.setItem('racha_de', de + '|' + Date.now()); } catch { /* sem armazenamento: a seta só recarrega */ } } };

export class Net extends Error {}
async function pede(path, body) {
  let r; const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
  try { r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', headers: body && { 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: ctl.signal, credentials: 'same-origin' }); }
  catch { throw new Net('Sem internet agora.'); } finally { clearTimeout(t); }
  if (r.status === 204) return null;
  const d = await r.json().catch(() => null);
  if (!r.ok || !d) { const m = d?.error || 'O servidor não respondeu direito. Tente de novo.', e = r.status >= 500 || (r.status === 429 && !d) ? new Net(m) : new Error(m); e.status = r.status; e.code = d?.code; throw e; }
  return d;
}
// Ação sensível: o servidor pede, a pessoa digita a senha e o pedido é repetido
export async function api(path, body) {
  try { return await pede(path, body); }
  catch (e) { if (e.code !== 'senha') throw e; await pedeSenha(); return pede(path, body); }
}

let tt; export function toast(msg, acao, fn) {
  const t = document.getElementById('toast'); clearTimeout(tt); t.innerHTML = `<div><span></span>${acao ? '<button></button>' : ''}</div>`; t.querySelector('span').textContent = msg;
  if (acao) { const b = t.querySelector('button'); b.textContent = acao; b.onclick = () => { t.innerHTML = ''; fn(); }; } tt = setTimeout(() => t.innerHTML = '', acao ? 9000 : 4500);
}
// Janela de pergunta. Resolve com true/false. `acao` roda antes de fechar e pode recusar.
export function janela({ titulo, texto, sim, nao = 'Cancelar', perigo, extra }, acao) {
  return new Promise(res => {
    const d = document.createElement('dialog'); d.innerHTML = `<form><h2></h2><p></p><div class="ex"></div><p class="neg" role="alert"></p><div class="par">${nao ? '<button type="button" class="btn"></button>' : ''}<button class="btn ${perigo ? 'per' : 'az'}"></button></div></form>`;
    d.querySelector('h2').textContent = titulo; d.querySelector('p').textContent = texto; const ok = d.querySelector('.par button:last-child'), no = nao && d.querySelector('.par button'); ok.textContent = sim; if (extra) d.querySelector('.ex').append(extra); else d.querySelector('.ex').remove();
    const fim = v => { d.close(); d.remove(); res(v); }; if (no) { no.textContent = nao; no.onclick = () => fim(false); } d.oncancel = e => { e.preventDefault(); if (nao) fim(false); };
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); if (!acao) return fim(true); ok.disabled = true; try { await acao(); fim(true); } catch (x) { d.querySelector('.neg').textContent = x.message; ok.disabled = false; } };
    document.body.append(d); d.showModal(); ok.focus();
  });
}
export const confirma = (titulo, texto, sim, perigo) => janela({ titulo, texto, sim, perigo });

let pedindo = null;
const pedeSenha = () => pedindo ||= (async () => {
  const e = document.createElement('div'); e.innerHTML = '<input type="text" autocomplete="username" hidden><input type="password" autocomplete="current-password" aria-label="Sua senha" placeholder="Sua senha" required>'; const i = e.querySelector('[type=password]'); setTimeout(() => i.focus(), 50);
  if (!await janela({ titulo: 'Confirme que é você', texto: 'Digite a sua senha para continuar. Vale por 15 minutos.', sim: 'Confirmar', extra: e }, () => pede('auth/confirm', { password: i.value }))) throw new Error('Nada foi alterado.');
})().finally(() => pedindo = null);
export function mostraCodigo(code) {
  const e = document.createElement('div'); e.innerHTML = '<p class="codigo"></p><button type="button" class="btn cheio">Copiar código</button>'; e.querySelector('p').textContent = code; e.querySelector('button').onclick = () => copiar(code, 'Código copiado.');
  return janela({ titulo: 'Guarde este código', texto: 'Se você esquecer a senha, é ele que devolve a sua conta de administrador. Salve nas suas notas: ele não aparece de novo.', sim: 'Já guardei', nao: '', extra: e });
}

export const copiar = async (t, msg) => { try { await navigator.clipboard.writeText(t); toast(msg); } catch { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); toast(ok ? msg : 'Não deu para copiar.'); } };
export const mandar = async (text, url, msg) => { if (navigator.share) try { await navigator.share(url ? { text, url } : { text }); return; } catch (e) { if (e.name === 'AbortError') return; } copiar(url ? text + (/\n$/.test(text) ? '' : ' ') + url : text, msg); };
export const barra = (t, extra = '') => `<header class="barra"><button class="redondo" data-a="voltar" aria-label="Voltar">${ic('volta', 28)}</button><h1 class="corta">${t}</h1>${extra}</header>`;
export const cara = f => f ? `<img src="/api/foto/${esc(f)}" alt="" decoding="async">` : '';
export const bolha = (nome, cor, c = '', foto) => `<span class="av c${+cor || 0} ${c}" aria-hidden="true">${esc([...String(nome).trim()][0]?.toUpperCase() || '?')}${cara(foto)}</span>`;
app.addEventListener('error', e => { if (e.target.matches?.('.av img,.fotog img,.capa img')) e.target.remove(); }, true); // foto que não abriu: fica a letra
// Trazer a galera de outro grupo: escolhe o grupo, desmarca quem não vai
export async function deOutro(grupos, { menos = [], sim = 'Trazer' } = {}) {
  if (!grupos.length) { toast('Eu ainda não estou em outro grupo.'); return null; }
  const e = document.createElement('div'); let d = null; e.className = 'col'; e.innerHTML = `${grupos.length > 1 ? `<select aria-label="Grupo">${grupos.map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('')}</select>` : ''}<div class="quem gr" role="group" aria-live="polite"></div>`;
  const q = e.querySelector('.quem'), abre = async id => { d = null; q.innerHTML = '<p class="mut">Abrindo…</p>'; try { const g = await api('g/' + id), l = g.members.filter(m => !m.gone && m.id !== g.me && !menos.includes(m.name.toLowerCase())); if (e.firstChild.value && e.firstChild.value !== id) return; d = { de: id, nome: g.name, l }; q.innerHTML = l.length ? l.map(m => `<button type="button" data-q="${m.id}" aria-pressed="true">${bolha(m.name, m.color, 'p', m.foto)}${esc(m.name)}</button>`).join('') : '<p class="mut">Todo mundo de lá já está aqui.</p>'; } catch (x) { q.innerHTML = `<p class="neg">${esc(x.message)}</p>`; } };
  q.onclick = x => { const b = x.target.closest('[data-q]'); if (b) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); }; if (grupos.length > 1) e.firstChild.onchange = () => abre(e.firstChild.value); abre(grupos[0].id);
  let r = null; const ok = await janela({ titulo: 'Quem vem?', texto: `${grupos.length > 1 ? '' : `De ${grupos[0].name}. `}Quem já tem conta entra direto, sem convite. Os gastos de lá não vêm.`, sim, extra: e }, async () => { const l = d ? d.l.filter(m => q.querySelector(`[data-q="${m.id}"]`)?.getAttribute('aria-pressed') === 'true') : []; if (!l.length) throw new Error('Escolha pelo menos uma pessoa.'); r = { de: d.de, nome: d.nome, l }; });
  return ok ? r : null;
}
export const campo = (id, rot, attrs, dica = '') => `<label class="campo"><span>${rot}</span>${/type="password"/.test(attrs) ? `<span class="olho"><input id="${id}" ${attrs}><button type="button" data-olho aria-label="Mostrar a senha">Mostrar</button></span>` : `<input id="${id}" ${attrs}>`}${dica ? `<small>${dica}</small>` : ''}</label>`;

// Nomes viram etiquetas: escreve, toca em Pôr (ou vírgula, ou Enter) e já escreve o próximo. Colar uma lista também vale.
const LN = {}, etqs = id => (LN[id] || []).map((n, i) => `<li>${esc(n)}<button type="button" data-etqx="${i}" aria-label="Tirar ${esc(n)}">${ic('fecha', 16)}</button></li>`).join('');
const pintaE = id => { const u = app.querySelector(`[data-etq="${id}"] ul`); if (u) { u.innerHTML = etqs(id); u.hidden = !LN[id]?.length; } };
export const nomes = {
  html: (id, ph, menos = []) => { LN[id] ||= []; nomes.menos[id] = menos; return `<div class="etq" data-etq="${id}"><ul ${LN[id].length ? '' : 'hidden'}>${etqs(id)}</ul><div class="linha"><input type="text" id="${id}" maxlength="400" placeholder="${ph}" aria-label="Nome" autocomplete="off" autocapitalize="words" enterkeyhint="next"><button type="button" class="btn" data-etqp>Pôr</button></div></div>`; },
  menos: {}, poe(id, txt) { const n = nomesDe(txt, [...nomes.menos[id], ...LN[id]]); LN[id].push(...n); pintaE(id); return n.length; },
  ler(id) { const i = $('#' + id); if (i?.value.trim()) { nomes.poe(id, i.value); i.value = ''; } return [...LN[id]]; }, limpa(id) { LN[id] = []; pintaE(id); },
};
const daEtq = e => e.target.closest?.('[data-etq]'), poeEtq = d => { const i = d.querySelector('input'), id = d.dataset.etq; if (i.value.trim() && !nomes.poe(id, i.value)) toast('Esse nome já está aqui.'); i.value = ''; i.focus(); };
// Opções: a próxima linha aparece sozinha quando a pessoa escreve na última
const linhaO = (ph, v = '') => `<div class="opc"><input type="text" maxlength="60" value="${esc(v)}" placeholder="${esc(ph)}" aria-label="Opção" autocomplete="off" enterkeyhint="next"><button type="button" class="x" data-linx aria-label="Tirar" tabindex="-1">${ic('fecha', 20)}</button></div>`;
export const opcoes = { html: (id, phs, max = 12, vs = []) => `<div class="opcs" id="${id}" data-max="${max}">${phs.map((p, i) => linhaO(p, vs[i])).join('')}</div>`, ler: id => [...$('#' + id).querySelectorAll('input')].map(i => i.value.trim()).filter(Boolean), poe(id, l) { $('#' + id).innerHTML = l.map(v => linhaO('Opção', v)).join('') + linhaO('Mais uma'); } };
const maisL = c => { const l = [...c.querySelectorAll('input')]; if (l.at(-1)?.value.trim() && l.length < +c.dataset.max) c.insertAdjacentHTML('beforeend', linhaO('Mais uma')); };
app.addEventListener('input', e => { const c = e.target.closest('.opcs'), d = daEtq(e); if (c) maisL(c); else if (d && /[,;]/.test(e.target.value)) poeEtq(d); });
app.addEventListener('keydown', e => { if (e.key !== 'Enter' || e.isComposing) return; const c = e.target.closest('.opcs'), d = daEtq(e); if (d && e.target.matches('input') && e.target.value.trim()) { e.preventDefault(); poeEtq(d); } else if (c) { const l = [...c.querySelectorAll('input')], n = l[l.indexOf(e.target) + 1]; if (n && e.target.value.trim()) { e.preventDefault(); n.focus(); } } });
app.addEventListener('paste', e => { const c = e.target.closest('.opcs'), d = daEtq(e), t = e.clipboardData?.getData('text') || ''; if (d && /[\n,;]/.test(t)) { e.preventDefault(); nomes.poe(d.dataset.etq, t); } else if (c && /\n/.test(t.trim())) { e.preventDefault(); const v = opcoes.ler(c.id); opcoes.poe(c.id, [...v, ...t.split('\n').map(x => x.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean)].slice(0, +c.dataset.max)); } });
app.addEventListener('click', e => { const p = e.target.closest('[data-etqp]'), x = e.target.closest('[data-etqx]'), l = e.target.closest('[data-linx]'); if (p) poeEtq(daEtq(e)); else if (x) { const id = daEtq(e).dataset.etq; LN[id].splice(+x.dataset.etqx, 1); pintaE(id); } else if (l) { const c = l.closest('.opcs'); if (c.children.length > 2) l.parentNode.remove(); else l.previousElementSibling.value = ''; maisL(c); } });
app.addEventListener('click', e => { const b = e.target.closest('[data-olho]'); if (!b) return; e.preventDefault(); const i = b.previousElementSibling, v = i.type === 'password'; i.type = v ? 'text' : 'password'; b.textContent = v ? 'Esconder' : 'Mostrar'; b.setAttribute('aria-label', v ? 'Esconder a senha' : 'Mostrar a senha'); });
// Cardápio de telas: ícone, título, explicação curta
export const menu = l => `<ul class="menu">${l.filter(Boolean).map(([i, t, s, h, extra = '']) => `<li>${h[0] === '#' || h[0] === '/' ? `<a href="${h}">` : `<button type="button" data-a="${h}" ${extra}>`}<span class="mi">${ic(i, 22)}</span><span class="cresce"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</span>${ic('vai', 20)}${h[0] === '#' || h[0] === '/' ? '</a>' : '</button>'}</li>`).join('')}</ul>`;
// Tela comprida: aparece um botão para voltar ao topo
export const praCima = () => scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' });
{ const b = document.createElement('button'); b.id = 'subir'; b.type = 'button'; b.hidden = true; b.setAttribute('aria-label', 'Voltar ao topo'); b.innerHTML = ic('sobe', 24); b.onclick = praCima; document.body.append(b); addEventListener('scroll', () => { b.hidden = scrollY < 1100 || !!document.querySelector('.rt,.fotov'); b.classList.toggle('alto', !!$('nav.aba')); }, { passive: true }); }

// Trava o botão enquanto manda, e mostra o erro
let ocupado = false; export const estaOcupado = () => ocupado;
export function formularios(E, aoErro) {
  app.addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, fn = E[f.dataset.f]; if (ocupado || !fn) return; ocupado = true;
    const b = f.querySelector('#salvar') || e.submitter, t = b?.innerHTML; if (b) { b.disabled = true; if (b.id === 'salvar') b.textContent = 'Salvando…'; }
    if (!('fica' in f.dataset)) document.activeElement?.blur(); // quem lança vários seguidos não perde o teclado
    try { await fn(f, e.submitter); } catch (x) { const el = f.querySelector('.erro'); if (el) { el.textContent = x.message; el.scrollIntoView({ block: 'nearest' }); } else toast(x.message); aoErro?.(x); } finally { ocupado = false; if (b?.isConnected) { b.disabled = false; b.innerHTML = t; } }
  });
}
export const cliques = A => app.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a]?.(b.dataset); });
