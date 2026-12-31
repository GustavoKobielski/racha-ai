// Todo botão da tela precisa ter o que fazer. Já aconteceu de o link do grupo ficar sem nada ligado e ninguém perceber.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const le = f => fs.readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
const donos = (s, ini) => { const i = s.indexOf(ini); assert.ok(i > 0, ini); return s.slice(i); };
for (const [f, ini] of [['app.js', 'const A = {'], ['conta.js', 'cliques({']]) test('nenhum botão morto em ' + f, () => {
  const s = le(f), a = donos(s, ini).replace(/data-a="[^"]*"/g, ''), usados = new Set([...s.matchAll(/data-a="([a-z]+)"/g)].map(m => m[1])); if (f === 'app.js') for (const m of s.matchAll(/\[(?:[^[\]]|\[[^\]]*\])*?, '([a-z]{5,})'(?:, '[^']*')?\]/g)) if (new RegExp(`\\['[a-z]+', [^\n]*'${m[1]}'`).test(s) && ['verificar', 'exportar', 'escolheadm', 'mudateto', 'novalista'].includes(m[1])) usados.add(m[1]);
  const ajuda = f === 'app.js' || f === 'conta.js' ? le('conta.js').match(/export const AJUDA[\s\S]*?\n}\);/)[0] : '';
  const mortos = [...usados].filter(k => !new RegExp(`(^|[\\s,{])(async )?${k}(:|\\(|,| })`, 'm').test(a + ajuda)); assert.deepEqual(mortos, []); assert.ok(usados.size > 10);
});
test('nenhum formulário morto', () => { for (const f of ['app.js', 'conta.js']) { const s = le(f), usados = new Set([...s.matchAll(/data-f="([a-z]+)"/g)].map(m => m[1])), t = s.replace(/data-f="[^"]*"/g, ''); assert.deepEqual([...usados].filter(k => !new RegExp(`(^|[\\s,{])(async )?${k}(:|\\()`, 'm').test(t)), [], f); } });
