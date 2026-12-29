import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Standard-Ausnahmen von eslint-config-next überschreiben.
  globalIgnores([
    // Standard-Ausnahmen von eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Erzeugter Prisma-Client
    "src/generated/**",
    // Gebündelter Worker (npm run build:worker, nur für das Image)
    "dist/**",
    // Arbeitsordner des Mieter-Images (npm run build:mieter): Kopie von src/
    ".mieter-image/**",
    // Berichte und Mitschnitte des Browser-Durchlaufs (nach einem roten Lauf liegt dort fremdes JavaScript)
    "playwright-report/**",
    "test-results/**",
    ".durchlauf/**",
  ]),
]);

export default eslintConfig;
