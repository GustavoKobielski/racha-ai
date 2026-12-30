// Mesma interface de netlify/lib/store.mjs, sobre D1 (banco) e KV (fotos).
import { env } from 'cloudflare:workers';
import { createHash } from 'node:crypto';

export class Err extends Error { constructor(status, msg, code) { super(msg); this.status = status; this.code = code; } }
const AGORA = "CAST(unixepoch('subsec') * 1000 AS INTEGER)"; // sempre o relógio do banco
const db = () => env.DB, sql = (q, ...v) => db().prepare(q).bind(...v);
const fim = p => p.slice(0, -1) + String.fromCharCode(p.charCodeAt(p.length - 1) + 1); // primeira chave depois de todas que começam com p
const faixa = p => p ? [' AND chave >= ? AND chave < ?', [p, fim(p)]] : ['', []];

const tabela = loja => {
  const st = {
    async getWithMetadata(k) { const r = await sql('SELECT valor, versao FROM registros WHERE loja = ? AND chave = ?', loja, k).first(); return r && { data: JSON.parse(r.valor), etag: String(r.versao) }; },
    async getMetadata(k) { return await sql('SELECT versao FROM registros WHERE loja = ? AND chave = ?', loja, k).first(); },
    async get(k) { return (await st.getWithMetadata(k))?.data ?? null; },
    async setJSON(k, o, { onlyIfNew, onlyIfMatch } = {}) {
      const v = JSON.stringify(o);
      const r = await (onlyIfMatch ? sql(`UPDATE registros SET valor = ?, versao = versao + 1, em = ${AGORA} WHERE loja = ? AND chave = ? AND versao = ? RETURNING versao`, v, loja, k, +onlyIfMatch)
        : sql(`INSERT INTO registros (loja, chave, valor, em) VALUES (?, ?, ?, ${AGORA}) ON CONFLICT DO ${onlyIfNew ? 'NOTHING' : 'UPDATE SET valor = excluded.valor, em = excluded.em, versao = versao + 1'} RETURNING versao`, loja, k, v)).first();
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
// Cópias: a chave de fora é "registro/carimbo"
const parte = k => { const i = k.lastIndexOf('/'); return [k.slice(0, i), k.slice(i + 1)]; };
const cop = {
  async get(k) { const r = await sql('SELECT valor FROM copias WHERE base = ? AND em = ?', ...parte(k)).first(); return r && JSON.parse(r.valor); },
  // tudo o que começa com o prefixo; "a/b/" pega as cópias do próprio registro a/b
  async list({ prefix = '' } = {}) { const [w, v] = dentro(prefix); return { blobs: (await sql(`SELECT base || '/' || em k FROM copias WHERE ${w} ORDER BY base, em`, ...v).all()).results.map(x => ({ key: x.k })) }; },
};
const dentro = p => p.endsWith('/') ? ['(base = ? OR (base >= ? AND base < ?))', [p.slice(0, -1), p, fim(p)]] : p ? ['base >= ? AND base < ?', [p, fim(p)]] : ['1', []];
export const saved = () => cop;
export const photos = () => ({ getMetadata: k => sql('SELECT tamanho FROM fotos WHERE chave = ?', k).first() });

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

// O grupo inteiro numa leitura só: ninguém vê uma conta pela metade.
// Com `antes` (o grupo lido há pouco, no mesmo pedido), busca só o que mudou de lá para cá.
export async function readGroup(gid, antes) {
  const [w, a] = faixa(gid + '/'), ver = sql(`SELECT (SELECT n FROM versoes WHERE grupo = ?) n, ${AGORA} agora, (SELECT count(*) FROM registros WHERE loja = 'racha'${w}) q`, gid, ...a), de = antes?.lido;
  const [{ results: [i] }, { results }] = await db().batch([ver, sql(`SELECT chave, valor FROM registros WHERE loja = 'racha'${w}${de ? ' AND em >= ?' : ''}`, ...a, ...(de ? [de.em] : []))]);
  const os = de ? new Map(de.os) : new Map(), vs = JSON.parse('[' + results.map(r => r.valor).join() + ']'); results.forEach((r, k) => os.set(r.chave, vs[k]));
  if (os.size !== i.q) return de ? readGroup(gid) : null; // algo foi apagado no meio: lê tudo de novo
  const d = { meta: null, members: [], entries: [], inv: {}, ped: [] };
  for (const [chave, o] of os) { const [, t, id] = chave.split('/'); if (t === 'meta') d.meta = o; else if (t === 'm') d.members.push(o); else if (t === 'e') d.entries.push(o); else if (t === 'a') d.inv[id] = o; else if (t === 'p') d.ped.push(o); }
  if (!d.meta) { if (os.size) throw new Error('grupo sem cabeçalho ' + gid); return null; }
  d.members.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)); d.entries.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  d.v = String(i.n || 0); Object.defineProperty(d, 'lido', { value: { em: i.agora - 1000, os } }); return d;
}
// "Mudou alguma coisa?": só para quem é do grupo, sem ler o grupo inteiro
export async function igualAinda(gid, v, uid) { return /^\d{1,16}$/.test(v) && !!await sql("SELECT 1 x FROM versoes v JOIN registros r ON r.loja = 'contas' AND r.chave = 'mem/' || ? || '/' || v.grupo AND r.valor->>'left' IS NULL WHERE v.grupo = ? AND v.n = ?", uid, gid, +v).first(); }

// Repõe, a partir da última cópia, o que tiver sumido. Quem trabalha é o banco.
const REPOE = w => `INSERT OR IGNORE INTO registros (loja, chave, valor, em) SELECT iif(base LIKE 'contas/%', 'contas', 'racha'), iif(base LIKE 'contas/%', substr(base, 8), base), valor, ${AGORA} FROM (SELECT base, max(em), valor FROM copias WHERE base NOT LIKE 'fotos/%' AND ${w} GROUP BY base) c WHERE NOT EXISTS (SELECT 1 FROM registros r WHERE r.loja = iif(c.base LIKE 'contas/%', 'contas', 'racha') AND r.chave = iif(c.base LIKE 'contas/%', substr(c.base, 8), c.base)) RETURNING chave`;
async function semEmail() { // o índice de e-mails se refaz pelas contas
  const { results } = await sql("SELECT a.valor->>'id' id, a.valor->>'email' m FROM registros a WHERE a.loja = 'contas' AND a.chave >= 'acc/' AND a.chave < 'acc0' AND a.valor->>'email' IS NOT NULL AND a.valor->>'deleted' IS NULL AND NOT EXISTS (SELECT 1 FROM registros i WHERE i.loja = 'contas' AND i.chave >= 'mail/' AND i.chave < 'mail0' AND i.valor->>'uid' = a.valor->>'id') LIMIT 100").all(); let n = 0;
  for (const { id, m } of results) if ((await contas().setJSON('mail/' + createHash('sha256').update(m).digest('hex'), { uid: id }, { onlyIfNew: true })).modified) n++;
  return n;
}
export async function repair(gid) {
  const [w, v] = dentro(gid + '/'), [r, n] = await db().batch([sql(REPOE(w), ...v), sql(`SELECT count(*) v, count(DISTINCT CASE WHEN base LIKE '%/e/%' THEN base END) e FROM copias WHERE ${w}`, ...v)]);
  return { entries: n.results[0].e, versions: n.results[0].v, restored: r.results.length + (gid === 'contas' ? await semEmail() : 0) };
}
// Conferência de toda madrugada, inteira dentro do banco: não pesa por mais grupos que existam.
export async function noite(agora = Date.now()) {
  const dia = new Date(agora - 3 * 3600e3).toISOString().slice(0, 10), D = 864e5, lim = "DELETE FROM registros WHERE loja = 'contas' AND chave >= ? AND chave < ? AND valor->>'exp' < ?";
  const r = await db().batch([
    sql(REPOE('1')),
    // retrato do dia, só dos grupos que mudaram, sem chave Pix; guarda 60 dias
    sql(`INSERT OR REPLACE INTO copias SELECT 'fotos/' || g, ?, json_object('meta', json((SELECT valor FROM registros WHERE loja = 'racha' AND chave = g || '/meta')), 'members', json((SELECT json_group_array(json_remove(valor, '$.pix')) FROM registros WHERE loja = 'racha' AND chave >= g || '/m/' AND chave < g || '/m0')), 'entries', json((SELECT json_group_array(json(valor)) FROM registros WHERE loja = 'racha' AND chave >= g || '/e/' AND chave < g || '/e0'))) FROM (SELECT grupo g FROM versoes WHERE n > ?)`, dia, agora - 1.1 * D),
    sql("DELETE FROM copias WHERE base >= 'fotos/' AND base < 'fotos0' AND em < ?", new Date(agora - 60 * D).toISOString().slice(0, 10)),
    sql(lim, 'sess/', 'sess0', agora), sql(lim, 'link/', 'link0', agora), sql(lim, 'lim/', 'lim0', agora),
    sql("DELETE FROM registros WHERE loja = 'contas' AND chave > ? AND chave < 'log0'", 'log/' + String(9e15 - (agora - 180 * D)).padStart(16, '0')),
    sql("DELETE FROM registros WHERE loja = 'racha' AND chave LIKE '%/p/%' AND valor->>'at' < ?", agora - 14 * D),
  ]);
  return { repostos: r[0].results.length + await semEmail(), dia };
}
// A foto é gravada duas vezes; o banco anota que ela existe só depois que as duas entraram.
export async function guardaFoto(k, b) { if (await photos().getMetadata(k)) return; await Promise.all([env.FOTOS.put('fotos/' + k, b), env.FOTOS.put('copia/' + k, b)]); await sql('INSERT OR IGNORE INTO fotos VALUES (?, ?, ?)', k, b.byteLength, Date.now()).run(); }
export async function leFoto(k) { if (!await photos().getMetadata(k)) return null; const b = await env.FOTOS.get('fotos/' + k, 'arrayBuffer'); if (b) return b; const c = await env.FOTOS.get('copia/' + k, 'arrayBuffer'); if (c) await env.FOTOS.put('fotos/' + k, c); return c; }
export async function apagaCopias(p) { const [w, v] = dentro(p); await sql(`DELETE FROM copias WHERE ${w}`, ...v).run(); }
