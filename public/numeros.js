// Contas do dashboard. Só lê os lançamentos, sempre em centavos inteiros, e roda no celular.
import { dividas, paidBy, balances } from './calc.js';

const DIA = 864e5, num = d => Date.parse(d + 'T00:00:00Z') / DIA;
export const diasEntre = (a, b) => Math.max(0, num(b) - num(a));
const sinal = e => e.back ? -1 : 1; // devolução conta ao contrário

// Quanto tempo cada um leva para pagar. Cada dívida nasce na data do gasto e o pagamento quita a mais antiga primeiro.
// Gasto que vai e volta entre os dois só desconta: não é pagamento, então não entra no tempo.
// Pagamento avisado conta como pago (quem deve fez a parte dele), menos quando avisaram que não caiu.
export function demora(entries, hoje, J) {
  const fila = new Map(), r = {}, P = id => r[id] ||= { pago: 0, soma: 0, aberto: 0, somaA: 0, desde: null };
  const lotes = (de, para) => { const k = de + ' ' + para; if (!fila.has(k)) fila.set(k, []); return fila.get(k); };
  const consome = (l, v, fn) => { while (v > 0 && l.length) { const x = l[0], q = Math.min(v, x.v); fn?.(q, x.d); v -= q; if (!(x.v -= q)) l.shift(); } return v; };
  const ordem = entries.filter(e => !e.del && !(e.kind === 'pay' && e.pend && e.flag)).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.kind === 'pay') - (b.kind === 'pay') || a.at - b.at);
  for (const e of ordem) {
    if (e.kind === 'pay') {
      const de = J?.[e.from] || e.from, para = J?.[e.to] || e.to; if (de === para) continue;
      const p = P(de), resto = consome(lotes(de, para), e.total, (q, d) => { p.pago += q; p.soma += q * diasEntre(d, e.date); });
      if (resto && !e.pend) lotes(para, de).push({ v: resto, d: e.date }); // pagou a mais: agora é o outro que deve
    } else for (const d of dividas(e, J)) { const resto = consome(lotes(d.to, d.from), d.total); if (resto) lotes(d.from, d.to).push({ v: resto, d: e.date }); }
  }
  for (const [k, l] of fila) for (const x of l) { const p = P(k.split(' ')[0]); p.aberto += x.v; p.somaA += x.v * diasEntre(x.d, hoje); if (!p.desde || x.d < p.desde) p.desde = x.d; }
  // média pesada pelo valor: atrasar R$ 200 pesa mais que atrasar R$ 2. O que ainda está aberto conta até hoje.
  return Object.entries(r).filter(([, p]) => p.pago || p.aberto).map(([id, p]) => ({ id, media: (p.soma + p.somaA) / (p.pago + p.aberto), pago: p.pago, aberto: p.aberto, desde: p.desde, dias: p.desde ? diasEntre(p.desde, hoje) : 0 }))
    .sort((a, b) => b.media - a.media || b.aberto - a.aberto || (a.id < b.id ? -1 : 1));
}

// Tudo que o dashboard mostra sobre os gastos de um período ('AAAA-MM' ou null para tudo)
export function numeros(entries, mes = null) {
  const ex = entries.filter(e => e.kind === 'exp' && !e.del && (!mes || e.date.startsWith(mes))), usou = {}, pagou = {}, cat = {}, dia = {}, catQuem = {}, catN = {};
  const soma = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  let total = 0;
  for (const e of ex) {
    const s = sinal(e); total += s * e.total; soma(cat, e.cat, s * e.total); soma(catN, e.cat, 1); soma(dia, e.date, s * e.total);
    for (const [i, v] of Object.entries(e.shares)) { soma(usou, i, s * v); soma(catQuem[e.cat] ||= {}, i, s * v); }
    for (const [i, v] of Object.entries(paidBy(e))) soma(pagou, i, s * v);
  }
  const rank = o => Object.entries(o).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const gastos = ex.filter(e => !e.back), datas = Object.keys(dia).sort();
  return { ex, n: gastos.length, total, usou, pagou, cats: rank(cat), topo: Object.fromEntries(Object.entries(catQuem).map(([c, o]) => { const l = rank(o), m = l[0][1]; return [c, { v: m, quem: l.filter(x => m - x[1] <= catN[c]).map(x => x[0]) }]; })), dias: serie(dia, datas), corridos: datas.length ? diasEntre(datas[0], datas.at(-1)) + 1 : 0, maiores: gastos.sort((a, b) => b.total - a.total || b.at - a.at).slice(0, 5), pessoas: Object.keys(usou).filter(i => usou[i]).length };
}
// Dias seguidos, com os vazios no meio. Passou de 31 dias, junta por mês.
function serie(dia, datas) {
  if (!datas.length) return { por: 'dia', l: [] };
  const a = num(datas[0]), b = num(datas.at(-1));
  if (b - a < 31) return { por: 'dia', l: Array.from({ length: b - a + 1 }, (_, i) => { const k = new Date((a + i) * DIA).toISOString().slice(0, 10); return [k, dia[k] || 0]; }) };
  const m = {}; for (const d of datas) m[d.slice(0, 7)] = (m[d.slice(0, 7)] || 0) + dia[d];
  const l = []; let [y, x] = datas[0].slice(0, 7).split('-').map(Number); const fim = datas.at(-1).slice(0, 7);
  for (;;) { const k = `${y}-${String(x).padStart(2, '0')}`; l.push([k, m[k] || 0]); if (k >= fim) break; if (++x > 12) { x = 1; y++; } }
  return { por: 'mes', l: l.slice(-24) };
}

// ---------- retrospectiva ----------
// Com quem eu mais dividi. Gasto só de nós dois pesa mais que gasto do grupo inteiro. Empate no topo: ninguém.
export function dupla(entries, eu) {
  const p = {}, n = {};
  for (const e of entries) {
    if (e.kind !== 'exp' || e.del || e.back || !e.shares[eu]) continue; const o = Object.keys(e.shares).filter(i => i !== eu);
    for (const i of o) { p[i] = (p[i] || 0) + 1 / o.length; n[i] = (n[i] || 0) + 1; }
  }
  const l = Object.entries(p).sort((a, b) => b[1] - a[1]); return l.length && !(l[1] && l[0][1] - l[1][1] < 1e-9) ? { id: l[0][0], vezes: n[l[0][0]] } : null;
}
// cada gasto pode sobrar 1 centavo para alguém: diferença de até 1 centavo por gasto é só arredondamento, então é empate
const unico = (l, folga = 1) => l.length && (l.length === 1 || Math.abs(l[0][1] - l[1][1]) > folga) ? l[0][0] : null;
const ordem = o => Object.entries(o).sort((a, b) => b[1] - a[1]);
// Quem paga mais rápido: já quitou tudo e ninguém empata. Quem mais demora: pelo menos 1 dia de média.
export const rapido = tempo => { const l = tempo.filter(x => x.pago && !x.aberto).sort((a, b) => a.media - b.media); return tempo.length > 1 && l.length && !(l[1] && l[1].media - l[0].media < .05) ? l[0] : null; };
export const lerdo = tempo => tempo.length > 1 && tempo[0].media >= 1 && tempo[0].media - tempo[1].media >= .05 ? tempo[0] : null;
// Os títulos que cada pessoa merece, do que mais chama atenção para o que menos. Todos saem de um fato do grupo; empate não dá título.
export function titulos(es, q, tempo, ids) {
  const T = Object.fromEntries(ids.map(i => [i, []])), da = (id, k, x) => { if (id != null && T[id]) T[id].push({ k, ...x }); }, us = ordem(q.usou).filter(x => x[1] > 0), pg = ordem(q.pagou).filter(x => x[1] > 0), ex = es.filter(e => e.kind === 'exp' && !e.del);
  if (us.length < 2) { for (const i of ids) da(i, 'solo', { v: q.usou[i] || 0 }); return T; }
  const conta = f => { const o = {}; for (const e of ex) { const i = f(e); if (i != null) o[i] = (o[i] || 0) + 1; } return Object.entries(o).sort((a, b) => b[1] - a[1]); }, topo = (l, min) => l.length && l[0][1] >= min && !(l[1] && l[1][1] === l[0][1]) ? l[0] : [];
  { const i = unico(pg); da(i, 'banco', { v: q.pagou[i] }); } { const r = rapido(tempo), t = lerdo(tempo); if (r) da(r.id, 'raio', { v: r.media }); if (t) da(t.id, 'tartaruga', { v: t.media }); } { const i = unico(us, q.n); da(i, 'curtiu', { v: q.usou[i] }); }
  for (const [c, x] of q.cats) if (x > 0 && c !== 'outros' && q.topo[c]?.quem.length === 1 && q.topo[c].v > 0) da(q.topo[c].quem[0], c, { v: q.topo[c].v });
  if (us.at(-2)[1] - us.at(-1)[1] > q.n) da(us.at(-1)[0], 'economia', { v: us.at(-1)[1] });
  { const [i] = topo(conta(e => new Date(e.at).getHours() < 5 ? e.by : null), 1), e = i && ex.filter(e => e.by === i && new Date(e.at).getHours() < 5).at(-1); if (e) da(i, 'madrugada', { h: `${new Date(e.at).getHours()}h${String(new Date(e.at).getMinutes()).padStart(2, '0')}` }); }
  { const l = ex.filter(e => !e.back).sort((a, b) => a.total - b.total); if (l.length > 2 && l[0].total <= 1000 && l[1].total > l[0].total) da(l[0].by, 'centavo', { v: l[0].total, desc: l[0].desc }); }
  { const [i, n] = topo(conta(e => e.by), 3); da(i, 'contador', { n }); }
  { const b = Object.entries(balances(ids, es.filter(e => temTodos(e, ids)))).map(([i, x]) => [i, x.bal]).sort((a, z) => z[1] - a[1]); if (b.length > 1 && b[0][1] >= 1000 && b[0][1] - b[1][1] > 1) da(b[0][0], 'credor', { v: b[0][1] }); if (b.length > 1 && b.at(-1)[1] <= -1000 && b.at(-2)[1] - b.at(-1)[1] > 1) da(b.at(-1)[0], 'devedor', { v: -b.at(-1)[1] }); }
  for (const [i] of us) if (!q.pagou[i]) da(i, 'carteira', {});
  { const t = q.n, n = i => ex.filter(e => !e.back && e.shares[i]).length, l = us.map(([i]) => [i, n(i)]).sort((a, b) => a[1] - b[1]); if (l[0][1] < t / 2 && l[0][1] < l[1][1]) da(l[0][0], 'fantasma', { n: l[0][1], t }); for (const i of ids) if (!(q.usou[i] > 0) && !T[i].length) da(i, 'fantasma', { n: n(i), t }); }
  { const o = {}; for (const e of es) if (!e.del) for (const c of e.com || []) if (c.flag) o[c.by] = (o[c.by] || 0) + 1; const [i, n] = topo(Object.entries(o).sort((a, b) => b[1] - a[1]), 1); da(i, 'advogado', { n }); }
  for (const [i, v] of us) if (!T[i].some(x => x.k === 'curtiu' || x.k === 'economia')) da(i, 'equilibrio', { v }); return T; // quem ficou na ponta não é o do meio
}
const temTodos = (e, ids) => [e.payer, e.from, e.to, ...Object.keys(e.payers || {}), ...Object.keys(e.shares || {})].every(i => i == null || ids.includes(i));
export const lugar = (o, eu, folga = 1) => { const l = ordem(o).filter(x => x[1] > 0), v = o[eu] || 0; return v > 0 ? { pos: 1 + l.filter(x => x[1] - v > folga).length, de: l.length } : null; };
