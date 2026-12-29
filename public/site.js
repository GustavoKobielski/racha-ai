// Site público: preço de verdade (vem da configuração do app) e botão certo conforme o cadastro
import { brl } from './calc.js'; import { linkFala } from './legal.js';
const r = await fetch('/api/precos').then(r => r.ok ? r.json() : null).catch(() => null);
if (r) {
  let conhecido = false; try { conhecido = !!localStorage.getItem('racha_email'); } catch { /* sem armazenamento */ }
  if (!r.open && !conhecido) document.documentElement.dataset.fechado = '1';
  if (!r.open) for (const a of document.querySelectorAll('[data-criar]')) { if (document.getElementById('calc')) { a.closest('.acerto')?.remove(); a.remove(); } else { if (a.nextElementSibling?.pathname === '/calculadora') a.nextElementSibling.remove(); a.href = '/calculadora'; a.textContent = 'Usar a calculadora grátis'; } }
  if (r.precos) for (const s of document.querySelectorAll('[data-precos]')) { const p = r.precos; s.hidden = false; { const f = s.querySelector('[data-fala]'); if (p.fala) f.href = linkFala(p.fala); else f.closest('.acerto').remove(); } for (const e of s.querySelectorAll('[data-p]')) e.textContent = ['avulso', 'anual', 'evento'].includes(e.dataset.p) ? brl(p[e.dataset.p]) : e.dataset.p === 'cada' ? brl(Math.ceil(p.avulso / 7)) : e.dataset.p === 'cheio' ? brl(Math.ceil(p.evento / p.gentee)) : p[e.dataset.p]; }
}
