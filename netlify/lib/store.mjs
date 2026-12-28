import { getStore } from '@netlify/blobs';
import { createHash, randomBytes } from 'node:crypto';

export class Err extends Error { constructor(status, msg) { super(msg); this.status = status; } }

// Um registro por coisa: {grupo}/meta, {grupo}/m/{pessoa}, {grupo}/a/{senha}, {grupo}/e/{lançamento}.
// Duas pessoas lançando ao mesmo tempo escrevem em registros diferentes, então nada se sobrescreve.
// Toda versão de lançamento, pessoa e grupo também vai para "racha-backup", que o app só acrescenta.
export const live = () => getStore({ name: 'racha', consistency: 'strong' });
// fotos de comprovante: gravadas uma vez, nunca alteradas
export const photos = () => getStore({ name: 'racha-comprovantes', consistency: 'strong' });
export const saved = () => getStore({ name: 'racha-backup', consistency: 'strong' });

const cache = new Map(); // key -> {etag, data}; só evita reler o que não mudou

async function backup(key, o) {
  if (key.split('/')[1] === 'a') { const { ss, f, u, ...keep } = o; o = keep; } // do acesso guarda só o hash da senha e o convite, nunca as sessões
  const k = `${key}/${String(Date.now()).padStart(14, '0')}-${randomBytes(3).toString('hex')}`;
  for (let i = 0; i < 3; i++) try { await saved().setJSON(k, o); return; } catch (e) { if (i === 2) console.error('backup falhou', k, e); }
}
export async function put(key, o, cond) {
  const { modified, etag } = await live().setJSON(key, o, cond);
  if (modified === false) return false;
  if (etag) cache.set(key, { etag, data: o }); else cache.delete(key); // quem salvou vê na hora
  await backup(key, o); return true;
}
// Lê, altera e grava só se ninguém mexeu no meio. fn devolve null para não gravar.
export async function change(key, fn) {
  for (let i = 0; i < 10; i++) {
    const r = await live().getWithMetadata(key, { type: 'json' });
    const next = fn(r?.data ?? null);
    if (!next) return;
    if (await put(key, next, r ? { onlyIfMatch: r.etag } : { onlyIfNew: true })) return;
    await new Promise(f => setTimeout(f, 30 + Math.random() * 100 * (i + 1)));
  }
  throw new Err(503, 'Muita gente salvando ao mesmo tempo. Tente de novo.');
}

export async function readGroup(gid) {
  const { blobs } = await live().list({ prefix: gid + '/' });
  if (!blobs.some(b => b.key === gid + '/meta')) {
    if (!await live().getMetadata(gid + '/meta')) return null;
    throw new Error('lista incompleta');
  }
  const read = async ({ key, etag }) => {
    const c = cache.get(key); if (c && etag && c.etag === etag) return [key, c.data];
    let r; // está na lista, então existe: insiste em vez de mostrar uma conta incompleta
    for (let i = 0; i < 4 && !r; i++) { if (i) await new Promise(f => setTimeout(f, 80 * i)); r = await live().getWithMetadata(key, { type: 'json' }); }
    if (!r) throw new Error('registro ilegível ' + key);
    if (r) cache.set(key, { etag: r.etag, data: r.data });
    return [key, r?.data];
  };
  const all = [];
  for (let i = 0; i < blobs.length; i += 40) all.push(...await Promise.all(blobs.slice(i, i + 40).map(read)));
  if (cache.size > 5000) cache.clear();
  const d = { meta: null, members: [], entries: [], auth: {} };
  for (const [key, o] of all) {
    if (!o) continue; const [, t, id] = key.split('/');
    if (t === 'meta') d.meta = o; else if (t === 'm') d.members.push(o); else if (t === 'e') d.entries.push(o); else if (t === 'a') d.auth[id] = o;
  }
  if (!d.meta) return null;
  d.members.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)); d.entries.sort((a, b) => a.at - b.at);
  const h = createHash('sha1'); // conteúdo visível, não senhas nem sessões
  h.update(JSON.stringify([d.meta, d.members, d.entries, Object.keys(d.auth).filter(k => d.auth[k].h).sort()]));
  d.v = h.digest('hex').slice(0, 16);
  return d;
}

// Compara o que está no ar com o backup e repõe o que faltar.
export async function repair(gid) {
  const [a, b] = await Promise.all([live().list({ prefix: gid + '/' }), saved().list({ prefix: gid + '/' })]);
  const have = new Set(a.blobs.map(x => x.key)), last = new Map();
  for (const { key } of b.blobs) { const i = key.lastIndexOf('/'), base = key.slice(0, i); if (!(last.get(base) >= key)) last.set(base, key); }
  const restored = [];
  for (const [base, key] of last) if (!have.has(base)) {
    const o = await saved().get(key, { type: 'json' });
    if (o && (await live().setJSON(base, o, { onlyIfNew: true })).modified !== false) restored.push(base);
  }
  return { entries: [...last.keys()].filter(k => k.includes('/e/')).length, versions: b.blobs.length, restored: restored.length };
}
