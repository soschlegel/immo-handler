# Abhängigkeiten aktuell halten (Dependabot)

Dependabot prüft jeden Montag früh die npm-Pakete, die GitHub Actions in `.github/workflows/`, das Basis-Image
im `Dockerfile` und die Images der Compose-Dateien und öffnet dafür Pull Requests. Einstellung: [`.github/dependabot.yml`](../../.github/dependabot.yml).

## Was kommt

| Ökosystem | Pull Requests | offen höchstens |
|---|---|---|
| npm | Minor und Patch aller Pakete gesammelt in **einer** PR (`klein`); Pakete, die nur zusammen passen, je eine PR auch bei Major (`prisma`, `next`, `react`, `mcp`); übrige Major-Sprünge einzeln | 5 |
| GitHub Actions | Minor und Patch gesammelt, Major einzeln | 3 |
| Docker (`Dockerfile`) | Minor und Patch gesammelt, dazu neue Digests unter demselben Tag; keine neue Node-Hauptversion | 2 |
| Docker Compose (`docker-compose.yml`, `docker-compose.dev.yml`) | wie Docker; keine neue Postgres-Hauptversion | 2 |

**Feste Stände:** Actions stehen mit voller Commit-SHA und der Version als Kommentar in `images.yml`
(`uses: actions/checkout@<sha> # v7.0.1`), Images mit Tag und Digest (`node:24-alpine@sha256:…`,
`postgres:17-alpine@sha256:…`). Ein verschobenes Tag ändert so nichts unbemerkt; Dependabot hebt SHA, Kommentar bzw.
Digest gemeinsam an. Von Hand: SHA zu einem Tag mit `gh api repos/<owner>/<repo>/git/ref/tags/<tag>` (bei
`"type": "tag"` das Objekt mit `gh api repos/<owner>/<repo>/git/tags/<sha>` auflösen), Digest mit
`docker buildx imagetools inspect <image>:<tag>` (die oberste Zeile `Digest:` des Index, nicht die einer Plattform).

Alle PRs zielen auf **`aufbau`**, nie auf `main`. Ein Merge löst also keinen Image-Bau aus; in Produktion kommt ein
Update erst mit dem nächsten freigegebenen Stand auf `main`.

Bewusst ausgenommen:

- **`next-auth`** ist auf `5.0.0-beta.32` festgenagelt (ohne `^`). Dependabot schlägt dafür nichts vor. Ein Wechsel
  geschieht von Hand in einem eigenen Paket, mit Prüfung aller Anmeldewege (GitHub, Google, Mieter mit Passwort,
  zweiter Faktor).
- **Node-Hauptversion** (`node:24-alpine`, `@types/node`): von Hand, und zwar überall zugleich – `Dockerfile`,
  `setup-node` in `images.yml` und `--target=node24` in `build:worker`.
- **Postgres-Hauptversion** (`postgres:17-alpine`): von Hand; die Datenbankdateien einer Hauptversion startet die
  nächste nicht, der Umstieg geht nur über Dump und Wiederherstellung ([sicherung.md](sicherung.md)).

**Sicherheits-Updates** (falls in den Repository-Einstellungen eingeschaltet) richtet GitHub immer gegen den
Standard-Branch `main`; für sie gelten Gruppen und Ausnahmen aus der Datei nicht. Solche PRs nicht auf `main` mergen,
sondern die Änderung von Hand auf `aufbau` nachziehen
und die PR schließen.

## Umgang mit einer PR

1. Branch lokal holen und im Worktree prüfen – dieselben Prüfungen wie vor jedem Commit (`npm ci`, `npm run
   typecheck`, `npm run lint`, `npm test`, `npm run build`). GitHub baut bei PRs gegen `aufbau` nichts.
2. **Sammel-PR (Minor/Patch):** sind alle Prüfungen grün, mergen. Scheitert ein einzelnes Paket, es in der PR mit
   `@dependabot ignore <paket> minor version` (bzw. `patch version`) zurückstellen und für das Paket eine Aufgabe
   anlegen.
3. **Major-PR:** nicht einfach mergen. Changelog des Pakets lesen, Anpassungen als eigenes Paket umsetzen (Version,
   `CHANGELOG.md` wie sonst). Passt es gerade nicht: `@dependabot ignore this major version`.
4. Ändert ein Update `prisma` oder `@prisma/*`, nach dem Merge `npx prisma generate` und einmal
   `npx prisma migrate dev` gegen die Entwicklungs-Datenbank laufen lassen (es darf keine neue Migration entstehen).
5. Ändert ein Update `playwright` oder `@playwright/test`, die passenden Browser laden (`npx playwright install
   chromium firefox webkit`) und die Gruppe `browser` fahren (`npm run test:browser -- browser`): Sie läuft in allen dreien.
6. Der Eintrag in `CHANGELOG.md` und die Erhöhung der Version kommen mit dem nächsten Paket, nicht mit jeder
   Dependabot-PR.

Mehr als die oben genannte Zahl offener PRs öffnet Dependabot nicht; erst wenn eine gemergt oder geschlossen ist,
kommt die nächste.
