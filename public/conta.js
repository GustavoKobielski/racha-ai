// Entrar, criar conta, meus grupos, minha conta e administração do app
import { app, $, esc, store, hora, quando, api, toast, confirma, mandar, barra, bolha, campo, formularios, cliques } from './base.js';
import { ic } from './icons.js';
import { problema, problemaSenha, problemaLogin, loginDe, REGRA } from './texto.js';

// ---------- entrar e criar conta (usado também na porta do grupo) ----------
export const formEntrar = (txt = 'Entrar') => `<form data-f="entrar" class="porta-f">${campo('usr', 'Login', `type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="20" value="${esc(store.get('racha_login', ''))}" required`)}${campo('pw', 'Senha', 'type="password" autocomplete="current-password" required')}<p class="erro" role="alert"></p><button class="btn pr" id="entrar">${txt}</button></form>`;
export const formCriar = (txt = 'Criar conta') => `<form data-f="criarconta" class="porta-f" novalidate>
${campo('cn', 'Nome e sobrenome', 'type="text" autocomplete="name" maxlength="60" required')}<p class="dica" id="dn"></p>
${campo('cd', 'Descrição', 'type="text" maxlength="120" autocomplete="off" placeholder="Ex.: primo do João, quarto 2" required', 'Uma frase curta para a galera saber quem é você.')}<p class="dica" id="dd"></p>
${campo('cl', 'Login', 'type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="20" required', 'É o que você digita para entrar.')}<p class="dica" id="dl"></p>
${campo('cp', 'Senha', 'type="password" autocomplete="new-password" required', 'Pelo menos 8 caracteres. Três palavras juntas é fácil de lembrar e difícil de adivinhar.')}<p class="dica" id="dp"></p>
<p class="erro" role="alert"></p><button class="btn pr" id="entrar">${txt}</button></form>`;
let loginMexido = false;
const REG = { cn: ['dn', () => problema($('#cn').value, REGRA.conta)], cd: ['dd', () => problema($('#cd').value, REGRA.sobre)], cl: ['dl', () => problemaLogin($('#cl').value)], cp: ['dp', () => problemaSenha($('#cp').value, { login: $('#cl')?.value || '', nome: $('#cn')?.value || '' })] };
app.addEventListener('input', e => {
  const t = e.target; if (t.id === 'cl') { loginMexido = true; t.value = t.value.toLowerCase().replace(/\s/g, ''); }
  if (t.id === 'cn' && !loginMexido && $('#cl')) $('#cl').value = loginDe(t.value);
  if (REG[t.id] && $('#' + REG[t.id][0])?.textContent) $('#' + REG[t.id][0]).textContent = REG[t.id][1]() || '';
});
app.addEventListener('focusout', e => { const r = REG[e.target.id]; if (r && e.target.value && $('#' + r[0])) $('#' + r[0]).textContent = r[1]() || ''; });
export function lerCriar() {
  let ruim; for (const k of ['cn', 'cd', 'cl', 'cp']) { const m = REG[k][1](); $('#' + REG[k][0]).textContent = m || ''; if (m && !ruim) ruim = k; }
  if (ruim) { $('#' + ruim).focus(); throw new Error(''); }
  return { name: $('#cn').value, about: $('#cd').value, login: $('#cl').value, password: $('#cp').value };
}
export const lerEntrar = () => ({ login: $('#usr').value, password: $('#pw').value });
export const lembra = u => store.set('racha_login', u.login);

// ---------- casa: tudo que não é um grupo ----------
export function casa() {
  let U = null, X = null, D = null, modo = 'entrar', nomes = ['', '', ''], busca = '', aba = 'usuarios', reset = null;
  const h0 = location.hash.match(/^#senha-([a-z2-9]{26})$/); if (h0) { reset = { t: h0[1] }; history.replaceState(null, '', '/'); }
  const porta = (t, p, c) => `<section class="mar porta"><h1>Racha Aí</h1><div class="tampo cart"><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}${c}</div></section>`;
  const adm = () => U.user.role === 'admin';
  const V = {
    inicio: () => `<section class="mar"><div class="topo"><h1>Racha Aí</h1><a class="redondo" href="#conta" aria-label="Minha conta">${ic('eu')}</a></div><div class="tampo"><h1>Oi, ${esc(U.user.name.split(' ')[0])}</h1><p>${U.groups.length ? 'Escolha o grupo.' : 'Você ainda não está em nenhum grupo.'}</p></div></section><main class="casa">
      ${U.groups.length ? `<section><h2>Seus grupos</h2><ul class="lista">${U.groups.map(g => `<li><a class="item liso" href="/g/${esc(g.id)}"><span class="cat">${ic('galera')}</span><span class="cresce"><b class="corta">${esc(g.name)}</b>${g.closed ? '<span class="mut peq">Encerrado</span>' : ''}</span>${ic('vai')}</a></li>`).join('')}</ul></section>` : ''}
      <a class="btn am" href="#novo">${ic('mais')} Criar um grupo</a>${adm() ? `<a class="btn" href="#adm">${ic('escudo')} Administrar o app</a>` : ''}</main>`,
    novo: () => `${barra('Criar grupo')}<main class="pag sub"><form class="form" data-f="grupo" autocomplete="off">${campo('gnome', 'Nome do grupo', 'type="text" maxlength="40" placeholder="Praia, churrasco, república…" required')}${campo('gme', 'Seu nome no grupo', `type="text" maxlength="24" value="${esc(U.user.name.split(' ')[0])}" required`)}
      <div class="campo"><span>Quem mais participa</span><small>Coloque até quem não vai usar o app: dá para lançar por ele.</small><div id="gs" class="col">${nomes.map((n, i) => nomeI(i, n)).join('')}</div><button type="button" class="txt" data-a="maisnome">${ic('mais', 20)} Mais uma pessoa</button></div><p class="erro" role="alert"></p><button class="btn az" id="salvar">Criar grupo</button></form></main>`,
    conta: () => { const u = U.user, p = u.pix || {}; return `${barra('Minha conta')}<main class="pag sub">
      <div class="linha">${bolha(u.name, 1, 'g')}<div class="cresce"><h2 class="corta">${esc(u.name)}</h2><p class="mut">Login: ${esc(u.login)}${adm() ? ', administrador' : ''}</p></div></div>
      <form class="form" data-f="perfil">${campo('pn', 'Nome e sobrenome', `type="text" maxlength="60" value="${esc(u.name)}" required`)}${campo('pd', 'Descrição', `type="text" maxlength="120" value="${esc(u.about)}" required`)}<button class="btn">Salvar dados</button></form>
      <form class="form" data-f="pix" autocomplete="off"><div><h2>Seu Pix</h2><p class="mut">Vale em todos os seus grupos. Só quem está neles vê. Para trocar, o app pede a sua senha, assim ninguém desvia o seu dinheiro.</p></div>
        <label class="campo"><span>Tipo de chave</span><select id="ptipo">${[['tel', 'Celular'], ['cpf', 'CPF'], ['email', 'E-mail'], ['rand', 'Chave aleatória']].map(([k, t]) => `<option value="${k}" ${p.type === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        ${campo('pchave', 'Chave', `type="text" value="${esc(p.type === 'tel' ? p.key.slice(3) : p.key || '')}" autocapitalize="none" placeholder="Ex.: 47 99999-0000"`)}${campo('ptit', 'Nome do titular', `type="text" maxlength="60" value="${esc(p.name || u.name)}"`)}<button class="btn az">Salvar Pix</button></form>
      <section><h2>Onde você está conectado</h2><div id="ap">${D ? aparelhos() : '<p class="vazio">Carregando…</p>'}</div></section>
      <form class="form" data-f="senha"><h2>Trocar senha</h2><input type="text" autocomplete="username" value="${esc(u.login)}" hidden>${campo('s1', 'Senha nova', 'type="password" autocomplete="new-password" required')}<button class="btn">Trocar senha</button></form>
      ${adm() ? `<a class="btn" href="#adm">${ic('escudo')} Administrar o app</a>` : ''}
      <button class="btn" data-a="sair">${ic('sair')} Sair deste aparelho</button>${adm() ? '' : '<button class="txt neg" data-a="apagar">Apagar minha conta</button>'}</main>`; },
    adm: () => { if (!adm()) return V.inicio(); if (!X) { carregaAdm(); return `${barra('Administrar o app')}<p class="espera">Carregando…</p>`; }
      const on = X.users.filter(u => u.devices).length;
      return `${barra('Administrar o app')}<main class="pag sub"><dl class="numeros"><div><dt>Pessoas</dt><dd>${X.users.length}</dd></div><div><dt>Conectadas</dt><dd>${on}</dd></div><div><dt>Grupos</dt><dd>${X.groups.length}</dd></div></dl>
      <div class="seg tres" role="group">${[['usuarios', 'Usuários'], ['grupos', 'Grupos'], ['registro', 'Segurança']].map(([k, t]) => `<button data-a="aba" data-k="${k}" aria-pressed="${aba === k}">${t}</button>`).join('')}</div><div id="abac">${abaAdm()}</div></main>`; },
    usuario: id => { const u = X?.users.find(x => x.id === id); if (!u) return V.adm(); const eu = u.id === U.user.id, ev = X.events.filter(e => e.uid === id).slice(0, 20);
      return `${barra(esc(u.name))}<main class="pag sub"><div class="linha">${bolha(u.name, u.id.charCodeAt(0) % 12, 'g')}<div class="cresce"><h2>${esc(u.name)}</h2><p class="mut">${esc(u.about)}</p></div></div>
      <ul class="contas">${[['Login', esc(u.login)], ['Situação', u.blocked ? '<span class="neg">Bloqueado</span>' : u.role === 'admin' ? 'Administrador' : 'Ativo'], ['Último acesso', quando(u.seen)], ['Aparelhos conectados', u.devices], ['Grupos', u.groups], ['Entrou em', hora(u.at)]].map(([a, b]) => `<li class="n"><span>${a}</span><b>${b}</b></li>`).join('')}</ul>
      ${eu ? '<p class="mut">Esta é a sua conta. Para mudar os seus dados, use Minha conta.</p>' : `<div class="col"><button class="btn az" data-a="ureset" data-id="${id}">Esqueceu a senha: mandar link</button><button class="btn" data-a="usair" data-id="${id}">Desconectar de tudo</button><button class="btn" data-a="ubloq" data-id="${id}" data-on="${u.blocked ? '' : 1}">${u.blocked ? 'Desbloquear' : 'Bloquear acesso'}</button><button class="btn" data-a="urole" data-id="${id}" data-on="${u.role === 'admin' ? '' : 1}">${u.role === 'admin' ? 'Tirar administração' : 'Tornar administrador'}</button><button class="btn verm" data-a="uapaga" data-id="${id}">Apagar conta</button></div>`}
      ${ev.length ? `<section><h2>Atividade da conta</h2><ul class="lista">${ev.map(evL).join('')}</ul></section>` : ''}</main>`; },
  };
  const nomeI = (i, n = '') => `<input type="text" data-n="${i}" id="n-${i}" maxlength="24" placeholder="Nome" aria-label="Nome da pessoa ${i + 1}" value="${esc(n)}">`;
  const aparelhos = () => `<ul class="lista">${D.map(d => `<li class="linha" style="padding:12px 0"><span class="cresce"><b>${esc(d.de)}</b>${d.this ? ' (este)' : ''}<br><span class="mut peq">Usado ${quando(d.seen)}</span></span>${d.this ? '' : `<button class="btn peqb" data-a="dsair" data-id="${esc(d.id)}">Desconectar</button>`}</li>`).join('')}</ul>${D.length > 1 ? '<button class="btn cheio" data-a="dtodos">Desconectar os outros</button>' : ''}`;
  const evL = e => `<li style="padding:12px 0"><b class="${e.tipo === 'erro' ? 'neg' : ''}">${esc(e.quem || 'Alguém')}</b> ${esc(e.txt)}<br><span class="mut peq">${hora(e.t)}, ${esc(e.de)}, ${esc(e.ip)}</span></li>`;
  const usuarios = () => { const q = busca.trim().toLowerCase(), l = X.users.filter(u => !q || [u.name, u.login, u.about].join(' ').toLowerCase().includes(q)); return l.length ? `<ul class="lista">${l.map(u => `<li><a class="item liso" href="#usuario-${u.id}">${bolha(u.name, u.id.charCodeAt(0) % 12)}<span class="cresce"><b class="corta">${esc(u.name)}</b><span class="mut peq corta">${esc(u.about)}</span></span><span class="fim peq ${u.blocked ? 'neg' : 'mut'}">${u.blocked ? 'Bloqueado' : u.role === 'admin' ? 'Admin' : quando(u.seen)}</span>${ic('vai', 20)}</a></li>`).join('')}</ul>` : '<p class="vazio">Ninguém com esse nome.</p>'; };
  function abaAdm() {
    if (aba === 'usuarios') return `<div class="form"><input type="search" id="ubusca" placeholder="Buscar por nome, login ou descrição" aria-label="Buscar usuário" value="${esc(busca)}"><div id="ul">${usuarios()}</div><section class="acerto"><h2>Quem pode criar conta</h2><p>${X.open ? 'Qualquer pessoa que abrir o site.' : 'Só quem recebe um convite de grupo.'}</p><button class="btn" data-a="abrir" data-on="${X.open ? '' : 1}">${X.open ? 'Voltar para só por convite' : 'Abrir para qualquer pessoa'}</button></section></div>`;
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
    if (reset) { app.innerHTML = porta('Senha nova', reset.name ? `${esc(reset.name)}, o seu login é ${esc(reset.login)}.` : 'Conferindo o link…', reset.name ? `<form data-f="reset" class="porta-f"><input type="text" autocomplete="username" value="${esc(reset.login)}" hidden>${campo('s1', 'Senha nova', 'type="password" autocomplete="new-password" required')}<p class="erro" role="alert"></p><button class="btn pr">Salvar e entrar</button></form>` : ''); return; }
    if (!U) return;
    if (U.anon) { app.innerHTML = U.setup ? porta('Primeiro acesso', 'Crie a conta de administrador. Ela cuida de usuários e segurança do app.', formCriar('Criar administrador')) : modo === 'criar' && U.open ? porta('Criar conta', '', formCriar() + '<button class="sublin" data-a="modo" data-k="entrar">Já tenho conta</button>') : porta('Entrar', '', formEntrar() + (U.open ? '<button class="sublin" data-a="modo" data-k="criar">Criar uma conta</button>' : '')) + ''; if (!U.setup && !U.open) $('.porta').insertAdjacentHTML('beforeend', '<p>Primeira vez? Abra o convite que mandaram para você. Esqueceu a senha? Peça um link novo para quem administra o app.</p>'); return; }
    const [v, a] = (location.hash.slice(1) || 'inicio').split('-'), y = scrollY; app.innerHTML = (Object.hasOwn(V, v) ? V[v] : V.inicio)(a); if (location.hash !== ult) { ult = location.hash; scrollTo(0, 0); if (v === 'conta') api('me/devices').then(d => { D = d; if ($('#ap')) $('#ap').innerHTML = aparelhos(); }).catch(() => {}); } else scrollTo(0, y);
  }
  const entrou = d => { U = d; store.limpa(); lembra(d.user); ult = null; history.replaceState(null, '', '/'); desenha(); };
  cliques({
    voltar: () => history.length > 1 && ult !== '' ? history.back() : (location.hash = 'inicio'), modo: d => { modo = d.k; desenha(); }, aba: d => { aba = d.k; desenha(); },
    maisnome: () => { nomes.push(''); const i = nomes.length - 1; $('#gs').insertAdjacentHTML('beforeend', nomeI(i)); $('#n-' + i).focus(); },
    sair: async () => { try { await api('auth/logout', {}); store.limpa(); lembra(U.user); location.href = '/'; } catch (e) { toast(e.message); } },
    apagar: async () => { if (await confirma('Apagar a sua conta?', 'O seu login, Pix e descrição somem de vez. O seu nome continua nos grupos para as contas fecharem.', 'Apagar', true)) try { await api('me/delete', {}); store.limpa(); location.href = '/'; } catch (e) { toast(e.message); } },
    dsair: async d => { try { await api('me/devices', { id: d.id }); D = await api('me/devices'); $('#ap').innerHTML = aparelhos(); toast('Aparelho desconectado.'); } catch (e) { toast(e.message); } },
    dtodos: async () => { try { await api('me/devices', { all: true }); D = await api('me/devices'); $('#ap').innerHTML = aparelhos(); toast('Os outros aparelhos foram desconectados.'); } catch (e) { toast(e.message); } },
    ureset: async d => { const u = quemU(d.id), r = await op({ op: 'user.reset', id: d.id }); if (r?.token) mandar(`${u.name.split(' ')[0]}, abre esse link para criar a senha nova do Racha Aí. Vale por 24 horas e só uma vez:`, `${location.origin}/#senha-${r.token}`, 'Link copiado. Mande só para essa pessoa.'); },
    usair: d => op({ op: 'user.logout', id: d.id }, 'Desconectado de todos os aparelhos.'),
    ubloq: async d => { const u = quemU(d.id); if (!d.on || await confirma(`Bloquear ${u.name}?`, 'A pessoa é desconectada na hora e não consegue mais entrar. Os gastos dela continuam nos grupos.', 'Bloquear', true)) op({ op: 'user.block', id: d.id, on: !!d.on }, d.on ? 'Acesso bloqueado.' : 'Acesso liberado.'); },
    urole: async d => { const u = quemU(d.id); if (await confirma(d.on ? `Tornar ${u.name} administrador?` : `Tirar a administração de ${u.name}?`, d.on ? 'Essa pessoa vai poder bloquear, apagar e trocar a senha de qualquer usuário.' : 'Volta a ser um usuário comum.', d.on ? 'Tornar administrador' : 'Tirar')) op({ op: 'user.role', id: d.id, on: !!d.on }, 'Pronto. A pessoa precisa entrar de novo.'); },
    uapaga: async d => { const u = quemU(d.id); if (await confirma(`Apagar a conta de ${u.name}?`, 'O login e o Pix somem de vez. O nome continua nos grupos para as contas fecharem.', 'Apagar', true) && await op({ op: 'user.delete', id: d.id }, 'Conta apagada.')) location.hash = 'adm'; },
    abrir: async d => { if (!d.on || await confirma('Abrir o cadastro?', 'Qualquer pessoa com o endereço do site vai poder criar conta e grupo, e isso consome a sua conta do Netlify.', 'Abrir')) op({ op: 'cfg.open', on: !!d.on }, d.on ? 'Cadastro aberto.' : 'Só por convite.'); },
    confere: async () => { toast('Conferindo…'); const r = await op({ op: 'verify' }); if (r) toast(`${r.check.entries} lançamentos conferidos. ${r.check.restored ? r.check.restored + ' registros recuperados do backup.' : 'Tudo no lugar.'}`); },
  });
  app.addEventListener('input', e => { if (e.target.id === 'ubusca') { busca = e.target.value; $('#ul').innerHTML = usuarios(); } else if (e.target.dataset.n) nomes[e.target.dataset.n] = e.target.value; });
  formularios({
    async entrar() { entrou(await api('auth/login', lerEntrar())); }, async criarconta() { entrou(await api(U.setup ? 'auth/setup' : 'auth/signup', lerCriar())); },
    async reset() { const d = await api('auth/reset', { token: reset.t, password: $('#s1').value }); reset = null; entrou(d); toast('Senha trocada. Você já está conectado.'); },
    async perfil() { U = { ...U, ...await api('me', { name: $('#pn').value, about: $('#pd').value }) }; desenha(); toast('Salvo.'); },
    async pix() { U = { ...U, ...await api('me/pix', { type: $('#ptipo').value, key: $('#pchave').value, name: $('#ptit').value }) }; desenha(); toast(U.user.pix ? 'Pix salvo.' : 'Pix removido.'); },
    async senha() { await api('auth/password', { password: $('#s1').value }); D = await api('me/devices'); desenha(); toast('Senha trocada. Os outros aparelhos foram desconectados.'); },
    async grupo() { const d = await api('groups', { name: $('#gnome').value, me: $('#gme').value, members: nomes.filter(n => n.trim()) }); location.href = `/g/${d.id}#galera`; },
  });
  addEventListener('hashchange', desenha);
  if (reset) { desenha(); api('auth/reset?t=' + reset.t).then(r => { Object.assign(reset, r); desenha(); }).catch(e => { reset = null; api('me').then(d => { U = d; desenha(); toast(e.message); }); }); }
  else api('me').then(d => { U = d; desenha(); }).catch(e => { app.innerHTML = `<div class="casa"><h1>Não deu para abrir</h1><p>${esc(e.message)}</p><a class="btn az" href="/">Tentar de novo</a></div>`; });
}
