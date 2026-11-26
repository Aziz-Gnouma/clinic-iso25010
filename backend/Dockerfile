# ---- build stage: full toolchain (TypeScript, Prisma CLI) ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY prisma ./prisma
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npx prisma generate && npm run build

# ---- migrator: one-shot job (migrations + optional demo seed). Keeps the Prisma CLI out of the runtime image ----
FROM build AS migrator
ENV NODE_ENV=production
CMD ["sh", "-c", "npx prisma migrate deploy && if [ \"$SEED_DEMO_DATA\" = \"true\" ]; then node dist/infrastructure/seed/seed.js; fi"]

# ---- production dependencies only (the generated Prisma client is kept) ----
FROM build AS prod-deps
# prisma (CLI) is an optional peer of @prisma/client, so prune keeps it: remove CLI + its deps explicitly.
RUN cp -r node_modules/.prisma /tmp/.prisma \
 && npm prune --omit=dev \
 && cp -r /tmp/.prisma node_modules/.prisma \
 && rm -rf node_modules/prisma node_modules/@prisma/config node_modules/deepmerge-ts node_modules/.bin/prisma

# ---- runtime: non-root, no build tools, no Prisma CLI ----
FROM node:22-alpine AS runtime
RUN apk add --no-cache openssl
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=prod-deps --chown=node:node /app/package.json ./
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
