# Instalação

Ver `README.md` (local e Docker) e `docs/alojamento.md` (publicação). Resumo local:
```bash
cp .env.example .env     # JWT_SECRET (openssl rand -hex 48), DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD (>= 12)
npm install
cd server && npx prisma generate && npx prisma migrate deploy && npm run seed && cd ..
npm test && npm run dev:server   # e, noutro terminal: npm run dev:client
```
O primeiro administrador tem de activar o MFA no primeiro acesso.
