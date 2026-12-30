// Mesma interface de netlify/lib/store.mjs, sobre D1 (banco) e R2 (fotos).
import { env } from 'cloudflare:workers';
import { createHash } from 'node:crypto';

export class Err extends Error { constructor(status, msg, code) { super(msg); this.status = status; this.code = code; } }
const db = () => env.DB, sql = (q, ...v) => db().prepare(q).bind(...v);
const fim = p => p.slice(0, -1) + String.fromCharCode(p.charCodeAt(p.length - 1) + 1); // primeira chave depois de todas que começam com p
const faixa = p => p ? [' AND chave >= ? AND chave < ?', [p, fim(p)]] : ['', []];

const tabela = loja => {
  const st = {
    async getWithMetadata(k) { const r = await sql('SELECT valor, versao FROM registros WHERE loja = ? AND chave = ?', loja, k).first(); return r && { data: JSON.parse(r.valor), etag: String(r.versao) }; },
    async getMetadata(k) { return await sql('SELECT versao FROM registros WHERE loja = ? AND chave = ?', loja, k).first(); },
    async get(k) { return (await st.getWithMetadata(k))?.data ?? null; },
    async setJSON(k, o, { onlyIfNew, onlyIfMatch } = {}) {
      const v = JSON.stringify(o), n = Date.now();
      const r = await (onlyIfMatch ? sql('UPDATE registros SET valor = ?, versao = versao + 1, em = ? WHERE loja = ? AND chave = ? AND versao = ? RETURNING versao', v, n, loja, k, +onlyIfMatch)
        : sql(`INSERT INTO registros (loja, chave, valor, em) VALUES (?, ?, ?, ?) ON CONFLICT DO ${onlyIfNew ? 'NOTHING' : 'UPDATE SET valor = excluded.valor, em = excluded.em, versao = versao + 1'} RETURNING versao`, loja, k, v, n)).first();
      return { modified: !!r, etag: r && String(r.versao) };
    },
    async delete(k) { await sql('DELETE FROM registros WHERE loja = ? AND chave = ?', loja, k).run(); },
    async list({ prefix = '', directories } = {}) {
      if (directories) return { directories: (await sql("SELECT DISTINCT substr(chave, 1, instr(chave, '/') - 1) g FROM registros WHERE loja = ?", loja).all()).results.map(x => x.g) };
      const [w, a] = faixa(prefix); return { blobs: (await sql(`SELECT chave FROM registros WHERE loja = ?${w} ORDER BY chave`, loja, ...a).all()).results.map(x => ({ key: x.chave })) };
    },
    async varios(ks) { return new Map((await sql('SELECT chave, valor FROM registros WHERE loja = ? AND chave IN (SELECT value FROM json_each(?))', loja, JSON.stringify(ks)).all()).results.map(x => [x.chave, JSON.parse(x.valor)])); },
  };
  return () => st;
};
export const live = tabela('racha'), contas = tabela('contas');
const cop = {
  async get(k) { const r = await sql('SELECT valor FROM copias WHERE chave = ?', k).first(); return r && JSON.parse(r.valor); },
  async setJSON(k, o) { await sql('INSERT OR REPLACE INTO copias VALUES (?, ?)', k, JSON.stringify(o)).run(); return { modified: true }; },
  async delete(k) { await sql('DELETE FROM copias WHERE chave = ?', k).run(); },
  async list({ prefix = '' } = {}) { const [w, a] = faixa(prefix); return { blobs: (await sql(`SELECT chave FROM copias WHERE 1${w} ORDER BY chave`, ...a).all()).results.map(x => ({ key: x.chave })) }; },
};
export const saved = () => cop;
export const photos = () => ({ getMetadata: k => env.FOTOS.head('fotos/' + k), get: async k => (await env.FOTOS.get('fotos/' + k))?.arrayBuffer() ?? null, delete: k => env.FOTOS.delete('fotos/' + k) });

function cofre(st) {
  const put = async (k, o, cond) => (await st().setJSON(k, o, cond)).modified; // a cópia é feita pelo próprio banco
  const change = async (k, fn) => {
    for (let i = 0; i < 12; i++) {
      const r = await st().getWithMetadata(k), next = fn(r?.data ?? null); if (!next) return r?.data ?? null;
      if (await put(k, next, r ? { onlyIfMatch: r.etag } : { onlyIfNew: true })) return next;
      await new Promise(f => setTimeout(f, 10 + Math.random() * 40 * (i + 1)));
    }
    throw new Err(503, 'Muita gente salvando ao mesmo tempo. Tente de novo.');
  };
  return { put, change, get: k => st().get(k) };
}
export const G = cofre(live), C = cofre(contas);
export const listar = async (st, prefix) => (await st().list({ prefix })).blobs.map(b => b.key);
export async function lerTodos(st, ks) { if (!ks.length) return []; const m = await st().varios(ks); return ks.filter(k => m.has(k)).map(k => [k, m.get(k)]); }

// O grupo inteiro em uma consulta só: ninguém vê uma conta pela metade.
export async function readGroup(gid) {
  const [w, a] = faixa(gid + '/'), { results } = await sql(`SELECT chave, valor FROM registros WHERE loja = 'racha'${w} ORDER BY chave`, ...a).all(), d = { meta: null, members: [], entries: [], inv: {}, ped: [] };
  for (const { chave, valor } of results) { const [, t, id] = chave.split('/'), o = JSON.parse(valor); if (t === 'meta') d.meta = o; else if (t === 'm') d.members.push(o); else if (t === 'e') d.entries.push(o); else if (t === 'a') d.inv[id] = o; else if (t === 'p') d.ped.push(o); }
  if (!d.meta) { if (results.length) throw new Error('grupo sem cabeçalho ' + gid); return null; }
  d.members.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)); d.entries.sort((a, b) => a.at - b.at);
  d.v = createHash('sha1').update(JSON.stringify([d.meta, d.members, d.entries, d.inv, d.ped])).digest('hex').slice(0, 16);
  return d;
}
export async function repair(gid) {
  const conta = gid === 'contas', st = conta ? contas : live, pre = gid + '/', have = new Set(await listar(st, conta ? '' : pre)), l = await listar(saved, pre), last = new Map(); let restored = 0;
  for (const k of l) last.set(k.slice(0, k.lastIndexOf('/')), k); // já vem em ordem, fica a mais nova
  for (const [b, k] of last) { const x = conta ? b.slice(pre.length) : b; if (!have.has(x)) { const o = await saved().get(k); if (o && (await st().setJSON(x, o, { onlyIfNew: true })).modified) restored++; } }
  if (conta) for (const [, a] of await lerTodos(contas, await listar(contas, 'acc/'))) if (a.email && !a.deleted && (await contas().setJSON('mail/' + createHash('sha256').update(a.email).digest('hex'), { uid: a.id }, { onlyIfNew: true })).modified) restored++;
  return { entries: [...last.keys()].filter(k => k.includes('/e/')).length, versions: l.length, restored };
}
export async function guardaFoto(k, b) { for (const p of ['fotos/', 'copia/']) if (!await env.FOTOS.head(p + k)) await env.FOTOS.put(p + k, b); }
export async function leFoto(k) { const b = await photos().get(k); if (b) return b; const c = await env.FOTOS.get('copia/' + k); if (!c) return null; const x = await c.arrayBuffer(); await env.FOTOS.put('fotos/' + k, x); return x; }
export async function apagaCopias(p) { const [w, a] = faixa(p); await sql(`DELETE FROM copias WHERE 1${w}`, ...a).run(); }
