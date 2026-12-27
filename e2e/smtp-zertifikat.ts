// Zertifikat des nachgestellten SMTP-Servers (Paket „mailversand“): entsteht beim Start des Durchlaufs, liegt nur im Zwischenspeicher unter
// node_modules und wird dem Entwicklungsserver über NODE_EXTRA_CA_CERTS bekannt gemacht. So prüft die App im Durchlauf Zertifikate wie im
// Betrieb, ohne Schalter dafür im Produkt.

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { erzeugeZertifikat, type TestZertifikat } from "../src/server/mail/test-smtp";

const ORDNER = join(process.cwd(), "node_modules", ".cache", "immo-test-smtp");
export const ZERTIFIKAT_DATEI = join(ORDNER, "cert.pem");
const DATEI = join(ORDNER, "beides.json");

/** Nur beim Start des Durchlaufs (e2e/lauf.mjs): erneuert ein altes Zertifikat (gültig einen Tag), bevor der Entwicklungsserver startet. */
export function bereiteZertifikatVor(): void {
  if (existsSync(DATEI) && Date.now() - statSync(DATEI).mtimeMs < 12 * 3_600_000) return;
  mkdirSync(ORDNER, { recursive: true });
  const z = erzeugeZertifikat();
  writeFileSync(DATEI, JSON.stringify(z));
  writeFileSync(ZERTIFIKAT_DATEI, z.cert);
}

export const leseZertifikat = (): TestZertifikat => JSON.parse(readFileSync(DATEI, "utf8")) as TestZertifikat;

// Aufruf als Programm: node node_modules/tsx/dist/cli.mjs e2e/smtp-zertifikat.ts
if (process.argv[1]?.endsWith("smtp-zertifikat.ts")) bereiteZertifikatVor();
