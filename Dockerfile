# syntax=docker/dockerfile:1

# Ein Image für App und Worker (docker/entrypoint.sh: "server", "worker" oder "mieter-dateien").
# Enthält die Next-App (standalone), den gebündelten Worker (eine Datei, esbuild), die Prisma-CLI samt
# Schema-Engine und die Migrationen. Keine .env, keine Geheimnisse: alle Werte kommen zur Laufzeit aus der Umgebung.
# Dazu ein zweites, schlankes Image für Mieter und Interessenten (--target mieter, docs/betrieb/mieter-image.md). Ohne --target entsteht
# weiter das volle Image: Die letzte Stage bleibt „laufzeit“.
# Gebaut von GitHub Actions (.github/workflows/images.yml); lokal: docker-compose.build.yml.

# Basis-Image mit Tag und Digest (Multi-Arch-Index): derselbe Bau liefert dasselbe Image; Dependabot (docker) hebt
# den Digest wöchentlich an (docs/betrieb/abhaengigkeiten.md).
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS basis
RUN apk add --no-cache libc6-compat
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# ---------------------------------------------------------------------------
# Abhängigkeiten (inkl. Dev-Abhängigkeiten für den Build; Prisma-Client über postinstall)
# ---------------------------------------------------------------------------
FROM basis AS abhaengigkeiten
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

# ---------------------------------------------------------------------------
# Build: Next standalone, Worker und der Dienst mieter-dateien als je eine Datei (dist/)
# ---------------------------------------------------------------------------
FROM abhaengigkeiten AS bau
COPY . .
RUN npm run build && npm run build:worker

# ---------------------------------------------------------------------------
# Mieter-Image: eigener Build ohne Code der Verwaltung (mieter-image/bauen.mjs). Er prüft sein Ergebnis selbst und
# bricht ab, wenn etwas Gesperrtes darin liegt.
# ---------------------------------------------------------------------------
FROM abhaengigkeiten AS bau-mieter
COPY . .
RUN npm run build:mieter

# Ohne Worker, Prisma-CLI, Migrationen, Texterkennung und su-exec; startet als Nutzer immo (uid 1001, wie der Dienst
# mieter-dateien, der die Uploads aus eingang/ abholt). Die Ablage der Verwaltung hat es nicht.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS mieter
RUN apk add --no-cache libc6-compat
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DATA_DIR=/daten
RUN addgroup -S -g 1001 immo && adduser -S -u 1001 -G immo immo
COPY --from=bau-mieter /app/.mieter-image/.next/standalone ./
# Next schreibt nur nach .next/cache.
RUN mkdir -p /app/.mieter-image/.next/cache && chown immo:immo /app/.mieter-image/.next/cache
COPY docker/entrypoint-mieter.sh /usr/local/bin/entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/entrypoint.sh && chmod 755 /usr/local/bin/entrypoint.sh
USER immo
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["server"]

# ---------------------------------------------------------------------------
# Prisma-CLI für die Migrationen beim Start, getrennt von den Paketen der App: nur `prisma` und `dotenv`
# (prisma.config.ts) in den Versionen der Lock-Datei, mit der Schema-Engine; ohne die Oberfläche von Prisma Studio
# und `prisma dev` (docker/prisma-cli-schlank.mjs). `prisma validate` am Ende prüft, dass die CLI noch startet.
# Die `overrides` aus package.json gelten auch hier (z. B. eine abgesicherte Version einer Abhängigkeit der CLI).
# ---------------------------------------------------------------------------
FROM basis AS prisma-cli
WORKDIR /opt/prisma
COPY package.json /tmp/package.json
COPY package-lock.json /tmp/package-lock.json
COPY docker/prisma-cli-schlank.mjs /tmp/prisma-cli-schlank.mjs
RUN node -e "const l=require('/tmp/package-lock.json').packages;const v=n=>l['node_modules/'+n].version;const o=require('/tmp/package.json').overrides??{};require('fs').writeFileSync('package.json',JSON.stringify({private:true,dependencies:{prisma:v('prisma'),dotenv:v('dotenv')},overrides:o}))" \
  && npm install --omit=dev --no-audit --no-fund \
  && npm rebuild @prisma/engines prisma \
  && node /tmp/prisma-cli-schlank.mjs /opt/prisma \
  && npm cache clean --force
# Schema und Migrationen neben die CLI (prisma.config.ts löst die Pfade relativ zu sich auf).
COPY prisma.config.ts ./
COPY prisma ./prisma
RUN node node_modules/prisma/build/index.js validate --config prisma.config.ts

# ---------------------------------------------------------------------------
# Laufzeit
# ---------------------------------------------------------------------------
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS laufzeit
# su-exec: docker/entrypoint.sh wechselt nach dem Vorbereiten des Datenordners zum Nutzer immo.
RUN apk add --no-cache libc6-compat su-exec
# Texterkennung (Paket „ocr“): tesseract mit deutschen Sprachdaten und Lage-Erkennung (osd) sowie pdftoppm/pdfinfo
# (poppler-utils) für Seitenbilder gescannter PDFs. Bewusst nicht ocrmypdf (Python, Ghostscript, qpdf: etwa 330 MB
# statt etwa 70 MB), weil nur der Text gebraucht wird und die Originaldatei unverändert bleibt. tiff-tools (etwa 0,5 MB,
# libtiff ist mit tesseract ohnehin da): tiffcp löst die Seiten mehrseitiger TIFF für Seitenlimit und Zeitlimit je Seite.
RUN apk add --no-cache tesseract-ocr tesseract-ocr-data-deu tesseract-ocr-data-osd poppler-utils tiff-tools
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PRISMA_HIDE_UPDATE_MESSAGE=1 \
    CHECKPOINT_DISABLE=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DATA_DIR=/daten

# Nutzer immo (uid/gid 1001). Standard-Datenordner /daten (der Stack setzt DATA_DIR=/srv/data/app);
# bewusst kein VOLUME (kein anonymes Volume). Next schreibt nur nach .next/cache.
RUN addgroup -S -g 1001 immo && adduser -S -u 1001 -G immo immo \
  && mkdir -p /daten /app/.next/cache && chown immo:immo /daten /app/.next/cache

COPY --from=prisma-cli /opt/prisma /opt/prisma
COPY --from=bau /app/.next/standalone ./
COPY --from=bau /app/.next/static ./.next/static
COPY --from=bau /app/public ./public
COPY --from=bau /app/CHANGELOG.md ./CHANGELOG.md
COPY --from=bau /app/dist/worker.mjs /app/dist/mieter-dateien.mjs ./
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
# sed: falls das Skript unter Windows mit CRLF ausgecheckt wurde.
RUN sed -i 's/\r$//' /usr/local/bin/entrypoint.sh && chmod 755 /usr/local/bin/entrypoint.sh

# Der Container startet als root, damit docker/entrypoint.sh den Datenordner anlegen und uid 1001 übereignen kann;
# danach startet das Skript sich selbst als Nutzer immo neu (su-exec) — App und Worker laufen nie als root.
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["server"]
