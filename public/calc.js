// Toda a conta do app mora aqui, sempre em centavos inteiros.
// O mesmo arquivo roda no celular (prévia) e no servidor (valor gravado).

export const brl = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const sum = a => a.reduce((x, y) => x + y, 0);

// Reparte `total` conforme os pesos, sem perder nem criar centavo.
// Os centavos que sobram vão para as maiores frações; o empate roda entre as pessoas.
export function allocate(total, weights) {
  const W = sum(weights), n = weights.length;
  if (!n || W <= 0) return null;
  const raw = weights.map(w => total * w / W);
  const out = raw.map(r => Math.floor(r + 1e-9));
  const start = total % n;
  const order = raw.map((r, i) => ({ i, f: weights[i] > 0 ? Math.round((r - out[i]) * 1e6) : -1, k: (i - start + n) % n }))
    .sort((a, b) => b.f - a.f || a.k - b.k);
  let left = total - sum(out);
  for (let j = 0; left > 0; j = (j + 1) % n) if (weights[order[j].i] > 0) { out[order[j].i]++; left--; }
  return out;
}

const toMap = (ids, vals) => Object.fromEntries(ids.map((id, i) => [id, vals[i]]).filter(([, v]) => v > 0));

// split: {mode:'equal', who:[id]} | {mode:'parts', parts:{id:n}} | {mode:'exact', vals:{id:cents}}
//      | {mode:'items', items:[{name, cents, who:[id]}]}
// Devolve {shares:{id:cents}} ou {error, rest}
export function computeShares(total, split) {
  if (!Number.isInteger(total) || total <= 0) return { error: 'Coloque o valor do gasto.' };
  if (split.mode === 'equal') {
    if (!split.who.length) return { error: 'Escolha quem entra na divisão.' };
    return { shares: toMap(split.who, allocate(total, split.who.map(() => 1))) };
  }
  if (split.mode === 'parts') {
    const ids = Object.keys(split.parts).filter(i => split.parts[i] > 0);
    if (!ids.length) return { error: 'Dê pelo menos uma parte para alguém.' };
    return { shares: toMap(ids, allocate(total, ids.map(i => split.parts[i]))) };
  }
  if (split.mode === 'exact') {
    const ids = Object.keys(split.vals).filter(i => split.vals[i] > 0);
    const rest = total - sum(ids.map(i => split.vals[i]));
    if (rest > 0) return { error: `Falta distribuir ${brl(rest)}.`, rest };
    if (rest < 0) return { error: `Passou ${brl(-rest)} do total.`, rest };
    return { shares: toMap(ids, ids.map(i => split.vals[i])), rest: 0 };
  }
  if (split.mode === 'items') {
    const items = split.items.filter(i => i.cents > 0);
    if (!items.length) return { error: 'Adicione os itens da conta.' };
    const s = sum(items.map(i => i.cents)), rest = total - s;
    const lost = items.find(i => !i.who.length);
    if (lost) return { error: `Marque quem consumiu ${lost.name || 'o item de ' + brl(lost.cents)}.`, rest };
    if (rest < 0) return { error: `Os itens passam ${brl(-rest)} do total.`, rest };
    const w = {};
    for (const it of items) for (const id of it.who) w[id] = (w[id] || 0) + it.cents / it.who.length;
    const ids = Object.keys(w);
    return { shares: toMap(ids, allocate(total, ids.map(i => w[i]))), rest };
  }
  return { error: 'Forma de dividir desconhecida.' };
}

// Quem pagou e quanto. Um gasto pode ter um pagador só ou vários.
export const paidBy = e => e.payers || { [e.payer]: e.total };
export function checkPayers(total, payers) {
  const rest = total - sum(Object.values(payers));
  return rest > 0 ? `Falta dizer quem pagou ${brl(rest)}.` : rest < 0 ? `Os pagamentos passam ${brl(-rest)} do total.` : null;
}

// Saldo de cada um: positivo recebe, negativo deve. A soma é sempre zero.
export function balances(ids, entries) {
  const m = Object.fromEntries(ids.map(i => [i, { paid: 0, used: 0, sent: 0, got: 0, bal: 0 }]));
  for (const e of entries) {
    if (e.del || e.pend) continue;
    if (e.kind === 'exp') {
      const k = e.back ? -1 : 1; // devolução: dinheiro que voltou, conta ao contrário
      for (const [id, v] of Object.entries(paidBy(e))) m[id].paid += k * v;
      for (const [id, v] of Object.entries(e.shares)) m[id].used += k * v;
    } else { m[e.from].sent += e.total; m[e.to].got += e.total; }
  }
  for (const x of Object.values(m)) x.bal = x.paid - x.used + x.sent - x.got;
  return m;
}

// Casal: dois acertam como um só. Os lançamentos não mudam, só a hora de somar quem deve para quem.
// J leva cada pessoa do casal para quem representa os dois; o que um deve para o outro sai da conta.
export const juntos = (casais, eu) => { const J = {}; for (const [a, b] of casais || []) J[a] = J[b] = a === eu || b === eu ? eu : a; return J; };
const une = (l, J) => J ? l.map(d => ({ from: J[d.from] || d.from, to: J[d.to] || d.to, total: d.total })).filter(d => d.from !== d.to) : l;
// Quem deve para quem em um lançamento: [{from, to, total}]
export const dividas = (e, J) => une(cruas(e), J);
function cruas(e) {
  if (e.del || e.pend) return []; // pagamento que ninguém confirmou ainda não abate
  if (e.kind === 'pay') return [{ from: e.to, to: e.from, total: e.total }]; // pagar abate a dívida
  const n = { ...paidBy(e) }; for (const [i, v] of Object.entries(e.shares)) n[i] = (n[i] || 0) - v;
  const l = Object.entries(n), cred = l.filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), deb = l.filter(x => x[1] < 0).map(([i, v]) => [i, -v]).sort((a, b) => b[1] - a[1]), out = [];
  for (let i = 0, j = 0; i < deb.length && j < cred.length;) {
    const v = Math.min(deb[i][1], cred[j][1]), [a, b] = [deb[i][0], cred[j][0]];
    out.push(e.back ? { from: b, to: a, total: v } : { from: a, to: b, total: v });
    if (!(deb[i][1] -= v)) i++;
    if (!(cred[j][1] -= v)) j++;
  }
  return out;
}
// Quanto `b` deve para `a` só por este lançamento. Negativo: `a` é quem deve.
export const entreDois = (e, a, b, J) => sum(dividas(e, J).map(d => d.from === b && d.to === a ? d.total : d.from === a && d.to === b ? -d.total : 0));
// Conta direta: cada um acerta com quem pagou para ele, já descontando o que vai e volta entre os dois.
// Somando os acertos de uma pessoa dá sempre o saldo dela.
export function acertos(entries, J) {
  const m = new Map();
  for (const e of entries) for (const d of dividas(e, J)) { const k = d.from < d.to, c = k ? d.from + ' ' + d.to : d.to + ' ' + d.from; m.set(c, (m.get(c) || 0) + (k ? d.total : -d.total)); }
  return [...m].filter(([, v]) => v).map(([c, v]) => { const [a, b] = c.split(' '); return v > 0 ? { from: a, to: b, total: v } : { from: b, to: a, total: -v }; }).sort((a, b) => b.total - a.total);
}

// Menor número de transferências que zera todo mundo.
// Até 14 pessoas procura a melhor divisão em subgrupos que se zeram sozinhos.
export function settle(bal) {
  const p = Object.entries(bal).filter(([, v]) => v !== 0);
  const n = p.length;
  if (!n) return [];
  let groups = [p];
  if (n <= 14) {
    const N = 1 << n, S = new Float64Array(N), dp = new Int8Array(N), via = new Int8Array(N).fill(-1);
    for (let m = 1; m < N; m++) {
      const low = 31 - Math.clz32(m & -m);
      S[m] = S[m & (m - 1)] + p[low][1];
      let best = -1;
      for (let i = 0; i < n; i++) if (m >> i & 1 && dp[m ^ 1 << i] > best) { best = dp[m ^ 1 << i]; via[m] = i; }
      dp[m] = best + (S[m] === 0 ? 1 : 0);
    }
    groups = [];
    for (let m = N - 1; m; m ^= 1 << via[m]) { if (S[m] === 0) groups.push([]); groups.at(-1).push(p[via[m]]); }
  }
  const out = [];
  for (const g of groups) {
    const cred = g.filter(x => x[1] > 0).map(x => [...x]).sort((a, b) => b[1] - a[1]);
    const deb = g.filter(x => x[1] < 0).map(x => [x[0], -x[1]]).sort((a, b) => b[1] - a[1]);
    for (let i = 0, j = 0; i < deb.length && j < cred.length;) {
      const v = Math.min(deb[i][1], cred[j][1]);
      out.push({ from: deb[i][0], to: cred[j][0], total: v });
      if (!(deb[i][1] -= v)) i++;
      if (!(cred[j][1] -= v)) j++;
    }
  }
  return out.sort((a, b) => b.total - a.total);
}

// ---- Pix ----
const digits = s => String(s).replace(/\D/g, '');
export function normalizePix(type, key) {
  key = String(key || '').trim();
  if (type === 'cpf') {
    const d = digits(key);
    if (d.length !== 11 || /^(\d)\1+$/.test(d)) return null;
    for (const n of [9, 10]) {
      let s = 0; for (let i = 0; i < n; i++) s += d[i] * (n + 1 - i);
      if ((s * 10 % 11) % 10 !== +d[n]) return null;
    }
    return d;
  }
  if (type === 'tel') {
    let d = digits(key); if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
    return /^[1-9]\d9\d{8}$/.test(d) ? '+55' + d : null;
  }
  if (type === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(key) && key.length <= 77 ? key.toLowerCase() : null;
  if (type === 'rand') return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key) ? key.toLowerCase() : null;
  return null;
}
// Que tipo de chave é, pelo jeito que foi escrita. 11 números soltos podem ser CPF e celular ao mesmo tempo.
export function tiposPix(key) {
  const k = String(key || '').trim(); if (/^\d{3}\.\d{3}\.\d{3}-?\d{2}$/.test(k)) return normalizePix('cpf', k) ? ['cpf'] : [];
  if (/^\+|\(/.test(k)) return normalizePix('tel', k) ? ['tel'] : []; if (/[a-z@]/i.test(k)) return ['email', 'rand'].filter(t => normalizePix(t, k)); return ['tel', 'cpf'].filter(t => normalizePix(t, k));
}
export function pixCode({ key, name }, cents) {
  const f = (id, v) => id + String(v.length).padStart(2, '0') + v;
  const clean = (s, n) => s.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/[^A-Za-z0-9 ]/g, '').trim().slice(0, n).trim().toUpperCase();
  const s = f('00', '01') + f('26', f('00', 'br.gov.bcb.pix') + f('01', key)) + f('52', '0000') + f('53', '986')
    + f('54', (cents / 100).toFixed(2)) + f('58', 'BR') + f('59', clean(name, 25) || 'RECEBEDOR') + f('60', 'BRASIL') + f('62', f('05', '***')) + '6304';
  let c = 0xffff;
  for (const ch of s) { c ^= ch.charCodeAt(0) << 8; for (let i = 0; i < 8; i++) c = (c & 0x8000 ? c << 1 ^ 0x1021 : c << 1) & 0xffff; }
  return s + c.toString(16).toUpperCase().padStart(4, '0');
}
