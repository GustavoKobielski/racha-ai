import test from 'node:test'; import assert from 'node:assert/strict';
import { acertos, balances, computeShares, entreDois, juntos, dividas } from '../public/calc.js'; import { demora } from '../public/numeros.js';
let x = 7; const rnd = n => (x = (x * 1103515245 + 12345) % 2147483648) % n;
const ids = ['a', 'b', 'c', 'd', 'e', 'f'], S = l => l.reduce((p, q) => p + q, 0);
function grupo(n) { return Array.from({ length: n }, (_, i) => { const date = `2026-12-${String(1 + rnd(28)).padStart(2, '0')}`; if (rnd(5) === 0) { const from = ids[rnd(6)], to = ids[(ids.indexOf(from) + 1 + rnd(5)) % 6]; return { id: 'p' + i, kind: 'pay', from, to, total: 1 + rnd(9000), date, at: i, pend: rnd(4) === 0 || undefined }; } const total = 1 + rnd(90000), who = ids.filter(() => rnd(2)), w = who.length ? who : ids, dois = rnd(4) === 0; return { id: 'g' + i, kind: 'exp', payer: ids[rnd(6)], ...(dois && total > 1 && { payers: { a: 1, d: total - 1 } }), total, back: rnd(9) === 0 || undefined, shares: computeShares(total, { mode: 'equal', who: w }).shares, date, at: i }; }); }
test('casal: a soma dos dois é igual ao saldo dos dois, e o grupo continua somando zero', () => {
  for (let k = 0; k < 400; k++) {
    const es = grupo(3 + rnd(25)), cs = k % 3 === 0 ? [['a', 'b']] : k % 3 === 1 ? [['a', 'b'], ['c', 'e']] : [], eu = ids[rnd(6)], J = juntos(cs, eu), b = balances(ids, es), t = acertos(es, J), r = i => J[i] || i, soma = {};
    for (const q of t) { assert.ok(q.total > 0); assert.notEqual(q.from, q.to); assert.equal(r(q.from), q.from); assert.equal(r(q.to), q.to); soma[q.to] = (soma[q.to] || 0) + q.total; soma[q.from] = (soma[q.from] || 0) - q.total; assert.equal(S(es.map(e => entreDois(e, q.to, q.from, J))), q.total); }
    for (const i of ids.filter(i => r(i) === i)) assert.equal(soma[i] || 0, S(ids.filter(o => r(o) === i).map(o => b[o].bal)), 'saldo do casal');
    if (!cs.length) assert.deepEqual(t, acertos(es)); // sem casal nada muda
    // pagar tudo o que aparece deixa todo mundo quite, mesmo quem está no casal
    assert.deepEqual(acertos([...es, ...t.map(q => ({ kind: 'pay', from: q.from, to: q.to, total: q.total }))], J), []);
    const ab = demora(es.filter(e => !e.pend), '2026-12-31', J).reduce((n, p) => n + p.aberto, 0); assert.equal(ab, S(t.map(q => q.total)), 'o que está aberto no tempo é o mesmo dos acertos');
  }
});
test('casal: os dois lados veem o mesmo valor, e entre os dois não sobra nada', () => {
  const e = [{ kind: 'exp', payer: 'c', total: 10000, shares: { a: 2500, b: 2500, c: 5000 } }, { kind: 'exp', payer: 'a', total: 3000, shares: { b: 1000, c: 2000 } }];
  assert.deepEqual(acertos(e, juntos([['a', 'b']], 'a')), [{ from: 'a', to: 'c', total: 3000 }]); assert.deepEqual(acertos(e, juntos([['a', 'b']], 'b')), [{ from: 'b', to: 'c', total: 3000 }]); assert.deepEqual(acertos(e, juntos([['a', 'b']], 'c')), [{ from: 'a', to: 'c', total: 3000 }]);
  assert.deepEqual(dividas({ kind: 'exp', payer: 'a', total: 1000, shares: { b: 1000 } }, juntos([['a', 'b']])), []);
});
