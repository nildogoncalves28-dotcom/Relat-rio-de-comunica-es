# Publicar o frontend no Cloudflare Pages

> Estado: **nunca foi publicado nem testado por mim** (não tenho acesso à sua conta Cloudflare). Siga por esta ordem e confirme cada passo.

## Arquitectura

```
Navegador ─HTTPS─► Cloudflare Pages (client/dist + client/functions/api/[[path]].ts)
                        └─ /api/* é reencaminhado para a API (mesmo domínio ⇒ cookies de sessão funcionam)
API (Node/Express) num serviço Node (ex.: Render)  ─TLS─►  PostgreSQL (ex.: Neon)
```
O backend **não corre nos Workers gratuitos** (10 ms de CPU por pedido: Argon2id, leitura de Excel e PDF excedem). No Cloudflare fica só o frontend e o reencaminhamento.

## Passo 1 — Base de dados e API (antes do Pages)
1. **Neon**: criar projecto → copiar a *connection string* (`sslmode=require`).
2. **Render** (ou outro serviço Node): *New → Blueprint* com o `render.yaml`; definir `DATABASE_URL`, `CORS_ORIGIN` (o URL final do Pages) e `COOKIE_SECURE=true`.
3. No *Shell* do serviço: `npx tsx prisma/seed.ts` (com `ADMIN_EMAIL` e `ADMIN_PASSWORD` definidos) para criar o administrador, os aeroportos e a lista de voos.
4. Confirmar que `https://<api>/api/health` responde `{"ok":true}`.

## Passo 2 — Frontend no Cloudflare Pages
**Opção A — ligado ao GitHub (recomendada)**
1. Colocar o projecto num repositório (privado).
2. Cloudflare → *Workers & Pages* → *Create* → *Pages* → *Connect to Git*.
3. Definições de *build*: **Root directory** `client` · **Build command** `npm install && npm run build` · **Build output directory** `dist`.
4. *Environment variables* (Production): `API_ORIGIN` = `https://<api>.onrender.com` (sem barra final) e `NODE_VERSION` = `22`.
5. *Save and Deploy*. O endereço será `https://<projecto>.pages.dev`.

**Opção B — a partir do seu computador**
```bash
cd client
npm install && npm run build
npx wrangler login
npx wrangler pages deploy dist --project-name relatorio-comunicacoes
```
Depois defina `API_ORIGIN` no painel (Settings → Variables and Secrets) e volte a fazer o *deploy*.

## Passo 3 — Verificação
1. Abrir o endereço `*.pages.dev`: deve aparecer o ecrã de início de sessão.
2. Entrar com o administrador e **activar o MFA** (obrigatório).
3. Importar o ficheiro de 2026 e comparar os totais com os da página publicada no claude.ai.
4. Fazer um backup cifrado (Administração) e testar o restauro numa base vazia.

## Custos e limites (confirme no painel — mudam com frequência)
- Não active planos pagos, domínio próprio nem escalabilidade automática; use `*.pages.dev`.
- O reencaminhamento `/api` usa Pages Functions, que contam para os limites gratuitos de Workers (consultei: 100 000 pedidos/dia). Verifique se chega para o número de utilizadores.
- A API num plano gratuito pode adormecer após inactividade (primeiro acesso lento).

## Problemas frequentes
- *502/500 em /api*: `API_ORIGIN` mal definido ou API adormecida.
- *Sessão não persiste*: `COOKIE_SECURE=true` só funciona em HTTPS; confirme que acede por `https://`.
- *CORS*: `CORS_ORIGIN` tem de ser exactamente o URL do Pages.
