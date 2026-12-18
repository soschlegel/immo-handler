# syntax=docker/dockerfile:1
# Mehrstufiger Bau: Abhängigkeiten → Build → schlanke App (Next standalone) bzw. Worker.
# Bauen: docker compose build   (Ziele: app, worker)

FROM node:24-alpine AS basis
RUN apk add --no-cache libc6-compat
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# --- Abhängigkeiten (inkl. Prisma-Client über postinstall) ---
FROM basis AS abhaengigkeiten
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci

# --- Build ---
FROM abhaengigkeiten AS bau
COPY . .
RUN npm run build

# --- Worker: voller Quellstand, wendet Migrationen an und startet die Job-Schleife ---
FROM abhaengigkeiten AS worker
ENV NODE_ENV=production DATA_DIR=/daten
RUN addgroup -S -g 1001 immo && adduser -S -u 1001 -G immo immo \
  && mkdir -p /daten && chown immo:immo /daten
COPY --chown=immo:immo tsconfig.json ./
COPY --chown=immo:immo src ./src
COPY --from=bau --chown=immo:immo /app/src/generated ./src/generated
USER immo
HEALTHCHECK --interval=10s --timeout=3s --start-period=60s CMD test -f /tmp/immo-worker-bereit || exit 1
CMD ["sh", "-c", "npx prisma migrate deploy && exec npx tsx src/worker/index.ts"]

# --- App: nur die Standalone-Ausgabe, unprivilegierter Nutzer ---
FROM basis AS app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 DATA_DIR=/daten
RUN addgroup -S -g 1001 immo && adduser -S -u 1001 -G immo immo \
  && mkdir -p /daten && chown immo:immo /daten
COPY --from=bau --chown=immo:immo /app/.next/standalone ./
COPY --from=bau --chown=immo:immo /app/.next/static ./.next/static
COPY --from=bau --chown=immo:immo /app/public ./public
COPY --from=bau --chown=immo:immo /app/CHANGELOG.md ./CHANGELOG.md
USER immo
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
CMD ["node", "server.js"]
