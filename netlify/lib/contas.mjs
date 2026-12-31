import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { Err, C, G, live, contas, saved, listar, lerTodos, apagaCopias, apagaFoto } from './store.mjs';
import { problema, problemaEmail, problemaSenha, arruma, REGRA } from '../../public/texto.js';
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
const VAZOU = 'Essa senha já apareceu em vazamentos na internet. Escolha outra.';
async function senhaNova(pw, quem) { const p = problemaSenha(pw, quem); if (p) bad(p); if (await vazou(pw)) bad(VAZOU); return hash(pw); }

export const email = v => { v = String(v ?? '').trim().toLowerCase(); const p = problemaEmail(v); if (p) bad(p); return v; };
const ekey = m => 'mail/' + sha(m);

// ---- limites. Conta a tentativa ANTES de conferir, então disparar várias juntas não ajuda.
// `partes` espalha o contador: numa festa, 60 pessoas no mesmo wi-fi não brigam pelo mesmo registro.
export async function limite(nome, max, janela, msg = 'Muitas tentativas. Espere alguns minutos.', partes = 1) {
  if (partes > 1) { nome += '#' + Math.floor(Math.random() * partes); max = Math.ceil(max / partes); }
  let passou; await C.change('lim/' + sha(nome).slice(0, 32), o => { const n = Date.now(); if (!o || o.exp < n) o = { n: 0, exp: n + janela }; passou = o.n >= max; return passou ? null : { ...o, n: o.n + 1 }; });
  if (passou) throw new Err(429, msg);
}

const zera = nome => contas().delete('lim/' + sha(nome).slice(0, 32));

// ---- registro de segurança (o endereço de internet é guardado pela metade)
const aparelho = req => { const u = req.headers.get('user-agent') || ''; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Macintosh/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'Outro aparelho'; };
// IPv6: uma casa recebe trilhões de endereços, então o limite vale para a rede (/64), não para o endereço
export const rede = ip => { ip = String(ip || 'x').toLowerCase(); if (!ip.includes(':')) return ip; if (/^::ffff:\d+\./.test(ip)) return ip.slice(7); const [a, b] = ip.split('::'), x = a ? a.split(':') : [], y = b ? b.split(':') : []; const t = b === undefined ? x : [...x, ...Array(Math.max(0, 8 - x.length - y.length)).fill('0'), ...y]; return t.slice(0, 4).map(h => h.replace(/^0+(?=.)/, '')).join(':') + '::'; };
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
export const precisaConfirmar = u => { if (!u.sudo) throw new Err(403, 'Confirme a sua senha para continuar.', 'senha'); };
export const soAdm = u => { if (u?.role !== 'admin') throw new Err(404, 'Endereço não encontrado.'); };

// ---- contas
export const publico = u => ({ id: u.id, name: u.name, about: u.about, email: u.email, role: u.role, pix: u.pix || null, rec: !!u.rec, foto: u.foto || null });
// Se o registro do administrador sumir mas existir cópia no backup, o "primeiro acesso" continua fechado:
// senão, numa falha dos dados, o primeiro estranho a abrir o site viraria administrador.
export async function cfg() { const c = await C.get('cfg'), tem = c?.admin && (await contas().getMetadata('acc/' + c.admin) || (await listar(saved, `contas/acc/${c.admin}/`)).length); return { open: !!c?.open, setup: !tem, c }; }
export async function criaConta(ctx, b, role = 'user', id = rid(10)) {
  const name = texto(b.name, 'conta'), about = texto(b.about, 'sobre'), mail = email(b.email), pw = await senhaNova(b.password, { email: mail, nome: name }), u = { id, email: mail, name, about, role, pix: null, at: Date.now(), pw };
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
  const id = rid(10); texto(b.name, 'conta'); texto(b.about, 'sobre'); const ps = problemaSenha(b.password, { email: email(b.email), nome: b.name }); if (ps) bad(ps);
  // só um pedido vence, mesmo que cheguem dois juntos
  let ok; await C.change('cfg', c => { ok = !c?.admin || Date.now() - c.at > MIN; return ok ? { open: false, ...c, admin: id, at: Date.now() } : null; });
  if (!ok) throw new Err(409, 'O administrador acabou de ser criado em outro aparelho.');
  return criaConta(ctx, b, 'admin', id);
}
const liberado = async (ctx, u) => { if (u.blocked) { await evento(ctx, 'erro', 'tentou entrar com a conta bloqueada', u); throw new Err(403, 'Essa conta está bloqueada. Fale com quem administra o app.'); } await evento(ctx, 'entrada', 'entrou', u); return u; };
export async function entra(ctx, b) {
  const m = String(b.email || '').trim().toLowerCase().slice(0, 254), par = `par-${m}-${ctx.ip}`;
  await limite('ip-' + ctx.ip, 160, 10 * MIN, undefined, 8); await limite(par, 6, 10 * MIN); await limite('alvo-' + m, 40, 60 * MIN);
  const uid = problemaEmail(m) ? null : (await C.get(ekey(m)))?.uid, u = uid ? await C.get('acc/' + uid) : null, vale = u && !u.deleted;
  const ok = await confere(vale ? u.pw : FALSO, b.password); // mesmo tempo de resposta com e-mail que não existe
  if (!vale || !ok) { await evento(ctx, 'erro', 'errou a senha', vale ? u : null); throw new Err(401, 'E-mail ou senha errados.'); }
  await zera(par); return liberado(ctx, u);
}
export async function confirma(ctx, u, pw) {
  await limite('conf-' + u.id, 8, 10 * MIN);
  if (!await confere(u.pw, pw)) { await evento(ctx, 'erro', 'errou a senha na confirmação', u); throw new Err(401, 'Senha errada.', 'errada'); }
  await C.change(u.key, s => s && { ...s, sudo: Date.now() + SUDO });
}
export async function trocaSenha(ctx, u, nova) {
  const pw = await senhaNova(nova, { email: u.email, nome: u.name }); await C.change('acc/' + u.id, a => ({ ...a, pw, pede: null })); await derruba(u.id);
  for (const [k, r] of await lerTodos(contas, await listar(contas, 'link/'))) if (r.uid === u.id) await contas().delete(k);
  await evento(ctx, 'senha', 'trocou a senha', u);
}

// Link de senha nova: quem administra manda para a pessoa que esqueceu. 24 h, uso único.
export async function novoLink(uid) { const t = rid(26); await C.put('link/' + sha(t), { uid, exp: Date.now() + DIA }); return t; }
const linkMorto = () => { throw new Err(404, 'Esse link não vale mais. Peça outro para quem administra o app.'); };
export async function verLink(t) { const r = /^[a-z2-9]{26}$/.test(t || '') ? await C.get('link/' + sha(t)) : null, u = r && !r.usado && r.exp > Date.now() ? await C.get('acc/' + r.uid) : null; return !u || u.deleted || u.blocked ? linkMorto() : u; }
export async function usaLink(ctx, t, nova) {
  const u = await verLink(t), p = problemaSenha(nova, { email: u.email, nome: u.name }); if (p) bad(p); if (await vazou(nova)) bad(VAZOU); // senha ruim não gasta o link
  let ok; await C.change('link/' + sha(t), r => { ok = r && !r.usado; return ok ? { ...r, usado: Date.now() } : null; }); if (!ok) linkMorto();
  await trocaSenha(ctx, u, nova); return u;
}
// "Esqueci a senha": só acende um aviso no painel. A resposta é igual exista ou não a conta.
export async function pedeAcesso(ctx, m) {
  m = email(m); await limite('pede-' + ctx.ip, 10, 60 * MIN); await limite('pedem-' + m, 5, 60 * MIN);
  const i = await C.get(ekey(m)); if (i) { const u = await C.change('acc/' + i.uid, a => a.deleted || a.blocked ? null : { ...a, pede: Date.now() }); await evento(ctx, 'pedido', 'esqueceu a senha e pediu um link', u); }
}
// Código de recuperação: a saída de quem administra se esquecer a senha
export async function novoCodigo(ctx, u) { const c = rid(20); await C.change('acc/' + u.id, a => ({ ...a, rec: sha(c) })); await evento(ctx, 'senha', 'gerou um código de recuperação', u); return c.match(/.{5}/g).join('-'); }
export async function recupera(ctx, b) {
  const m = email(b.email); await limite('rec-' + ctx.ip, 8, 60 * MIN); // limite só por endereço: por e-mail, um estranho travaria a volta do dono
 
  const i = await C.get(ekey(m)), h = sha(String(b.code || '').toLowerCase().replace(/[^a-z0-9]/g, '')); let u = null;
  if (i) await C.change('acc/' + i.uid, a => { if (!a.rec || a.rec !== h || a.deleted) return null; u = a; return { ...a, rec: null }; });
  if (!u) { await evento(ctx, 'erro', 'errou o código de recuperação', i ? await C.get('acc/' + i.uid) : null); throw new Err(401, 'E-mail ou código errados.'); }
  return liberado(ctx, u);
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
// Foto de perfil: aparece nos grupos em que a pessoa está. Trocar ou tirar apaga a antiga de verdade.
export async function salvaFoto(ctx, u, foto) {
  const velha = u.foto; await C.change('acc/' + u.id, a => ({ ...a, foto }));
  for (const g of await grupos(u.id)) await G.change(`${g.gid}/m/${g.mid}`, m => m?.uid === u.id ? { ...m, foto } : null);
  if (velha && velha !== foto) await apagaFoto('perfil/' + velha);
}
export async function apagaConta(ctx, u, por) {
  if (u.role === 'admin') bad('A conta de administrador não pode ser apagada. Passe a administração antes.');
  const gs = await grupos(u.id);
  for (const g of gs) { const m = await G.get(g.gid + '/meta'); if (m?.admin === g.mid) bad(`${u.name} administra o grupo ${m.name}. Passe a administração desse grupo antes.`); }
  for (const g of gs) { const k = `${g.gid}/m/${g.mid}`; await apagaCopias(k + '/'); await G.change(k, m => m && nota({ ...m, uid: null, pix: null, pixAt: null, foto: null }, g.mid, 'apagou a conta')); await C.change(`mem/${u.id}/${g.gid}`, x => ({ ...x, left: Date.now() })); }
  for (const g of gs) for (const [k, f] of await lerTodos(live, await listar(live, `${g.gid}/f/`))) if (f.by === g.mid && !f.del) { await G.change(k, x => ({ id: x.id, by: x.by, at: x.at, del: Date.now() })); for (const i of [f.id, f.id + '-m']) await apagaFoto(`${g.gid}/${i}`); }
  if (u.foto) await apagaFoto('perfil/' + u.foto); await derruba(u.id); await contas().delete(ekey(u.email)); await apagaCopias(`contas/acc/${u.id}/`);
  await C.put('acc/' + u.id, { id: u.id, deleted: Date.now() }); await evento(ctx, 'conta', `uma conta foi apagada${por ? ' por ' + por.name : ''}`);
}
