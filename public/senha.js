// A senha nunca sai do aparelho. Aqui ela vira uma chave (scrypt, 32 MiB, p=3) e só a chave vai para o servidor,
// que guarda apenas a impressão digital dela. Quem roubasse o banco teria que refazer esta conta a cada palpite.
import { problemaSenha } from './texto.js';
const CUSTO = { N: 2 ** 15, r: 8, p: 3, dkLen: 32 }, enc = new TextEncoder(), hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const deriva = async (pw, s) => hex(await (await import('./scrypt.js')).scryptAsync(enc.encode(String(pw).slice(0, 128).normalize('NFKC')), enc.encode(s), CUSTO));
// Só os 5 primeiros caracteres da impressão digital saem daqui. Se o serviço cair, segue sem ele.
async function vazou(pw) {
  try {
    const h = hex(new Uint8Array(await crypto.subtle.digest('SHA-1', enc.encode(pw)))).toUpperCase(), r = await fetch('https://api.pwnedpasswords.com/range/' + h.slice(0, 5), { headers: { 'Add-Padding': 'true' }, signal: AbortSignal.timeout(2000), referrerPolicy: 'no-referrer' });
    return r.ok && (await r.text()).split('\n').some(l => { const [x, n] = l.trim().split(':'); return x === h.slice(5) && +n > 0; });
  } catch { return false; }
}
export async function tranca(rota, { password, dono, ...b }, pede) {
  if (rota === 'auth/login' || rota === 'auth/confirm') { const { s } = await pede('auth/sal', rota === 'auth/login' ? { email: b.email } : {}); return { ...b, chave: await deriva(password, s) }; }
  const p = problemaSenha(password, dono || { email: b.email, nome: b.name }); if (p) throw new Error(p);
  if (await vazou(password)) throw new Error('Essa senha já apareceu em vazamentos na internet. Escolha outra.');
  const s = hex(crypto.getRandomValues(new Uint8Array(16))); return { ...b, senha: { s, k: await deriva(password, s) } };
}
