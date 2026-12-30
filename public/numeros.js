// Contas do dashboard. Só lê os lançamentos, sempre em centavos inteiros, e roda no celular.
import { dividas, paidBy } from './calc.js';

const DIA = 864e5, num = d => Date.parse(d + 'T00:00:00Z') / DIA;
export const diasEntre = (a, b) => Math.max(0, num(b) - num(a));
const sinal = e => e.back ? -1 : 1; // devolução conta ao contrário

// Quanto tempo cada um leva para pagar. Cada dívida nasce na data do gasto e o pagamento quita a mais antiga primeiro.
// Gasto que vai e volta entre os dois só desconta: não é pagamento, então não entra no tempo.
// Pagamento avisado conta como pago (quem deve fez a parte dele), menos quando avisaram que não caiu.
export function demora(entries, hoje) {
  const fila = new Map(), r = {}, P = id => r[id] ||= { pago: 0, soma: 0, aberto: 0, somaA: 0, desde: null };
  const lotes = (de, para) => { const k = de + ' ' + para; if (!fila.has(k)) fila.set(k, []); return fila.get(k); };
  const consome = (l, v, fn) => { while (v > 0 && l.length) { const x = l[0], q = Math.min(v, x.v); fn?.(q, x.d); v -= q; if (!(x.v -= q)) l.shift(); } return v; };
  const ordem = entries.filter(e => !e.del && !(e.kind === 'pay' && e.pend && e.flag)).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.kind === 'pay') - (b.kind === 'pay') || a.at - b.at);
  for (const e of ordem) {
    if (e.kind === 'pay') {
      const p = P(e.from), resto = consome(lotes(e.from, e.to), e.total, (q, d) => { p.pago += q; p.soma += q * diasEntre(d, e.date); });
      if (resto && !e.pend) lotes(e.to, e.from).push({ v: resto, d: e.date }); // pagou a mais: agora é o outro que deve
    } else for (const d of dividas(e)) { const resto = consome(lotes(d.to, d.from), d.total); if (resto) lotes(d.from, d.to).push({ v: resto, d: e.date }); }
  }
  for (const [k, l] of fila) for (const x of l) { const p = P(k.split(' ')[0]); p.aberto += x.v; p.somaA += x.v * diasEntre(x.d, hoje); if (!p.desde || x.d < p.desde) p.desde = x.d; }
  // média pesada pelo valor: atrasar R$ 200 pesa mais que atrasar R$ 2. O que ainda está aberto conta até hoje.
  return Object.entries(r).filter(([, p]) => p.pago || p.aberto).map(([id, p]) => ({ id, media: (p.soma + p.somaA) / (p.pago + p.aberto), pago: p.pago, aberto: p.aberto, desde: p.desde, dias: p.desde ? diasEntre(p.desde, hoje) : 0 }))
    .sort((a, b) => b.media - a.media || b.aberto - a.aberto || (a.id < b.id ? -1 : 1));
}

// Tudo que o dashboard mostra sobre os gastos de um período ('AAAA-MM' ou null para tudo)
export function numeros(entries, mes = null) {
  const ex = entries.filter(e => e.kind === 'exp' && !e.del && (!mes || e.date.startsWith(mes))), usou = {}, pagou = {}, cat = {}, dia = {}, catQuem = {};
  const soma = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  let total = 0;
  for (const e of ex) {
    const s = sinal(e); total += s * e.total; soma(cat, e.cat, s * e.total); soma(dia, e.date, s * e.total);
    for (const [i, v] of Object.entries(e.shares)) { soma(usou, i, s * v); soma(catQuem[e.cat] ||= {}, i, s * v); }
    for (const [i, v] of Object.entries(paidBy(e))) soma(pagou, i, s * v);
  }
  const rank = o => Object.entries(o).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const gastos = ex.filter(e => !e.back), datas = Object.keys(dia).sort();
  return { ex, n: gastos.length, total, usou, pagou, cats: rank(cat), topo: Object.fromEntries(Object.entries(catQuem).map(([c, o]) => { const l = rank(o), m = l[0][1]; return [c, { v: m, quem: l.filter(x => m - x[1] <= 1).map(x => x[0]) }]; })), dias: serie(dia, datas), corridos: datas.length ? diasEntre(datas[0], datas.at(-1)) + 1 : 0, maiores: gastos.sort((a, b) => b.total - a.total || b.at - a.at).slice(0, 5), pessoas: Object.keys(usou).filter(i => usou[i]).length };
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
const unico = l => l.length && (l.length === 1 || Math.abs(l[0][1] - l[1][1]) > 1) ? l[0][0] : null; // diferença de 1 centavo é empate
const ordem = o => Object.entries(o).sort((a, b) => b[1] - a[1]);
// Quem paga mais rápido: já quitou tudo e ninguém empata. Quem mais demora: pelo menos 1 dia de média.
export const rapido = tempo => { const l = tempo.filter(x => x.pago && !x.aberto).sort((a, b) => a.media - b.media); return tempo.length > 1 && l.length && !(l[1] && l[1].media - l[0].media < .05) ? l[0] : null; };
export const lerdo = tempo => tempo.length > 1 && tempo[0].media >= 1 && tempo[0].media - tempo[1].media >= .05 ? tempo[0] : null;
// O meu título sai de um número real, na ordem do que mais chama atenção
export function titulo(q, tempo, eu) {
  const us = ordem(q.usou).filter(x => x[1] > 0), v = q.usou[eu] || 0; if (us.length < 2) return { k: 'solo', v };
  if (unico(ordem(q.pagou).filter(x => x[1] > 0)) === eu) return { k: 'banco', v: q.pagou[eu] };
  const r = rapido(tempo), t = lerdo(tempo); if (r?.id === eu) return { k: 'raio', v: r.media }; if (t?.id === eu) return { k: 'tartaruga', v: t.media };
  if (unico(us) === eu) return { k: 'curtiu', v };
  const c = q.cats.find(([c, x]) => x > 0 && c !== 'outros' && q.topo[c]?.quem.length === 1 && q.topo[c].quem[0] === eu); if (c) return { k: c[0], v: q.topo[c[0]].v };
  if (us.at(-1)[0] === eu && us.at(-2)[1] - v > 1) return { k: 'economia', v };
  return { k: 'equilibrio', v };
}
export const lugar = (o, eu) => { const l = ordem(o).filter(x => x[1] > 0), v = o[eu] || 0; return v > 0 ? { pos: 1 + l.filter(x => x[1] - v > 1).length, de: l.length } : null; };
