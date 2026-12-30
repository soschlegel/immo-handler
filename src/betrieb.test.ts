// Vertrag der Betriebsdateien (docs/betrieb/): Produktivstack nur mit fertigen Images, Pflichtvariablen mit Meldung,
// Vorlage stack.env.example vollständig, Startskript prüft dieselben Pflichtwerte wie die Startprüfung.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lies = (pfad: string) => readFileSync(join(process.cwd(), pfad), "utf8");
const compose = lies("docker-compose.yml");
const stackEnv = lies("stack.env.example");
const entrypoint = lies("docker/entrypoint.sh");
const workflow = lies(".github/workflows/images.yml");
const dockerfile = lies("Dockerfile").replaceAll("\r\n", "\n");
const startMieterImage = lies("docker/entrypoint-mieter.sh");

/** Befehle einer Stage des Dockerfiles, ohne Kommentare. */
const stage = (name: string) =>
  (dockerfile.split(/^(?=FROM )/m).find((s) => new RegExp(`^FROM .* AS ${name}\\n`).test(s)) ?? "").replace(/^\s*#.*\n/gm, "");

/** Namen aller Variablen, die docker-compose.yml einsetzt (`${NAME…}`, ohne `$${…}` für die Container-Shell). */
function composeVariablen(): string[] {
  const namen = new Set<string>();
  for (const treffer of compose.matchAll(/(?<!\$)\$\{([A-Z_][A-Z0-9_]*)/g)) namen.add(treffer[1]);
  return [...namen].sort();
}

describe("docker-compose.yml (Portainer-Git-Stack)", () => {
  it("baut nichts und bindet keine Dateien aus dem Repository ein", () => {
    expect(compose).not.toMatch(/^\s*build:/m);
    expect(compose).not.toMatch(/^\s*-\s*\.{1,2}\//m);
  });

  it("nimmt für app, worker und mieter-dateien dasselbe Image von ghcr.io", () => {
    const image = "image: ${IMAGE_REPO:-ghcr.io/soschlegel/immo-handler}:${IMAGE_TAG:-latest}";
    expect(compose.split(image).length - 1).toBe(3);
  });

  it("bricht ohne Pflichtvariablen mit Meldung ab", () => {
    for (const name of ["DATA_ROOT", "POSTGRES_PASSWORD", "AUTH_SECRET", "AUTH_URL", "ADMIN_EMAILS"]) {
      expect(compose, name).toMatch(new RegExp(`\\$\\{${name}:\\?${name} fehlt`));
    }
  });

  it("jede Variable steht in stack.env.example", () => {
    const fehlend = composeVariablen().filter((name) => !new RegExp(`^#?${name}=`, "m").test(stackEnv));
    expect(fehlend).toEqual([]);
  });
});

describe("docker/entrypoint.sh", () => {
  it("prüft vor dem Start dieselben Pflichtwerte wie src/server/umgebung.ts", () => {
    for (const name of ["DATABASE_URL", "AUTH_SECRET", "ADMIN_EMAILS"]) {
      expect(entrypoint, name).toContain(`[ -n "\${${name}:-}" ] || fehlt="$fehlt ${name}"`);
    }
  });

  it("fordert vor Migrationen eine Sicherung an und startet App bzw. Worker als uid 1001", () => {
    expect(entrypoint).toMatch(/backup_before_migrate\r?\n\s+log "Migrationen anwenden/);
    expect(entrypoint).toContain('exec su-exec "$APP_UID:$APP_GID"');
    expect(entrypoint).toContain("APP_UID=1001");
  });

  it("migriert ohne laufenden Sicherungsdienst nicht (außer leere Datenbank oder BACKUP_BEFORE_MIGRATE=false)", () => {
    const funktion = entrypoint.slice(entrypoint.indexOf("backup_before_migrate() {"));
    const ohneDienst = funktion.slice(funktion.indexOf('if [ ! -f "$alive" ]'), funktion.indexOf('req="$dir/request-'));
    expect(ohneDienst).toMatch(/err "FEHLER: Migrationen stehen an, aber der Sicherungsdienst/);
    expect(ohneDienst).toMatch(/exit 1\r?\n\s+fi/);
    expect(ohneDienst).not.toContain("return 0");
    expect(entrypoint).not.toContain("weiter ohne Dump");
    // Ausnahmen stehen vor der Prüfung des Dienstes: ausdrücklich abgeschaltet bzw. Erstinstallation.
    const vorDienst = funktion.slice(0, funktion.indexOf('if [ ! -f "$alive" ]'));
    expect(vorDienst).toContain('if [ "${BACKUP_BEFORE_MIGRATE:-true}" = "false" ]; then');
    expect(vorDienst).toContain("if datenbank_leer; then");
    expect(entrypoint).toContain("WHERE table_schema = current_schema()) THEN");
  });

  it("die Ausnahme BACKUP_BEFORE_MIGRATE ist in Vorlage und Betriebsdoku beschrieben", () => {
    expect(stackEnv).toMatch(/^#BACKUP_BEFORE_MIGRATE=true$/m);
    expect(compose).toContain("BACKUP_BEFORE_MIGRATE: ${BACKUP_BEFORE_MIGRATE:-true}");
    expect(lies("docs/betrieb/sicherung.md")).toContain("BACKUP_BEFORE_MIGRATE=false");
  });
});

describe("GEHEIMNIS_SCHLUESSEL", () => {
  it("geht an App und Worker und ist in Vorlage und Doku beschrieben", () => {
    expect(compose).toMatch(/x-app-env: &app-env[\s\S]*GEHEIMNIS_SCHLUESSEL: \$\{GEHEIMNIS_SCHLUESSEL:-\}[\s\S]*\n {2}app:/);
    expect(stackEnv).toMatch(/^GEHEIMNIS_SCHLUESSEL=$/m);
    expect(lies("docs/betrieb/variablen.md")).toContain("GEHEIMNIS_SCHLUESSEL");
    expect(lies("docs/betrieb/sicherung.md")).toContain("GEHEIMNIS_SCHLUESSEL");
  });
});

describe(".github/workflows/images.yml", () => {
  it("vergibt Rechte nur je Job und zieht deploy nur auf main nach", () => {
    expect(workflow).toMatch(/^permissions: \{\}$/m);
    expect(workflow).toContain("registry: ghcr.io");
    expect(workflow).toMatch(/deploy:[\s\S]*needs: \[image, image-mieter\][\s\S]*if: github\.ref == 'refs\/heads\/main'/);
  });
});

describe("Mieter-Image (zweites Image)", () => {
  it("docker build ohne --target ergibt weiter das volle Image", () => {
    const stages = [...dockerfile.matchAll(/^FROM .* AS (\S+)$/gm)].map((m) => m[1]);
    expect(stages.at(-1)).toBe("laufzeit");
    expect(stage("laufzeit")).not.toContain("bau-mieter");
    expect(stage("laufzeit")).toContain("--from=bau /app/dist/worker.mjs /app/dist/mieter-dateien.mjs ./");
  });

  it("enthält nur den eigenen Build: kein Worker, keine Prisma-CLI, keine Texterkennung, nie root", () => {
    const image = stage("mieter");
    expect([...image.matchAll(/^COPY (.*)$/gm)].map((m) => m[1])).toEqual([
      "--from=bau-mieter /app/.mieter-image/.next/standalone ./",
      "docker/entrypoint-mieter.sh /usr/local/bin/entrypoint.sh",
    ]);
    expect(image).toMatch(/^USER immo$/m);
    expect(image).not.toMatch(/tesseract|poppler|su-exec|prisma|worker/i);
    expect(startMieterImage).not.toMatch(/migrate|chown|su-exec/);
  });

  it("läuft auf demselben Basis-Image wie die App", () => {
    expect(new Set([...dockerfile.matchAll(/^FROM (node:\S+)/gm)].map((m) => m[1])).size).toBe(1);
  });

  it("der Workflow baut beide Images gleichzeitig nach denselben Prüfungen, das zweite unter eigenem Namen", () => {
    const jobs = workflow.replaceAll("\r\n", "\n").split(/^(?= {2}[a-z-]+:\n)/m);
    const job = (name: string) => jobs.find((j) => j.startsWith(`  ${name}:\n`)) ?? "";
    for (const name of ["image", "image-mieter"]) expect(job(name), name).toContain("needs: [checks, browser]");
    expect(job("image")).not.toMatch(/target:|mieter-image/);
    expect(job("image-mieter")).toContain("target: mieter");
    expect(job("image-mieter")).toContain("IMAGE=ghcr.io/${GITHUB_REPOSITORY,,}-mieter");
    const actions = (j: string) => [...j.matchAll(/uses: (\S+)/g)].map((m) => m[1]);
    expect(actions(job("image-mieter"))).toEqual(actions(job("image")));
  });

  it("Pflichtwerte des Startskripts stehen in der Betriebsdoku", () => {
    const doku = lies("docs/betrieb/mieter-image.md");
    const pflicht = [...startMieterImage.matchAll(/\|\| fehlt="\$fehlt ([A-Z_]+)"/g)].map((m) => m[1]);
    expect(pflicht).toEqual(["DATABASE_URL", "AUTH_SECRET", "AUTH_URL"]);
    for (const name of [...pflicht, "DATA_DIR"]) expect(doku, name).toContain(`\`${name}\``);
  });

  it("der Compose-Dienst ist wahlweise und bekommt nichts von der Verwaltung", () => {
    const text = compose.replaceAll("\r\n", "\n");
    const dienst = text.slice(text.indexOf("\n  mieter:\n    profiles:"), text.indexOf("\nnetworks:\n")).replace(/^\s*#.*\n/gm, "");
    expect(dienst).toMatch(/profiles:\n\s+- mieter\n/);
    const umgebung = /environment:\n((?: {6}.*\n)+)/.exec(dienst)![1];
    expect([...umgebung.matchAll(/^ {6}([A-Z_]+):/gm)].map((m) => m[1])).toEqual(["DATABASE_URL", "AUTH_SECRET", "AUTH_URL", "DATA_DIR", "MIETER_EINGANG_MAX_MB", "MIETER_EINGANG_MAX_MB_JE_ABSENDER"]);
    expect(umgebung).toContain("postgresql://immo_mieter:${MIETER_DB_PASSWORT:-}@db");
    expect(umgebung).toContain("AUTH_SECRET: ${MIETER_AUTH_SECRET:-}");
    expect(dienst).not.toMatch(/\*app-env|\*haertung|cap_add|GEHEIMNIS|GMAIL|GITHUB|GOOGLE|ANTHROPIC|ADMIN_EMAILS/);
    expect(dienst).toMatch(/cap_drop:\n\s+- ALL/);
    expect(dienst).toContain("read_only: true");
    // Vom Dateisystem nur die beiden eigenen Ordner, die Freigabe nur lesend; der Datenordner der Verwaltung nie.
    const ordner = /volumes:\n((?: {6}.*\n)+)/.exec(dienst)![1];
    expect([...ordner.matchAll(/^ {6}- (.*)$/gm)].map((m) => m[1])).toEqual(["${DATA_ROOT}/mieter/freigabe:/srv/data/mieter/freigabe:ro", "${DATA_ROOT}/mieter/eingang:/srv/data/mieter/eingang"]);
    expect(dienst).not.toContain("/app:");
    // Eigenes Netz: app ist von dort aus nicht erreichbar.
    expect(dienst).toMatch(/networks:\n\s+- mieter\n/);
    expect(dienst).not.toMatch(/- default/);
  });

  it("ohne das Profil bleibt der Stack, wie er war: nur die beiden wahlweisen Dienste kennen die Ordner des Mieter-Images", () => {
    const dienste = compose.replaceAll("\r\n", "\n").split(/^(?= {2}[a-z-]+:\n)/m).map((d) => d.replace(/^\s*#.*\n/gm, ""));
    const mitOrdnern = dienste.filter((d) => /DATA_ROOT\}\/mieter|MIETER_DATA_DIR/.test(d));
    expect(mitOrdnern.map((d) => /^ {2}([a-z-]+):/.exec(d)![1])).toEqual(["mieter-dateien", "mieter"]);
    for (const d of mitOrdnern) expect(d).toMatch(/profiles:\n\s+- mieter\n/);
    expect(mitOrdnern[0]).not.toMatch(/ports:|AUTH_SECRET|GEHEIMNIS|app-env/);
  });

  it("das Mieter-Image startet nicht mit dem Datenordner der Verwaltung und nicht mit beschreibbarer Freigabe", () => {
    expect(startMieterImage).toContain('if [ -e "$DATA_DIR/files" ]; then');
    expect(startMieterImage).toContain('if probe=$(mktemp "$DATA_DIR/freigabe/.schreibtest.XXXXXX" 2>/dev/null); then');
  });

  it("die Umstellung hat einen eigenen Schalter, die Sicherung nimmt keine Rechte der Rolle mit", () => {
    expect(compose).toContain("MIETER_URL: ${MIETER_UMGESTELLT:+${MIETER_URL:-}}");
    expect(compose).toContain("pg_dump --clean --if-exists --no-owner --no-privileges");
  });
});
