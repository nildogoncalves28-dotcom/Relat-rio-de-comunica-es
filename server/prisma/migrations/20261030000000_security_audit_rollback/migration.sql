-- Perfis (RBAC): VIEWER passa a OPERATOR; novo SUPERVISOR
ALTER TYPE "Role" RENAME VALUE 'VIEWER' TO 'OPERATOR';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'SUPERVISOR';

-- Estados de importação
ALTER TYPE "ImportStatus" ADD VALUE IF NOT EXISTS 'PROCESSING';
ALTER TYPE "ImportStatus" ADD VALUE IF NOT EXISTS 'COMPLETED_WITH_WARNINGS';
ALTER TYPE "ImportStatus" ADD VALUE IF NOT EXISTS 'REJECTED';
ALTER TYPE "ImportStatus" ADD VALUE IF NOT EXISTS 'REVERTED';

ALTER TABLE "User"
  ALTER COLUMN "role" SET DEFAULT 'OPERATOR',
  ADD COLUMN "extraPermissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "failedLogins" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "lockedUntil" TIMESTAMP(3),
  ADD COLUMN "lastLoginAt" TIMESTAMP(3),
  ADD COLUMN "mfaSecret" TEXT,
  ADD COLUMN "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "CommunicationRecord" ADD COLUMN "editedAt" TIMESTAMP(3);
ALTER TABLE "ImportBatch" ADD COLUMN "revertedAt" TIMESTAMP(3), ADD COLUMN "revertedById" TEXT;

CREATE TABLE "AuditLog" (
  "id" TEXT NOT NULL,
  "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT,
  "action" TEXT NOT NULL,
  "entity" TEXT,
  "entityId" TEXT,
  "ip" TEXT,
  "details" JSONB NOT NULL,
  CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AuditLog_at_idx" ON "AuditLog"("at");
CREATE INDEX "AuditLog_action_idx" ON "AuditLog"("action");
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"("userId");
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Auditoria só acrescenta: nenhum utilizador da aplicação consegue alterar ou apagar registos.
CREATE OR REPLACE FUNCTION audit_log_immutable() RETURNS trigger AS $$
BEGIN
  -- Os utilizadores nunca são apagados (só desactivados), por isso a FK é RESTRICT.
  RAISE EXCEPTION 'AuditLog é imutável (%)', TG_OP;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER audit_log_no_update BEFORE UPDATE ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION audit_log_immutable();
CREATE TRIGGER audit_log_no_delete BEFORE DELETE ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION audit_log_immutable();

CREATE TABLE "BackupRecord" (
  "id" TEXT NOT NULL,
  "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "kind" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "sha256" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "error" TEXT,
  "userId" TEXT,
  CONSTRAINT "BackupRecord_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PasswordReset" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PasswordReset_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PasswordReset_tokenHash_key" ON "PasswordReset"("tokenHash");
ALTER TABLE "PasswordReset" ADD CONSTRAINT "PasswordReset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
