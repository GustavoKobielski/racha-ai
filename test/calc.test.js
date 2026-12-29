import test from 'node:test'; import assert from 'node:assert/strict';
import { allocate, computeShares, balances, settle, acertos, entreDois, pixCode, normalizePix } from '../public/calc.js';
const S = o => Object.values(o).reduce((a, b) => a + b, 0), R = n => Math.floor(Math.random() * n);
test('100 por 3', () => { const a = allocate(10000, [1, 1, 1]); assert.equal(S(a), 10000); assert.deepEqual([...a].sort(), [3333, 3333, 3334]); });
test('partes', () => assert.deepEqual(computeShares(9000, { mode: 'parts', parts: { a: 2, b: 1 } }).shares, { a: 6000, b: 3000 }));
test('valor falta/passa', () => { assert.equal(computeShares(100, { mode: 'exact', vals: { a: 60 } }).rest, 40); assert.equal(computeShares(100, { mode: 'exact', vals: { a: 160 } }).rest, -60); });
test('itens + 10%', () => {
  const r = computeShares(11000, { mode: 'items', items: [{ name: 'picanha', cents: 6000, who: ['a', 'b'] }, { name: 'gin', cents: 4000, who: ['c'] }] });
  assert.deepEqual(r.shares, { a: 3300, b: 3300, c: 4400 });
});
test('20 mil cenários aleatórios fecham em zero', () => {
  const ids = [...'abcdefg'];
  for (let k = 0; k < 20000 / 10; k++) {
    const es = [];
    for (let j = 0; j < 10; j++) {
      const total = 1 + R(500000), mode = ['equal', 'parts', 'items'][R(3)], some = () => { const w = ids.filter(() => R(2)); return w.length ? w : ['a']; };
      const split = mode === 'equal' ? { mode, who: some() } : mode === 'parts' ? { mode, parts: Object.fromEntries(some().map(i => [i, 1 + R(4)])) }
        : { mode, items: [{ cents: 1 + R(Math.max(1, total >> 1)), who: some() }, { cents: 1 + R(Math.max(1, total >> 1)), who: some() }] };
      const r = computeShares(total, split); if (r.error) continue;
      assert.equal(S(r.shares), total);
      if (mode === 'equal') { const v = Object.values(r.shares); assert.ok(Math.max(...v) - Math.min(...v) <= 1); }
      const cut = R(total + 1), [p, q] = [ids[R(7)], ids[R(7)]]; es.push({ kind: 'exp', payer: p, ...(p !== q && { payers: { [p]: cut, [q]: total - cut } }), total, shares: r.shares });
    }
    es.push({ kind: 'pay', from: 'a', to: 'b', total: R(9999) });
    const b = balances(ids, es), bal = Object.fromEntries(ids.map(i => [i, b[i].bal]));
    assert.equal(S(bal), 0);
    const ac = acertos(es), dir = Object.fromEntries(ids.map(i => [i, 0])); for (const x of ac) { assert.ok(x.total > 0); dir[x.to] += x.total; dir[x.from] -= x.total; assert.equal(S(es.map(e => entreDois(e, x.to, x.from))), x.total); }
    assert.deepEqual(dir, bal, 'acertos diretos somam o saldo de cada um');
    const t = settle(bal); assert.ok(t.length <= 6);
    for (const x of t) { assert.ok(x.total > 0); bal[x.from] += x.total; bal[x.to] -= x.total; }
    assert.ok(Object.values(bal).every(v => v === 0));
  }
});
test('acha o mínimo onde o guloso erra', () => {
  // {5,-5},{4,-1,-3} => 3 transferências
  assert.equal(settle({ a: 7, b: -4, c: -3, d: 6, e: -5, f: -1 }).length, 4);
  assert.equal(settle({ a: 500, b: -500, c: 400, d: -100, e: -300 }).length, 3);
});
test('pix: CRC do exemplo do Banco Central', () => {
  // vetor conhecido do manual do BR Code
  const s = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304';
  let c = 0xffff; for (const ch of s) { c ^= ch.charCodeAt(0) << 8; for (let i = 0; i < 8; i++) c = (c & 0x8000 ? c << 1 ^ 0x1021 : c << 1) & 0xffff; }
  assert.equal(c.toString(16).toUpperCase(), '1D3D');
  const p = pixCode({ key: '+5547999998888', name: 'João da Silva' }, 12345);
  assert.match(p, /5406123\.455802BR5913JOAO DA SILVA6006BRASIL62070503\*\*\*6304[0-9A-F]{4}$/);
});
test('chaves pix', () => {
  assert.equal(normalizePix('tel', '(47) 99999-8888'), '+5547999998888'); assert.equal(normalizePix('cpf', '529.982.247-25'), '52998224725');
  assert.equal(normalizePix('cpf', '529.982.247-24'), null); assert.equal(normalizePix('email', 'A@b.co'), 'a@b.co');
});
test('quem pagou para os outros continua devendo para quem pagou para ele', () => {
  const eq = (payer, total, who) => ({ kind: 'exp', payer, total, shares: computeShares(total, { mode: 'equal', who }).shares }), T = ['eu', 'vitin', 'gst', 'cab', 'joao', 'fran', 'm'];
  const es = [eq('eu', 1770, ['vitin', 'cab']), eq('eu', 2500, ['cab']), eq('eu', 22000, T), eq('eu', 2700, ['joao', 'fran']), eq('vitin', 3000, T.filter(i => i !== 'm')), eq('vitin', 2400, ['vitin', 'gst', 'cab'])];
  assert.ok(balances(T, es).vitin.bal > 0, 'com o grupo ele está positivo'); const x = acertos(es).find(t => t.from === 'vitin' && t.to === 'eu'); assert.ok(Math.abs(x.total - 3528) <= 1);
  assert.equal(acertos([...es, { kind: 'pay', from: 'vitin', to: 'eu', total: x.total }]).some(t => t.from === 'vitin' && t.to === 'eu'), false);
  assert.deepEqual(acertos([{ ...eq('eu', 1000, ['eu', 'vitin']), back: true }]), [{ from: 'eu', to: 'vitin', total: 500 }]);
});
