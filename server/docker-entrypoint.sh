#!/bin/sh
set -e
echo "A aplicar migrações da base de dados..."
if ! npx prisma migrate deploy; then
  echo "ERRO: as migrações falharam. Verifique DATABASE_URL (com sslmode=require em fornecedores como o Neon) e o registo acima."
  echo "Se for uma base de dados NOVA e vazia, pode gerar o esquema com: npx prisma db push  (não aplica o trigger de auditoria imutável)."
  exit 1
fi
echo "A iniciar a API..."
exec node dist/index.js
