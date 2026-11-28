# Imagem de produção do Atlas (usada pelo Cloud Run; ver docs/IMPLANTACAO.md).
# Ao iniciar, aplica as migrações pendentes do banco e sobe o servidor na porta $PORT.

FROM node:24-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    NPM_CONFIG_UPDATE_NOTIFIER=false

# Dependências e build. O DATABASE_URL abaixo é só um valor de mentira para o `prisma generate`
# (que roda no postinstall): o build não conecta no banco.
FROM base AS build
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci
COPY . .
RUN npm run build

FROM base AS producao
ENV NODE_ENV=production \
    TZ=America/Sao_Paulo \
    PORT=8080
RUN chown node:node /app
USER node
# node_modules completo: o `prisma migrate deploy` da inicialização usa o CLI do Prisma.
COPY --from=build --chown=node:node /app/package.json /app/package-lock.json /app/prisma.config.ts /app/next.config.ts ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/src/generated ./src/generated
EXPOSE 8080
CMD ["sh", "-c", "npx prisma migrate deploy && exec npx next start -H 0.0.0.0 -p \"$PORT\""]
