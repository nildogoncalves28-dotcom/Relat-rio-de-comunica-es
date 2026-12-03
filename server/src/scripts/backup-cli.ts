/**
 * Backup cifrado a partir da linha de comandos (para agendar, p.ex. com GitHub Actions ou cron):
 *   BACKUP_PASSPHRASE=... npm run backup -w server -- ./backups/relatorio.enc.json
 */
import { writeFileSync } from 'node:fs';
import { prisma } from '../config/db.ts';
import { createBackup } from '../services/backups/backup.ts';

const out = process.argv[2] ?? `backup-${new Date().toISOString().slice(0, 10)}.enc.json`;
const pass = process.env.BACKUP_PASSPHRASE;
if (!pass) { console.error('Defina BACKUP_PASSPHRASE (mínimo 12 caracteres).'); process.exit(1); }
createBackup(prisma, pass, 'SCHEDULED')
  .then((r) => { writeFileSync(out, r.bytes); console.log(`Backup escrito em ${out} (sha256 ${r.sha256})`); })
  .catch((e) => { console.error('Falha no backup:', (e as Error).message); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
