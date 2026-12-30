// Gráficos 3D do dashboard, com three.js. Fonte de public/grafico3d.js: rode `npm run grafico` depois de mudar.
// Um desenhista WebGL só para a página inteira: ele pinta e copia para o canvas de cada gráfico.
import { WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, InstancedMesh, Object3D, MeshStandardMaterial, MeshBasicMaterial, ShadowMaterial, PlaneGeometry, CircleGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, CanvasTexture, SRGBColorSpace, DoubleSide, HemisphereLight, DirectionalLight, Shape, ExtrudeGeometry, Vector2, Vector3, Raycaster, Color, PCFShadowMap } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

let R = null; const vivos = new Set();
function desenhista() {
  if (R) return R;
  R = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }); R.setClearColor(0, 0); R.shadowMap.enabled = true; R.shadowMap.type = PCFShadowMap; R.setSize(2, 2, false); R.setScissorTest(true);
  R.domElement.addEventListener('webglcontextrestored', () => vivos.forEach(g => g.pinta()));
  return R;
}
const calmo = () => matchMedia('(prefers-reduced-motion:reduce)').matches, limita = (v, a, b) => Math.min(b, Math.max(a, v));

function barras(dados, G) {
  const n = dados.length, larg = Math.max(n, 4), alto = larg * .56, mx = Math.max(...dados.map(d => d.v), 1), w = .7;
  const ms = dados.map((d, i) => {
    const h = Math.max(.05, Math.max(0, d.v) / mx * alto), m = new Mesh(new RoundedBoxGeometry(w, h, w, 3, Math.min(.09, h / 2.1)), new MeshStandardMaterial({ color: new Color(d.cor), roughness: .5 }));
    m.castShadow = m.receiveShadow = true; m.position.set(i - (n - 1) / 2, h / 2, 0); m.userData = { i, h }; G.add(m); return m;
  });
  return {
    ms, giro: [-.5, .5], ini: -.2, alto: .3, caixa: [n / 2, alto, w / 2], lados: { topo: 24, pe: 24 },
    cresce: k => ms.forEach((m, i) => { const t = limita(k * 1.5 - i / n * .5, 0, 1), e = Math.max(.001, 1 - (1 - t) ** 3); m.scale.y = e; m.position.y = m.userData.h * e / 2; }),
    marca: s => ms.forEach((m, i) => { m.material.transparent = s != null; m.material.opacity = s == null || s === i ? 1 : .38; }),
    pontos: () => ms.flatMap((m, i) => [dados[i].val && { t: dados[i].val, c: 'v', p: new Vector3(m.position.x, m.position.y * 2, 0) }, dados[i].rot && { t: dados[i].rot, c: 'r', p: new Vector3(m.position.x, 0, w / 2) }].filter(Boolean)), passo: 1,
  };
}
function rosca(dados, G) {
  const tot = dados.reduce((s, d) => s + d.v, 0), fora = 2, dentro = 1.08, esp = .62; let a = Math.PI / 2; const min = .05, livre = Math.PI * 2 - min * dados.length;
  const ms = dados.map((d, i) => {
    const ang = min + d.v / tot * livre, folga = dados.length > 1 ? .018 : 0, f = a - folga, t = a - ang + folga, meio = a - ang / 2, s = new Shape(); a -= ang;
    s.absarc(0, 0, fora, f, t, true); s.absarc(0, 0, dentro, t, f, false); s.closePath();
    const g = new ExtrudeGeometry(s, { depth: esp, bevelEnabled: true, bevelSize: .03, bevelThickness: .04, bevelSegments: 2, curveSegments: Math.max(4, Math.ceil(ang * 14)) }); g.rotateX(-Math.PI / 2);
    const m = new Mesh(g, new MeshStandardMaterial({ color: new Color(d.cor), roughness: .5 })); m.castShadow = m.receiveShadow = true; m.userData = { i, meio }; m.position.y = .04; G.add(m); return m;
  });
  const sobe = (m, v) => { m.position.set(Math.cos(m.userData.meio) * v * .5, .04 + v, -Math.sin(m.userData.meio) * v * .5); };
  return {
    ms, giro: null, ini: 0, alto: .86, caixa: [2.2, esp + .25, 2.2], redonda: true, lados: { topo: 6, pe: 6 },
    cresce: k => { const e = 1 - (1 - k) ** 3; G.scale.setScalar(.6 + .4 * e); G.rotation.y += 0; return (1 - e) * -1.6; },
    marca: s => ms.forEach((m, i) => sobe(m, s === i ? .24 : 0)), sobe: (i, v) => ms[i] && sobe(ms[i], v),
    pontos: () => ms.map((m, i) => dados[i].val && { t: dados[i].val, c: 'f', p: new Vector3(Math.cos(m.userData.meio) * 1.54 + m.position.x, m.position.y + esp, -Math.sin(m.userData.meio) * 1.54 + m.position.z) }).filter(Boolean), passo: 0,
  };
}

// el: caixa com altura definida no CSS. dados: [{v, cor, rot, val}]. aoTocar(i ou null)
export function grafico(el, { tipo, dados, sel = null, anima = true, aoTocar }) {
  desenhista(); const cena = new Scene(), G = new Group(), cam = new PerspectiveCamera(24, 1, .1, 400), cv = document.createElement('canvas'), ctx = cv.getContext('2d'), rot = document.createElement('div'); rot.className = 'rot3'; rot.setAttribute('aria-hidden', 'true');
  el.replaceChildren(cv, rot); cena.add(G);
  const T = (tipo === 'rosca' ? rosca : barras)(dados, G), raio = Math.hypot(...T.caixa);
  cena.add(new HemisphereLight(0xffffff, 0x99a0b5, 2.1)); const sol = new DirectionalLight(0xffffff, 2); sol.position.set(-raio * .7, raio * 1.7, raio * 1.2); sol.castShadow = true; sol.shadow.mapSize.set(1024, 1024); Object.assign(sol.shadow.camera, { left: -raio * 1.3, right: raio * 1.3, top: raio * 1.3, bottom: -raio * 1.3, near: .1, far: raio * 6 }); sol.shadow.bias = -.0006; sol.shadow.normalBias = .02; sol.shadow.radius = 4; cena.add(sol);
  const chao = new Mesh(new PlaneGeometry(raio * 8, raio * 8), new ShadowMaterial({ opacity: .2 })); chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true; cena.add(chao);
  let giro = T.ini, extra = 0, L = 0, A = 0, dist = 10, fim = false, quadro = 0, k = anima && !calmo() ? 0 : 1; const alvo = new Vector3(0, tipo === 'rosca' ? .2 : T.caixa[1] / 2, 0), v = new Vector3();
  const poe = d => { cam.position.set(0, alvo.y + Math.sin(T.alto) * d, Math.cos(T.alto) * d); cam.lookAt(alvo); cam.updateMatrixWorld(); };
  // chega o mais perto que dá sem cortar nada, em qualquer giro permitido
  const cabe = () => {
    const [x, y, z] = T.caixa, gs = T.redonda ? [0] : [T.giro[0], T.ini, 0, T.giro[1]], ps = []; if (T.redonda) for (let i = 0; i < 16; i++) for (const h of [0, y]) ps.push([Math.cos(i / 8 * Math.PI) * x, h, Math.sin(i / 8 * Math.PI) * z]); else for (const a of gs) for (const X of [-x, x]) for (const Y of [0, y]) for (const Z of [-z, z]) ps.push([X * Math.cos(a) + Z * Math.sin(a), Y, -X * Math.sin(a) + Z * Math.cos(a)]);
    let a = raio * .5, b = raio * 30; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; poe(m); ps.every(p => { v.set(...p).project(cam); return Math.abs(v.x) < .97 && v.y < 1 - 2 * T.lados.topo / A && v.y > -1 + 2 * T.lados.pe / A; }) ? b = m : a = m; } dist = b;
  };
  function pinta() {
    if (fim || !L || !A) return; const dpr = Math.min(devicePixelRatio || 1, 2), pw = Math.round(L * dpr), ph = Math.round(A * dpr), s = R.getSize(new Vector2());
    if (s.x < pw || s.y < ph) R.setSize(Math.max(s.x, pw), Math.max(s.y, ph), false); if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    extra = T.cresce(k) || 0; G.rotation.y = giro + extra; poe(dist); R.setViewport(0, 0, pw, ph); R.setScissor(0, 0, pw, ph); R.clear(); R.render(cena, cam);
    ctx.clearRect(0, 0, pw, ph); ctx.drawImage(R.domElement, 0, R.domElement.height - ph, pw, ph, 0, 0, pw, ph);
    G.updateMatrixWorld(); const pts = k < 1 ? [] : T.pontos(); let largP = 999; if (T.passo && T.ms.length > 1) { const a = v.set(0, 0, 0).applyMatrix4(G.matrixWorld).project(cam).x, b = v.set(1, 0, 0).applyMatrix4(G.matrixWorld).project(cam).x; largP = Math.max(26, Math.abs(b - a) * L / 2); }
    while (rot.children.length > pts.length) rot.lastChild.remove(); while (rot.children.length < pts.length) rot.append(document.createElement('span'));
    const xs = pts.map((p, i) => { const e = rot.children[i]; if (e.textContent !== p.t) e.textContent = p.t; e.className = p.c; e.style.maxWidth = p.c === 'r' && dados.every(d => d.rot) ? largP + 'px' : ''; v.copy(p.p).applyMatrix4(G.matrixWorld).project(cam); return [(v.x + 1) / 2 * L, (1 - v.y) / 2 * A]; });
    const ws = xs.map((_, i) => rot.children[i].offsetWidth / 2 + 1); xs.forEach(([x, y], i) => { rot.children[i].style.transform = `translate(${limita(x, ws[i], Math.max(ws[i], L - ws[i]))}px,${y}px) translate(-50%,${pts[i].c === 'v' ? '-108%' : pts[i].c === 'f' ? '-50%' : '6%'})`; });
  }
  const pede = () => { quadro ||= requestAnimationFrame(() => { quadro = 0; pinta(); }); };
  let t0 = 0; const roda = t => { if (fim) return; t0 ||= t; k = limita((t - t0) / 900, 0, 1); pinta(); if (k < 1) requestAnimationFrame(roda); };
  const ro = new ResizeObserver(() => { const l = el.clientWidth, a = el.clientHeight; if (!l || !a || (l === L && a === A)) return; L = l; A = a; cam.aspect = L / A; cam.updateProjectionMatrix(); cabe(); pinta(); }); ro.observe(el);
  const io = new IntersectionObserver(l => { if (l.some(x => x.isIntersecting)) { io.disconnect(); if (k < 1) requestAnimationFrame(roda); } }, { threshold: .25 }); io.observe(el);
  // arrastar para o lado gira; para cima e para baixo a página rola normal
  let ap = null; const rc = new Raycaster();
  cv.addEventListener('pointerdown', e => { ap = { x: e.clientX, y: e.clientY, g: giro, m: false }; cv.setPointerCapture?.(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!ap) return; const dx = e.clientX - ap.x; if (Math.hypot(dx, e.clientY - ap.y) > 6) ap.m = true; if (!ap.m) return; giro = ap.g + dx * .009; if (T.giro) giro = limita(giro, ...T.giro); pede(); });
  cv.addEventListener('pointercancel', () => ap = null);
  cv.addEventListener('pointerup', e => { const a = ap; ap = null; if (!a || a.m) return; const b = cv.getBoundingClientRect(), x = e.clientX - b.left; poe(dist); rc.setFromCamera(new Vector2(x / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam); let i = rc.intersectObjects(T.ms)[0]?.object.userData.i;
    if (i == null && !T.redonda) { let m = 26; T.ms.forEach((o, j) => { const d = Math.abs((v.set(o.position.x, 0, 0).applyMatrix4(G.matrixWorld).project(cam).x + 1) / 2 * L - x); if (d < m) { m = d; i = j; } }); } // barra fininha ou baixa: vale tocar na coluna
    escolhe(i == null || i === sel ? null : i); aoTocar?.(sel); });
  const escolhe = i => { sel = i; T.marca(sel); pede(); }; T.marca(sel);
  const g = { pinta, escolhe, fim() { fim = true; vivos.delete(g); ro.disconnect(); io.disconnect(); cancelAnimationFrame(quadro); cena.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); sol.dispose(); } }; vivos.add(g); return g;
}

// ---------- retrospectiva: um palco em tela cheia, uma cena por capítulo ----------
const mat = (c, o) => new MeshStandardMaterial({ color: new Color(c), roughness: .45, ...o }), OURO = '#ffc928', TINTA = '#14192b';
const kk = (t, ini, dur) => limita((t - ini) / dur, 0, 1), suave = k => 1 - (1 - k) ** 3, salta = k => k <= 0 ? 0 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2, mix = (a, b, k) => a + (b - a) * k, sorte = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const quica = k => { const n = 7.5625, d = 2.75; return k < 1 / d ? n * k * k : k < 2 / d ? n * (k -= 1.5 / d) * k + .75 : k < 2.5 / d ? n * (k -= 2.25 / d) * k + .9375 : n * (k -= 2.625 / d) * k + .984375; };
const BPM = 1.9, batida = t => Math.max(0, Math.cos(t * Math.PI * 2 * BPM / 2)) ** 6, pulo = (t, f = 0) => Math.abs(Math.sin(t * Math.PI * BPM / 2 + f));
const peca = (g, m, G, x = 0, y = 0, z = 0) => { const o = new Mesh(g, m); o.castShadow = o.receiveShadow = true; o.position.set(x, y, z); G.add(o); return o; };
const caixa = (w, h, d, r = .05) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, h / 2.1, w / 2.1, d / 2.1)), rolo = (r, h, r2 = r) => new CylinderGeometry(r, r2, h, 40);
function papel(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t; }
const letra = (x, t, px, cor, cx, cy, al = 'center') => { x.fillStyle = cor; x.font = `800 ${px}px Gabarito,system-ui,sans-serif`; x.textAlign = al; x.textBaseline = 'middle'; x.fillText(t, cx, cy); };
const chapa = (w, h, map, G, x, y, z) => { const p = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map, transparent: true })); p.position.set(x, y, z); G.add(p); return p; };
// ficha: a bolinha de cada pessoa, em pé, com a inicial dos dois lados
function ficha(cor, ini, G, r = .36) {
  const F = new Group(), c = peca(rolo(r, .13), mat(cor), F), m = papel(256, 256, (x, w) => { x.fillStyle = cor; x.fillRect(0, 0, w, w); x.strokeStyle = '#ffffff66'; x.lineWidth = 8; x.beginPath(); x.arc(w / 2, w / 2, w / 2 - 8, 0, 7); x.stroke(); letra(x, ini, ini.length > 1 ? 112 : 140, '#fff', w / 2, w / 2 + 8); }); c.rotation.x = Math.PI / 2;
  for (const s of [1, -1]) { const f = new Mesh(new CircleGeometry(r * .84, 40), new MeshStandardMaterial({ roughness: .5, map: m })); f.position.z = .067 * s; f.rotation.y = s < 0 ? Math.PI : 0; F.add(f); } G.add(F); return F;
}
function caneca(cor, G) {
  const C = new Group(); peca(rolo(.36, .82, .33), mat('#f0a21c', { roughness: .25 }), C, 0, .45); const v = peca(rolo(.42, 1, .4), mat('#ffffff', { transparent: true, opacity: .22, roughness: .05 }), C, 0, .5); v.castShadow = false;
  const e = mat('#fffaf0'), fs = []; for (let i = 0; i < 9; i++) { const a = i / 8 * 6.28, q = i === 8 ? 0 : .24; fs.push(peca(new SphereGeometry(i === 8 ? .2 : .15, 18, 14), e, C, Math.cos(a) * q, .93 + (i % 3) * .03, Math.sin(a) * q)); }
  const h = peca(new TorusGeometry(.25, .065, 14, 30, Math.PI), mat(cor), C, .4, .5); h.rotation.z = -Math.PI / 2; G.add(C); C.userData.espuma = t => fs.forEach((f, i) => f.scale.setScalar(1 + Math.sin(t * 5 + i * 1.9) * .09)); return C;
}
// muitas peças iguais de uma vez, com uma função que diz onde cada uma está
function enxame(G, n, geo, m, cores, onde) { const I = new InstancedMesh(geo, m, n), o = new Object3D(); I.frustumCulled = false; if (cores) for (let i = 0; i < n; i++) I.setColorAt(i, new Color(cores[i % cores.length])); G.add(I); return t => { for (let i = 0; i < n; i++) { o.scale.setScalar(1); onde(o, i, t); o.updateMatrix(); I.setMatrixAt(i, o.matrix); } I.instanceMatrix.needsUpdate = true; }; }
const PAPEL = () => [new PlaneGeometry(.11, .17), new MeshBasicMaterial({ side: DoubleSide })];
const chuva = (G, cores, n = 120, larg = 5, alto = 6) => enxame(G, n, ...PAPEL(), cores, (o, i, t) => { const v = .9 + sorte(i + 9) * 1.1; o.position.set((sorte(i + 3) - .5) * larg + Math.sin(t * 1.4 + i) * .18, alto - ((t * v + sorte(i) * alto * .6) % (alto * 1.5)), (sorte(i + 5) - .5) * 2.4 - .3); o.rotation.set(t * (1 + sorte(i) * 4) + i, i, t * 3 * sorte(i + 1)); if (t <= 0) o.scale.setScalar(0); });
// canhões dos dois lados, atirando em ritmo
const canhao = (G, cores, x0 = 1.7, forca = 1) => enxame(G, 130, ...PAPEL(), cores, (o, i, t) => { const L = i % 2 ? 1 : -1, c = (t - (i % 2) * .6) % 2.4, u = c * 1.15; if (t - (i % 2) * .6 < 0) return o.scale.setScalar(0); o.position.set(L * (x0 - u * (.4 + sorte(i) * 1.7)), -.1 + u * (3.6 + sorte(i + 7) * 3.4) * forca - u * u * 2.5, (sorte(i + 4) - .5) * 1.8 * u); o.rotation.set(t * 7 * sorte(i), i, t * 9 * sorte(i + 2)); });
const estouro = (G, cores, y, forca = 4) => enxame(G, 150, ...PAPEL(), cores, (o, i, t) => { if (t <= 0) return o.scale.setScalar(0); const a = i * 2.399, v = forca * (.35 + sorte(i) * .9), k = (1 - Math.exp(-t * 2.2)) / 2.2; o.position.set(Math.cos(a) * v * k, y + Math.sin(a) * v * k - t * t * .35, (sorte(i + 2) - .5) * 3 * k + .5); o.rotation.set(t * 8 * sorte(i), i, t * 6 * sorte(i + 3)); });

// cada cena: caixa [meia largura, meia altura], cy = altura do centro, up(t) = segundos desde que entrou, treme(t) = força do tremor
const CENAS = {
  mesa(d, G) {
    const M = new Group(), y = mat(OURO, { roughness: .35 }); peca(caixa(1.5, .11, 1.5, .05), y, M, 0, .92); peca(caixa(1.36, .1, 1.36, .04), y, M, 0, .84); for (const x of [-1, 1]) for (const z of [-1, 1]) { const p = peca(caixa(.13, .84, .13, .04), y, M, x * .56, .42, z * .56); p.rotation.set(z * -.07, 0, x * .07); }
    const cs = d.cores.slice(0, 12), can = [[-.3, .2], [.28, -.24], [.3, .34]].map(([x, z], i) => { const c = caneca(cs[i % cs.length], M); c.scale.setScalar(.34); c.position.set(x, .975, z); return c; }); G.add(M);
    const bs = cs.map((c, i) => { const B = new Group(), m = mat(c), a = i / cs.length * Math.PI * 2 + .3; peca(rolo(.25, .09, .27), m, B, 0, .52); for (let k = 0; k < 4; k++) { const q = k * Math.PI / 2 + .78, p = peca(rolo(.035, .52, .045), m, B, Math.cos(q) * .19, .25, Math.sin(q) * .19); p.rotation.set(Math.sin(q) * .16, 0, -Math.cos(q) * .16); } B.position.set(Math.cos(a) * 1.45, 0, Math.sin(a) * 1.45); G.add(B); return B; });
    return { caixa: [1.75, .95], cy: .6, alto: .42, solto: 'moeda', treme: t => t > .5 && t < .8 ? .05 : 0, up(t) {
      G.rotation.y = t * .55 - .5; const cai = quica(kk(t, .1, .8)), d2 = Math.max(0, t - 2.4); M.position.y = (1 - cai) * 4 + (d2 ? pulo(d2) * .13 : 0); M.rotation.z = (1 - cai) * 1.2 + Math.sin(d2 * 3) * .04; M.rotation.y = (1 - suave(kk(t, .1, 1))) * 6;
      can.forEach((c, i) => { c.position.y = .975 + (1 - quica(kk(t, .9 + i * .15, .6))) * 2.6 + (d2 ? pulo(d2, i * .7) * .22 : 0); c.rotation.y = i * 2 + t * 1.5; c.userData.espuma(t); });
      bs.forEach((b, i) => { const k = kk(t, .8 + i * .11, .6), w = Math.max(0, Math.sin(d2 * 4 - i / bs.length * 6.28 * 2)); b.visible = k > 0; b.position.y = (1 - quica(k)) * 3 + (d2 ? w * .42 : 0); b.rotation.y = (1 - k) * 8 + (d2 ? w * 1.6 : 0); });
    } };
  },
  pilha(d, G) {
    const hs = [9, 5, 7, 3, 6, 4], ps = [[0, -.1], [-.78, .1], [.78, .05], [-.38, .72], [.42, .74], [-1.25, .66]], g = rolo(.36, .1), m = mat(OURO, { metalness: .35, roughness: .3 }), a = mat('#e5a900', { metalness: .3, roughness: .35 }), l = [];
    for (let h = 0; h < 9; h++) hs.forEach((n, i) => { if (h < n) { const c = new Group(); peca(g, m, c); peca(rolo(.24, .108), a, c); c.position.set(ps[i][0] + Math.sin(h * 7 + i) * .025, 0, ps[i][1] + Math.cos(h * 5 + i) * .025); c.userData = { y: .055 + h * .108, i: l.length, h, p: i }; G.add(c); l.push(c); } });
    const cv = enxame(G, 46, rolo(.2, .055), mat(OURO, { metalness: .35, roughness: .3 }), null, (o, i, t) => { const v = 2 + sorte(i) * 2.4, y = 5 - ((t * v + sorte(i + 1) * 7) % 7); o.position.set((sorte(i + 2) - .5) * 5.6, y, -1.1 - sorte(i + 3) * 2.4); o.rotation.set(t * (2 + sorte(i) * 5), i, t * 3 * sorte(i + 5)); if (t * v < sorte(i + 1) * 2) o.scale.setScalar(0); });
    return { caixa: [1.75, .95], cy: .55, alto: .34, solto: 'moeda', treme: t => t > .3 && t < 1.7 ? .018 : 0, up(t) { G.rotation.y = -.35 + t * .22; cv(t); for (const c of l) { const u = c.userData, k = kk(t, .1 + u.i * .038, .5), w = Math.max(0, t - 2.2); c.visible = k > 0; c.position.y = u.y + (1 - quica(k)) * 4.4 + (w ? Math.max(0, Math.sin(w * 4 - u.p)) * .035 * u.h : 0); c.rotation.x = (1 - k) * 4; c.position.x = ps[u.p][0] + Math.sin(u.h * 7 + u.p) * .025 + (w ? Math.sin(w * 3 + u.p) * .012 * u.h : 0); } } };
  },
  // primeiro dançam como caixa de som, depois param no valor de verdade
  barras(d, G) {
    const T = barras(d.dados, G), n = Math.max(d.dados.length, 4), alto = n * .56, m = T.ms[d.dest];
    return { caixa: [n / 2 + .15, alto / 2 + n * .07], cy: alto / 2 + n * .05, alto: .26, solto: 'cubo', treme: t => t > 2.05 && t < 2.3 ? n * .008 : 0, up(t) {
      G.rotation.y = -.2 + Math.sin(t * .8) * .26; T.ms.forEach((b, i) => { const h = b.userData.h, k = salta(kk(t, 1.5 + i * .05, .55)), e = suave(kk(t, 0, .4)) * alto * (.2 + .7 * Math.abs(Math.sin(t * 7.5 + i * 1.9))), v = Math.max(.02, mix(e, h, k)); b.scale.y = v / h; b.position.y = v / 2; b.scale.x = b.scale.z = 1; });
      if (m && t > 2.2) { const q = pulo(t - 2.2), s = 1 + (q < .25 ? -.07 : .03); m.scale.y *= s; m.scale.x = m.scale.z = 2 - s; m.position.y = m.userData.h * s / 2 + q * n * .085; m.rotation.y = suave(((t - 2.2) * BPM / 2 / 2) % 1) * Math.PI; }
    } };
  },
  rosca(d, G) {
    const T = rosca(d.dados, G), n = T.ms.length; return { caixa: [2.3, 1.75], cy: .3, alto: .82, solto: 'bola', treme: t => t > 1.55 && t < 1.75 ? .05 : 0, up(t) { T.cresce(1); G.rotation.y = -(1 - suave(kk(t, 0, 1.6))) * 9 + t * .35; G.rotation.x = Math.sin(t * 1.1) * .1; G.rotation.z = Math.cos(t * .9) * .08; T.ms.forEach((m, i) => { const k = salta(kk(t, i * .1, .7)), w = Math.max(0, t - 2.2); T.sobe(i, (1 - k) * 5 + (i ? w ? Math.max(0, Math.sin(w * 3.6 - i / n * 6.28)) * .22 : 0 : salta(kk(t, 1.5, .4)) * .5 + (w ? batida(w) * .16 : 0))); }); } };
  },
  podio(d, G) {
    const L = d.gente, H = [1.5, 1.05, .72], X = [0, -1.02, 1.02], ini = L.length > 2 ? [2.1, 1.1, .3] : [1.2, .3], bl = L.map((p, i) => { const B = new Group(); peca(caixa(.98, H[i], .9, .06), mat(['#1b45c4', '#ffffff', '#ffffff'][i]), B, 0, H[i] / 2); chapa(.6, .6, papel(256, 256, (x, w) => letra(x, i + 1 + 'º', 170, i ? TINTA : '#fff', w / 2, w / 2 + 8)), B, 0, H[i] / 2, .456); B.position.x = X[i]; G.add(B); const fi = ficha(p.cor, p.ini, G, i ? .34 : .42); fi.position.x = X[i]; return [B, fi, H[i], i ? .34 : .42]; }), cs = ['#1b45c4', '#c22a17', '#08733a', '#ffffff', '#7a2bb8'], c = chuva(G, cs), k2 = canhao(G, cs), T0 = ini[0] + .75;
    const co = new Group(); { const m = mat(OURO, { metalness: .4, roughness: .25 }); peca(rolo(.27, .13), m, co); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28, p = peca(new CylinderGeometry(0, .085, .2, 4), m, co, Math.cos(a) * .22, .15, Math.sin(a) * .22); p.rotation.y = a; peca(new SphereGeometry(.035, 10, 8), mat('#c22a17'), co, Math.cos(a) * .22, .27, Math.sin(a) * .22); } G.add(co); }
    return { caixa: [1.62, 1.4], cy: 1.2, alto: .14, solto: null, treme: t => ini.some(i => t > i + .55 && t < i + .75) ? .05 : 0, up(t) { G.rotation.y = Math.sin(t * .7) * .34; bl.forEach(([B, f, h, r], i) => { const s = Math.max(.001, salta(kk(t, ini[i], .45))), k = kk(t, ini[i] + .35, .7), q = Math.max(0, t - T0 - .3); B.scale.y = s; B.visible = t > ini[i]; f.visible = k > 0; f.position.y = h + r + (1 - quica(k)) * 3.4 + (q ? pulo(q, i * .9) * (i ? .16 : .34) : 0); f.rotation.y = (1 - k) * 9 + (q && !i ? q * 2.6 : Math.sin(q * 3 + i) * .4 * Math.min(1, q)); f.rotation.z = q ? Math.sin(q * 6 + i) * .1 : 0; });
      const kc = quica(kk(t, T0 + .3, .7)), w = bl[0][1]; co.visible = t > T0 + .3; co.position.set(0, w.position.y + .5 + (1 - kc) * 3, 0); co.rotation.set(.12, t * 2, -.12); c(t - T0); k2(t - T0); } };
  },
  // a maquininha engole o cartão e não para de cuspir recibo
  cartao(d, G) {
    const M = new Group(), corpo = mat('#f2f3f7'), pr = '#14192b'; peca(caixa(1.2, 2, .42, .14), corpo, M, 0, 1.05); peca(caixa(1, .62, .05, .03), mat(pr), M, 0, 1.6, .2);
    const tela = (a, b, c) => papel(512, 300, x => { x.fillStyle = c; x.fillRect(0, 0, 512, 300); letra(x, a, 58, '#fff', 256, 100); letra(x, b, 82, '#fff', 256, 200); }), t1 = chapa(.92, .54, tela('PASSANDO…', d.valor, '#1b45c4'), M, 0, 1.6, .23), t2 = chapa(.92, .54, tela('APROVADO', d.valor, '#08733a'), M, 0, 1.6, .231);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) peca(caixa(.24, .15, .08, .03), mat(y < 3 ? '#c9cede' : ['#c22a17', OURO, '#08733a'][x]), M, -.32 + x * .32, 1.06 - y * .22, .21);
    const C = new Group(); peca(caixa(.92, 1.42, .05, .024), mat('#1a1a1a'), C); chapa(.86, 1.36, papel(646, 1024, (x, w, h) => { const r = x.createLinearGradient(0, 0, w, h); r.addColorStop(0, '#ffffff40'); r.addColorStop(.6, '#ffffff00'); x.fillStyle = r; x.fillRect(0, 0, w, h); x.fillStyle = OURO; x.beginPath(); x.roundRect(248, 150, 150, 180, 24); x.fill(); x.strokeStyle = '#8a5a00'; x.lineWidth = 6; for (const y of [210, 270]) { x.beginPath(); x.moveTo(248, y); x.lineTo(398, y); x.stroke(); } letra(x, d.nome.toUpperCase(), 110, '#fff', w / 2, 660); letra(x, 'BANCO DA GALERA', 52, OURO, w / 2, 790); }), C, 0, 0, .028); M.add(C);
    const N = 14, tiras = Array.from({ length: N }, (_, i) => { const g = peca(caixa(.72, .17, .012, .003), mat('#ffffff'), M); chapa(.66, .15, papel(256, 58, x => { x.fillStyle = '#7b849b'; x.fillRect(8, 16, 110 + sorte(i) * 60, 10); x.fillRect(208, 16, 40, 10); x.fillRect(8, 38, 80 + sorte(i + 3) * 60, 10); }), g, 0, 0, .009); return g; }); G.add(M);
    const f = ficha(d.cor, d.ini, G, .34), mo = enxame(G, 26, rolo(.13, .04), mat(OURO, { metalness: .35, roughness: .3 }), null, (o, i, t) => { const q = t - 2.1 - i * .08; if (q < 0) return o.scale.setScalar(0); const c = q % 2, a = i * 2.4; o.position.set(Math.cos(a) * c * 1.1, 2 + c * (2.2 + sorte(i) * 1.6) - c * c * 2.9, Math.sin(a) * c * .8); o.rotation.set(t * 8, i, t * 5); });
    return { caixa: [1.35, 1.75], cy: 1.45, alto: .12, solto: 'moeda', treme: t => t > 1.95 && t < 2.2 ? .05 : t > 2.2 ? .008 : 0, up(t) {
      const e = salta(kk(t, .1, .7)); M.position.y = (1 - e) * -4 + (t > 2 ? batida(t) * .09 : 0); M.rotation.set(-.16, (1 - suave(kk(t, .1, 1.1))) * 5 + Math.sin(t * 1.1) * .32, t > 2 ? Math.sin(t * 9) * .02 : 0); const k = suave(kk(t, 1.2, .7)); C.position.set(0, mix(-1.9, -.12, k), .02 + (1 - k) * .9); C.rotation.set((1 - k) * -.7, (1 - k) * 2.5, 0); t1.visible = t < 2; t2.visible = t >= 2 && (t > 3 || (t * 8 | 0) % 2 === 0); mo(t);
      const sai = Math.max(0, t - 2.1) * 3.4; tiras.forEach((g, i) => { const y = sai - i; g.visible = y > 0; const h = Math.min(y, N) * .165, cu = Math.max(0, h - .35); g.position.set(Math.sin(t * 3 - h * 1.6) * cu * .1, 1.98 + h - cu * cu * .1, .02 + cu * cu * .22); g.rotation.x = cu * .42; }); f.position.set(-.98, .4 + (1 - quica(kk(t, .7, .7))) * 3 + (t > 2.2 ? pulo(t) * .3 : 0), .5); f.rotation.y = .3 + Math.sin(t * 2) * .5;
    } };
  },
  raio(d, G) {
    const s = new Shape(); [[.18, 1.1], [-.62, -.1], [-.08, -.1], [-.24, -1.1], [.62, .22], [.06, .22], [.42, 1.1]].forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); const g = new ExtrudeGeometry(s, { depth: .3, bevelEnabled: true, bevelSize: .05, bevelThickness: .06, bevelSegments: 3 }); g.translate(0, 0, -.15); const Z = new Group(), mz = mat(OURO, { roughness: .3, emissive: new Color(OURO), emissiveIntensity: 0 }); peca(g, mz, Z); G.add(Z); const f = ficha(d.cor, d.ini, G, .38);
    const v = enxame(G, 70, new PlaneGeometry(1.6, .025), new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .5, side: DoubleSide }), null, (o, i, t) => { const x = 7 - ((t * (9 + sorte(i) * 12) + sorte(i + 1) * 14) % 14); o.position.set(x, sorte(i + 2) * 5.4 - 1.4, -.8 - sorte(i + 3) * 2.5); }), rs = [1, 2, 3, 4, 5].map(i => { const q = ficha(d.cor, d.ini, G, .38 - i * .045); q.children.forEach(c => { c.material.transparent = true; c.material.opacity = .5 - i * .08; c.castShadow = false; }); return q; });
    return { caixa: [1.45, 1.45], cy: 1.25, alto: .08, solto: null, treme: t => t < .7 ? .12 * (1 - t / .7) : (t % 2.1) < .18 ? .05 : 0, up(t) { v(t); const k = kk(t, .05, .22); Z.position.set((1 - k) * 2.5, 1.25 + (1 - k) * 6, 0); Z.rotation.y = Math.sin(t * 2) * .7; Z.scale.setScalar(1 + batida(t) * .12); mz.emissiveIntensity = t < .5 || (t % 2.1) < .14 ? .9 : .12; const onde = (o, u) => { const a = u * 4.6; o.position.set(Math.cos(a) * 1.25, 1.25 + Math.sin(a * .5) * .55, Math.sin(a) * 1); o.rotation.set(0, -a * 1.5, .3); }; const e = Math.max(.001, salta(kk(t, .4, .5))); onde(f, t); f.scale.setScalar(e); rs.forEach((q, i) => { onde(q, t - (i + 1) * .045); q.scale.setScalar(e); }); } };
  },
  // ela anda, o cenário passa devagar e o resto da galera ultrapassa voando
  tartaruga(d, G) {
    const T = new Group(), v = mat('#8bd450'), casco = peca(new SphereGeometry(.72, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), mat(d.cor), T, 0, .3); casco.scale.set(1.12, .92, 1); const b = peca(rolo(.8, .12), mat('#f3e3b0'), T, 0, .28); b.scale.set(1.08, 1, .96);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + .5, p = peca(new SphereGeometry(.15, 16, 10), mat('#ffffff', { transparent: true, opacity: .28 }), T, Math.cos(a) * .52, .68, Math.sin(a) * .46); p.scale.set(1, .5, 1); p.castShadow = false; }
    const C = new Group(); peca(new SphereGeometry(.3, 28, 20), v, C).scale.set(1.1, 1, .95); const ol = []; for (const z of [-1, 1]) { ol.push(peca(new SphereGeometry(.085, 16, 12), mat('#fff'), C, .2, .12, z * .16)); ol.push(peca(new SphereGeometry(.045, 12, 10), mat('#111'), C, .27, .12, z * .175)); } const so = peca(new TorusGeometry(.1, .018, 8, 16, Math.PI), mat('#2c5a12'), C, .3, -.04, 0); so.rotation.set(0, Math.PI / 2, Math.PI); C.position.set(1.02, .55, 0); T.add(C);
    const ps = [[.5, .55], [.5, -.55], [-.5, .55], [-.5, -.55]].map(([x, z]) => { const p = peca(new SphereGeometry(.2, 18, 14), v, T, x, .16, z); p.scale.set(1.15, .8, .9); return p; }), r = peca(new SphereGeometry(.12, 14, 10), v, T, -.9, .25, 0); r.scale.set(1.5, .6, .6); const f = ficha(d.cor, d.ini, T, .3); G.add(T);
    const pal = [0, 1, 2, 3].map(i => { const P = new Group(), m = mat('#9a6a3a'), fo = mat('#2f9a4a'); for (let k = 0; k < 6; k++) peca(rolo(.075 - k * .005, .3), m, P, k * k * .012, .15 + k * .27); const top = new Group(); top.position.set(.32, 1.7, 0); for (let k = 0; k < 7; k++) { const h = new Group(), l = peca(new SphereGeometry(.42, 12, 8), fo, h, .36, -.05); l.scale.set(1, .12, .28); l.rotation.z = -.35; h.rotation.y = k / 7 * 6.28; top.add(h); } P.add(top); P.userData.top = top; P.position.z = -1.9 - (i % 2) * .8; G.add(P); return P; });
    const ma = enxame(G, 26, new CylinderGeometry(0, .07, .22, 5), mat('#3fae57'), null, (o, i, t) => { o.position.set(4 - ((t * .55 + sorte(i) * 8) % 8), .1, (sorte(i + 1) - .5) * 4); o.rotation.set(0, i, 0); o.scale.setScalar(.6 + sorte(i + 2)); }), os = d.outros.slice(0, 5).map((p, i) => ficha(p.cor, p.ini, G, .3));
    const poeira = enxame(G, 40, new SphereGeometry(.05, 8, 6), new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .35 }), null, (o, i, t) => { const p = os[i % Math.max(1, os.length)], q = (t * 2 + sorte(i)) % 1; if (!p || !p.visible) return o.scale.setScalar(0); o.position.set(p.position.x - .3 - q * .9, .08 + q * .3 * sorte(i + 1), p.position.z + (sorte(i + 2) - .5) * .3); o.scale.setScalar((1 - q) * 1.4); });
    return { caixa: [1.75, 1.15], cy: .85, alto: .2, solto: null, treme: () => 0, up(t) {
      const e = suave(kk(t, 0, 1)); T.position.x = mix(-4, -.15, e) + Math.sin(t * .8) * .08; T.rotation.set(0, -.38, Math.sin(t * 2.6) * .035); T.position.y = Math.abs(Math.sin(t * 2.6)) * .03; C.rotation.z = Math.sin(t * 1.6) * .14; C.rotation.y = t % 3.4 > 2.1 ? Math.sin((t % 3.4 - 2.1) * 2.4) * -.7 : 0; C.position.y = .55 + Math.sin(t * 2.6) * .035; const pi = t % 2.3 < .12 ? .1 : 1; ol.forEach(o => o.scale.y = pi);
      ps.forEach((p, i) => { const a = t * 5.2 + (i % 3 ? Math.PI : 0); p.position.x = (i < 2 ? .5 : -.5) + Math.sin(a) * .15; p.position.y = .16 + Math.max(0, Math.cos(a)) * .1; }); f.position.set(-.05, 1.24 + (1 - quica(kk(t, .8, .7))) * 3 + Math.abs(Math.sin(t * 2.6)) * .05, 0); f.rotation.y = .38 + Math.sin(t) * .35;
      pal.forEach((p, i) => { p.position.x = 4.6 - ((t * .55 + i * 2.3) % 9.2); p.userData.top.rotation.set(Math.sin(t * 1.4 + i) * .07, 0, Math.sin(t * 1.1 + i) * .09); }); ma(t);
      os.forEach((p, i) => { const q = t - 1.6 - i * .75, c = q % (os.length * .75 + .8), x = -4.5 + c * 5.4, z = i % 2 ? 1.15 : -1.05; p.visible = q > 0 && x < 4.8; p.position.set(x, .3 + Math.abs(Math.sin(c * 9)) * .12, z); p.rotation.set(0, i % 2 ? -.25 : .25, -x / .3); }); poeira(t);
    } };
  },
  brinde(d, G) {
    const a = caneca(d.a, G), b = caneca(d.b, G), gs = enxame(G, 70, new SphereGeometry(.05, 10, 8), mat('#ffd978'), null, (o, i, t) => { const c = Math.max(0, t - .7), q = c % 1.6 - .3; if (!c || q < 0 || q > 1.1) return o.scale.setScalar(0); const an = i * 2.399, u = sorte(i); o.position.set(Math.cos(an) * q * (.4 + u * 1.3), 1.35 + q * (1.6 + sorte(i + 1) * 2.6) - q * q * 3.4, Math.sin(an) * q * 1.1); o.scale.setScalar((.6 + u) * (1 - q * .6)); }), bo = enxame(G, 40, new SphereGeometry(.06, 12, 10), mat('#ffffff', { transparent: true, opacity: .35 }), null, (o, i, t) => { const y = (t * (.5 + sorte(i) * .9) + sorte(i + 1) * 5) % 5; o.position.set((sorte(i + 2) - .5) * 5 + Math.sin(t * 2 + i) * .1, y - .6, -1.2 - sorte(i + 3) * 2); o.scale.setScalar(.6 + sorte(i + 4) * 1.6); }); a.rotation.y = Math.PI;
    const bate = t => { const c = Math.max(0, t - .7), q = c % 1.6; return c > 0 ? q < .3 ? (q / .3) ** 2 : Math.max(0, 1 - (q - .3) / .7) : 0; };
    return { caixa: [1.4, 1.15], cy: .95, alto: .14, solto: null, treme: t => { const q = Math.max(0, t - .7) % 1.6; return t > .9 && q > .28 && q < .48 ? .07 : 0; }, up(t) { const e = salta(kk(t, .05, .65)), k = bate(t), x = .98 - k * .47 + (1 - e) * 3, y = .12 + k * .3 + Math.sin(t * 4) * .03; a.position.set(-x, y, 0); b.position.set(x, y, 0); a.rotation.z = -k * .34 + (1 - e) * 2; b.rotation.z = k * .34 - (1 - e) * 2; a.userData.espuma(t * (1 + k)); b.userData.espuma(t * (1 + k) + 2); G.rotation.y = Math.sin(t * .9) * .3; gs(t); bo(t); } };
  },
  confete(d, G) { const c = chuva(G, d.cores, 120, 5, 7), e = estouro(G, d.cores, 3.1, 7), k = canhao(G, d.cores, 1.9, 1.25); return { caixa: [2, 3], cy: 3, alto: 0, livre: true, solto: null, treme: t => d.selo && t > .72 && t < 1.05 ? .12 : 0, up: t => { c(t - (d.selo ? .75 : 0)); e(t - (d.selo ? .75 : .15)); k(t - 1.6); } }; },
};
const SOLTO = { moeda: () => rolo(.34, .09), cubo: () => caixa(.5, .5, .5, .08), bola: () => new SphereGeometry(.3, 24, 18) };
export function palco(el) {
  const r = new WebGLRenderer({ antialias: true, alpha: true }), cam = new PerspectiveCamera(30, 1, .1, 200); r.setClearColor(0, 0); r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap; el.append(r.domElement);
  let cena = null, C = null, G = null, sol = null, vao = null, t = 0, ant = 0, parado = false, acabou = false, L = 0, A = 0, D = 10, prox = null, sai = 0; const quieto = calmo(), olho = { x: 0, y: 0, ax: 0, ay: 0 }, limpa = () => cena?.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); if (o.isInstancedMesh || o.isLight) o.dispose?.(); });
  // enquadra a cena no vão livre entre os textos
  const mede = () => {
    if (!C) return; L = el.clientWidth; A = el.clientHeight; if (!L || !A) return; r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.setSize(L, A, false); cam.aspect = L / A; const q = el.getBoundingClientRect(), v = C.livre || !vao?.isConnected ? q : vao.getBoundingClientRect(), tg = Math.tan(cam.fov * Math.PI / 360), [w, h] = C.caixa;
    D = C.livre ? h / tg : Math.max(h / (tg * Math.max(40, v.height) / A), w / (tg * cam.aspect * Math.min(L, v.width + 36) / L)) * 1.05 + .7; cam.setViewOffset(L, A, L / 2 - (v.left - q.left + v.width / 2), A / 2 - (v.top - q.top + v.height / 2), L, A);
  };
  // a câmera chega voando, balança de leve, segue o dedo e treme nas pancadas
  const camera = () => {
    const e = suave(kk(t, 0, .85)), a = C.livre ? 0 : (1 - e) * 1.1 + Math.sin(t * .55) * .1 + olho.ax * .5, p = C.alto + (C.livre ? 0 : (1 - e) * .5 + Math.sin(t * .7 + 1) * .035 + olho.ay * .22), d = D * (C.livre ? 1 : 1 + (1 - e) * .8 - batida(t) * .012), s = (C.treme?.(t) || 0) * D * .12;
    cam.position.set(Math.sin(a) * Math.cos(p) * d, C.cy + Math.sin(p) * d, Math.cos(a) * Math.cos(p) * d); cam.lookAt(Math.sin(t * 91) * s, C.cy + Math.sin(t * 77 + 1) * s, 0); cam.rotateZ((1 - e) * (C.livre ? 0 : -.35) + Math.sin(t * 63) * s * .1); cam.updateProjectionMatrix();
  };
  const pinta = () => { if (!C) return; const s = prox ? Math.max(.001, 1 - suave(sai / .2)) : 1; C.up(quieto ? 9 : t); G.scale.setScalar(s); sol?.(quieto ? 9 : t); quieto ? (() => { const g = t; t = 9; camera(); t = g; })() : camera(); r.render(cena, cam); };
  function troca() {
    const [nome, dados, v] = prox; prox = null; sai = 0; limpa(); C = null; sol = null; vao = v; t = 0; if (!CENAS[nome]) { r.clear(); return; } cena = new Scene(); G = new Group(); cena.add(G, cam); cena.add(new HemisphereLight(0xffffff, 0x9aa0b8, 2)); const s = new DirectionalLight(0xffffff, 2.2); s.position.set(-3, 6, 5); s.castShadow = true; s.shadow.mapSize.set(1024, 1024); Object.assign(s.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: .1, far: 20 }); s.shadow.bias = -.0006; s.shadow.normalBias = .02; cena.add(s);
    C = CENAS[nome](dados, G); if (!C.livre) { const c = new Mesh(new PlaneGeometry(60, 60), new ShadowMaterial({ opacity: .22 })); c.rotation.x = -Math.PI / 2; c.receiveShadow = true; cena.add(c); }
    cam.clear(); if (C.solto) { const F = new Group(); cam.add(F); const n = 16, up = enxame(F, n, SOLTO[C.solto](), new MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: .15, depthWrite: false }), null, (o, i, q) => { const z = -(D + 2 + sorte(i) * 5), h = Math.tan(cam.fov * Math.PI / 360) * -z * 1.35, w = h * cam.aspect * 1.1; o.position.set((sorte(i + 2) * 2 - 1) * w + Math.sin(q * .6 + i) * .3 - olho.ax * 1.2, -h + ((q * (.5 + sorte(i + 3)) * h * .3 + sorte(i + 4) * h * 2) % (h * 2)), z); o.rotation.set(q * (.5 + sorte(i)), i + q * .7, q * .4); o.scale.setScalar(.7 + sorte(i + 6) * 1.5); }); sol = up; }
    mede(); pinta();
  }
  const roda = n => { if (acabou) return; requestAnimationFrame(roda); const dt = Math.min(.05, (n - ant) / 1000 || 0); ant = n; olho.ax += (olho.x - olho.ax) * .09; olho.ay += (olho.y - olho.ay) * .09; if (prox) { sai += dt; if (sai >= .2 || !C || quieto) troca(); else pinta(); return; } if (parado || !C || quieto || document.hidden) return; t += dt; pinta(); };
  const ro = new ResizeObserver(() => { mede(); pinta(); }); ro.observe(el); requestAnimationFrame(roda);
  return { cena(nome, dados, v) { prox = [nome, dados, v]; if (!C) troca(); }, olha(x, y) { olho.x = x; olho.y = y; }, pausa: p => { parado = p; }, fim() { acabou = true; ro.disconnect(); limpa(); r.dispose(); r.forceContextLoss(); r.domElement.remove(); } };
}
