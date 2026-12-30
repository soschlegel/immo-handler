import { PrismaClient } from "@/generated/prisma/client";
import { PgAdapter } from "@/server/db-adapter";

// Die Verbindung wird erst bei der ersten Abfrage aufgebaut; beim Build muss DATABASE_URL nicht gesetzt sein.
function erzeugeClient() {
  return new PrismaClient({
    adapter: new PgAdapter({ connectionString: process.env.DATABASE_URL ?? "" }),
    // Transaktionen dürfen 20 statt der üblichen 5 Sekunden dauern: Auf einem ausgelasteten Rechner (NAS, parallele Prüfläufe) lief
    // etwa das Ablegen eines erzeugten PDFs samt Dokument ins Zeitlimit und endete mit „Das hat nicht geklappt“.
    transactionOptions: { timeout: 20_000 },
  });
}

const globalFuerPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** Gemeinsamer Prisma-Client. Nur innerhalb von `src/server/` verwenden. */
export const db = globalFuerPrisma.prisma ?? erzeugeClient();

if (process.env.NODE_ENV !== "production") globalFuerPrisma.prisma = db;

/** Transaktions-Client, wie ihn `db.$transaction(async (tx) => …)` übergibt. */
export type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];
