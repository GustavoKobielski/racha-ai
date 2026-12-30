import api from '../netlify/functions/api.mjs';
import diario from '../netlify/functions/backup-diario.mjs';
import { rede } from '../netlify/lib/contas.mjs';
import { copiaFora } from './fora.mjs';
// Lê só até o limite: arquivo gigante é cortado mesmo se quem manda esconder o tamanho
async function ate(corpo, max) {
  if (!corpo) return new Uint8Array(0); const r = corpo.getReader(), ps = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > max) { await r.cancel(); return null; } ps.push(value); }
  const t = new Uint8Array(n); let i = 0; for (const p of ps) { t.set(p, i); i += p.length; } return t;
}
export default {
  async fetch(req, env) {
    if (!new URL(req.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    const ip = req.headers.get('cf-connecting-ip'); // posto pela Cloudflare: quem chama não consegue inventar
    if (env.LIMITE && !(await env.LIMITE.limit({ key: rede(ip) })).success) return new Response('{"error":"Muitos pedidos seguidos. Espere um minuto."}', { status: 429, headers: { 'content-type': 'application/json' } });
    if (req.method === 'POST') { const b = await ate(req.body, 2_100_000); if (!b) return new Response('{"error":"Conteúdo grande demais."}', { status: 413, headers: { 'content-type': 'application/json' } }); req = new Request(req.url, { method: 'POST', headers: req.headers, body: b }); }
    return api(req, { ip });
  },
  async scheduled(ev, env) {
    // o que venceu sai de uma vez só, sem uma consulta por registro
    await env.DB.prepare("DELETE FROM registros WHERE loja = 'contas' AND (chave LIKE 'sess/%' OR chave LIKE 'link/%' OR chave LIKE 'lim/%') AND valor->>'exp' < ?").bind(Date.now()).run();
    await diario(); const dia = new Date(ev.scheduledTime - 3 * 3600e3).toISOString().slice(0, 10);
    try { console.log('cópia de fora:', await copiaFora(dia)); } catch (e) { console.error(e.message); throw e; } // aparece como falha no painel
  },
};
