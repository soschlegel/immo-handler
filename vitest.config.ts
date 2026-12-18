import { config as ladeEnv } from "dotenv";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Datenbank-Tests laufen ausschließlich gegen DATABASE_URL_TEST (aus der Umgebung oder .env).
// Fehlt sie, bleibt DATABASE_URL leer und die Datenbank-Tests werden übersprungen.
ladeEnv({ quiet: true });
const testUrl = process.env.DATABASE_URL_TEST ?? "";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts", ".claude/skills/**/*.test.ts"],
    environment: "node",
    env: { DATABASE_URL: testUrl, DATABASE_URL_TEST: testUrl },
    // Datenbank-Tests leeren die Test-Datenbank vor jedem Test; Dateien deshalb nacheinander.
    fileParallelism: false,
  },
});
