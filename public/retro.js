// Retrospectiva do grupo em capítulos de tela cheia. Abre sozinha na primeira visita ao dashboard e depois só por botão.
import { numeros, dupla, titulo, rapido, lerdo, lugar } from './numeros.js';
import { ic } from './icons.js';

const TIT = {
  banco: ['O banco da galera', v => `Paguei ${v.brl} na hora, mais que todo mundo.`], raio: ['Relâmpago do Pix', v => `${v.dias} para pagar, e não devo nada.`], tartaruga: ['Tartaruga do Pix', v => `${v.dias} em média para pagar. Foi mal, galera.`],
  curtiu: ['Quem mais aproveitou', v => `Ninguém gastou mais: ${v.brl} na minha conta.`], bebida: ['Alma do bar', v => `${v.brl} em bebida, recorde do grupo.`], comida: ['Bom de garfo', v => `${v.brl} em comida, recorde do grupo.`], mercado: ['Carrinho cheio', v => `${v.brl} em mercado, recorde do grupo.`],
  transporte: ['Sempre na estrada', v => `${v.brl} em transporte, recorde do grupo.`], festa: ['Presença confirmada', v => `${v.brl} em festa, recorde do grupo.`], passeio: ['Pronto para o rolê', v => `${v.brl} em passeio, recorde do grupo.`], casa: ['Suíte master', v => `${v.brl} em casa, recorde do grupo.`],
  economia: ['Mestre da economia', v => `Só ${v.brl}. Ninguém gastou menos.`], equilibrio: ['Equilíbrio em pessoa', v => `${v.brl}, nem o que mais gastou, nem o que menos.`], solo: ['Carreira solo', v => `${v.brl} por minha conta.`],
};
// Monta os capítulos. Só entra o que o grupo tem de verdade; empate não aponta ninguém.
// x: { S, es, tempo, nm, mim, sigla, cru, vb, brl, esc, nd, pcento, cats, cor, ini, dia, lista }
export function capitulos(x) {
  const { S, es, tempo, nm, vb, brl, esc, nd, cats, cor, ini } = x, eu = S.me, q = numeros(es), pos = q.cats.filter(c => c[1] > 0), l = [], us = Object.entries(q.usou).filter(u => u[1] > 0).sort((a, b) => b[1] - a[1]), pg = Object.entries(q.pagou).filter(u => u[1] > 0).sort((a, b) => b[1] - a[1]);
  const P = id => ({ cor: cor(id), ini: ini(id) }), n = (v, a, b) => `${v} ${v === 1 ? a : b}`, topoU = us[0] && us[0][1] - (us[1]?.[1] || 0) > 1, minha = q.usou[eu] || 0, lug = lugar(q.usou, eu), ativ = S.members.filter(m => !m.gone);
  l.push({ f: 'azul', cena: 'mesa', dados: { cores: ativ.map(m => cor(m.id)) }, k: 'Retrospectiva', g: esc(S.name), p: `${n(ativ.length, 'pessoa', 'pessoas')}, ${n(q.n, 'gasto', 'gastos')} e ${n(q.corridos, 'dia', 'dias')}.<br>Bora ver no que deu?` });
  l.push({ f: 'verde', cena: 'pilha', dados: {}, k: 'No total, a gente gastou', num: q.total, p: us.length > 1 ? `Dá ${brl(Math.round(q.total / us.length))} por pessoa.` : '' });
  if (us.length > 1 && lug) { const v = us.slice(0, 8), i = v.findIndex(u => u[0] === eu), a = i < 0 ? [...v.slice(0, 7), [eu, minha]] : v; l.push({ f: 'verm', cena: 'barras', dados: { dados: a.map(([d, c]) => ({ v: c, cor: d === eu ? '#ffc928' : '#ffffff' })), dest: a.findIndex(u => u[0] === eu) }, k: 'Desse total, a minha parte foi', num: minha, p: `${nm(eu)} ${lug.pos === 1 ? 'gastei mais que todo mundo' : `fiquei em <b>${lug.pos}º</b> lugar entre ${lug.de}`}.` }); }
  if (pos.length) { const [c, v] = pos[0], r = pos.slice(1, 3).map(y => cats[y[0]] || 'Outros'), s = pos.reduce((a, b) => a + b[1], 0); l.push({ f: 'noite', cena: 'rosca', dados: { dados: pos.map(([y, z]) => ({ v: z, cor: x.corCat(y) })) }, k: 'O dinheiro foi embora em', g: cats[c] || 'Outros', p: `<b>${brl(v)}</b>, ${x.pcento(v / s)} de tudo.${r.length ? `<br>Depois ${r.length > 1 ? 'vieram' : 'veio'} ${r.join(' e ')}.` : ''}` }); }
  if (topoU && us.length > 1) { const g = us.slice(0, 3); l.push({ f: 'amar', raios: 1, dur: 8, cena: 'podio', dados: { gente: g.map(u => P(u[0])) }, k: 'O pódio de quem mais gastou', g: nm(us[0][0]), sus: g.length > 2 ? 2.7 : 1.8, p: `<ol class="rtpod">${g.map(([i, v], y) => `<li style="--d:${(g.length > 2 ? [2.9, 1.9, 1.1] : [2, 1.1])[y]}s"><b>${y + 1}º</b><span class="corta">${nm(i)}</span><b class="num">${brl(v)}</b></li>`).join('')}</ol>` }); }
  if (pg.length && pg[0][1] - (pg[1]?.[1] || 0) > 1 && us.length > 1) l.push({ f: 'roxo', cena: 'cartao', dados: { ...P(pg[0][0]), nome: x.sigla(pg[0][0]), valor: brl(pg[0][1]) }, k: 'Quem segurou a conta', g: nm(pg[0][0]), p: `${vb(pg[0][0], 'Tirou', 'Tirei')} <b>${brl(pg[0][1])}</b> do bolso na hora, para acertar depois.` });
  { const d = {}; for (const e of q.ex) d[e.date] = (d[e.date] || 0) + (e.back ? -1 : 1) * e.total; const o = Object.entries(d).filter(y => y[1] > 0).sort((a, b) => b[1] - a[1]);
    if (o.length > 1 && o[0][1] > o[1][1]) { const [k, v] = o[0], m = q.ex.filter(e => e.date === k && !e.back).sort((a, b) => b.total - a.total)[0], t = o.slice(0, 9).map(y => y[0]).sort(); l.push({ f: 'mar2', cena: 'barras', dados: { dados: t.map(y => ({ v: d[y], cor: y === k ? '#ffc928' : '#ffffff' })), dest: t.indexOf(k) }, k: 'O dia mais caro', g: x.diaC(k), p: `<b>${brl(v)}</b> num dia só.${m ? `<br>O maior foi ${esc(m.desc)}.` : ''}` }); } }
  const r = rapido(tempo), t = lerdo(tempo), du = us.length > 2 ? dupla(es, eu) : null, ti = titulo(q, tempo, eu), dias = v => v < .05 ? 'No mesmo dia' : cap(nd(v));
  if (r) l.push({ f: 'azul', raios: 1, cena: 'raio', dados: P(r.id), k: 'Relâmpago do Pix', g: nm(r.id), p: r.media < .05 ? `${vb(r.id, 'Paga', 'Pago')} no mesmo dia e não ${vb(r.id, 'deve', 'devo')} nada.` : `${dias(r.media)} em média para pagar, e não ${vb(r.id, 'deve', 'devo')} nada.` });
  if (t) l.push({ f: 'mata', cena: 'tartaruga', dados: { ...P(t.id), outros: ativ.filter(m => m.id !== t.id).map(m => P(m.id)) }, k: 'Tartaruga do Pix', g: nm(t.id), p: `<b>${dias(t.media)}</b> em média para pagar.<br>${t.id === eu ? 'Foi mal, galera.' : 'Devagar e sempre, né?'}` });
  if (du) l.push({ f: 'laran', cena: 'brinde', dados: { a: cor(eu), b: cor(du.id) }, k: 'Minha dupla no racha', g: nm(du.id), p: `A gente dividiu <b>${n(du.vezes, 'gasto', 'gastos')}</b>. Um brinde!` });
  const [tn, tf] = TIT[ti.k], porque = tf({ brl: brl(ti.v), dias: dias(ti.v) });
  l.push({ f: 'noite', raios: 1, cena: 'confete', dados: { cores: ['#ffc928', '#3c66ea', '#eb6263', '#0aac23', '#ffffff'], selo: 1 }, k: `E o título de ${nm(eu).replace('Eu', '').trim().replace(/[()]/g, '')} é`, selo: tn, p: porque });
  l.push({ f: 'azul', fim: 1, cena: 'confete', dados: { cores: ['#ffc928', '#ffffff', '#8fabff'] }, carta: { grupo: S.name, nome: x.sigla(eu), titulo: tn, linhas: [['Eu gastei', brl(minha)], ['O grupo gastou', brl(q.total)], pos.length && ['Foi embora em', cats[pos[0][0]] || 'Outros'], du && ['Minha dupla', x.cru(du.id)], lug && us.length > 1 && ['Lugar no ranking', `${lug.pos}º de ${lug.de}`]].filter(Boolean) } });
  return l;
}
const txt = h => { const e = document.createElement('i'); e.innerHTML = h; return e.textContent.replace(/"/g, '&quot;'); }, esc2 = s => s.replace(/&quot;/g, '"').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
// letra por letra, cada uma entra pulando e continua balançando
const letras = (h, d0) => { let n = 0; return txt(h).split(' ').map(w => `<span class="pl" aria-hidden="true">${[...w.replace(/&quot;/g, '"')].map(c => `<i style="--d:${(d0 + n * .045).toFixed(2)}s;--n:${n++}">${esc2(c)}</i>`).join('')}</span>`).join(' '); };
// número que gira igual caça-níquel e para no valor certo
const rolos = s => { let n = 0; return `<span aria-hidden="true">${[...s].map(c => /\d/.test(c) ? `<span class="od"><span style="--p:${10 + +c};--d:${(.15 + n * .1).toFixed(2)}s;--t:${(1.1 + n++ * .12).toFixed(2)}s">${'01234567890123456789'.split('').map(x => `<b>${x}</b>`).join('')}</span></span>` : c === '\u00a0' || c === ' ' ? '&nbsp;' : c).join('')}</span>`; };
const cap = s => s[0].toUpperCase() + s.slice(1), calmo = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

// A carta para postar: imagem em pé, do tamanho de um story. Só leva os meus números e o total do grupo.
async function pintaCarta(c) {
  try { await document.fonts.load('800 80px Gabarito'); } catch { /* usa a letra do celular */ }
  const W = 1080, H = 1920, cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = W; cv.height = H; const F = (p, w = 700) => `${w} ${p}px Gabarito,system-ui,sans-serif`;
  x.fillStyle = '#1b45c4'; x.fillRect(0, 0, W, H); x.save(); x.translate(W / 2, 640); x.fillStyle = '#ffffff12'; for (let i = 0; i < 16; i++) { x.rotate(Math.PI / 8); x.beginPath(); x.moveTo(0, 0); x.lineTo(-190, -1700); x.lineTo(190, -1700); x.fill(); } x.restore();
  const cabe = (t, max, p, w) => { do x.font = F(p, w); while (x.measureText(t).width > max && (p -= 4) > 24); return p; }, linhas = (t, max, p) => { const ps = t.split(' '), l = ['']; x.font = F(p, 800); for (const w of ps) { const u = (l.at(-1) + ' ' + w).trim(); if (x.measureText(u).width > max && l.at(-1)) l.push(w); else l[l.length - 1] = u; } return l; };
  x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; x.font = F(46, 600); x.fillText('Retrospectiva', W / 2, 190); cabe(c.grupo, 900, 84, 800); x.fillText(c.grupo, W / 2, 290);
  x.fillStyle = '#ffc928'; x.beginPath(); x.roundRect(80, 380, W - 160, 1230, 80); x.fill(); x.strokeStyle = '#e5a900'; x.lineWidth = 8; x.beginPath(); x.roundRect(108, 408, W - 216, 1174, 58); x.stroke();
  x.fillStyle = '#1a1a1a'; x.font = F(48, 600); x.fillText(`O título de ${c.nome} é`, W / 2, 530); const tl = linhas(c.titulo, 780, 112); x.font = F(112, 800); tl.forEach((t, i) => x.fillText(t, W / 2, 655 + i * 112)); let y = 655 + tl.length * 112 + 20; const passo = Math.min(140, (1560 - y) / c.linhas.length);
  c.linhas.forEach(([a, b], i) => { x.fillStyle = '#d99f00'; x.fillRect(170, y - 10, W - 340, 4); x.fillStyle = '#1a1a1a'; x.textAlign = 'left'; x.font = F(42, 500); x.fillText(a, 170, y + passo * .58); x.textAlign = 'right'; const la = x.measureText(a).width; cabe(b, W - 340 - la - 30, 56, 800); x.fillText(b, W - 170, y + passo * .58); y += passo; });
  x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = F(60, 800); x.fillText('Racha Aí', W / 2, 1745); x.font = F(38, 500); x.fillText(location.host, W / 2, 1805); return cv;
}

let aberta = null; export const retroAberta = () => !!aberta;
export function abreRetro(caps, { brl, toast, aoFim }) {
  if (aberta) return; const antes = document.activeElement, R = document.createElement('div'); R.className = 'rt'; R.setAttribute('role', 'dialog'); R.setAttribute('aria-modal', 'true'); R.setAttribute('aria-label', 'Retrospectiva'); R.tabIndex = -1;
  R.innerHTML = `<div class="rtq"><div class="rtbg" aria-hidden="true"></div><div class="rt3" aria-hidden="true"></div><button class="rtz a" aria-label="Anterior"></button><button class="rtz p" aria-label="Próximo"></button><div class="rtb" aria-hidden="true">${caps.map(() => '<i><b></b></i>').join('')}</div><div class="rtc"><b>Racha Aí</b><button data-r="pausa" aria-label="Pausar"></button><button data-r="fecha" aria-label="Fechar e ver o dashboard">${ic('fecha', 26)}</button></div><div class="rts" aria-live="polite"></div></div>`;
  const $ = s => R.querySelector(s), Q = $('.rtq'), T = $('.rts'), app = document.getElementById('app'), quieto = calmo(); let toque = null, i = -1, t = 0, ant = 0, pausado = quieto, segura = false, pal = null, vivo = true, arq = null, conta = 0;
  // a cor nova explode de onde a pessoa tocou, com o letreiro ou os raios já dentro
  function fundo(c, ida) {
    const B = $('.rtbg'), d = document.createElement('div'), q = Q.getBoundingClientRect(), px = toque ? toque.x - q.left : ida ? q.width : 0, py = toque ? toque.y - q.top : q.height * .6; toque = null; d.className = 'rtl' + (quieto || !B.children.length ? ' ja' : ''); d.style.cssText = `background:var(--f-${c.f});--x:${px}px;--y:${py}px`;
    const pal = c.letreiro || (c.g && !c.num ? txt(c.g) : ''); d.innerHTML = c.raios ? '<div class="rtfx"></div>' : pal ? `<div class="rtmq">${Array.from({ length: 7 }, (_, k) => `<p style="--v:${16 + k % 3 * 5}s"><span>${esc2(`${pal} `.repeat(Math.max(4, Math.ceil(60 / pal.length))))}</span></p>`).join('')}</div>` : '<div class="rtan"><i></i><i></i><i></i><i></i></div>';
    B.append(d); while (B.children.length > 3) B.firstChild.remove(); setTimeout(() => { while (d.previousSibling) d.previousSibling.remove(); }, 650);
  }
  const icP = () => { const b = $('[data-r=pausa]'); b.innerHTML = pausado ? '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>' : '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>'; b.setAttribute('aria-label', pausado ? 'Continuar' : 'Pausar'); b.hidden = quieto; };
  const para = () => { const p = pausado || segura; Q.classList.toggle('pausa', p && !quieto); pal?.pausa(p && !quieto); };
  const cena = () => { const c = caps[i]; try { pal?.cena(c.cena, c.dados, $('.rtv') || Q); } catch { pal?.fim(); pal = null; } };
  function vai(n) {
    if (n >= caps.length || n < 0 || n === i) return; const ida = n > i; i = n; t = 0; const c = caps[i], meu = ++conta; fundo(c, ida); Q.className = `rtq f-${c.f}${c.raios ? ' raios' : ''}${c.fim ? ' ultima' : ''}${c.cena === 'confete' ? ' confe' : c.cena === 'pilha' ? ' chove' : ''}`; [...$('.rtb').children].forEach((b, k) => b.firstChild.style.transform = `scaleX(${k < i ? 1 : 0})`);
    $('.rtz.a').hidden = i === 0; $('.rtz.p').hidden = !!c.fim; $('[data-r=pausa]').style.visibility = c.fim ? 'hidden' : '';
    if (c.fim) { T.innerHTML = `<div class="rtcarta"></div><div class="rtbt"><button class="btn am cheio" data-r="posta" disabled>${ic('manda', 20)} Postar a minha carta</button><button class="btn cheio rtver" data-r="fecha">Ver o dashboard</button><button class="rtnovo" data-r="denovo">Ver de novo</button></div><div class="rtv" hidden></div>`; carta(c.carta, meu); }
    else { const tam = String(c.g || '').replace(/<[^>]+>/g, '').length; T.innerHTML = `<div class="rtt"><p class="rtk">${c.k}</p>${c.num != null ? `<p class="rtg num" aria-label="${brl(c.num)}">${rolos(brl(c.num))}</p>` : c.selo ? '' : `<p class="rtg ${tam > 14 ? 'lon' : tam > 9 ? 'med' : ''}" aria-label="${txt(c.g)}">${letras(c.g, c.sus || .12)}</p>`}</div><div class="rtv">${c.selo ? `<div class="rtselo"><span>${c.selo}</span></div>` : ''}</div><div class="rtp">${c.p || ''}</div>`; }
    // palavra comprida encolhe em vez de quebrar no meio
    for (const g of [$('.rtg:not(.num)'), $('.rtselo span')]) if (g) { let p = parseFloat(getComputedStyle(g).fontSize); g.style.overflowWrap = 'normal'; while (g.scrollWidth > g.clientWidth + 1 && p > 26) g.style.fontSize = (p -= 3) + 'px'; g.style.overflowWrap = ''; }
    if (c.num != null) { const g = $('.rtg.num'), f = brl(c.num).length; g.style.setProperty('--n', Math.max(8, f)); }
    para(); cena();
  }
  async function carta(c, meu) {
    try { const cv = await pintaCarta(c); if (!vivo || meu !== conta) return; const im = new Image(); im.alt = `${c.titulo}. ${c.linhas.map(l => l.join(': ')).join('. ')}`; im.src = cv.toDataURL('image/png'); $('.rtcarta').append(im); const b = await new Promise(r => cv.toBlob(r, 'image/png')); arq = new File([b], 'minha-retrospectiva.png', { type: 'image/png' }); const bt = $('[data-r=posta]'); if (bt) bt.disabled = false; } catch { $('[data-r=posta]')?.remove(); }
  }
  async function posta() {
    if (navigator.canShare?.({ files: [arq] })) try { await navigator.share({ files: [arq] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(arq); a.download = arq.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Imagem salva. Agora é só postar.');
  }
  const roda = n => { if (!vivo) return; requestAnimationFrame(roda); const dt = Math.min(.1, (n - ant) / 1000 || 0); ant = n; const c = caps[i]; if (pausado || segura || document.hidden || !c) return; t += dt; if (c.fim) return; const d = c.dur || 6; $('.rtb').children[i].firstChild.style.transform = `scaleX(${Math.min(1, t / d)})`; if (t >= d) vai(i + 1); };
  function fecha() { if (!vivo) return; vivo = false; aberta = null; pal?.fim(); removeEventListener('keydown', tecla); removeEventListener('hashchange', fecha); removeEventListener('deviceorientation', inclina); R.classList.add('sai'); app.inert = false; document.documentElement.classList.remove('rton'); setTimeout(() => R.remove(), quieto ? 0 : 260); if (antes?.isConnected) antes.focus({ preventScroll: true }); aoFim?.(); }
  const tecla = e => { if (e.key === 'Escape') fecha(); else if (e.key === 'ArrowRight') vai(i + 1); else if (e.key === 'ArrowLeft') vai(i - 1); else if (e.key === ' ' && !e.target.closest?.('button')) { e.preventDefault(); if (!quieto) { pausado = !pausado; icP(); para(); } } else if (e.key === 'Tab') { const b = [...R.querySelectorAll('button')].filter(z => !z.hidden && !z.disabled && z.style.visibility !== 'hidden'), k = b.indexOf(document.activeElement); e.preventDefault(); b[(k + (e.shiftKey ? -1 : 1) + b.length) % b.length]?.focus(); } };
  // segurar pausa, puxar para baixo fecha
  let p0 = null, ts = 0, engole = false; Q.addEventListener('pointerdown', e => { engole = false; toque = { x: e.clientX, y: e.clientY }; p0 = { x: e.clientX, y: e.clientY }; if (e.target.closest('.rtz')) ts = setTimeout(() => { segura = engole = true; para(); }, 220); });
  const solta = e => { clearTimeout(ts); if (segura) { segura = false; para(); } if (p0 && e.type === 'pointerup') { const dy = e.clientY - p0.y, dx = e.clientX - p0.x; if (dy > 90 && dy > Math.abs(dx) * 1.5) { engole = true; fecha(); } else if (Math.abs(dx) > 60) { engole = true; vai(i + (dx < 0 ? 1 : -1)); } } p0 = null; };
  for (const v of ['pointerup', 'pointercancel']) Q.addEventListener(v, solta); Q.addEventListener('contextmenu', e => e.preventDefault());
  // a cena acompanha o dedo, o mouse e, no Android, a inclinação do celular
  const olha = (x, y) => { pal?.olha(x, y); Q.style.setProperty('--ox', x.toFixed(3)); Q.style.setProperty('--oy', y.toFixed(3)); }; Q.addEventListener('pointermove', e => { const q = Q.getBoundingClientRect(); if (!quieto) olha((e.clientX - q.left) / q.width * 2 - 1, (e.clientY - q.top) / q.height * 2 - 1); }); for (const v of ['pointerup', 'pointerleave']) Q.addEventListener(v, e => { if (e.pointerType !== 'mouse' || v === 'pointerleave') olha(0, 0); });
  const inclina = e => { if (vivo && !quieto && e.gamma != null) olha(Math.max(-1, Math.min(1, e.gamma / 32)), Math.max(-1, Math.min(1, (e.beta - 45) / 40))); }; addEventListener('deviceorientation', inclina);
  R.addEventListener('click', e => { if (engole) { engole = false; return; } const z = e.target.closest('.rtz'); if (z) return vai(i + (z.classList.contains('a') ? -1 : 1)); const b = e.target.closest('[data-r]')?.dataset.r; if (b === 'fecha') fecha(); else if (b === 'pausa') { pausado = !pausado; icP(); para(); } else if (b === 'denovo') vai(0); else if (b === 'posta' && arq) posta(); });
  aberta = { fecha }; document.body.append(R); app.inert = true; document.documentElement.classList.add('rton'); addEventListener('keydown', tecla); addEventListener('hashchange', fecha); R.focus({ preventScroll: true }); icP(); vai(0); requestAnimationFrame(roda);
  import('./grafico3d.js').then(m => { if (!vivo) return; pal = m.palco($('.rt3')); para(); cena(); }).catch(() => { pal = null; }); // sem 3D, os textos contam a história do mesmo jeito
}
