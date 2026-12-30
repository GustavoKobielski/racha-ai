// Peças usadas por todas as telas
import { ic } from './icons.js';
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
  if (typeof body?.password === 'string') body = await (await import('./senha.js')).tranca(path, body, pede);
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
export const bolha = (nome, cor, c = '') => `<span class="av c${+cor || 0} ${c}" aria-hidden="true">${esc([...String(nome).trim()][0]?.toUpperCase() || '?')}</span>`;
export const campo = (id, rot, attrs, dica = '') => `<label class="campo"><span>${rot}</span><input id="${id}" ${attrs}>${dica ? `<small>${dica}</small>` : ''}</label>`;

// Trava o botão enquanto manda, e mostra o erro
let ocupado = false; export const estaOcupado = () => ocupado;
export function formularios(E, aoErro) {
  app.addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, fn = E[f.dataset.f]; if (ocupado || !fn) return; ocupado = true;
    const b = f.querySelector('#salvar') || e.submitter, t = b?.innerHTML; if (b) { b.disabled = true; if (b.id === 'salvar') b.textContent = 'Salvando…'; }
    document.activeElement?.blur();
    try { await fn(f, e.submitter); } catch (x) { const el = f.querySelector('.erro'); if (el) { el.textContent = x.message; el.scrollIntoView({ block: 'nearest' }); } else toast(x.message); aoErro?.(x); } finally { ocupado = false; if (b?.isConnected) { b.disabled = false; b.innerHTML = t; } }
  });
}
export const cliques = A => app.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a]?.(b.dataset); });
