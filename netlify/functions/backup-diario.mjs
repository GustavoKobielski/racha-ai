// Todo dia às 5h de Brasília (8h UTC): confere cada grupo contra o backup, repõe o que faltar
// e guarda uma foto completa do dia.
import { live, saved, readGroup, repair } from '../lib/store.mjs';
export default async () => {
  const { directories } = await live().list({ directories: true });
  const day = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  for (const gid of directories) try {
    const r = await repair(gid), d = await readGroup(gid);
    if (!d) continue;
    const { auth, ...safe } = d;
    await saved().setJSON(`fotos/${gid}/${day}`, safe);
    console.log(gid.slice(0, 4), day, JSON.stringify(r));
  } catch (e) { console.error('backup diário', gid.slice(0, 4), e); }
};
export const config = { schedule: '0 8 * * *' };
