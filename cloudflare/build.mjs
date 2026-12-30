// Junta o servidor num arquivo só, trocando a camada de dados, e prepara o site.
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const aqui = path.dirname(fileURLToPath(import.meta.url)), raiz = path.join(aqui, '..'), site = path.join(aqui, 'dist/site');
process.chdir(raiz); await import('../scripts/site.mjs'); fs.rmSync(path.join(aqui, 'dist'), { recursive: true, force: true }); fs.cpSync('public', site, { recursive: true });
// mesmos cabeçalhos de segurança do netlify.toml
const t = fs.readFileSync('netlify.toml', 'utf8'), h = [...t.matchAll(/\[\[headers\]\]\s+for = "([^"]+)"\s+\[headers\.values\]\n((?:\s+[\w-]+ = ".*"\n?)+)/g)];
fs.writeFileSync(site + '/_headers', h.map(([, p, v]) => p + '\n' + [...v.matchAll(/([\w-]+) = "(.*)"/g)].map(m => `  ${m[1]}: ${m[2]}`).join('\n')).join('\n\n') + '\n');
fs.writeFileSync(site + '/_redirects', '/g/* /app 200\n');
const junta = (de, para) => build({ entryPoints: [aqui + de], outfile: aqui + para, bundle: true, format: 'esm', target: 'es2022', external: ['cloudflare:*', 'node:*'], plugins: [{ name: 'dados', setup(b) { b.onResolve({ filter: /\/store\.mjs$/ }, () => ({ path: aqui + '/store.mjs' })); } }] });
await junta('/index.mjs', '/dist/worker.mjs'); if (process.argv.includes('--teste')) await junta('/test/porta.mjs', '/dist/porta.mjs');
console.log('pronto:', h.length, 'blocos de cabeçalho');
