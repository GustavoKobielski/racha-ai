// Leva tudo do Netlify Blobs para o D1 e o KV. Só LÊ da Netlify, nunca apaga nada lá.
// Uso: NETLIFY_SITE=... NETLIFY_TOKEN=... node migra.mjs pasta   →  pasta/dados.sql, pasta/fotos/*, pasta/resumo.json
import { getStore } from '@netlify/blobs'; import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto'; import { balances } from '../public/calc.js';
const S = n => getStore({ name: n, consistency: 'strong', ...(process.env.NETLIFY_SITE && { siteID: process.env.NETLIFY_SITE, token: process.env.NETLIFY_TOKEN }) }), q = s => "'" + String(s).replaceAll("'", "''") + "'";
const muitos = async (l, fn) => { const r = []; for (let i = 0; i < l.length; i += 20) r.push(...await Promise.all(l.slice(i, i + 20).map(fn))); return r; };
// senha: de {s, h} para {s, v}. O servidor novo guarda só a impressão digital da chave; a senha da pessoa continua a mesma.
const senha = a => { if (a?.pw?.h) a.pw = { s: a.pw.s, v: h(a.pw.h) }; return a; };
const h = b => createHash('sha256').update(b).digest('hex');
export function resumo(regs, fotos) { // as contas de cada grupo, para comparar dos dois lados
  const gs = {}; for (const [k, v] of regs.filter(r => r[0] === 'racha').map(r => [r[1], r[2]])) { const [g, t] = k.split('/'), o = gs[g] ||= { m: [], e: [], nome: null }; if (t === 'meta') o.nome = v.name; if (t === 'm') o.m.push(v); if (t === 'e') o.e.push(v); }
  return { registros: regs.length, conteudo: h(JSON.stringify(regs.map(r => [r[0], r[1], r[2]]).sort((a, b) => (a[0] + a[1] < b[0] + b[1] ? -1 : 1)))), fotos: Object.fromEntries(Object.entries(fotos).sort()), grupos: Object.fromEntries(Object.entries(gs).sort().map(([g, o]) => [g, { nome: o.nome, pessoas: o.m.length, lancamentos: o.e.length, soma: o.e.reduce((a, e) => a + (e.total || 0), 0), saldos: Object.fromEntries(Object.entries(balances(o.m.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)).map(m => m.id), o.e.sort((a, b) => a.at - b.at))).map(([i, b]) => [i, b.bal]).sort()) }])) };
}
export async function tira(dir) {
  fs.mkdirSync(dir + '/fotos', { recursive: true }); const regs = [], fotos = {}, out = ['DELETE FROM registros;', 'DELETE FROM copias;', 'DELETE FROM fotos;', 'DELETE FROM versoes;'];
  for (const n of ['racha', 'racha-contas']) for (const r of await muitos((await S(n).list()).blobs, async b => [n === 'racha' ? 'racha' : 'contas', b.key, await S(n).get(b.key, { type: 'json' })])) { if (r[2] == null) throw new Error('não consegui ler ' + r[1]); if (r[1].startsWith('acc/')) senha(r[2]); if (!/^lim\//.test(r[1])) regs.push(r); }
  for (const [l, k, v] of regs) out.push(`INSERT INTO registros (loja, chave, valor, em) VALUES (${q(l)}, ${q(k)}, ${q(JSON.stringify(v))}, ${Date.now()});`);
  const vai = async (st, pre) => { for (const { key } of (await S(st).list()).blobs) if (st !== 'racha-backup' || key.startsWith('comprovantes/')) { const b = Buffer.from(await S(st).get(key, { type: 'arrayBuffer' })), k = pre + key.replace(/^comprovantes\//, ''); const f = path.join(dir, 'fotos', encodeURIComponent(k)); fs.writeFileSync(f, b); fotos[k] = h(b); if (st !== 'racha-backup') out.push(`INSERT INTO fotos VALUES (${q(key)}, ${b.length}, ${Date.now()});`); } else { const bruto = await S(st).get(key), i = key.lastIndexOf('/'), on = `${q(key.slice(0, i))}, ${q(key.slice(i + 1))}`, v = key.startsWith('contas/acc/') ? JSON.stringify(senha(JSON.parse(bruto))) : bruto, ps = v.match(/[\s\S]{1,20000}/g) || ['']; out.push(`INSERT OR REPLACE INTO copias VALUES (${on}, ${q(ps[0])});`, ...ps.slice(1).map(p => `UPDATE copias SET valor = valor || ${q(p)} WHERE base = ${q(key.slice(0, i))} AND em = ${q(key.slice(i + 1))};`)); } };
  await vai('racha-comprovantes', 'fotos/'); await vai('racha-backup', 'copia/');
  fs.writeFileSync(dir + '/dados.sql', out.join('\n') + '\n'); const r = resumo(regs, fotos); fs.writeFileSync(dir + '/resumo.json', JSON.stringify(r, null, 1)); return r;
}
if (process.argv[2]) { const r = await tira(process.argv[2]); console.log(`${r.registros} registros, ${Object.keys(r.fotos).length} fotos, ${Object.keys(r.grupos).length} grupos`); }
