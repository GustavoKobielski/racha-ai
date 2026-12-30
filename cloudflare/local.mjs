// Liga o Worker, o banco e as fotos aqui na máquina, com o mesmo motor da Cloudflare.
import { Miniflare } from 'miniflare'; import fs from 'node:fs';
export async function liga(arq = 'worker', dir, bindings = {}) {
  const mf = new Miniflare({ modules: true, scriptPath: new URL(`dist/${arq}.mjs`, import.meta.url).pathname, compatibilityDate: '2026-08-01', compatibilityFlags: ['nodejs_compat'], d1Databases: ['DB'], kvNamespaces: ['FOTOS'], ...(dir && { d1Persist: dir + '/d1', kvPersist: dir + '/kv' }), bindings });
  const db = await mf.getD1Database('DB'); if (!await db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'registros'").first()) for (const f of fs.readdirSync(new URL('migrations', import.meta.url)).sort()) {
    const t = fs.readFileSync(new URL('migrations/' + f, import.meta.url), 'utf8').replace(/--.*$/gm, ''), ps = t.match(/\s*(?:CREATE TRIGGER[\s\S]*?\nEND;|[^;]+;)/g).map(x => x.trim()).filter(Boolean); await db.batch(ps.map(p => db.prepare(p)));
  }
  return mf;
}
