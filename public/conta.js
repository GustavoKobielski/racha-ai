// Entrar, criar conta, meus grupos, minha conta e administração do app
import { app, $, esc, store, hora, quando, api, toast, confirma, janela, mandar, barra, bolha, campo, formularios, cliques, temChave, usaChave, ofereceChave, mostraCodigo, ROSTO, rostoAqui } from './base.js';
import { ic } from './icons.js';
import { problema, problemaEmail, REGRA } from './texto.js';

// ---------- entrar e criar conta (usado também na porta do grupo) ----------
const EMAIL = extra => campo('em', 'E-mail', `type="email" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="254" value="${esc(store.get('racha_email', ''))}" ${extra} required`);
export const formEntrar = () => `<form data-f="entrar" class="porta-f" novalidate>${EMAIL('autocomplete="username webauthn"')}<p class="dica" id="de"></p><p class="erro" role="alert"></p><button class="btn pr" id="entrar">Entrar</button></form><div id="ajuda" hidden><p>Não deu? Se você trocou de celular, peça um link de acesso. Ele chega por quem administra o app.</p><button class="btn cheio" data-a="pedelink">Pedir link de acesso</button><button class="sublin" data-a="temcodigo">Tenho um código de recuperação</button></div>`;
export const formCriar = (txt = 'Criar conta') => `<form data-f="criarconta" class="porta-f" novalidate>${EMAIL('autocomplete="email"')}<p class="dica" id="de"></p>
${campo('cn', 'Nome e sobrenome', 'type="text" autocomplete="name" maxlength="60" required')}<p class="dica" id="dn"></p>
${campo('cd', 'Descrição', 'type="text" maxlength="120" autocomplete="off" placeholder="Ex.: primo do João, quarto 2" required', 'Uma frase curta para a galera saber quem é você.')}<p class="dica" id="dd"></p>
<p class="erro" role="alert"></p><button class="btn pr" id="entrar">${txt}</button></form>`;
const REG = { em: ['de', () => problemaEmail($('#em').value)], cn: ['dn', () => problema($('#cn').value, REGRA.conta)], cd: ['dd', () => problema($('#cd').value, REGRA.sobre)] };
app.addEventListener('input', e => { const r = REG[e.target.id], d = r && $('#' + r[0]); if (d?.textContent) d.textContent = r[1]() || ''; });
app.addEventListener('focusout', e => { const r = REG[e.target.id], d = r && $('#' + r[0]); if (d && e.target.value) d.textContent = r[1]() || ''; });
const confereCampos = ks => { let ruim; for (const k of ks) { const m = REG[k][1](); $('#' + REG[k][0]).textContent = m || ''; if (m && !ruim) ruim = k; } if (ruim) { $('#' + ruim).focus(); throw new Error(''); } };
export const lerCriar = () => { confereCampos(['em', 'cn', 'cd']); return { email: $('#em').value, name: $('#cn').value, about: $('#cd').value }; };
// O desafio fica pronto antes do toque: o iPhone só abre o Face ID se for na mesma hora
let pronto = null; const prepara = () => { if (temChave() && !(pronto && Date.now() - pronto.t < 2e5)) { const t = Date.now(); pronto = { t, p: api('auth/pk/begin', {}).then(b => pronto && (pronto.b = b)).catch(() => pronto = null) }; } };
new MutationObserver(() => { if ($('[data-f=entrar]')) prepara(); }).observe(app, { childList: true });
app.addEventListener('focusin', e => { if (e.target.id === 'em') prepara(); });
export async function fazLogin() {
  confereCampos(['em']); const m = $('#em').value.trim().toLowerCase(); store.set('racha_email', m);
  try { if (!temChave()) throw new Error('Este navegador não tem Face ID nem digital. Peça um link de acesso.'); prepara(); if (!pronto.b) await pronto.p; const b = pronto?.b; pronto = null; if (!b) throw new Error('Sem internet agora.'); const cred = await usaChave(b.options); const d = await api('auth/pk/login', { cid: b.cid, cred }); store.set('rosto_aqui', 1); return d; }
  catch (e) { const a = $('#ajuda'); if (a) a.hidden = false; prepara(); throw e; }
}
export const lembra = u => store.set('racha_email', u.email);
export const AJUDA = depois => ({
  pedelink: async () => { try { confereCampos(['em']); await api('auth/ask', { email: $('#em').value }); $('#ajuda').innerHTML = '<p><b>Pedido enviado.</b> Se esse e-mail tiver conta, quem administra o app vai te mandar um link de acesso.</p>'; } catch (e) { if (e.message) toast(e.message); } },
  temcodigo: async () => { const i = document.createElement('input'); i.type = 'text'; i.placeholder = 'xxxxx-xxxxx-xxxxx-xxxxx'; i.autocomplete = 'off'; i.setAttribute('aria-label', 'Código de recuperação'); let d; try { confereCampos(['em']); } catch { return; } if (await janela({ titulo: 'Código de recuperação', texto: 'É o código que apareceu quando a conta de administrador foi criada.', sim: 'Entrar', extra: i }, async () => { d = await api('auth/recover', { email: $('#em').value, code: i.value }); })) { await mostraCodigo(d.code); depois(d); } },
});

// ---------- casa: tudo que não é um grupo ----------
export function casa() {
  let U = null, X = null, D = null, modo = 'entrar', nomes = ['', '', ''], busca = '', aba = 'usuarios', link = null;
  const h0 = location.hash.match(/^#acesso-([a-z2-9]{26})$/); if (h0) { link = { t: h0[1] }; history.replaceState(null, '', '/'); }
  const porta = (t, p, c) => `<section class="mar porta"><h1>Racha Aí</h1><div class="tampo cart"><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}${c}</div></section>`;
  const adm = () => U.user.role === 'admin';
  const V = {
    inicio: () => `<section class="mar"><div class="topo"><h1>Racha Aí</h1><a class="redondo" href="#conta" aria-label="Minha conta">${ic('eu')}</a></div><div class="tampo"><h1>Oi, ${esc(U.user.name.split(' ')[0])}</h1><p>${U.groups.length ? 'Escolha o grupo.' : 'Você ainda não está em nenhum grupo.'}</p></div></section><main class="casa">
      ${U.groups.length ? `<section><h2>Seus grupos</h2><ul class="lista">${U.groups.map(g => `<li><a class="item liso" href="/g/${esc(g.id)}"><span class="cat">${ic('galera')}</span><span class="cresce"><b class="corta">${esc(g.name)}</b>${g.closed ? '<span class="mut peq">Encerrado</span>' : ''}</span>${ic('vai')}</a></li>`).join('')}</ul></section>` : ''}
      <a class="btn am" href="#novo">${ic('mais')} Criar um grupo</a>${adm() ? `<a class="btn" href="#adm">${ic('escudo')} Administrar o app</a>` : ''}</main>`,
    novo: () => `${barra('Criar grupo')}<main class="pag sub"><form class="form" data-f="grupo" autocomplete="off">${campo('gnome', 'Nome do grupo', 'type="text" maxlength="40" placeholder="Praia, churrasco, república…" required')}${campo('gme', 'Seu nome no grupo', `type="text" maxlength="24" value="${esc(U.user.name.split(' ')[0])}" required`)}
      <div class="campo"><span>Quem mais participa</span><small>Coloque até quem não vai usar o app: dá para lançar por ele.</small><div id="gs" class="col">${nomes.map((n, i) => nomeI(i, n)).join('')}</div><button type="button" class="txt" data-a="maisnome">${ic('mais', 20)} Mais uma pessoa</button></div><p class="erro" role="alert"></p><button class="btn az" id="salvar">Criar grupo</button></form></main>`,
    conta: () => { const u = U.user, p = u.pix || {}; return `${barra('Minha conta')}<main class="pag sub">
      <div class="linha">${bolha(u.name, 1, 'g')}<div class="cresce"><h2 class="corta">${esc(u.name)}</h2><p class="mut corta">${esc(u.email)}${adm() ? ', administrador' : ''}</p></div></div>
      <form class="form" data-f="perfil">${campo('pn', 'Nome e sobrenome', `type="text" maxlength="60" value="${esc(u.name)}" required`)}${campo('pd', 'Descrição', `type="text" maxlength="120" value="${esc(u.about)}" required`)}${campo('pe', 'E-mail', `type="email" maxlength="254" autocapitalize="none" value="${esc(u.email)}" required`)}<button class="btn">Salvar dados</button></form>
      <form class="form" data-f="pix" autocomplete="off"><div><h2>Seu Pix</h2><p class="mut">Vale em todos os seus grupos. Só quem está neles vê. Para trocar, o app confirma que é você, assim ninguém desvia o seu dinheiro.</p></div>
        <label class="campo"><span>Tipo de chave</span><select id="ptipo">${[['tel', 'Celular'], ['cpf', 'CPF'], ['email', 'E-mail'], ['rand', 'Chave aleatória']].map(([k, t]) => `<option value="${k}" ${p.type === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        ${campo('pchave', 'Chave', `type="text" value="${esc(p.type === 'tel' ? p.key.slice(3) : p.key || '')}" autocapitalize="none" placeholder="Ex.: 47 99999-0000"`)}${campo('ptit', 'Nome do titular', `type="text" maxlength="60" value="${esc(p.name || u.name)}"`)}<button class="btn az">Salvar Pix</button></form>
      <section><h2>Onde você está conectado</h2><div id="ap">${D ? aparelhos() : '<p class="vazio">Carregando…</p>'}</div></section>
      <section class="acerto"><h2>Entrar com ${ROSTO}</h2>${u.keys.length ? `<ul class="lista">${u.keys.map(k => `<li class="linha" style="padding:10px 0"><span class="cresce"><b>${esc(k.de)}</b><br><span class="mut peq">Ativado em ${hora(k.at)}</span></span><button class="btn peqb" data-a="tirachave" data-id="${esc(k.id)}">Remover</button></li>`).join('')}</ul><button class="btn" data-a="ativa">Ativar em outro aparelho</button>` : '<p>Sem isso, quando você sair ou trocar de celular vai precisar pedir um link de acesso.</p><button class="btn az" data-a="ativa">Ativar agora</button>'}</section>
      ${adm() ? `<section class="acerto"><h2>Código de recuperação</h2><p>${u.rec ? 'Você já tem um. Gerar outro cancela o anterior.' : 'Você está sem código. Se perder o celular, perde a administração.'}</p><button class="btn" data-a="codigo">Gerar código novo</button></section>` : ''}
      ${adm() ? `<a class="btn" href="#adm">${ic('escudo')} Administrar o app</a>` : ''}
      <button class="btn" data-a="sair">${ic('sair')} Sair deste aparelho</button>${adm() ? '' : '<button class="txt neg" data-a="apagar">Apagar minha conta</button>'}</main>`; },
    adm: () => { if (!adm()) return V.inicio(); if (!X) { carregaAdm(); return `${barra('Administrar o app')}<p class="espera">Carregando…</p>`; }
      const on = X.users.filter(u => u.devices).length;
      return `${barra('Administrar o app')}<main class="pag sub"><dl class="numeros"><div><dt>Pessoas</dt><dd>${X.users.length}</dd></div><div><dt>Conectadas</dt><dd>${on}</dd></div><div><dt>Grupos</dt><dd>${X.groups.length}</dd></div></dl>
      <div class="seg tres" role="group">${[['usuarios', 'Usuários'], ['grupos', 'Grupos'], ['registro', 'Segurança']].map(([k, t]) => `<button data-a="aba" data-k="${k}" aria-pressed="${aba === k}">${t}</button>`).join('')}</div><div id="abac">${abaAdm()}</div></main>`; },
    usuario: id => { const u = X?.users.find(x => x.id === id); if (!u) return V.adm(); const eu = u.id === U.user.id, ev = X.events.filter(e => e.uid === id).slice(0, 20);
      return `${barra(esc(u.name))}<main class="pag sub"><div class="linha">${bolha(u.name, u.id.charCodeAt(0) % 12, 'g')}<div class="cresce"><h2>${esc(u.name)}</h2><p class="mut">${esc(u.about)}</p></div></div>
      ${u.pede ? `<p class="aviso">Pediu um link de acesso ${quando(u.pede)}. Confira se foi mesmo a pessoa antes de mandar.</p>` : ''}<ul class="contas">${[['E-mail', esc(u.email)], ['Situação', u.blocked ? '<span class="neg">Bloqueado</span>' : u.role === 'admin' ? 'Administrador' : 'Ativo'], ['Último acesso', quando(u.seen)], ['Aparelhos conectados', u.devices], ['Face ID ou digital', u.keys ? 'Ativado' : 'Não ativou'], ['Grupos', u.groups], ['Entrou em', hora(u.at)]].map(([a, b]) => `<li class="n"><span>${a}</span><b>${b}</b></li>`).join('')}</ul>
      ${eu ? '<p class="mut">Esta é a sua conta. Para mudar os seus dados, use Minha conta.</p>' : `<div class="col"><button class="btn az" data-a="ulink" data-id="${id}">Mandar link de acesso</button><button class="btn" data-a="usair" data-id="${id}">Perdeu o celular: derrubar tudo</button><button class="btn" data-a="ubloq" data-id="${id}" data-on="${u.blocked ? '' : 1}">${u.blocked ? 'Desbloquear' : 'Bloquear acesso'}</button><button class="btn" data-a="urole" data-id="${id}" data-on="${u.role === 'admin' ? '' : 1}">${u.role === 'admin' ? 'Tirar administração' : 'Tornar administrador'}</button><button class="btn verm" data-a="uapaga" data-id="${id}">Apagar conta</button></div>`}
      ${ev.length ? `<section><h2>Atividade da conta</h2><ul class="lista">${ev.map(evL).join('')}</ul></section>` : ''}</main>`; },
  };
  const nomeI = (i, n = '') => `<input type="text" data-n="${i}" id="n-${i}" maxlength="24" placeholder="Nome" aria-label="Nome da pessoa ${i + 1}" value="${esc(n)}">`;
  const aparelhos = () => `<ul class="lista">${D.map(d => `<li class="linha" style="padding:12px 0"><span class="cresce"><b>${esc(d.de)}</b>${d.this ? ' (este)' : ''}<br><span class="mut peq">Usado ${quando(d.seen)}</span></span>${d.this ? '' : `<button class="btn peqb" data-a="dsair" data-id="${esc(d.id)}">Desconectar</button>`}</li>`).join('')}</ul>${D.length > 1 ? '<button class="btn cheio" data-a="dtodos">Desconectar os outros</button>' : ''}`;
  const evL = e => `<li style="padding:12px 0"><b class="${e.tipo === 'erro' ? 'neg' : ''}">${esc(e.quem || 'Alguém')}</b> ${esc(e.txt)}<br><span class="mut peq">${hora(e.t)}, ${esc(e.de)}, ${esc(e.ip)}</span></li>`;
  const usuarios = () => { const q = busca.trim().toLowerCase(), l = X.users.filter(u => !q || [u.name, u.email, u.about].join(' ').toLowerCase().includes(q)); return l.length ? `<ul class="lista">${l.map(u => `<li><a class="item liso" href="#usuario-${u.id}">${bolha(u.name, u.id.charCodeAt(0) % 12)}<span class="cresce"><b class="corta">${esc(u.name)}</b><span class="mut peq corta">${esc(u.about)}</span></span><span class="fim peq ${u.blocked || u.pede ? 'neg' : 'mut'}">${u.blocked ? 'Bloqueado' : u.pede ? 'Pediu link' : u.role === 'admin' ? 'Admin' : quando(u.seen)}</span>${ic('vai', 20)}</a></li>`).join('')}</ul>` : '<p class="vazio">Ninguém com esse nome.</p>'; };
  function abaAdm() {
    if (aba === 'usuarios') return `<div class="form"><input type="search" id="ubusca" placeholder="Buscar por nome, e-mail ou descrição" aria-label="Buscar usuário" value="${esc(busca)}"><div id="ul">${usuarios()}</div><section class="acerto"><h2>Quem pode criar conta</h2><p>${X.open ? 'Qualquer pessoa que abrir o site.' : 'Só quem recebe um convite de grupo.'}</p><button class="btn" data-a="abrir" data-on="${X.open ? '' : 1}">${X.open ? 'Voltar para só por convite' : 'Abrir para qualquer pessoa'}</button></section></div>`;
    if (aba === 'grupos') return `<p class="mut">Você vê os números de cada grupo. Os gastos só aparecem para quem participa dele.</p><ul class="lista">${X.groups.map(g => `<li class="linha" style="padding:14px 0"><span class="cresce"><b class="corta">${esc(g.name)}</b><span class="mut peq">${g.people} pessoas, ${g.entries} lançamentos${g.closed ? ', encerrado' : ''}</span></span><span class="mut peq">${hora(g.at)}</span></li>`).join('') || '<li class="vazio">Nenhum grupo ainda.</li>'}</ul><button class="btn cheio" data-a="confere">${ic('escudo')} Conferir backup de tudo</button>`;
    const er = X.events.filter(e => e.tipo === 'erro' && Date.now() - e.t < 864e5).length;
    return `<p class="aviso ${er > 9 ? 'erro' : ''}">${er ? `${er} ${er > 1 ? 'tentativas erradas' : 'tentativa errada'} de entrar nas últimas 24 horas.` : 'Nenhuma tentativa errada de entrar nas últimas 24 horas.'}</p><ul class="lista">${X.events.map(evL).join('')}</ul>`;
  }
  async function carregaAdm() { try { X = await api('adm'); desenha(); } catch (e) { toast(e.message); location.hash = 'inicio'; } }
  async function op(o, msg) { try { const r = await api('adm/op', o); X = r.panel || (r.users ? r : X); desenha(); if (msg) toast(msg); return r; } catch (e) { toast(e.message); } }
  const quemU = id => X.users.find(u => u.id === id);
  let ult = '';
  function desenha() {
    document.title = 'Racha Aí';
    if (link) { app.innerHTML = porta(link.name ? `Oi, ${esc(link.name.split(' ')[0])}` : 'Conferindo o link…', link.name ? 'Esse link entra direto na sua conta e só funciona uma vez.' : '', link.name ? '<form data-f="link" class="porta-f"><p class="erro" role="alert"></p><button class="btn pr">Entrar</button></form>' : ''); return; }
    if (!U) return;
    if (U.anon) { app.innerHTML = U.setup ? porta('Primeiro acesso', 'Crie a conta de administrador. Ela cuida de usuários e segurança do app.', formCriar('Criar administrador')) : modo === 'criar' && U.open ? porta('Criar conta', '', formCriar() + '<button class="sublin" data-a="modo" data-k="entrar">Já tenho conta</button>') : porta('Entrar', '', formEntrar() + (U.open ? '<button class="sublin" data-a="modo" data-k="criar">Criar uma conta</button>' : '')) + ''; if (!U.setup && !U.open) $('.porta').insertAdjacentHTML('beforeend', '<p>Primeira vez? Abra o convite que mandaram para você.</p>'); return; }
    const [v, a] = (location.hash.slice(1) || 'inicio').split('-'), y = scrollY; app.innerHTML = (Object.hasOwn(V, v) ? V[v] : V.inicio)(a); if (location.hash !== ult) { ult = location.hash; scrollTo(0, 0); if (v === 'conta') api('me/devices').then(d => { D = d; if ($('#ap')) $('#ap').innerHTML = aparelhos(); }).catch(() => {}); } else scrollTo(0, y);
  }
  const entrou = async d => { const c = d.code; U = d; store.limpa(); lembra(d.user); ult = null; history.replaceState(null, '', '/'); desenha(); if (c) await mostraCodigo(c); await ativa(); };
  const ativa = async () => { if (U.user.keys.length && rostoAqui()) return; try { if (await ofereceChave()) { U = await api('me'); desenha(); toast(`${ROSTO} ativado.`); } } catch (e) { toast(e.message); } };
  cliques({
    voltar: () => history.length > 1 && ult !== '' ? history.back() : (location.hash = 'inicio'), modo: d => { modo = d.k; desenha(); }, aba: d => { aba = d.k; desenha(); },
    maisnome: () => { nomes.push(''); const i = nomes.length - 1; $('#gs').insertAdjacentHTML('beforeend', nomeI(i)); $('#n-' + i).focus(); },
    sair: async () => { if (store.fila() && !await confirma('Tem gasto que ainda não subiu', 'Há lançamentos esperando internet neste celular. Se sair agora, eles se perdem.', 'Sair mesmo assim', true)) return; if (!U.user.keys.length && !await confirma(`Sair sem ativar o ${ROSTO}?`, 'Para voltar, você vai precisar pedir um link de acesso.', 'Sair mesmo assim')) return; try { await api('auth/logout', {}); store.limpa(true); lembra(U.user); location.href = '/'; } catch (e) { toast(e.message); } },
    apagar: async () => { if (await confirma('Apagar a sua conta?', 'O seu e-mail, Pix e descrição somem de vez. O seu nome continua nos grupos para as contas fecharem.', 'Apagar', true)) try { await api('me/delete', {}); store.limpa(true); location.href = '/'; } catch (e) { toast(e.message); } },
    ...AJUDA(d => entrou({ ...d, code: null })),
    ativa: async () => { try { if (await ofereceChave(false)) { U = await api('me'); desenha(); toast(`${ROSTO} ativado.`); } } catch (e) { toast(e.message); } },
    tirachave: async d => { if (await confirma('Remover este acesso?', 'Esse aparelho não entra mais sozinho. Se for o único, você vai precisar de um link de acesso para voltar.', 'Remover', true)) try { U = await api('auth/pk/remove', { id: d.id }); desenha(); toast('Acesso removido.'); } catch (e) { toast(e.message); } },
    codigo: async () => { try { const r = await api('auth/code', {}); await mostraCodigo(r.code); U = await api('me'); desenha(); } catch (e) { toast(e.message); } },
    dsair: async d => { try { await api('me/devices', { id: d.id }); D = await api('me/devices'); $('#ap').innerHTML = aparelhos(); toast('Aparelho desconectado.'); } catch (e) { toast(e.message); } },
    dtodos: async () => { try { await api('me/devices', { all: true }); D = await api('me/devices'); $('#ap').innerHTML = aparelhos(); toast('Os outros aparelhos foram desconectados.'); } catch (e) { toast(e.message); } },
    ulink: async d => { const u = quemU(d.id); if (!await confirma(`Mandar link para ${u.name}?`, 'Quem abrir esse link entra na conta. Mande só no contato que você sabe que é da pessoa.', 'Gerar link')) return; const r = await op({ op: 'user.link', id: d.id }); if (r?.token) mandar(`${u.name.split(' ')[0]}, esse link entra na sua conta do Racha Aí. Vale por 24 horas e só uma vez, não repassa:`, `${location.origin}/#acesso-${r.token}`, 'Link copiado. Mande só para essa pessoa.'); },
    usair: async d => { const u = quemU(d.id); if (await confirma(`Derrubar os acessos de ${u.name}?`, 'Desconecta todos os aparelhos e cancela o Face ID deles. Depois mande um link de acesso novo.', 'Derrubar', true)) op({ op: 'user.keys', id: d.id }, 'Tudo desconectado.'); },
    ubloq: async d => { const u = quemU(d.id); if (!d.on || await confirma(`Bloquear ${u.name}?`, 'A pessoa é desconectada na hora e não consegue mais entrar. Os gastos dela continuam nos grupos.', 'Bloquear', true)) op({ op: 'user.block', id: d.id, on: !!d.on }, d.on ? 'Acesso bloqueado.' : 'Acesso liberado.'); },
    urole: async d => { const u = quemU(d.id); if (await confirma(d.on ? `Tornar ${u.name} administrador?` : `Tirar a administração de ${u.name}?`, d.on ? 'Essa pessoa vai poder bloquear, apagar e gerar link de acesso de qualquer usuário.' : 'Volta a ser um usuário comum.', d.on ? 'Tornar administrador' : 'Tirar')) op({ op: 'user.role', id: d.id, on: !!d.on }, 'Pronto. A pessoa precisa entrar de novo.'); },
    uapaga: async d => { const u = quemU(d.id); if (await confirma(`Apagar a conta de ${u.name}?`, 'O e-mail e o Pix somem de vez. O nome continua nos grupos para as contas fecharem.', 'Apagar', true) && await op({ op: 'user.delete', id: d.id }, 'Conta apagada.')) location.hash = 'adm'; },
    abrir: async d => { if (!d.on || await confirma('Abrir o cadastro?', 'Qualquer pessoa com o endereço do site vai poder criar conta e grupo, e isso consome a sua conta do Netlify.', 'Abrir')) op({ op: 'cfg.open', on: !!d.on }, d.on ? 'Cadastro aberto.' : 'Só por convite.'); },
    confere: async () => { toast('Conferindo…'); const r = await op({ op: 'verify' }); if (r) toast(`${r.check.entries} lançamentos conferidos. ${r.check.restored ? r.check.restored + ' registros recuperados do backup.' : 'Tudo no lugar.'}`); },
  });
  app.addEventListener('input', e => { if (e.target.id === 'ubusca') { busca = e.target.value; $('#ul').innerHTML = usuarios(); } else if (e.target.dataset.n) nomes[e.target.dataset.n] = e.target.value; });
  formularios({
    async entrar() { entrou(await fazLogin()); }, async criarconta() { entrou(await api(U.setup ? 'auth/setup' : 'auth/signup', lerCriar())); },
    async link() { const d = await api('auth/link', { token: link.t }); link = null; entrou(d); },
    async perfil() { U = { ...U, ...await api('me', { name: $('#pn').value, about: $('#pd').value, email: $('#pe').value }) }; desenha(); toast('Salvo.'); },
    async pix() { U = { ...U, ...await api('me/pix', { type: $('#ptipo').value, key: $('#pchave').value, name: $('#ptit').value }) }; desenha(); toast(U.user.pix ? 'Pix salvo.' : 'Pix removido.'); },
    async grupo() { const d = await api('groups', { name: $('#gnome').value, me: $('#gme').value, members: nomes.filter(n => n.trim()) }); location.href = `/g/${d.id}#galera`; },
  });
  addEventListener('hashchange', desenha);
  if (link) { desenha(); api('auth/link?t=' + link.t).then(r => { Object.assign(link, r); desenha(); }).catch(e => { link = null; api('me').then(d => { U = d; desenha(); toast(e.message); }); }); }
  else api('me').then(d => { U = d; desenha(); }).catch(e => { app.innerHTML = `<div class="casa"><h1>Não deu para abrir</h1><p>${esc(e.message)}</p><a class="btn az" href="/">Tentar de novo</a></div>`; });
}
