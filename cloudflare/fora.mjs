// Cópia diária FORA da Cloudflare, num repositório privado do GitHub, trancada com uma chave que só o dono tem.
import { env } from 'cloudflare:workers';
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
export async function copiaFora(dia) {
  if (!env.BACKUP_TOKEN || !env.BACKUP_REPO || !env.BACKUP_CHAVE) return 'desligada';
  // sessão, link de senha, tentativas e registro de acesso ficam de fora
  const { results } = await env.DB.prepare("SELECT loja, chave, valor FROM registros WHERE loja = 'racha' OR chave = 'cfg' OR chave LIKE 'acc/%' OR chave LIKE 'mem/%' OR chave LIKE 'mail/%' ORDER BY loja, chave").all();
  const zip = new Uint8Array(await new Response(new Blob([JSON.stringify({ dia, registros: results })]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  const k = await crypto.subtle.importKey('raw', Uint8Array.from(env.BACKUP_CHAVE.match(/../g), h => parseInt(h, 16)), 'AES-GCM', false, ['encrypt']), iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, zip)), tudo = new Uint8Array(12 + c.length); tudo.set(iv); tudo.set(c, 12);
  const r = await fetch(`${env.BACKUP_API || 'https://api.github.com'}/repos/${env.BACKUP_REPO}/contents/${dia}-${Date.now()}.bin`, { method: 'PUT', headers: { authorization: 'Bearer ' + env.BACKUP_TOKEN, accept: 'application/vnd.github+json', 'user-agent': 'racha-backup', 'content-type': 'application/json' }, body: JSON.stringify({ message: 'cópia ' + dia, content: b64(tudo) }) });
  if (!r.ok) throw new Error('cópia de fora falhou: ' + r.status); return results.length;
}
