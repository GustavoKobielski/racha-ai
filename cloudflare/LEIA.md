# Versão Cloudflare
Mesmas regras do app (netlify/functions/api.mjs); só a camada de dados muda: `store.mjs` (D1 + KV).

Testes: `npm i && npm run build -- --teste && node --test test/*.test.mjs`

## Como roda (plano grátis)
- Cabe no grátis porque a conta pesada da senha é feita no celular (`public/senha.js`) e a conferência diária é toda em SQL.
- Fotos no KV, que não pede cartão. Banco `racha` e KV `racha-fotos` já existem na conta.
- O GitHub (ramo `cloudflare`, pasta `cloudflare`) publica sozinho: `npm run build`, depois `npx wrangler deploy`.
- Banco: a permissão automática da Cloudflare não mexe no D1, então `migrations/` é aplicado à parte.
- Cópia de fora (falta ligar): `wrangler secret put` BACKUP_TOKEN, BACKUP_REPO (privado), BACKUP_CHAVE (64 hex; guardar fora daqui: sem ela a cópia não abre).
- `public/scrypt.js` é o @noble/hashes empacotado com esbuild.

## Mudança dos dados
Pausar lançamentos no app atual, `node migra.mjs pasta` (só lê a Netlify), carregar dados.sql e fotos, comparar com resumo.json, só então trocar o endereço. Netlify fica ligada 30 dias. As pessoas entram de novo se o domínio mudar.
