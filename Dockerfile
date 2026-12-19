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

# --- Abhängigkeiten des Workers: nur Laufzeit-Pakete plus Prisma-CLI (Migrationen), tsx und dotenv (prisma.config.ts),
#     in den Versionen der Lock-Datei (die drei werden dafür nur hier zu Laufzeit-Paketen). Skripte nur für die
#     Prisma-Engines (Schema-Engine für Migrationen); den
#     Prisma-Client bringt der Build mit; den Next-Compiler (@next/swc) braucht der Worker nicht.
FROM basis AS worker-abhaengigkeiten
COPY package.json package-lock.json ./
RUN node -e "const fs=require('fs');const p=require('./package.json');for(const n of ['prisma','tsx','dotenv']){p.dependencies[n]=p.devDependencies[n];delete p.devDependencies[n];}fs.writeFileSync('package.json',JSON.stringify(p,null,2))" \
  && npm install --omit=dev --ignore-scripts --no-audit --no-fund \
  && npm rebuild @prisma/engines prisma \
  && rm -rf node_modules/@next/swc-* \
  && npm cache clean --force

# --- Worker: Quellstand, wendet Migrationen an und startet die Job-Schleife ---
FROM basis AS worker
ENV NODE_ENV=production DATA_DIR=/daten
RUN addgroup -S -g 1001 immo && adduser -S -u 1001 -G immo immo \
  && mkdir -p /daten && chown immo:immo /daten
COPY --from=worker-abhaengigkeiten /app/node_modules ./node_modules
COPY package.json prisma.config.ts tsconfig.json ./
COPY prisma ./prisma
COPY src ./src
COPY --from=bau /app/src/generated ./src/generated
USER immo
HEALTHCHECK --interval=10s --timeout=3s --start-period=60s CMD test -f /tmp/immo-worker-bereit || exit 1
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node_modules/.bin/tsx src/worker/index.ts"]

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
