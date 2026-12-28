// Entende frases como "cerveja 80", "uber 23,50 ontem", "mercado 120 Bruno pagou", "pizza 90 com Caio e Duda"
const sem = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const NUM = /(r\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2})|\.(\d{1,2})(?!\d))?(\s*(?:reais|real|contos?|pila|pilas|mangos?)\b)?/gi;
const re = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// pessoas: [{id, name}], eu: id de quem está digitando, hoje: 'AAAA-MM-DD'
export function entende(frase, pessoas, eu, hoje) {
  let t = ' ' + String(frase || '').replace(/\s+/g, ' ').trim() + ' '; const r = { total: 0, desc: '', payer: eu, who: null, date: hoje };
  // valor: o que tem R$, "reais" ou centavos; senão, o último número ("2 fardos de cerveja 80")
  const ns = [...t.matchAll(NUM)].map(m => ({ i: m.index, n: m[0].length, forte: !!(m[1] || m[3] || m[4] || m[5]), c: +m[2].replace(/\./g, '') * 100 + +((m[3] || m[4] || '').padEnd(2, '0') || 0) })).filter(x => x.c > 0 && x.c <= 100_000_000);
  const v = ns.filter(x => x.forte).at(-1) || ns.at(-1);
  if (v) { r.total = v.c; t = t.slice(0, v.i) + ' ' + t.slice(v.i + v.n); }
  // nomes, do mais comprido para o mais curto, para "Ana Paula" ganhar de "Ana"
  const ps = [...pessoas].sort((a, b) => b.name.length - a.name.length), alt = ps.map(p => re(sem(p.name))).join('|');
  const id = n => { n = sem(n).trim(); return n === 'eu' || n === 'mim' ? eu : ps.find(p => sem(p.name) === n)?.id; };
  // tira o acento sem mudar o tamanho, para os índices valerem na frase original
  const plano = s => [...s].map(c => sem(c)[0] || c).join('');
  const N = `(?:${alt ? alt + '|' : ''}eu|mim)`, LISTA = `${N}(?:\\s*(?:,|e|\\+|&)\\s*${N})*`;
  const corta = (rx, fn) => { const m = new RegExp(rx, 'i').exec(plano(t)); if (!m) return; const ids = [...m[1].matchAll(new RegExp(`(?<![a-z])${N}(?![a-z])`, 'gi'))].map(x => id(x[0])).filter(Boolean); if (!ids.length) return; fn(ids); t = t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length); };
  corta(`(?<![a-z])(${N}) pag(?:ou|uei|o)(?![a-z])`, i => r.payer = i[0]); corta(`(?<![a-z])pag[oa] (?:por|pel[oa]) (${N})(?![a-z])`, i => r.payer = i[0]);
  corta(`(?<![a-z])(?:menos|sem|tirando) (?:[oa] )?(${LISTA})(?![a-z])`, i => r.who = pessoas.map(p => p.id).filter(x => !i.includes(x)));
  corta(`(?<![a-z])(?:so|apenas|entre|pra|para|p\\/) (${LISTA})(?![a-z])`, i => r.who = [...new Set(i)]);
  corta(`(?<![a-z])com (?:[oa] )?(${LISTA})(?![a-z])`, i => r.who = [...new Set([eu, ...i])]);
  const d = /(?<![a-z])(hoje|ontem|anteontem)(?![a-z])/i.exec(plano(t));
  if (d) { const [y, m, x] = hoje.split('-').map(Number), q = new Date(Date.UTC(y, m - 1, x - { hoje: 0, ontem: 1, anteontem: 2 }[d[1].toLowerCase()])); r.date = q.toISOString().slice(0, 10); t = t.slice(0, d.index) + ' ' + t.slice(d.index + d[0].length); }
  t = t.replace(/(?<![\p{L}])(gastei|paguei|comprei|foi|deu|custou|no valor)(?![\p{L}])/giu, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:de|do|da|no|na|em|com|um|uma|e|,|-|:)\s+/i, '').replace(/[\s,;:-]+$/, '').replace(/\s+(?:de|por|no|na|em|a|e|com)$/i, '').trim();
  r.desc = t ? t[0].toLocaleUpperCase('pt-BR') + t.slice(1) : '';
  return r;
}
