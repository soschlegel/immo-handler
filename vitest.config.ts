import { config as ladeEnv } from "dotenv";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { vorlagenName } from "./src/server/testdatenbank/name";

// Datenbank-Tests (*.db.test.ts) laufen ausschließlich gegen Kopien von DATABASE_URL_TEST (aus der Umgebung oder .env;
// Name auf _test): je Arbeiter eine eigene Datenbank <name>_w<n>_test, angelegt und weggeräumt in src/server/testdatenbank.
// Fehlt sie, bleibt DATABASE_URL leer und die Datenbank-Tests werden übersprungen.
ladeEnv({ quiet: true });
const testUrl = vorlagenName(process.env.DATABASE_URL_TEST) ? process.env.DATABASE_URL_TEST! : "";

const DATENBANK_TESTS = "src/**/*.db.test.ts";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    // Höchstens 8: je Arbeiter eine Datenbank mit eigenen Verbindungen, mehr bringt kaum etwas.
    maxWorkers: Math.min(8, Math.max(1, availableParallelism() - 1)),
    projects: [
      {
        extends: true,
        test: {
          name: "logik",
          include: ["src/**/*.test.ts", ".claude/skills/**/*.test.ts", "e2e/**/*.test.ts"],
          exclude: ["**/node_modules/**", DATENBANK_TESTS],
          // Ohne Datenbank: Ein falsch benannter Datenbank-Test wird hier übersprungen und fällt in der Prüfkette auf.
          env: { DATABASE_URL: "", DATABASE_URL_TEST: "" },
          // PDF-Tests (Mietvertrag, Schreiben, Umbruch) und andere rechenintensive Tests liefen unter Last in die üblichen 5 s.
          testTimeout: 20_000,
        },
      },
      {
        extends: true,
        test: {
          name: "datenbank",
          include: [DATENBANK_TESTS],
          env: { DATABASE_URL: testUrl, DATABASE_URL_TEST: testUrl },
          globalSetup: "src/server/testdatenbank/global.ts",
          // waechter.ts: gleichzeitige Abfragen auf einer Verbindung lassen den Test scheitern (Issue #4)
          setupFiles: ["src/server/testdatenbank/arbeiter.ts", "src/server/testdatenbank/waechter.ts"],
          // Unter Last der anderen Arbeiter dauern die langen Rechte- und Listentests über die üblichen 5 s hinaus.
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
    ],
  },
});
