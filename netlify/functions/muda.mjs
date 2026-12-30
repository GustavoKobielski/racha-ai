// Saída temporária para a mudança de casa. Só LÊ. Precisa das duas coisas: a chave (aqui fica só a impressão digital dela)
// e a liberação de quem administra o app, que vale 15 minutos.
import { getStore } from '@netlify/blobs'; import { createHash, timingSafeEqual } from 'node:crypto'; import { quem } from '../lib/contas.mjs';
const HASH = Buffer.from('57637fe54b81c73e37a5cd74d79deed01c38f5dfda76b67014b24a661f7a9c2f', 'hex'), ATE = Date.parse('2027-01-15T00:00:00-03:00'), J = 15 * 6e4;
const H = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' }, nada = () => new Response('Não encontrado', { status: 404, headers: H }), trava = () => getStore({ name: 'racha-muda', consistency: 'strong' });
const tela = t => new Response(`<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Copiar os dados</title><body style="font:18px/1.5 system-ui;max-width:26em;margin:3em auto;padding:0 1em">${t}`, { headers: { ...H, 'content-type': 'text/html; charset=utf-8', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'" } });
export default async req => {
  const url = new URL(req.url), q = url.searchParams, post = req.method === 'POST'; if (Date.now() > ATE) return nada();
  if (url.pathname === '/muda/liberar') {
    const u = await quem(req); if (u?.role !== 'admin') return nada();
    if (!post) return tela('<h1>Copiar os dados</h1><p>Libera por 15 minutos a cópia dos dados do app para a Cloudflare. Nada é apagado aqui.</p><form method="post"><button style="font:inherit;padding:.6em 1.2em">Liberar a cópia</button></form>');
    const o = req.headers.get('origin'), f = req.headers.get('sec-fetch-site'); if (o !== url.origin || (f && f !== 'same-origin')) return nada();
    await trava().setJSON('liberada', { ate: Date.now() + J, por: u.id }); return tela('<h1>Liberado</h1><p>A cópia pode ser feita nos próximos 15 minutos. Pode fechar esta página.</p>');
  }
  const k = (req.headers.get('authorization') || '').replace(/^Bearer /, ''), nome = q.get('st');
  if (!post || !timingSafeEqual(createHash('sha256').update(k).digest(), HASH) || !['racha', 'racha-contas', 'racha-backup', 'racha-comprovantes'].includes(nome)) return nada();
  if (!((await trava().get('liberada', { type: 'json' }))?.ate > Date.now())) return new Response('fechada', { status: 403, headers: H });
  const st = getStore({ name: nome, consistency: 'strong' });
  if (q.get('foto')) { const b = await st.get(q.get('foto'), { type: 'arrayBuffer' }); return b ? new Response(b, { headers: H }) : nada(); }
  const ks = (await st.list()).blobs.map(b => b.key).filter(k => !/^(comprovantes|lim|sess|link)\//.test(k)); // foto vai uma a uma; sessão, link e tentativas não vão
  if (q.get('lista')) return Response.json(ks, { headers: H });
  const r = []; for (let i = 0; i < ks.length; i += 40) r.push(...await Promise.all(ks.slice(i, i + 40).map(async k => [k, await st.get(k)])));
  const falta = r.filter(x => x[1] == null).length; return falta ? new Response('faltou ' + falta, { status: 503, headers: H }) : Response.json(r, { headers: H });
};
export const config = { path: ['/muda', '/muda/liberar'] };
