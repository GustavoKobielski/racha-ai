import { randomBytes, createHash } from 'node:crypto';
import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server';
import { Err, C, G, contas, listar, lerTodos, apagaCopias } from './store.mjs';
import { problema, problemaEmail, arruma, REGRA } from '../../public/texto.js';
import { normalizePix } from '../../public/calc.js';

export const sha = s => createHash('sha256').update(s).digest('hex');
export const rid = n => { const A = 'abcdefghijkmnpqrstuvwxyz23456789'; return [...randomBytes(n)].map(b => A[b % 32]).join(''); };
export const bad = m => { throw new Err(400, m); };
export const texto = (v, regra) => { const p = problema(v, REGRA[regra]); if (p) bad(p); return arruma(v); };
const DIA = 864e5, MIN = 6e4, IDLE = 60 * DIA, MAXS = 180 * DIA, SUDO = 15 * MIN;

// ---- sem senha. A pessoa entra com a chave de acesso do aparelho (Face ID, digital ou bloqueio
// de tela). Aqui fica só a chave pública: se este banco vazasse, não serviria para entrar.
const RP = 'Racha Aí', b64 = b => Buffer.from(b).toString('base64url');
export const email = v => { v = String(v ?? '').trim().toLowerCase(); const p = problemaEmail(v); if (p) bad(p); return v; };
const ekey = m => 'mail/' + sha(m);
const desafio = async (uid, c) => { const id = rid(20); await C.put('chal/' + id, { uid, c, exp: Date.now() + 5 * MIN }); return id; };
async function gasta(id, uid) { // cada desafio vale uma vez
  const k = 'chal/' + (/^[a-z2-9]{20}$/.test(id || '') ? id : 'x'); let r; await C.change(k, o => { r = o && !o.usado && o.exp > Date.now() ? o : null; return r ? { ...o, usado: true } : null; });
  if (!r || r.uid !== uid) throw new Err(400, 'Demorou demais. Tente de novo.'); return r.c;
}
export async function chaveNova(ctx, u) {
  if (u.keys?.length) precisaConfirmar(u);
  const o = await generateRegistrationOptions({ rpName: RP, rpID: ctx.url.hostname, userName: u.email, userDisplayName: u.name, userID: new TextEncoder().encode(u.id), attestationType: 'none', excludeCredentials: (u.keys || []).map(k => ({ id: k.id, transports: k.transports })), authenticatorSelection: { residentKey: 'required', userVerification: 'required' } });
  return { cid: await desafio('n-' + u.id, o.challenge), options: o };
}
export async function guardaChave(ctx, u, b) {
  if (u.keys?.length) precisaConfirmar(u);
  const c = await gasta(b.cid, 'n-' + u.id); let v; try { v = await verifyRegistrationResponse({ response: b.cred, expectedChallenge: c, expectedOrigin: ctx.url.origin, expectedRPID: ctx.url.hostname, requireUserVerification: true }); } catch (e) { console.warn('chave', e?.message); }
  if (!v?.verified) bad('Não deu para ativar neste aparelho. Tente de novo.');
  const k = v.registrationInfo.credential, novo = { id: k.id, pk: b64(k.publicKey), counter: k.counter, transports: k.transports, de: aparelho(ctx.req), at: Date.now() };
  await C.change('acc/' + u.id, a => ({ ...a, keys: [...(a.keys || []).filter(x => x.id !== k.id), novo].slice(-10) })); await marcaConfirmado(u); await evento(ctx, 'chave', 'ativou o acesso por Face ID ou digital', u);
}
// options sem lista de chaves: a resposta é igual para qualquer pessoa, então não revela quem tem conta
export async function pedeChave(ctx, u) { const o = await generateAuthenticationOptions({ rpID: ctx.url.hostname, userVerification: 'required', ...(u && { allowCredentials: (u.keys || []).map(k => ({ id: k.id, transports: k.transports })) }) }); return { cid: await desafio(u ? 'c-' + u.id : 'entrar', o.challenge), options: o }; }
async function confereChave(ctx, b, quem, so) {
  const c = await gasta(b.cid, quem), h = b.cred?.response?.userHandle, uid = so || (typeof h === 'string' ? Buffer.from(h, 'base64url').toString() : ''), u = /^[a-z2-9]{10}$/.test(uid) ? await C.get('acc/' + uid) : null, k = u && !u.deleted && u.keys?.find(x => x.id === b.cred?.id); let v;
  if (k) try { v = await verifyAuthenticationResponse({ response: b.cred, expectedChallenge: c, expectedOrigin: ctx.url.origin, expectedRPID: ctx.url.hostname, requireUserVerification: true, credential: { id: k.id, publicKey: Buffer.from(k.pk, 'base64url'), counter: k.counter, transports: k.transports } }); } catch (e) { console.warn('chave', e?.message); }
  if (!v?.verified) { await evento(ctx, 'erro', 'tentou entrar com uma chave que não vale', k ? u : null); throw new Err(401, 'Essa chave de acesso não vale mais. Peça um link de acesso.'); }
  if (v.authenticationInfo.newCounter !== k.counter) await C.change('acc/' + u.id, a => ({ ...a, keys: a.keys.map(x => x.id === k.id ? { ...x, counter: v.authenticationInfo.newCounter } : x) }));
  return u;
}

// ---- limites. Conta a tentativa ANTES de conferir, então disparar várias juntas não ajuda.
export async function limite(nome, max, janela, msg = 'Muitas tentativas. Espere alguns minutos.') {
  let passou; await C.change('lim/' + sha(nome).slice(0, 32), o => { const n = Date.now(); if (!o || o.exp < n) o = { n: 0, exp: n + janela }; passou = o.n >= max; return passou ? null : { ...o, n: o.n + 1 }; });
  if (passou) throw new Err(429, msg);
}

// ---- registro de segurança (o endereço de internet é guardado pela metade)
const aparelho = req => { const u = req.headers.get('user-agent') || ''; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Macintosh/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'Outro aparelho'; };
const ipMeio = ip => String(ip || '').includes(':') ? ip.split(':').slice(0, 3).join(':') + ':…' : String(ip || '').split('.').slice(0, 2).join('.') + '.x.x';
export const evento = (ctx, tipo, txt, u) => contas().setJSON(`log/${String(9e15 - Date.now()).padStart(16, '0')}-${rid(4)}`, { t: Date.now(), tipo, txt, uid: u?.id || null, quem: u?.name || null, de: aparelho(ctx.req), ip: ipMeio(ctx.ip) }).catch(e => console.error('log', e?.message));

// ---- sessões
const NOME = '__Host-racha';
export const cookie = (v, age = MAXS / 1000) => ({ 'set-cookie': `${NOME}=${v}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict` });
export async function sessao(ctx, u) {
  const tok = randomBytes(32).toString('hex'), n = Date.now();
  await C.put(`sess/${u.id}/${sha(tok)}`, { at: n, seen: n, exp: n + IDLE, sudo: n + SUDO, de: aparelho(ctx.req) }, { onlyIfNew: true });
  const ks = await lerTodos(contas, await listar(contas, `sess/${u.id}/`)); // no máximo 10 aparelhos
  for (const [k] of ks.sort((a, b) => b[1].seen - a[1].seen).slice(10)) await contas().delete(k);
  return cookie(`${u.id}.${tok}`);
}
export async function quem(req) {
  const raw = (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(NOME + '='))?.slice(NOME.length + 1) || '';
  const [uid, tok] = raw.split('.'); if (!/^[a-z2-9]{10}$/.test(uid) || !/^[0-9a-f]{64}$/.test(tok || '')) return null;
  const key = `sess/${uid}/${sha(tok)}`, [s, u] = await Promise.all([C.get(key), C.get('acc/' + uid)]), n = Date.now();
  if (!s || !u || u.deleted || u.blocked || s.exp < n || s.at + MAXS < n) return null;
  if (n - s.seen > DIA / 2) await C.change(key, x => x && { ...x, seen: n, exp: n + IDLE });
  return { ...u, key, sudo: s.sudo > n };
}
export const derruba = async (uid, menos) => { for (const k of await listar(contas, `sess/${uid}/`)) if (k !== menos) await contas().delete(k); };
// Ação sensível: confirma de novo com o rosto ou a digital. Sem chave ainda, pede para ativar.
export const precisaConfirmar = u => { if (!u.sudo) throw new Err(403, 'Confirme que é você para continuar.', u.keys?.length ? 'confirmar' : 'semchave'); };
const marcaConfirmado = u => C.change(u.key, s => s && { ...s, sudo: Date.now() + SUDO });
export const soAdm = u => { if (u?.role !== 'admin') throw new Err(404, 'Endereço não encontrado.'); };

// ---- contas
export const publico = u => ({ id: u.id, name: u.name, about: u.about, email: u.email, role: u.role, pix: u.pix || null, rec: !!u.rec, keys: (u.keys || []).map(k => ({ id: k.id, de: k.de, at: k.at })) });
export async function cfg() { const c = await C.get('cfg'); return { open: !!c?.open, setup: !c?.admin || !await contas().getMetadata('acc/' + c.admin), c }; }
export async function criaConta(ctx, b, role = 'user', id = rid(10)) {
  const name = texto(b.name, 'conta'), about = texto(b.about, 'sobre'), mail = email(b.email), u = { id, email: mail, name, about, role, pix: null, keys: [], at: Date.now() };
  if (!await C.put(ekey(mail), { uid: id }, { onlyIfNew: true })) bad('Esse e-mail já tem conta. Entre com ela.');
  try { await C.put('acc/' + id, u, { onlyIfNew: true }); } catch (e) { await contas().delete(ekey(mail)); throw e; }
  await evento(ctx, 'conta', 'criou a conta', u); return u;
}
export async function trocaDados(ctx, u, b) {
  const name = texto(b.name, 'conta'), about = texto(b.about, 'sobre'), mail = email(b.email ?? u.email);
  if (mail !== u.email) { precisaConfirmar(u); if (!await C.put(ekey(mail), { uid: u.id }, { onlyIfNew: true })) bad('Esse e-mail já está em uso.'); }
  if (mail !== u.email || name !== u.name || about !== u.about) await C.change('acc/' + u.id, a => ({ ...a, name, about, email: mail }));
  if (mail !== u.email) { await contas().delete(ekey(u.email)); await evento(ctx, 'conta', 'trocou o e-mail', u); }
}
export async function primeiroAdm(ctx, b) {
  if (!(await cfg()).setup) throw new Err(404, 'Endereço não encontrado.');
  await limite('setup-' + ctx.ip, 10, 10 * MIN);
  const id = rid(10); texto(b.name, 'conta'); texto(b.about, 'sobre'); email(b.email);
  // só um pedido vence, mesmo que cheguem dois juntos
  let ok; await C.change('cfg', c => { ok = !c?.admin || Date.now() - c.at > MIN; return ok ? { open: false, ...c, admin: id, at: Date.now() } : null; });
  if (!ok) throw new Err(409, 'O administrador acabou de ser criado em outro aparelho.');
  return criaConta(ctx, b, 'admin', id);
}
const podeEntrar = async (ctx, u) => { if (u.blocked) { await evento(ctx, 'erro', 'tentou entrar com a conta bloqueada', u); throw new Err(403, 'Essa conta está bloqueada. Fale com quem administra o app.'); } await evento(ctx, 'entrada', 'entrou', u); return u; };
export async function entra(ctx, b) { await limite('ip-' + ctx.ip, 60, 10 * MIN); return podeEntrar(ctx, await confereChave(ctx, b, 'entrar')); }
export async function confirma(ctx, u, b) { await limite('conf-' + u.id, 15, 10 * MIN); await confereChave(ctx, b, 'c-' + u.id, u.id); await marcaConfirmado(u); }
export async function tiraChave(ctx, u, id) { precisaConfirmar(u); await C.change('acc/' + u.id, a => ({ ...a, keys: (a.keys || []).filter(k => k.id !== id) })); await evento(ctx, 'chave', 'removeu um acesso por Face ID ou digital', u); }

// Link de acesso: quem administra manda para a pessoa quando ela troca de celular. 24 h, uso único.
export async function novoLink(uid) { const t = rid(26); await C.put('link/' + sha(t), { uid, exp: Date.now() + DIA }); return t; }
const linkMorto = () => { throw new Err(404, 'Esse link de acesso não vale mais. Peça outro para quem administra o app.'); };
export async function verLink(t) { const r = /^[a-z2-9]{26}$/.test(t || '') ? await C.get('link/' + sha(t)) : null, u = r && !r.usado && r.exp > Date.now() ? await C.get('acc/' + r.uid) : null; return !u || u.deleted || u.blocked ? linkMorto() : u; }
export async function usaLink(ctx, t) { const u = await verLink(t); let ok; await C.change('link/' + sha(t), r => { ok = r && !r.usado; return ok ? { ...r, usado: Date.now() } : null; }); if (!ok) linkMorto(); await C.change('acc/' + u.id, a => a.pede ? { ...a, pede: null } : null); await evento(ctx, 'entrada', 'entrou com link de acesso', u); return u; }
// "Pedir acesso": só acende um aviso no painel. A resposta é igual exista ou não a conta.
export async function pedeAcesso(ctx, m) {
  m = email(m); await limite('pede-' + ctx.ip, 10, 60 * MIN); await limite('pedem-' + m, 5, 60 * MIN);
  const i = await C.get(ekey(m)); if (i) { const u = await C.change('acc/' + i.uid, a => a.deleted || a.blocked ? null : { ...a, pede: Date.now() }); await evento(ctx, 'pedido', 'pediu um link de acesso', u); }
}
// Código de recuperação: a saída de quem administra se perder o aparelho
export async function novoCodigo(ctx, u) { const c = rid(20); await C.change('acc/' + u.id, a => ({ ...a, rec: sha(c) })); await evento(ctx, 'chave', 'gerou um código de recuperação', u); return c.match(/.{5}/g).join('-'); }
export async function recupera(ctx, b) {
  const m = email(b.email); await limite('rec-' + ctx.ip, 8, 60 * MIN); // limite só por endereço: por e-mail, um estranho travaria a volta do dono
 
  const i = await C.get(ekey(m)), h = sha(String(b.code || '').toLowerCase().replace(/[^a-z0-9]/g, '')); let u = null;
  if (i) await C.change('acc/' + i.uid, a => { if (!a.rec || a.rec !== h || a.deleted) return null; u = a; return { ...a, rec: null }; });
  if (!u) { await evento(ctx, 'erro', 'errou o código de recuperação', i ? await C.get('acc/' + i.uid) : null); throw new Err(401, 'E-mail ou código errados.'); }
  return podeEntrar(ctx, u);
}

export const grupos = async uid => (await lerTodos(contas, await listar(contas, `mem/${uid}/`))).filter(([, m]) => !m.left).map(([k, m]) => ({ gid: k.split('/')[2], mid: m.mid }));
const nota = (o, by, txt) => { o.log = [{ t: Date.now(), by, txt }, ...(o.log || [])].slice(0, 80); return o; };
export async function salvaPix(ctx, u, b) {
  let pix = null;
  if (String(b.key || '').trim()) { const key = normalizePix(b.type, b.key); if (!key) bad('Essa chave Pix não parece válida. Confira o tipo e os números.'); pix = { type: b.type, key, name: texto(b.name, 'conta') }; }
  if (JSON.stringify(pix) === JSON.stringify(u.pix || null)) return;
  await C.change('acc/' + u.id, a => ({ ...a, pix, pixAt: Date.now() }));
  for (const g of await grupos(u.id)) await G.change(`${g.gid}/m/${g.mid}`, m => m?.uid === u.id ? nota({ ...m, pix, pixAt: Date.now() }, g.mid, pix ? 'trocou a própria chave Pix' : 'removeu a própria chave Pix') : null);
  await evento(ctx, 'pix', pix ? 'trocou a chave Pix' : 'removeu a chave Pix', u);
}
export async function apagaConta(ctx, u, por) {
  if (u.role === 'admin') bad('A conta de administrador não pode ser apagada. Passe a administração antes.');
  const gs = await grupos(u.id);
  for (const g of gs) { const m = await G.get(g.gid + '/meta'); if (m?.admin === g.mid) bad(`${u.name} administra o grupo ${m.name}. Passe a administração desse grupo antes.`); }
  for (const g of gs) { const k = `${g.gid}/m/${g.mid}`; await apagaCopias(k + '/'); await G.change(k, m => m && nota({ ...m, uid: null, pix: null, pixAt: null }, g.mid, 'apagou a conta')); await C.change(`mem/${u.id}/${g.gid}`, x => ({ ...x, left: Date.now() })); }
  await derruba(u.id); await contas().delete(ekey(u.email)); await apagaCopias(`contas/acc/${u.id}/`);
  await C.put('acc/' + u.id, { id: u.id, deleted: Date.now() }); await evento(ctx, 'conta', `conta ${u.email} apagada${por ? ' por ' + por.name : ''}`);
}
