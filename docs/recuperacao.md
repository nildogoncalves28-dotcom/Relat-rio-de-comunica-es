# Backups e recuperação

1. **Backup**: Administração → "Exportar backup" (palavra-passe ≥ 12). Ficheiro `.enc.json` cifrado com AES-256-GCM (chave por scrypt). Sem a palavra-passe é irrecuperável.
2. **Agendado**: `BACKUP_PASSPHRASE=... npm run backup -w server -- ficheiro.enc.json` (cron ou `.github/workflows/backup.yml`). Descarregue uma cópia para fora do fornecedor.
3. **Restauro**: Administração → escolher o ficheiro e a palavra-passe → "Restaurar". É **aditivo**: só junta registos cuja chave ainda não existe e cria um lote "Restauro de backup" (reversível).
4. **Migrar de fornecedor**: criar nova BD → `prisma migrate deploy` → seed → restaurar o último backup → apontar `DATABASE_URL`/`API_ORIGIN`.
5. **Teste de restauro**: faça-o numa BD vazia antes de confiar no processo, e repita de 3 em 3 meses. O restauro **não repõe utilizadores nem a auditoria** (não fazem parte do backup).
6. Alertas: o painel avisa se nunca houve backup, se o último tem mais de `BACKUP_MAX_AGE_DAYS` dias ou se falhou.
