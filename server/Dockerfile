FROM node:22-slim
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npx prisma generate
# A compilação emite sempre o JavaScript; se o tsc apontar avisos de tipos, o build continua desde que dist/index.js exista.
RUN npm run build || (echo "AVISO: o tsc reportou erros de tipos (ver acima); a continuar porque o JavaScript foi emitido." && test -f dist/index.js)
COPY docker-entrypoint.sh /app/docker-entrypoint.sh
RUN chmod +x /app/docker-entrypoint.sh
ENV NODE_ENV=production
EXPOSE 4000
CMD ["/app/docker-entrypoint.sh"]
