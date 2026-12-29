// Confere se um nome ou descrição foi escrito de verdade, e não batido no teclado.
// Roda no celular (aviso na hora) e no servidor (quem decide).
const limpa = s => String(s ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
const base = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const SEQ = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'abcdefghijklmnopqrstuvwxyz', '01234567890', 'qazwsxedc', '1q2w3e4r5t'];
const TODAS = SEQ.flatMap(s => [s, [...s].reverse().join('')]);
const emFila = (w, n) => { for (let i = 0; i + n <= w.length; i++) { const p = w.slice(i, i + n); if (TODAS.some(s => s.includes(p))) return true; } return false; };
// pares de consoantes que não aparecem em português nem em sobrenome comum, só em teclado batido
const RUIM = new Set('df fd fg gf hg hj jk kj jl gk kg pq qp zx xz cv vc vb bv bf fb fp pf gv vg hk hf fh hd dh hv vh jm jd jf jg jn jp jq jr jt jv jx jz jw jb jc fj gj hj kj pj qj tj vj xj zj wj fk kf kv vk kx xk kz fx xf fz zf fv vf dx xd gx xg gz zg hx xh hz zh bx xb bz zb px pz xm xn xr xs vx xv vz zv vw wv wq qw wx xw wz zw wf fw wg gw wj wk wm wp pw wc cw wd dw wb vd vt vp vq vm vn mx cx dz qk kq qs qd qf fq qg gq qh hq qz zq qx xq qc qb bq qm mq qn qr qt tq ql'.split(' ').filter(x => /^[a-z]{2}$/.test(x)));
const VOG = /[aeiouy]/;

function palavraRuim(w) { // w: só letras minúsculas sem acento
  if (w.length < 3) return false;
  if (/(.)\1\1/.test(w)) return true;                                  // aaaa, kkkk
  if (/^(.{1,3})\1{2,}$/.test(w)) return true;                         // hahaha, asdasdasd
  if (w.length >= 4 && new Set(w).size <= 2 && !/^(coco|bobo|papa|mama|vovo|bebe|baba|dudu|lulu|gigi|lele|juju|nana|didi|toto|cuco|kiki|fifi|lili|mimi|nini|ana|otto|anna|asas|ovo|baba|bibi|bebeu|caca|dada|dede|fafa|gaga|jojo|kaka|lala|lola|nono|pepe|pipi|popo|sasa|tata|tete|titi|vava|vivi|xixa|zeze|zizi|ioio|eee|oboe|nene|bubu|cici|cece|coca|mimo)$/.test(w)) return true;
  if (/^(..)\1$/.test(w) && !VOG.test(w)) return true;
  if (/^(.{3})\1/.test(w) && emFila(w.slice(0, 3), 3)) return true;    // asdasd
  if (emFila(w, 4)) return true;                                       // asdf, qwer, abcd
  if (w.length <= 5 && w.length >= 3 && emFila(w, w.length)) return true;
  if (w.length >= 4 && !VOG.test(w)) return true;                      // sem vogal
  if (/[^aeiouy]{6,}/.test(w)) return true;
  if (/[aeiou]{5,}/.test(w)) return true;
  if (/q(?!u|$)/.test(w)) return true;
  let r = 0; for (let i = 0; i < w.length - 1; i++) if (RUIM.has(w.slice(i, i + 2))) r++;
  return r >= 2 || (r === 1 && w.length <= 6);
}
const palavras = s => base(s).split(/[^a-z]+/).filter(Boolean);

// Devolve null se está bom, ou a frase que explica o problema.
export function problema(valor, { min = 4, max = 60, oque = 'o nome', duas = false, curtas = null, pessoa = false } = {}) {
  const s = limpa(valor), ps = palavras(s), letras = ps.join('').length, O = oque[0].toUpperCase() + oque.slice(1);
  if (!s) return `Preencha ${oque}.`;
  if ([...s].length > max) return `${O} está longo demais (até ${max} letras).`;
  if (pessoa && /[^\p{L}\p{M}\p{N}\p{Extended_Pictographic}\u200d\ufe0f .'’()-]/u.test(s)) return `${O} só pode ter letras, números, espaço, ponto e hífen.`;
  if (!letras) return /\d/.test(s) ? `${O} não pode ser só número.` : `${O} precisa ter letras.`;
  if (letras < min && !(curtas && ps.some(p => curtas.has(p)))) return duas ? `${O} está muito curto. Coloque nome e sobrenome.` : `${O} precisa de pelo menos ${min} letras.`;
  if (duas && ps.filter(p => p.length >= 2).length < 2) return `Coloque nome e sobrenome.`;
  if (/(.)\1{3,}/.test(base(s).replace(/\s/g, '')) || ps.some(palavraRuim)) return `Isso parece digitado sem querer. Escreva ${oque} de um jeito que a galera entenda.`;
  if (ps.length >= 3 && new Set(ps).size === 1) return `${O} está repetindo a mesma palavra.`;
  return null;
}
export const arruma = limpa;
// Lista colada de qualquer jeito (WhatsApp, notas, planilha) vira nomes: tira numeração, telefone, @ e repetidos
export function nomesDe(txt, menos = []) {
  const ja = new Set(menos.map(n => base(limpa(n)))), out = [];
  for (let n of String(txt ?? '').slice(0, 6000).split(/[\n,;\t]+|\s+e\s+/i)) {
    n = limpa(n.replace(/\+?\d[\d\s().-]{6,}\d/g, ' ').replace(/^\s*(\d{1,3}\s*[.)ºª°-]|[-–—•*·>@✅☑✔]+)\s*/u, '').replace(/[^\p{L}\p{M}\p{N} .'’()-]/gu, ' '));
    if (!/\p{L}/u.test(n)) continue; if ([...n].length > 24) n = [...n].slice(0, 24).join('').trim(); const k = base(n); if (!ja.has(k)) { ja.add(k); out.push(n); }
  }
  return out;
}
// palavras de até 3 letras que são gasto de verdade
export const CURTAS = new Set('gas pao gin bar cha sal mel sol luz net gel pix taxi pe uno ovo sorv bus ap kfc bk mc bbq dvd tv cd spa van trem'.split(' '));
export const REGRA = { conta: { min: 4, max: 60, oque: 'o nome', duas: true, pessoa: true }, sobre: { min: 4, max: 120, oque: 'a descrição' }, membro: { min: 2, max: 24, oque: 'o nome', pessoa: true }, grupo: { min: 4, max: 40, oque: 'o nome do grupo', curtas: new Set(['bc', 'sc', 'rep', 'ape']) }, gasto: { min: 4, max: 60, oque: 'a descrição', curtas: CURTAS } };
// Não barra, só pede confirmação: palavra única, curta e desconhecida ("eusi")
const CONHECIDAS = new Set('gelo uber agua luau cafe suco pipa isca pneu bolo coca rede bola vela copo taxa bike açai acai janta lanch carne arroz peixe chopp vinho vodka pizza barco posto hotel sushi pedra corda papel milho leite fruta bolsa pastel festa praia racha ceia mesa jogo cama gaso doce sopa kart cine trem taxi moto lava boia prato feira conta multa toalha camarao'.split(' '));
export const duvidoso = s => { const p = palavras(s); return p.length === 1 && p[0].length <= 5 && !CONHECIDAS.has(p[0]) && !CURTAS.has(p[0]); };

const DOMINIO = { 'gmail.con': 'gmail.com', 'gmail.com.br': 'gmail.com', 'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gnail.com': 'gmail.com', 'gmail.co': 'gmail.com', 'hotmail.con': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmial.com': 'hotmail.com', 'outlok.com': 'outlook.com', 'outlook.con': 'outlook.com', 'iclod.com': 'icloud.com', 'icloud.con': 'icloud.com', 'yaho.com.br': 'yahoo.com.br' };
export function problemaEmail(v) {
  v = String(v ?? '').trim().toLowerCase(); if (!v) return 'Coloque o seu e-mail.';
  if (v.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(v) || /\.\.|^\.|\.@/.test(v)) return 'Esse e-mail não parece certo.';
  const [u, d] = v.split('@'); if (DOMINIO[d]) return `Você quis dizer ${u}@${DOMINIO[d]}?`;
  return null;
}

const COMUNS = new Set('12345678 123456789 1234567890 password senha123 senha1234 senhasenha minhasenha qwertyui qwerty123 brasil123 brasil2026 flamengo corinthians palmeiras saopaulo gremio123 internacional iloveyou princesa familia deusefiel jesus123 jesuscristo mudar123 admin123 administrador abc12345 abcd1234 11111111 00000000 87654321 123123123 1q2w3e4r feliz2026 feliz2027 anonovo2027 praia2026 praia2027'.split(' '));
export function problemaSenha(pw, { email = '', nome = '' } = {}) {
  pw = String(pw ?? ''); const l = pw.toLowerCase(), b = base(pw);
  if ([...pw].length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (pw.length > 128) return 'A senha está longa demais.';
  if (COMUNS.has(l) || new Set(l).size < 4 || /^(.{1,4})\1+$/.test(l) || TODAS.some(s => s.includes(l))) return 'Essa senha é muito fácil de adivinhar. Tente juntar três ou quatro palavras.';
  if (email && (l === email.toLowerCase() || b.replace(/[^a-z]/g, '') === base(email.split('@')[0]).replace(/[^a-z]/g, ''))) return 'A senha não pode ser o seu e-mail.';
  if (nome && palavras(nome).some(p => p.length >= 3 && b.replace(/[^a-z]/g, '') === p)) return 'A senha não pode ser só o seu nome com números.';
  return null;
}
