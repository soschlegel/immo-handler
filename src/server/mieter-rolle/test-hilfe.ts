// Nur für mieter-rolle.db.test.ts: ein `db`, das zwischen dem Zugang der Verwaltung und dem der eingeschränkten Rolle umschaltet. So laufen
// die echten Dienste des Mieter-Images mit der echten Rolle, während die Verwaltung ihre Daten mit ihrem eigenen Zugang anlegt.

import { PrismaClient } from "@/generated/prisma/client";
import { PgAdapter } from "@/server/db-adapter";

const erzeuge = (url: string) => new PrismaClient({ adapter: new PgAdapter({ connectionString: url }), transactionOptions: { timeout: 20_000 } });

const verwaltung = erzeuge(process.env.DATABASE_URL ?? "");
let mieterImage: PrismaClient | null = null;
let imMieterImage = false;

export const db = new Proxy(verwaltung, {
  get: (_, name) => {
    const ziel = imMieterImage ? mieterImage! : verwaltung;
    const wert = Reflect.get(ziel, name) as unknown;
    return typeof wert === "function" ? wert.bind(ziel) : wert;
  },
});

export function verbindeMieterImage(rolle: string, passwort: string): void {
  mieterImage = erzeuge(Object.assign(new URL(process.env.DATABASE_URL!), { username: rolle, password: passwort }).toString());
}

/** Führt `arbeit` so aus wie das Mieter-Image: eigene Rolle, eigenes Geheimnis, eigener Datenordner, keine Variablen der Verwaltung. */
export async function alsMieterImage<T>(arbeit: () => Promise<T>): Promise<T> {
  const vorher = { ...process.env };
  process.env.MIETER_IMAGE = "ja";
  process.env.AUTH_SECRET = "eigenes-geheimnis-des-mieter-images-nur-fuer-tests";
  process.env.DATA_DIR = process.env.MIETER_DATA_DIR;
  for (const name of ["ADMIN_EMAILS", "GEHEIMNIS_SCHLUESSEL", "MIETER_URL", "MIETER_DATA_DIR"]) delete process.env[name];
  imMieterImage = true;
  try {
    return await arbeit();
  } finally {
    imMieterImage = false;
    for (const name of ["MIETER_IMAGE", "AUTH_SECRET", "ADMIN_EMAILS", "GEHEIMNIS_SCHLUESSEL", "MIETER_URL", "MIETER_DATA_DIR", "DATA_DIR"]) {
      if (vorher[name] === undefined) delete process.env[name];
      else process.env[name] = vorher[name];
    }
  }
}

export async function trenneMieterImage(): Promise<void> {
  await mieterImage?.$disconnect();
  mieterImage = null;
}
