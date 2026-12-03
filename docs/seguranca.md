# Segurança — o que existe e o que falta

Estado honesto: o código foi escrito mas **não foi executado contra PostgreSQL nem auditado por terceiros**.

| Controlo | Estado |
|---|---|
| Palavras-passe com Argon2id (`@node-rs/argon2`, 19 MiB/2 iterações), política ≥ 12 caracteres | Implementado (não executado: dependência não instalada no meu ambiente) |
| Cookie de sessão HttpOnly + Secure + SameSite=Strict; expiração; revogação (`tokenVersion`) | Implementado |
| CSRF por *double-submit* (cookie `rc_csrf` + cabeçalho `X-CSRF-Token`) | Implementado |
| Bloqueio após 5 falhas durante 15 min; limitação de pedidos | Lógica **testada**; limitação de pedidos implementada |
| MFA TOTP obrigatório para administradores | TOTP **testado** com os vectores oficiais RFC 4226/6238; fluxo HTTP não executado |
| RBAC no backend (Administrador, Supervisor, Analista, Operador + permissões individuais) | Matriz **testada**; middleware não executado |
| Auditoria só de acrescentar (trigger SQL) sem guardar segredos | Sanitização **testada**; trigger não validado |
| HTTPS obrigatório em produção, HSTS, CSP, CORS restrito | Implementado (não executado) |
| Upload: só .xlsx/.csv/.json, limite de tamanho, ficheiros só em memória | Implementado |
| SQL parametrizado (Prisma), validação Zod | Implementado |
| Recuperação de palavra-passe | Token de uso único (1 h) emitido pelo administrador; sem envio de e-mail |
| TLS na ligação à BD | Depende de `sslmode=require` na `DATABASE_URL` |
| Privilégios mínimos na BD | **Não configurado**: crie um utilizador sem permissão de `DROP`/`TRUNCATE` e sem acesso à tabela `AuditLog` além de `INSERT`/`SELECT` |
| Análise de malware em ficheiros enviados | **Não implementado** (só validação de tipo e leitura controlada) |
| Teste de penetração | **Não realizado** |
