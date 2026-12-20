# syntax=docker/dockerfile:1.7
# ─────────────────────────────────────────────────────────────
# Personal Work Timeline Tracker 2027 — production image
# Multi-stage: deps → build → prisma-cli → runner (non-root)
# ─────────────────────────────────────────────────────────────
ARG NODE_IMAGE=node:22-bookworm-slim

# ── 1. Install all dependencies (cached on package-lock) ─────
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

# ── 2. Build the Next.js app + bundle the seed script ───────
FROM ${NODE_IMAGE} AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate \
    && npx next build \
    && npm run build:seed

# ── 3. Standalone Prisma CLI for `migrate deploy` at startup ─
FROM ${NODE_IMAGE} AS prisma-cli
WORKDIR /opt/prisma-cli
COPY package-lock.json /tmp/package-lock.json
RUN PRISMA_VERSION="$(node -p "require('/tmp/package-lock.json').packages['node_modules/prisma'].version")" \
    && echo '{"name":"prisma-cli","private":true}' > package.json \
    && npm install --no-audit --no-fund --omit=dev "prisma@${PRISMA_VERSION}"

# ── 4. Runtime image ────────────────────────────────────────
FROM ${NODE_IMAGE} AS runner
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates tini \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    UPLOAD_DIR=/app/data/uploads

# Next.js standalone server (includes traced node_modules)
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
# Prisma client + engines and bcryptjs (used by server and seed script)
COPY --from=build --chown=node:node /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build --chown=node:node /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=build --chown=node:node /app/node_modules/bcryptjs ./node_modules/bcryptjs
# Packages resolved via the "module-sync" export condition (require.mjs), which
# Next.js output tracing does not follow — needed by exceljs (reports export).
COPY --from=build --chown=node:node /app/node_modules/generator-function ./node_modules/generator-function
COPY --from=build --chown=node:node /app/node_modules/async-function ./node_modules/async-function
# Migrations, schema, seed bundle, entrypoint
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/dist/seed.js ./dist/seed.js
COPY --from=prisma-cli --chown=node:node /opt/prisma-cli /opt/prisma-cli
COPY --chown=node:node scripts/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

RUN sed -i 's/\r$//' /usr/local/bin/docker-entrypoint.sh \
    && chmod +x /usr/local/bin/docker-entrypoint.sh \
    && mkdir -p /app/data/uploads \
    && chown -R node:node /app/data

USER node
EXPOSE 3000
VOLUME ["/app/data/uploads"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", "server.js"]
