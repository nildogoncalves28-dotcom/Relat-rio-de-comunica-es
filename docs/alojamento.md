# Alojamento gratuito — avaliação (consultada em 30/10/2026)

> **Estado:** a aplicação **NÃO foi publicada** nestes fornecedores. Não tive acesso às contas nem à rede para
> o fazer. Os limites abaixo vêm da documentação e páginas de preços dos fornecedores consultadas hoje e mudam com
> frequência: **confirme no painel de cada fornecedor antes de decidir**. Alguns números diferem entre páginas do
> mesmo fornecedor (assinalado).

## O que verifiquei

| Fornecedor | Plano gratuito (resumo) | Impacto neste projecto |
|---|---|---|
| **Cloudflare Workers** | 100 000 pedidos/dia; **10 ms de CPU por invocação** | **Não serve para o backend**: Argon2id, leitura de Excel (ExcelJS) e geração de PDF excedem 10 ms. Serve para o *proxy* de `/api` (Pages Functions), que quase não gasta CPU |
| **Cloudflare Pages** | Alojamento estático com HTTPS e subdomínio `*.pages.dev` | Adequado para o frontend (React/Vite) |
| **Supabase** | ~500 MB de base de dados; **projecto pausado após cerca de 1 semana sem actividade**; backups automáticos só em planos pagos | Utilizável, mas a pausa e a ausência de backups obrigam a cuidados |
| **Neon (PostgreSQL)** | ~0,5 GB por projecto; computação "escala para zero" após ~5 min de inactividade (primeiro pedido mais lento); janela curta de restauro (≈6 h); **horas de computação: 50 ou 100 CU-h/mês consoante a página consultada** | Boa opção para a BD; os dados persistem durante a inactividade |
| **Render (serviço web)** | Instância gratuita **adormece após ~15 min** sem pedidos (arranque ≈ 1 min); sistema de ficheiros efémero; base de dados PostgreSQL gratuita **expira** | Serve para a API Node/Express com a limitação do arranque lento; **não usar a BD do Render** |

Não verifiquei: cobrança por cartão, limites de tráfego de saída, nem o armazenamento Cloudflare R2/GitHub Actions para backups.

## Arquitectura recomendada (a validar por si)

```
Navegador ──HTTPS──► Cloudflare Pages (frontend + Pages Function /api → proxy)
                              │ (mesmo domínio: cookies HttpOnly/SameSite=Strict funcionam)
                              ▼
                     Render (API Node/Express, plano gratuito)
                              │ TLS
                              ▼
                     Neon (PostgreSQL gratuito)         Backups cifrados ──► fora do fornecedor
```

Frontend, API e BD estão desacoplados: mudar de fornecedor é trocar `DATABASE_URL`, `API_ORIGIN` e o *build*.

## Limitações que tem de aceitar no plano 100 % gratuito

1. **Primeiro acesso lento** (API adormecida ~1 min; BD a acordar).
2. **0,5 GB** de dados. O painel de administração alerta aos 80 % e 95 % (`DB_LIMIT_MB`).
3. **Backups do fornecedor insuficientes** → use os backups cifrados da aplicação (botão no painel ou `npm run backup`) e guarde-os fora.
4. **Sem SLA**: serviços gratuitos podem mudar limites ou suspender contas.
5. **E-mail de recuperação de palavra-passe não incluído**: a recuperação é por token de uso único emitido pelo administrador.

## Regras de custos

- Não active planos pagos, "scale-up" automático nem domínio próprio. Use `*.pages.dev` e `*.onrender.com`.
- No Render escolha **Free** explicitamente; no Neon não active *autoscaling* acima do plano gratuito.
- Alguns fornecedores pedem cartão para validar a conta: confirme antes de se registar.

## Passos de publicação (nenhum foi executado por mim)

1. **Neon**: criar projecto → copiar a *connection string* (com `sslmode=require`).
2. **Render**: *New → Blueprint* a partir do repositório (`render.yaml`); definir `DATABASE_URL` e `CORS_ORIGIN` (o URL do Pages). Primeira vez: no *Shell* executar `npx prisma migrate deploy` e `npx tsx prisma/seed.ts` (com `ADMIN_EMAIL`/`ADMIN_PASSWORD` temporários).
3. **Cloudflare Pages**: ligar o repositório, directório `client`, *build* `npm run build`, saída `dist`; variável `API_ORIGIN` = URL do Render.
4. Entrar como administrador e **activar o MFA** (obrigatório).
5. Fazer um backup cifrado e **testar o restauro** numa BD vazia (ver `recuperacao.md`).
