// Todo dia às 5h de Brasília (8h UTC): confere contas e grupos contra o backup, repõe o que
// faltar, guarda uma foto completa do dia e limpa o que venceu (sessões, links e tentativas).
import { live, saved, contas, listar, lerTodos, readGroup, repair } from '../lib/store.mjs';
export default async () => {
  const { directories } = await live().list({ directories: true });
  const now = Date.now(), day = new Date(now - 3 * 3600e3).toISOString().slice(0, 10);
  for (const g of ['contas', ...directories]) try {
    const r = await repair(g);
    if (g !== 'contas') { const d = await readGroup(g); if (d) { const { inv, ped, ...s } = d; await saved().setJSON(`fotos/${g}/${day}`, { ...s, members: s.members.map(({ pix, ...m }) => m) }); } }
    console.log(g.slice(0, 6), day, JSON.stringify(r));
    for (const k of await listar(live, g + '/p/')) { const p = await live().get(k, { type: 'json' }); if (p && p.at < now - 14 * 864e5) await live().delete(k); } // pedido esquecido
  } catch (e) { console.error('backup diário', g.slice(0, 6), e); }
  for (const [k, v] of await lerTodos(contas, (await Promise.all(['sess/', 'link/', 'lim/'].map(p => listar(contas, p)))).flat())) if ((v.exp || v.t0 + 864e5) < now) await contas().delete(k);
  for (const k of await listar(contas, 'log/')) if (9e15 - Number(k.slice(4, 20)) < now - 180 * 864e5) await contas().delete(k);
};
export const config = { schedule: '0 8 * * *' };
