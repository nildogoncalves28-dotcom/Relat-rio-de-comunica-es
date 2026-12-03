# Plataforma de Relatórios de Comunicações Operacionais

React + TypeScript + Vite + Tailwind + Recharts · Node + Express + TypeScript · PostgreSQL + Prisma · ExcelJS · PDFKit · Vitest.

Todos os computadores usam a mesma base de dados central através do backend; o navegador guarda apenas o cookie de sessão (httpOnly).
Não existem dados fictícios na aplicação: os dados de exemplo vivem só em `server/tests/fixtures/`.

## Estado da verificação (leia primeiro)

| Parte | Estado |
|---|---|
| Núcleo (calendário, importação, deduplicação, cálculos, classificação), acumulação de lotes, plano de reversão, TOTP (vectores RFC), bloqueio por tentativas, matriz de permissões, cifra de backups, sanitização da auditoria | **Testado**: 67 casos passaram (Node 22, *shim* mínimo de `vitest`), incluindo os testes A–E dos dois métodos de contagem e a regra dos 100% exactos |
| Leitura real de `.xlsx` (ExcelJS), Prisma/SQL e migrações, API Express (login, CSRF, MFA, reversão, backups, purge), Argon2id, exportações, frontend | **Escrito mas NÃO executado nem compilado** (sem rede para instalar dependências) |
| Migrações `20261028…` e `20261030…` | Escritas à mão a partir do `schema.prisma`; **não validadas** |
| Publicação na Internet | **Não realizada**. Ver `docs/alojamento.md` (avaliação e passos) |

## O que este ZIP é — e o que ainda não inclui

Projecto completo com **contas individuais, perfis, MFA, auditoria, backups cifrados, importação com acumulação e reversão de lotes, as 8 secções, a lista de voos com campo para novos voos (Configuração → Voos e rotas) e o e-mail padronizado com gráficos copiáveis para o Outlook (menu «E-mail padronizado»)**.

A **página publicada no claude.ai** continua a ter um desenho próprio (tema claro com fotografia de fundo, separadores em cápsula) e o separador «Resumo dos dados», que **não** estão neste ZIP: o frontend do projecto usa o desenho anterior, em Tailwind.

## Lista de verificação antes de publicar (nada disto foi executado por mim)

1. `npm install` e `npm test` (os testes de lógica passam; o resto nunca correu num ambiente real).
2. `docker compose up --build` localmente: deve abrir em http://localhost:8080.
3. `docker compose exec server npx tsx prisma/seed.ts` (cria o administrador e a tabela inicial de aeroportos).
4. Entrar, activar o MFA, importar o ficheiro de 2026, comparar os totais com os da página publicada.
5. Só depois seguir `docs/cloudflare-pages.md` (passo a passo: Neon + Render + Cloudflare Pages) e `docs/alojamento.md` (avaliação dos fornecedores).
6. Se a compilação do servidor mostrar erros de tipos, o Docker continua se o JavaScript foi emitido; corrija-os com `npm run typecheck -w server`.

## Instalação (local, sem Docker)

```bash
cp .env.example .env            # JWT_SECRET (openssl rand -hex 48), ADMIN_EMAIL, ADMIN_PASSWORD (>= 12), DATABASE_URL
npm install
cd server && npx prisma generate && npx prisma migrate deploy && npm run seed && cd ..
npm run test                    # Vitest
npm run dev:server              # http://localhost:4000
npm run dev:client              # http://localhost:5173 (proxy /api → 4000)
```

## Docker Compose

```bash
cp .env.example .env            # preencha POSTGRES_PASSWORD, JWT_SECRET, ADMIN_*
docker compose up --build
docker compose exec server npx tsx prisma/seed.ts   # cria o administrador + tabela inicial de aeroportos
```
Abra http://localhost:8080. Em produção use HTTPS e `COOKIE_SECURE=true`.

## Utilização

1. Entre com o administrador (activa o MFA no primeiro acesso) → **Utilizadores**: perfis Administrador, Supervisor, Analista e Operador, com permissões individuais (ex.: supervisor que pode importar).
2. **Importar BD**: pré-visualização → confirmar (acumula). **LIMPAR IMPORTAÇÃO** cancela o que está pendente; **REVERTER IMPORTAÇÃO** (Histórico) remove só um lote já confirmado. Ver `docs/importacao.md`.
3. **Configuração**: reveja *Percursos não classificados*, acrescente aeroportos, classificações manuais e aliases de nomes.
   A tabela inicial de aeroportos é apenas um ponto de partida e deve ser validada pela operação.
4. As 8 secções, filtros globais (data de referência, motivo, canal, assistente, percurso) e exportação Excel/PDF ficam no menu lateral.

## Manutenção

- Regras de cálculo (registos por linha vs mensagens por soma): `docs/REGRAS.md` · API: `docs/API.md` · segurança: `docs/seguranca.md` · backups: `docs/recuperacao.md` · alojamento: `docs/alojamento.md`.
- Cabeçalhos novos: Configuração (aliases de cabeçalhos via API `/config/header-aliases`) ou mapeamento manual no ecrã de importação.
- Cópias de segurança: `docker compose exec db pg_dump -U $POSTGRES_USER $POSTGRES_DB > backup.sql`.
- Nunca guarde `.env` no controlo de versões.

## Estrutura

`client/src/{components,pages,charts,tables,filters,services,hooks,types,utils}` · `server/src/{config,middleware,routes,controllers,services/{analytics,imports,calendar,routes-classification,exports},utils}` · `server/prisma` · `server/tests` · `docs`.
