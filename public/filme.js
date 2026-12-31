// Filme do rolê: desenha fotos e cartas num canvas e grava em vídeo no próprio celular. Nada sai daqui.
import { cobre } from './retro.js';
const L = 720, A = 1280, FPS = 30, TROCA = .45;
const abre = async f => { const u = typeof f === 'string' ? f : URL.createObjectURL(f), i = new Image(); i.src = u; try { await i.decode(); return i; } catch { return null; } finally { if (typeof f !== 'string') URL.revokeObjectURL(u); } };
// o iPhone e o WhatsApp querem mp4; quem não souber gravar assim cai no webm
const tipo = () => ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
export function roteiro(nf, nc) { // fotos em blocos, com uma carta entre eles
  const r = [['abre', 0, 2.6]]; let f = 0; const por = nc ? Math.ceil(nf / nc) : nf; for (let c = 0; c < Math.max(nc, nf ? 1 : 0); c++) { for (let k = 0; k < por && f < nf; k++) r.push(['foto', f++, 1.7]); if (c < nc) r.push(['carta', c, 3.4]); } r.push(['fecha', 0, 2.2]); return r;
}
export async function grava({ nome, quando, gente, fotos, cartas, zoa, letra, sinal, anda }) {
  const mime = tipo(); if (!mime) throw new Error('Este celular não grava vídeo pelo navegador. As imagens você consegue postar normalmente.');
  await letra(); const [fs, cs] = await Promise.all([Promise.all(fotos.map(abre)), Promise.all(cartas.map(abre))]).then(l => l.map(q => q.filter(Boolean))); sinal.throwIfAborted();
  const cv = document.createElement('canvas'), x = cv.getContext('2d', { alpha: false }); cv.width = L; cv.height = A; const R = roteiro(fs.length, cs.length); let s = 0; for (const c of R) { c.push(s); s += c[2]; } const total = s;
  // fundo borrado: a foto encolhida em poucos pontos e esticada de volta (o iPhone não borra no canvas)
  const mini = (o, w, h) => { const c = document.createElement('canvas'), z = c.getContext('2d'); c.width = w; c.height = h; z.imageSmoothingQuality = 'high'; cobre(z, o, 0, 0, w, h); return c; }, fundos = fs.map(f => mini(mini(mini(f, 72, 128), 18, 32), 72, 128));
  const fonte = (p, w = 800) => `${w} ${p}px Gabarito,system-ui,sans-serif`, cabe = (t, max, p) => { do x.font = fonte(p); while (x.measureText(t).width > max && (p -= 3) > 24); return p; };
  const raios = (cor, r, t) => { x.fillStyle = cor; x.fillRect(0, 0, L, A); x.save(); x.translate(L / 2, A * .46); x.rotate(t * .12); x.fillStyle = r; for (let i = 0; i < 16; i++) { x.rotate(Math.PI / 8); x.beginPath(); x.moveTo(0, 0); x.lineTo(-150, -1300); x.lineTo(150, -1300); x.fill(); } x.restore(); x.textAlign = 'center'; };
  const mola = t => t <= 0 ? 0 : 1 - Math.exp(-7 * t) * Math.cos(9 * t);
  function cena([k, i, d], t) { // t: segundos dentro da cena
    if (k === 'abre') { raios(zoa ? '#b5175f' : '#1b45c4', '#ffffff16', t); x.fillStyle = '#ffffffd0'; x.font = fonte(34, 600); x.fillText(zoa ? 'Deu merda em' : 'O filme do rolê', L / 2, 470); const p = cabe(nome, 600, 92), m = mola(t - .15); x.save(); x.translate(L / 2, 590); x.rotate(-.03); x.scale(m, m); x.fillStyle = '#ffc928'; x.beginPath(); x.roundRect(-325, -95, 650, 190, 48); x.fill(); x.fillStyle = '#1a1a1a'; x.font = fonte(p); x.textBaseline = 'middle'; x.fillText(nome, 0, 6); x.textBaseline = 'alphabetic'; x.restore(); x.globalAlpha = Math.min(1, Math.max(0, (t - .7) * 3)); x.fillStyle = '#fff'; x.font = fonte(34, 600); x.fillText([quando, gente].filter(Boolean).join(', '), L / 2, 770); x.globalAlpha = 1; }
    else if (k === 'foto') { const f = fs[i], u = t / d, deita = f.naturalWidth > f.naturalHeight * .8; if (!deita) cobre(x, f, 0, 0, L, A, 1.02 + u * .09); else { x.drawImage(fundos[i], 0, 0, L, A); x.fillStyle = '#0008'; x.fillRect(0, 0, L, A); const w = L * (.94 + u * .05), h = w * f.naturalHeight / f.naturalWidth; x.save(); x.translate(L / 2, A / 2); x.rotate((i % 2 ? 1 : -1) * .012); x.shadowColor = '#0009'; x.shadowBlur = 40; x.drawImage(f, -w / 2, -h / 2, w, h); x.restore(); } }
    else if (k === 'carta') { const m = 1.05 - .05 * Math.min(1, mola(t)); x.save(); x.translate(L / 2, A / 2); x.scale(m, m); x.drawImage(cs[i], -L / 2, -A / 2, L, A); x.restore(); }
    else { raios('#14192b', '#ffffff10', t); const m = mola(t - .1); x.save(); x.translate(L / 2, A / 2); x.scale(m, m); x.fillStyle = '#fff'; x.font = fonte(96); x.fillText('Racha Aí', 0, 0); x.font = fonte(34, 500); x.globalAlpha = .85; x.fillText(location.host, 0, 60); x.restore(); }
  }
  const quadro = t => { let n = R.findIndex(c => t < c[3] + c[2]); if (n < 0) n = R.length - 1; const c = R[n], d = t - c[3]; const p = Math.min(1, d / TROCA); if (n && p < 1) { cena(R[n - 1], R[n - 1][2] + d); x.save(); if (n % 2) { const e = 1 - (1 - p) ** 3; x.translate((1 - e) * L, 0); x.beginPath(); x.rect(0, 0, L, A); x.clip(); } else x.globalAlpha = p; cena(c, d); x.restore(); } else cena(c, d); };
  quadro(0); const via = cv.captureStream(FPS), g = new MediaRecorder(via, { mimeType: mime, videoBitsPerSecond: 5e6 }), pedacos = []; g.ondataavailable = e => e.data.size && pedacos.push(e.data);
  const pronto = new Promise((ok, no) => { g.onstop = ok; g.onerror = () => no(new Error('A gravação parou no meio. Tente de novo.')); });
  g.start(500); const t0 = performance.now();
  try { await new Promise((ok, no) => { const passo = () => { if (sinal.aborted) return no(new DOMException('', 'AbortError')); if (document.hidden) return no(new Error('O vídeo parou porque a tela saiu do app. Tente de novo com ela aberta.')); const t = (performance.now() - t0) / 1000; try { quadro(Math.min(t, total - .01)); } catch (e) { return no(e); } anda(Math.min(1, t / total)); t < total ? requestAnimationFrame(passo) : ok(); }; requestAnimationFrame(passo); }); }
  finally { if (g.state !== 'inactive') g.stop(); via.getTracks().forEach(q => q.stop()); }
  await pronto; const ext = mime.includes('mp4') ? 'mp4' : 'webm', b = new Blob(pedacos, { type: mime.split(';')[0] }); if (b.size < 2e4) throw new Error('O vídeo saiu vazio neste celular. As imagens você consegue postar normalmente.'); return new File([b], 'filme-do-role.' + ext, { type: b.type });
}
