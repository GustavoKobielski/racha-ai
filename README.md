# Racha Aí
App de dividir conta em grupo. Site estático em `public/`, API em `netlify/functions/`, dados no Netlify Blobs.

- Publicar: conecte este repositório no Netlify. Cada push na `main` publica sozinho.
- Rodar local: `npm install` e `node scripts/dev.mjs` (dados em /tmp/racha-data), depois abra http://localhost:8899
- Testes: `node --test test/calc.test.js` e, com o servidor local ligado, `node --test test/api.test.js`
- Backup: loja `racha-backup` guarda cada versão de cada lançamento. `backup-diario` confere e repõe todo dia às 5h.

## Segurança
- Conta única por pessoa, com e-mail e senha (scrypt; senha comum ou vazada é recusada). Sessão em cookie `__Host-` HttpOnly/Secure/SameSite=Strict, revogável por aparelho.
- Cadastro só por convite (7 dias, uso único). Limite de tentativas por pessoa, por alvo e por endereço.
- Ações sensíveis (Pix, e-mail, administração) pedem a senha de novo depois de 15 minutos.
- Quem não é do grupo recebe 404, inclusive o administrador do app.
- **Nunca aprove no Netlify a publicação de um pull request de desconhecido**: pré-publicações enxergam os dados reais.
