# syntax=docker/dockerfile:1
# Build context: repository root (docker compose sets this).

# ---- build: install all deps, build tracker + server, generate Prisma client
FROM node:24-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/server/package.json apps/server/
COPY apps/client/package.json apps/client/
COPY packages/tracker/package.json packages/tracker/
RUN npm ci
COPY apps/server apps/server
COPY packages/tracker packages/tracker
RUN npm run build -w @pa/tracker \
 && npx prisma generate --schema apps/server/prisma/schema.prisma \
 && npm run build -w @pa/server

# ---- prod-deps: production dependencies of the server workspace only
FROM node:24-alpine AS prod-deps
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/client/package.json apps/client/
COPY packages/tracker/package.json packages/tracker/
RUN npm ci --omit=dev -w @pa/server

# ---- runtime
# The prisma CLI is a server *dependency*, so prod-deps installs the lockfile-pinned version
# (with its migration engine for this platform); the entrypoint runs node_modules/.bin/prisma.
FROM node:24-alpine AS runtime
RUN apk add --no-cache openssl wget
ENV NODE_ENV=production \
    PORT=4100 \
    TRACKER_PATH=/app/packages/tracker/dist/tracker.js
WORKDIR /app
COPY --from=prod-deps /app/node_modules ./node_modules
# Generated Prisma client (query engine for this musl/openssl combo)
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY apps/server/package.json apps/server/package.json
COPY apps/server/prisma apps/server/prisma
COPY --from=build /app/apps/server/dist apps/server/dist
COPY --from=build /app/packages/tracker/dist packages/tracker/dist
COPY docker/server-entrypoint.sh /usr/local/bin/server-entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/server-entrypoint.sh \
 && chmod +x /usr/local/bin/server-entrypoint.sh \
 && chown -R node:node /app
USER node
EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:4100/api/health || exit 1
ENTRYPOINT ["/usr/local/bin/server-entrypoint.sh"]
