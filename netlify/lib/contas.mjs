import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { Err, C, G, contas, listar, lerTodos, apagaCopias } from './store.mjs';
import { problema, problemaSenha, problemaLogin, arruma, REGRA } from '../../public/texto.js';
import { normalizePix } from '../../public/calc.js';

export const sha = s => createHash('sha256').update(s).digest('hex');
export const rid = n => { const A = 'abcdefghijkmnpqrstuvwxyz23456789'; return [...randomBytes(n)].map(b => A[b % 32]).join(''); };
export const bad = m => { throw new Err(400, m); };
export const texto = (v, regra) => { const p = problema(v, REGRA[regra]); if (p) bad(p); return arruma(v); };
const DIA = 864e5, MIN = 6e4, IDLE = 60 * DIA, MAXS = 180 * DIA, SUDO = 15 * MIN;

// ---- senha: scrypt com custo dentro do recomendado pela OWASP (32 MiB, p=3)
const kdf = promisify(scrypt), CUSTO = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 2 ** 20 };
const hash = async pw => { const s = randomBytes(16).toString('hex'); return { s, h: (await kdf(pw.normalize('NFKC'), s, 32, CUSTO)).toString('hex') }; };
const FALSO = { s: '0'.repeat(32), h: '0'.repeat(64) };
const confere = async (a, pw) => timingSafeEqual(await kdf(String(pw ?? '').slice(0, 128).normalize('NFKC'), a.s, 32, CUSTO), Buffer.from(a.h, 'hex'));
// Só os 5 primeiros caracteres do hash saem daqui; a senha nunca é enviada. Se o serviço cair, segue sem ele.
async function vazou(pw) {
  try {
    const h = createHash('sha1').update(pw).digest('hex').toUpperCase(), r = await fetch('https://api.pwnedpasswords.com/range/' + h.slice(0, 5), { headers: { 'Add-Padding': 'true' }, signal: AbortSignal.timeout(1500) });
    return r.ok && (await r.text()).split('\n').some(l => { const [x, n] = l.trim().split(':'); return x === h.slice(5) && +n > 0; });
  } catch { return false; }
}
async function senhaNova(pw, quem) { const p = problemaSenha(pw, quem); if (p) bad(p); if (await vazou(pw)) bad('Essa senha já apareceu em vazamentos na internet. Escolha outra.'); return hash(pw); }

// ---- limites. Conta a tentativa ANTES de conferir, então disparar várias juntas não ajuda.
export async function limite(nome, max, janela, msg = 'Muitas tentativas. Espere alguns minutos.') {
  let passou; await C.change('lim/' + sha(nome).slice(0, 32), o => { const n = Date.now(); if (!o || o.exp < n) o = { n: 0, exp: n + janela }; passou = o.n >= max; return passou ? null : { ...o, n: o.n + 1 }; });
  if (passou) throw new Err(429, msg);
}
const zera = nome => contas().delete('lim/' + sha(nome).slice(0, 32));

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
export const precisaSenha = u => { if (!u.sudo) throw new Err(403, 'Confirme a sua senha para continuar.', 'senha'); };
export const soAdm = u => { if (u?.role !== 'admin') throw new Err(404, 'Endereço não encontrado.'); };

// ---- contas
export const publico = u => ({ id: u.id, name: u.name, about: u.about, login: u.login, role: u.role, pix: u.pix || null, sudo: !!u.sudo });
export async function cfg() { const c = await C.get('cfg'); return { open: !!c?.open, setup: !c?.admin || !await contas().getMetadata('acc/' + c.admin), c }; }
export async function criaConta(ctx, b, role = 'user', id = rid(10)) {
  const name = texto(b.name, 'conta'), about = texto(b.about, 'sobre'), login = String(b.login || '').trim().toLowerCase(), p = problemaLogin(login); if (p) bad(p);
  const pw = await senhaNova(b.password, { login, nome: name }), u = { id, login, name, about, role, pix: null, at: Date.now(), pw };
  if (!await C.put('login/' + login, { uid: id }, { onlyIfNew: true })) bad('Esse login já está em uso. Escolha outro.');
  try { await C.put('acc/' + id, u, { onlyIfNew: true }); } catch (e) { await contas().delete('login/' + login); throw e; }
  await evento(ctx, 'conta', 'criou a conta', u); return u;
}
export async function primeiroAdm(ctx, b) {
  if (!(await cfg()).setup) throw new Err(404, 'Endereço não encontrado.');
  await limite('setup-' + ctx.ip, 10, 10 * MIN);
  const id = rid(10), t = b.name; texto(t, 'conta'); texto(b.about, 'sobre'); const l = problemaLogin(String(b.login || '').trim().toLowerCase()) || problemaSenha(b.password, { login: b.login, nome: t }); if (l) bad(l);
  // só um pedido vence, mesmo que cheguem dois juntos
  let ok; await C.change('cfg', c => { ok = !c?.admin || Date.now() - c.at > MIN; return ok ? { open: false, ...c, admin: id, at: Date.now() } : null; });
  if (!ok) throw new Err(409, 'O administrador acabou de ser criado em outro aparelho.');
  return criaConta(ctx, b, 'admin', id);
}
export async function entra(ctx, b) {
  const login = String(b.login || '').trim().toLowerCase().slice(0, 40), ip = ctx.ip || 'x', par = `par-${login}-${ip}`;
  await limite('ip-' + ip, 60, 10 * MIN); await limite(par, 6, 10 * MIN); await limite('alvo-' + login, 40, 60 * MIN);
  const uid = /^[a-z0-9._]{3,20}$/.test(login) ? (await C.get('login/' + login))?.uid : null, u = uid ? await C.get('acc/' + uid) : null, vale = u && !u.deleted;
  const ok = await confere(vale ? u.pw : FALSO, b.password); // mesmo tempo de resposta com login que não existe
  if (!vale || !ok) { await evento(ctx, 'erro', `senha errada no login ${login.slice(0, 20)}`, vale ? u : null); throw new Err(401, 'Login ou senha errados.'); }
  if (u.blocked) { await evento(ctx, 'erro', 'tentou entrar com a conta bloqueada', u); throw new Err(403, 'Essa conta está bloqueada. Fale com quem administra o app.'); }
  await zera(par); await evento(ctx, 'entrada', 'entrou', u); return u;
}
export async function confirma(ctx, u, pw) {
  await limite('conf-' + u.id, 8, 10 * MIN);
  if (!await confere(u.pw, pw)) { await evento(ctx, 'erro', 'errou a senha na confirmação', u); throw new Err(401, 'Senha errada.', 'errada'); }
  await C.change(u.key, s => s && { ...s, sudo: Date.now() + SUDO });
}
export async function trocaSenha(ctx, u, nova) {
  const pw = await senhaNova(nova, { login: u.login, nome: u.name }); await C.change('acc/' + u.id, a => ({ ...a, pw })); await derruba(u.id);
  for (const [k, r] of await lerTodos(contas, await listar(contas, 'reset/'))) if (r.uid === u.id) await contas().delete(k);
  await evento(ctx, 'senha', 'trocou a senha', u);
}
export async function novoReset(uid) { const t = rid(26); await C.put('reset/' + sha(t), { uid, exp: Date.now() + DIA }); return t; }
export async function doReset(t) { const r = /^[a-z2-9]{26}$/.test(t || '') ? await C.get('reset/' + sha(t)) : null, u = r && r.exp > Date.now() ? await C.get('acc/' + r.uid) : null; if (!u || u.deleted || u.blocked) throw new Err(404, 'Esse link de senha não vale mais. Peça outro para quem administra o app.'); return u; }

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
  await derruba(u.id); await contas().delete('login/' + u.login); await apagaCopias(`contas/acc/${u.id}/`);
  await C.put('acc/' + u.id, { id: u.id, deleted: Date.now() }); await evento(ctx, 'conta', `conta ${u.login} apagada${por ? ' por ' + por.name : ''}`);
}
