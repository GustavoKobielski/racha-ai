import test from 'node:test'; import assert from 'node:assert/strict';
import { numeros, demora, dupla, titulo, rapido, lerdo, lugar } from '../public/numeros.js'; import { acertos, computeShares, balances, tiposPix } from '../public/calc.js';
let n = 0; const exp = (payer, total, who, date, x = {}) => ({ kind: 'exp', id: 'e' + ++n, at: n, cat: 'outros', payer, total, date, split: { mode: 'equal', who }, shares: computeShares(total, { mode: 'equal', who }).shares, ...x });
const pay = (from, to, total, date, x = {}) => ({ kind: 'pay', id: 'p' + ++n, at: n, from, to, total, date, ...x }), de = (l, i) => l.find(x => x.id === i);
test('demora: conta os dias entre o gasto e o pagamento', () => {
  const r = demora([exp('a', 3000, ['a', 'b', 'c'], '2026-12-01'), pay('b', 'a', 1000, '2026-12-04')], '2026-12-11');
  assert.equal(de(r, 'b').media, 3); assert.equal(de(r, 'b').aberto, 0); assert.equal(de(r, 'c').media, 10); assert.equal(de(r, 'c').dias, 10); assert.equal(de(r, 'c').aberto, 1000); assert.equal(de(r, 'a'), undefined); assert.equal(r[0].id, 'c');
});
test('demora: quita a mais antiga primeiro e pesa pelo valor', () => {
  const r = de(demora([exp('a', 2000, ['b'], '2026-12-01'), exp('a', 1000, ['b'], '2026-12-05'), pay('b', 'a', 2500, '2026-12-05')], '2026-12-06'), 'b');
  assert.equal(r.pago, 2500); assert.equal(r.aberto, 500); assert.equal(r.desde, '2026-12-05'); assert.equal(r.media, (2000 * 4 + 500 * 0 + 500 * 1) / 3000);
});
test('demora: gasto cruzado só desconta; aviso conta como pago, menos o que não caiu', () => {
  const e = [exp('a', 1000, ['b'], '2026-12-01'), exp('b', 400, ['a'], '2026-12-03')]; let r = demora(e, '2026-12-05'); assert.equal(de(r, 'b').aberto, 600); assert.equal(de(r, 'b').pago, 0); assert.equal(de(r, 'a'), undefined);
  r = demora([...e, pay('b', 'a', 600, '2026-12-03', { pend: true })], '2026-12-20'); assert.equal(de(r, 'b').aberto, 0); assert.equal(de(r, 'b').media, 2);
  r = demora([...e, pay('b', 'a', 600, '2026-12-03', { pend: true, flag: { by: 'a' } })], '2026-12-05'); assert.equal(de(r, 'b').aberto, 600);
});
test('demora: pagar a mais vira dívida do outro; pagamento antes do gasto não dá dia negativo', () => {
  let r = demora([exp('a', 1000, ['b'], '2026-12-01'), pay('b', 'a', 1500, '2026-12-02')], '2026-12-04'); assert.equal(de(r, 'a').aberto, 500); assert.equal(de(r, 'a').dias, 2);
  r = demora([pay('b', 'a', 1000, '2026-12-01'), exp('a', 1000, ['b'], '2026-12-03')], '2026-12-09'); assert.ok(r.every(x => x.media >= 0 && !x.aberto));
});
test('o que está aberto na demora bate com os acertos, em 300 grupos sorteados', () => {
  let s = 11; const R = k => (s = (s * 1103515245 + 12345) & 0x7fffffff) % k, ids = ['a', 'b', 'c', 'd', 'e'];
  for (let g = 0; g < 300; g++) {
    const l = []; for (let i = 0; i < 25; i++) { const d = `2026-12-${String(1 + R(28)).padStart(2, '0')}`, w = ids.filter(() => R(2)), a = ids[R(5)], b = ids[R(5)]; if (R(4) || a === b) l.push(exp(a, 1 + R(50000), w.length ? w : [b], d, { back: R(9) === 0 || undefined, del: R(12) === 0 ? 1 : undefined })); else l.push(pay(a, b, 1 + R(20000), d)); }
    const t = {}; for (const x of acertos(l)) t[x.from] = (t[x.from] || 0) + x.total; const o = Object.fromEntries(demora(l, '2026-12-31').filter(x => x.aberto).map(x => [x.id, x.aberto])); assert.deepEqual(o, t, 'grupo ' + g);
    const q = numeros(l), b = balances(ids, l), S = f => Object.values(f).reduce((x, y) => x + y, 0); assert.equal(S(q.usou), q.total); assert.equal(S(q.pagou), q.total); assert.equal(q.cats.reduce((x, y) => x + y[1], 0), q.total); assert.equal(q.dias.l.reduce((x, y) => x + y[1], 0), q.total); for (const i of ids) { assert.equal(q.usou[i] || 0, b[i].used); assert.equal(q.pagou[i] || 0, b[i].paid); }
  }
});
test('números: vazio, período, devolução e série por mês', () => {
  assert.deepEqual([numeros([]).total, numeros([]).dias.l.length, numeros([]).corridos], [0, 0, 0]);
  const l = [exp('a', 1000, ['a', 'b'], '2026-12-30', { cat: 'bebida' }), exp('a', 300, ['a'], '2027-01-02', { cat: 'casa' }), exp('a', 200, ['a', 'b'], '2027-01-02', { cat: 'casa', back: true })], q = numeros(l);
  assert.equal(q.total, 1100); assert.equal(q.n, 2); assert.deepEqual(q.dias.l.map(x => x[1]), [1000, 0, 0, 100]); assert.equal(numeros(l, '2027-01').total, 100); assert.deepEqual(q.topo.bebida, { v: 500, quem: ['a', 'b'] }, 'empate mostra os dois'); assert.deepEqual(q.topo.casa, { v: 200, quem: ['a'] });
  const m = numeros([exp('a', 100, ['a'], '2026-11-01'), exp('a', 100, ['a'], '2027-02-01')]); assert.equal(m.dias.por, 'mes'); assert.deepEqual(m.dias.l.map(x => x[0]), ['2026-11', '2026-12', '2027-01', '2027-02']);
});
test('retrospectiva: dupla, rápido, lerdo e lugar', () => {
  const l = [exp('a', 900, ['a', 'b', 'c'], '2026-12-01'), exp('b', 200, ['a', 'c'], '2026-12-02'), exp('a', 200, ['a', 'b'], '2026-12-02', { back: true })];
  assert.deepEqual(dupla(l, 'a'), { id: 'c', vezes: 2 }); assert.equal(dupla([exp('a', 900, ['a', 'b', 'c'], '2026-12-01')], 'a'), null, 'empate'); assert.equal(dupla([], 'a'), null);
  const t = demora([exp('a', 3000, ['b', 'c', 'd'], '2026-12-01'), pay('b', 'a', 1000, '2026-12-01'), pay('c', 'a', 1000, '2026-12-05')], '2026-12-11'); assert.equal(rapido(t).id, 'b'); assert.equal(lerdo(t).id, 'd'); assert.equal(lerdo(demora([exp('a', 300, ['b', 'c'], '2026-12-01')], '2026-12-09')), null, 'empate não aponta ninguém');
  assert.deepEqual(lugar({ a: 500, b: 499, c: 900, d: 0 }, 'a'), { pos: 2, de: 3 }); assert.deepEqual(lugar({ a: 500, b: 499, c: 900 }, 'b').pos, 2); assert.equal(lugar({ a: 5 }, 'z'), null);
});
test('retrospectiva: cada título tem o seu motivo', () => {
  const T = (l, eu, hoje = '2026-12-01') => titulo(numeros(l), demora(l, hoje), eu), D = '2026-12-01';
  assert.equal(T([exp('a', 100, ['a'], D)], 'a').k, 'solo'); const l = [exp('a', 3000, ['a', 'b', 'c'], D), exp('b', 500, ['b', 'c'], D, { cat: 'bebida', split: 0, shares: { b: 400, c: 100 } })];
  assert.deepEqual(T(l, 'a'), { k: 'banco', v: 3000 }); assert.deepEqual(T(l, 'b'), { k: 'curtiu', v: 1400 }); assert.equal(T(l, 'c').k, 'equilibrio');
  assert.equal(T([exp('a', 2000, ['a', 'b'], D, { shares: { a: 1500, b: 500 } }), exp('a', 400, ['b', 'a'], D, { cat: 'comida', shares: { b: 300, a: 100 } })], 'b').k, 'comida'); assert.equal(T([exp('a', 2000, ['a', 'b'], D, { shares: { a: 1500, b: 500 } })], 'b').k, 'economia');
  assert.equal(T([exp('a', 3000, ['a', 'b', 'c'], D), pay('b', 'a', 1000, D)], 'b', '2026-12-09').k, 'raio'); assert.equal(T([exp('a', 3000, ['a', 'b', 'c'], D), pay('b', 'a', 1000, D)], 'c', '2026-12-09').k, 'tartaruga');
});
test('Pix: descobre o tipo da chave', () => {
  for (const [k, t] of Object.entries({ 'bia@x.com': ['email'], '47 99999-0000': ['tel'], '(47) 99999-0000': ['tel'], '+55 47 99999-0000': ['tel'], '529.982.247-25': ['cpf'], '52998224725': ['tel', 'cpf'], '11144477735': ['cpf'], '529.982.247-26': [], '123e4567-e89b-12d3-a456-426614174000': ['rand'], '': [], '123': [], 'bia': [] })) assert.deepEqual(tiposPix(k), t, k);
  let dois = 0; for (let n = 11900000000; n < 11900000400; n++) if (tiposPix(String(n)).length === 2) dois++; assert.ok(dois > 0, 'quando serve para os dois, devolve os dois');
});
