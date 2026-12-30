# Racha Aí
App de dividir conta em grupo. Site estático em `public/`, API em `netlify/functions/`, dados no Netlify Blobs.

- Publicar: conecte este repositório no Netlify. Cada push na `main` publica sozinho.
- Rodar local: `npm install` e `node scripts/dev.mjs` (dados em /tmp/racha-data), depois abra http://localhost:8899
- Testes: `node --test test/calc.test.js` e, com o servidor local ligado, `node --test test/api.test.js`
- Backup: loja `racha-backup` guarda cada versão de cada lançamento. `backup-diario` confere e repõe todo dia às 5h.

## Segurança
- Conta única por pessoa, com e-mail e senha (scrypt; senha comum ou vazada é recusada). Sessão em cookie `__Host-` HttpOnly/Secure/SameSite=Strict, revogável por aparelho.
- Cadastro por convite individual (7 dias, uso único) ou pelo link do grupo (7 dias, quem administra aprova). O cadastro aberto só liga com o responsável preenchido. Limite de tentativas por pessoa, por alvo e por endereço.
- Ações sensíveis (Pix, e-mail, administração) pedem a senha de novo depois de 15 minutos.
- Quem não é do grupo recebe 404, inclusive o administrador do app.
- **Nunca aprove no Netlify a publicação de um pull request de desconhecido**: pré-publicações enxergam os dados reais.
- Pagamento feito por quem deve só abate a dívida depois que quem recebe confirma.
- A chave Pix de alguém só vai para quem precisa pagar essa pessoa.

## Dashboard, retrospectiva e boas-vindas
- `public/numeros.js` faz as contas do dashboard (testes em `test/numeros.test.js`); `public/retro.js` monta a retrospectiva; `public/boas.js` pede o Pix e mostra o tutorial depois do cadastro.
- Os gráficos e cenas 3D ficam em `src/grafico3d.js`. Depois de mudar, rode `npm run grafico` para gerar `public/grafico3d.js`.

## Planos
Preços, limites, Pix e responsável ficam em Administrar o app > Planos. Vem desligado. O servidor confere os limites; grupo criado antes de ligar continua completo. O pagamento é um Pix conferido à mão: o grupo é liberado na hora por 24 h (uma vez) e o administrador confirma ou recusa.

## Site público e Google
`scripts/site.mjs` monta as páginas em cada publicação. Para aparecer no Google, mude `LANCADO` para `true` nesse arquivo.
