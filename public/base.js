// Peças usadas por todas as telas
import { ic } from './icons.js';
export const app = document.getElementById('app'), $ = s => app.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"'`]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' })[c]);
export const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }, limpa(tudo) { try { for (const k of Object.keys(localStorage)) if (k.startsWith('racha_') && (tudo || !k.startsWith('racha_fila_'))) localStorage.removeItem(k); } catch {} }, // o que espera internet só sai se a pessoa mandar
  fila() { try { return Object.keys(localStorage).some(k => k.startsWith('racha_fila_')); } catch { return false; } } };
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
// Ação sensível: o servidor pede, a pessoa confirma com o rosto ou a digital, e o pedido é repetido
export async function api(path, body) {
  try { return await pede(path, body); }
  catch (e) { if (e.code === 'confirmar') await confirmaRosto(); else if (e.code === 'semchave') { if (!await ofereceChave(true)) throw new Error('Nada foi alterado.'); } else throw e; return pede(path, body); }
}

let tt; export function toast(msg, acao, fn) {
  const t = document.getElementById('toast'); clearTimeout(tt); t.innerHTML = `<div><span></span>${acao ? '<button></button>' : ''}</div>`; t.querySelector('span').textContent = msg;
  if (acao) { const b = t.querySelector('button'); b.textContent = acao; b.onclick = () => { t.innerHTML = ''; fn(); }; } tt = setTimeout(() => t.innerHTML = '', acao ? 9000 : 4500);
}
// Janela de pergunta. Resolve com true/false. `acao` roda dentro do toque, que é quando o celular deixa abrir o Face ID.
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

// ---- chave de acesso do aparelho (Face ID, digital, bloqueio de tela)
export const rostoAqui = () => store.get('rosto_aqui', 0); // este aparelho já entra sozinho?
export const temChave = () => !!(window.PublicKeyCredential && navigator.credentials?.create);
const UA = navigator.userAgent; export const ROSTO = /iPhone|iPad/.test(UA) ? 'Face ID' : /Android/.test(UA) ? 'digital ou rosto' : 'bloqueio do aparelho';
const paraB = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), deB = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const cancelou = e => { const ja = e?.name === 'InvalidStateError'; throw Object.assign(new Error(ja ? 'Este aparelho já está ativado. Saia e entre de novo para continuar.' : 'Não foi confirmado. Tente de novo.'), { ja }); };
const lista = l => l?.map(c => ({ ...c, id: paraB(c.id) }));
async function criaChave(o) {
  const c = await navigator.credentials.create({ publicKey: { ...o, challenge: paraB(o.challenge), user: { ...o.user, id: paraB(o.user.id) }, excludeCredentials: lista(o.excludeCredentials) } }).catch(cancelou), r = c.response;
  return { id: c.id, rawId: deB(c.rawId), type: c.type, clientExtensionResults: {}, authenticatorAttachment: c.authenticatorAttachment || undefined, response: { clientDataJSON: deB(r.clientDataJSON), attestationObject: deB(r.attestationObject), transports: r.getTransports?.() || [] } };
}
export async function usaChave(o) {
  const c = await navigator.credentials.get({ publicKey: { ...o, challenge: paraB(o.challenge), allowCredentials: lista(o.allowCredentials) } }).catch(cancelou), r = c.response;
  return { id: c.id, rawId: deB(c.rawId), type: c.type, clientExtensionResults: {}, authenticatorAttachment: c.authenticatorAttachment || undefined, response: { clientDataJSON: deB(r.clientDataJSON), authenticatorData: deB(r.authenticatorData), signature: deB(r.signature), userHandle: r.userHandle ? deB(r.userHandle) : undefined } };
}
let pedindo = null;
const confirmaRosto = () => pedindo ||= (async () => {
  const b = await pede('auth/pk/begin', { sudo: true });
  if (!await janela({ titulo: 'Confirme que é você', texto: `Use o ${ROSTO} para continuar. Vale por 15 minutos.`, sim: 'Confirmar' }, async () => { const cred = await usaChave(b.options); await pede('auth/pk/sudo', { cid: b.cid, cred }).catch(e => { throw new Error(e.message); }); })) throw new Error('Nada foi alterado.');
})().finally(() => pedindo = null);
// Liga o Face ID neste aparelho. Devolve true se ativou.
export async function ofereceChave(precisa) {
  if (!temChave()) { if (precisa) throw new Error('Este navegador não tem Face ID nem digital. Peça um link de acesso novo e faça isso logo depois de entrar.'); return false; }
  const b = await pede('auth/pk/new-begin', {});
  return janela({ titulo: `Ativar ${ROSTO}`, texto: precisa ? 'Para mexer nisso, o app precisa ter certeza de que é você. É só uma vez por aparelho.' : 'Da próxima vez você entra sem senha, só confirmando no celular. Também protege o seu Pix.', sim: 'Ativar', nao: 'Agora não' }, async () => { let cred; try { cred = await criaChave(b.options); } catch (e) { if (!e.ja) throw e; store.set('rosto_aqui', 1); if (precisa) throw e; return; } await pede('auth/pk/new', { cid: b.cid, cred }); store.set('rosto_aqui', 1); });
}
export function mostraCodigo(code) {
  const e = document.createElement('div'); e.innerHTML = '<p class="codigo"></p><button type="button" class="btn cheio">Copiar código</button>'; e.querySelector('p').textContent = code; e.querySelector('button').onclick = () => copiar(code, 'Código copiado.');
  return janela({ titulo: 'Guarde este código', texto: 'Se você perder o celular, é ele que devolve a sua conta de administrador. Salve nas suas notas: ele não aparece de novo.', sim: 'Já guardei', nao: '', extra: e });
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
