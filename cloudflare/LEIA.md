# Versão Cloudflare
Mesmas regras do app (netlify/functions/api.mjs); só a camada de dados muda: `store.mjs` (D1 + R2).

Testes: `npm i && npm run build -- --teste && node --test test/*.test.mjs`

## Colocar no ar
1. Conta no plano Workers Paid (a senha usa mais de 10 ms de processamento, não cabe no grátis).
2. `wrangler d1 create racha`, pôr o id em wrangler.jsonc; `wrangler r2 bucket create racha-fotos`.
3. `npm run build && wrangler d1 migrations apply DB --remote && wrangler deploy`
4. Cópia de fora: `wrangler secret put` BACKUP_TOKEN, BACKUP_REPO (privado), BACKUP_CHAVE (64 hex; guardar fora daqui: sem ela a cópia não abre).

## Mudança dos dados
Pausar lançamentos no app atual, `node migra.mjs pasta` (só lê a Netlify), carregar dados.sql e fotos, comparar com resumo.json, só então trocar o endereço. Netlify fica ligada 30 dias. As pessoas entram de novo se o domínio mudar.

## A fazer quando crescer
A conferência diária faz algumas consultas por grupo; com centenas de grupos, dividir em partes.
