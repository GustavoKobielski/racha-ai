import { getStore } from '@netlify/blobs';
import { createHash, randomBytes } from 'node:crypto';

export class Err extends Error { constructor(status, msg, code) { super(msg); this.status = status; this.code = code; } }
const loja = name => () => getStore({ name, consistency: 'strong' });

// Um registro por coisa. Duas pessoas lançando ao mesmo tempo escrevem em registros
// diferentes, então nada se sobrescreve.
//   racha:        {grupo}/meta, {grupo}/m/{pessoa}, {grupo}/a/{convite ou link}, {grupo}/p/{pedido para entrar}, {grupo}/e/{lançamento}, {grupo}/f/{foto do álbum}, {grupo}/q/{enquete, lista ou sorteio}, {grupo}/r/{conta que repete}
//   racha-contas: cfg, acc/{conta}, mail/{hash}, sess/{conta}/{hash}, mem/{conta}/{grupo}, link/{hash}, lim/{hash}, log/{quando}
export const live = loja('racha');
export const contas = loja('racha-contas');
export const photos = loja('racha-comprovantes'); // gravadas uma vez, nunca alteradas
export const saved = loja('racha-backup');        // só cresce: uma cópia por alteração

const cache = new Map(); // key -> {etag, data}; só evita reler o que não mudou
const tenta = async (fn, what) => { for (let i = 0; i < 3; i++) try { return await fn(); } catch (e) { if (i === 2) console.error(what, e?.message); else await new Promise(r => setTimeout(r, 100 * (i + 1))); } };

function cofre(st, prefixo, copia) {
  const backup = (key, o) => { const c = copia(key, o); return c && tenta(() => saved().setJSON(`${prefixo}${key}/${String(Date.now()).padStart(14, '0')}-${randomBytes(3).toString('hex')}`, c), 'backup falhou ' + key); };
  const put = async (key, o, cond) => {
    const { modified, etag } = await st().setJSON(key, o, cond);
    if (modified === false) return false;
    if (st === live) { if (etag) cache.set(key, { etag, data: o }); else cache.delete(key); }
    await backup(key, o); return true;
  };
  // Lê, altera e grava só se ninguém mexeu no meio. fn devolve null para não gravar.
  const change = async (key, fn) => {
    for (let i = 0; i < 12; i++) {
      const r = await st().getWithMetadata(key, { type: 'json' });
      if (r && !r.etag) throw new Error('registro sem versão, gravação recusada: ' + key); // sem isso a trava não existe
      const next = fn(r?.data ?? null); if (!next) return r?.data ?? null;
      if (await put(key, next, r ? { onlyIfMatch: r.etag } : { onlyIfNew: true })) return next;
      await new Promise(f => setTimeout(f, 30 + Math.random() * 100 * (i + 1)));
    }
    throw new Err(503, 'Muita gente salvando ao mesmo tempo. Tente de novo.');
  };
  const get = key => st().get(key, { type: 'json' });
  return { put, change, get };
}
// Convite, sessão e link de senha não vão para o backup.
export const G = cofre(live, '', (k, o) => ['a', 'p'].includes(k.split('/')[1]) ? null : o);
export const C = cofre(contas, 'contas/', (k, o) => /^(acc|mem|cfg)/.test(k) ? o : null);

export async function listar(st, prefix) { return (await st().list({ prefix })).blobs.map(b => b.key); }
export async function lerTodos(st, keys) { const out = []; for (let i = 0; i < keys.length; i += 40) out.push(...await Promise.all(keys.slice(i, i + 40).map(async k => [k, await st().get(k, { type: 'json' })]))); return out.filter(([, v]) => v); }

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
    cache.set(key, { etag: r.etag, data: r.data });
    return [key, r.data];
  };
  const all = [];
  for (let i = 0; i < blobs.length; i += 40) all.push(...await Promise.all(blobs.slice(i, i + 40).map(read)));
  if (cache.size > 5000) cache.clear();
  const d = { meta: null, members: [], entries: [], inv: {}, ped: [], fotos: [], comb: [], recs: [] };
  for (const [key, o] of all) {
    const [, t, id] = key.split('/');
    if (t === 'meta') d.meta = o; else if (t === 'm') d.members.push(o); else if (t === 'e') d.entries.push(o); else if (t === 'a') d.inv[id] = o; else if (t === 'p') d.ped.push(o); else if (t === 'f') d.fotos.push(o); else if (t === 'q') d.comb.push(o); else if (t === 'r') d.recs.push(o);
  }
  d.members.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)); d.entries.sort((a, b) => a.at - b.at); d.fotos.sort((a, b) => (a.dt || a.at) - (b.dt || b.at) || (a.id < b.id ? -1 : 1)); d.comb.sort((a, b) => b.at - a.at); d.recs.sort((a, b) => a.dia - b.dia || a.at - b.at);
  d.v = createHash('sha1').update(JSON.stringify([d.meta, d.members, d.entries, d.inv, d.ped, d.fotos, d.comb, ...(d.recs.length ? [d.recs] : [])])).digest('hex').slice(0, 16);
  return d;
}

// Compara o que está no ar com o backup e repõe o que faltar.
export async function repair(gid) {
  const conta = gid === 'contas', st = conta ? contas : live, pre = gid + '/';
  const have = new Set(await listar(st, conta ? '' : pre)), cop = await listar(saved, pre), last = new Map();
  for (const key of cop) { const b = key.slice(0, key.lastIndexOf('/')); if (!(last.get(b) >= key)) last.set(b, key); }
  let restored = 0;
  for (const [b, key] of last) { const k = conta ? b.slice(pre.length) : b; if (!have.has(k)) { const o = await saved().get(key, { type: 'json' }); if (o && (await st().setJSON(k, o, { onlyIfNew: true })).modified !== false) restored++; } }
  if (conta) for (const [, a] of await lerTodos(contas, await listar(contas, 'acc/'))) if (a.email && !a.deleted) { const r = await contas().setJSON('mail/' + createHash('sha256').update(a.email).digest('hex'), { uid: a.id }, { onlyIfNew: true }); if (r.modified) restored++; }
  return { entries: [...last.keys()].filter(k => k.includes('/e/')).length, versions: cop.length, restored };
}
// Foto com segunda cópia. Se a principal sumir, a leitura repõe sozinha.
export async function guardaFoto(key, b) { await photos().set(key, b, { onlyIfNew: true }); await tenta(() => saved().set('comprovantes/' + key, b, { onlyIfNew: true }), 'cópia da foto falhou ' + key); }
export async function leFoto(key) { let b = await photos().get(key, { type: 'arrayBuffer' }); if (!b && (b = await saved().get('comprovantes/' + key, { type: 'arrayBuffer' }))) await photos().set(key, b, { onlyIfNew: true }); return b; }
// Foto do álbum apagada some de verdade, com a cópia junto
export async function apagaFoto(key) { await photos().delete(key); await tenta(() => saved().delete('comprovantes/' + key), 'apagar cópia da foto'); }
export async function apagaCopias(prefix) { for (const k of await listar(saved, prefix)) await tenta(() => saved().delete(k), 'apagar cópia'); }
