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

  it("nimmt für app und worker dasselbe Image von ghcr.io", () => {
    const image = "image: ${IMAGE_REPO:-ghcr.io/soschlegel/immo-handler}:${IMAGE_TAG:-latest}";
    expect(compose.split(image).length - 1).toBe(2);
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
});

describe(".github/workflows/images.yml", () => {
  it("vergibt Rechte nur je Job und zieht deploy nur auf main nach", () => {
    expect(workflow).toMatch(/^permissions: \{\}$/m);
    expect(workflow).toContain("registry: ghcr.io");
    expect(workflow).toMatch(/deploy:[\s\S]*needs: image[\s\S]*if: github\.ref == 'refs\/heads\/main'/);
  });
});
