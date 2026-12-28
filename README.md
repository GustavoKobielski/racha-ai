# Racha Aí
App de dividir conta em grupo. Site estático em `public/`, API em `netlify/functions/`, dados no Netlify Blobs.

- Publicar: conecte este repositório no Netlify. Cada push na `main` publica sozinho.
- Rodar local: `npm install` e `node scripts/dev.mjs`, depois abra http://localhost:8899
- Testes: `node --test test/calc.test.js` e, com o servidor local ligado, `node --test test/api.test.js`
- Backup: loja `racha-backup` guarda cada versão de cada lançamento. `backup-diario` confere e repõe todo dia às 5h.
