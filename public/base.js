// Peças usadas por todas as telas
import { ic } from './icons.js';
export const app = document.getElementById('app'), $ = s => app.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"'`]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' })[c]);
export const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }, limpa() { try { for (const k of Object.keys(localStorage)) if (k.startsWith('racha_')) localStorage.removeItem(k); } catch {} } };
export const hora = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const quando = t => { if (!t) return 'nunca'; const m = Math.round((Date.now() - t) / 6e4); return m < 3 ? 'agora' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : hora(t); };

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
// Quando o servidor pede, confirma a senha e repete o pedido
export async function api(path, body) {
  try { return await pede(path, body); }
  catch (e) { if (e.code !== 'senha') throw e; await pedeSenha(); return pede(path, body); }
}

let tt; export function toast(msg, acao, fn) {
  const t = document.getElementById('toast'); clearTimeout(tt); t.innerHTML = `<div><span></span>${acao ? '<button></button>' : ''}</div>`; t.querySelector('span').textContent = msg;
  if (acao) { const b = t.querySelector('button'); b.textContent = acao; b.onclick = () => { t.innerHTML = ''; fn(); }; } tt = setTimeout(() => t.innerHTML = '', acao ? 9000 : 4500);
}
// Janela de pergunta. Resolve com true/false, ou com a senha digitada.
function janela({ titulo, texto, sim, perigo, senha }, acao) {
  return new Promise(res => {
    const d = document.createElement('dialog'); d.innerHTML = `<form><h2></h2><p></p>${senha ? '<input type="text" autocomplete="username" hidden><input type="password" autocomplete="current-password" aria-label="Sua senha" placeholder="Sua senha" required>' : ''}<p class="neg" role="alert"></p><div class="par"><button type="button" class="btn">Cancelar</button><button class="btn ${perigo ? 'per' : 'az'}"></button></div></form>`;
    d.querySelector('h2').textContent = titulo; d.querySelector('p').textContent = texto; d.querySelector('.par button:last-child').textContent = sim;
    const fim = v => { d.close(); d.remove(); res(v); }, i = d.querySelector('input[type=password]');
    d.querySelector('button').onclick = () => fim(false); d.oncancel = e => { e.preventDefault(); fim(false); };
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); if (!acao) return fim(true); const b = d.querySelector('.par button:last-child'); b.disabled = true; try { await acao(i.value); fim(true); } catch (x) { d.querySelector('.neg').textContent = x.message; b.disabled = false; i.select(); } };
    document.body.append(d); d.showModal(); i?.focus();
  });
}
export const confirma = (titulo, texto, sim, perigo) => janela({ titulo, texto, sim, perigo });
let pedindo = null;
const pedeSenha = () => pedindo ||= janela({ titulo: 'Confirme que é você', texto: 'Digite a sua senha para continuar. Vale por 15 minutos.', sim: 'Confirmar', senha: true }, pw => pede('auth/confirm', { password: pw })).then(ok => { if (!ok) throw new Error('Nada foi alterado.'); }).finally(() => pedindo = null);

export const copiar = async (t, msg) => { try { await navigator.clipboard.writeText(t); toast(msg); } catch { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); toast(ok ? msg : 'Não deu para copiar.'); } };
export const mandar = async (text, url, msg) => { if (navigator.share) try { await navigator.share(url ? { text, url } : { text }); return; } catch (e) { if (e.name === 'AbortError') return; } copiar(url ? text + ' ' + url : text, msg); };
export const barra = (t, extra = '') => `<header class="barra"><button class="redondo" data-a="voltar" aria-label="Voltar">${ic('volta', 28)}</button><h1 class="corta">${t}</h1>${extra}</header>`;
export const bolha = (nome, cor, c = '') => `<span class="av c${+cor || 0} ${c}" aria-hidden="true">${esc([...String(nome).trim()][0]?.toUpperCase() || '?')}</span>`;
export const campo = (id, rot, attrs, dica = '') => `<label class="campo"><span>${rot}</span><input id="${id}" ${attrs}>${dica ? `<small>${dica}</small>` : ''}</label>`;

// Trava o botão enquanto manda, e mostra o erro
let ocupado = false; export const estaOcupado = () => ocupado;
export function formularios(E, aoErro) {
  app.addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, fn = E[f.dataset.f]; if (ocupado || !fn) return; ocupado = true;
    const b = f.querySelector('#salvar') || e.submitter, t = b?.innerHTML; if (b) { b.disabled = true; if (b.id === 'salvar') b.textContent = 'Salvando…'; }
    document.activeElement?.blur();
    try { await fn(f); } catch (x) { const el = f.querySelector('.erro'); if (el) { el.textContent = x.message; el.scrollIntoView({ block: 'nearest' }); } else toast(x.message); aoErro?.(x); } finally { ocupado = false; if (b?.isConnected) { b.disabled = false; b.innerHTML = t; } }
  });
}
export const cliques = A => app.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a]?.(b.dataset); });
