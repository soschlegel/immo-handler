// Paket „einstieg“: Die Seite „Einrichten“ braucht eine feste, kleine Zahl von Abfragen – unabhängig davon, ob der
// Bestand 5 oder 50 Einheiten hat. Gezählt werden die SQL-Abfragen über das Ereignis „query“ eines eigenen
// Prisma-Clients, den der Test vor dem ersten Import von src/server/db.ts als gemeinsamen Client hinterlegt.

import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { PgAdapter } from "@/server/db-adapter";
import { istArbeiterDatenbank } from "@/server/testdatenbank/name";

const hatTestDatenbank = istArbeiterDatenbank(process.env.DATABASE_URL_TEST);
let abfragen = 0;
const client = new PrismaClient({ adapter: new PgAdapter({ connectionString: process.env.DATABASE_URL ?? "" }), log: [{ emit: "event", level: "query" }] });
client.$on("query", () => {
  abfragen++;
});
(globalThis as unknown as { prisma?: PrismaClient }).prisma = client;

/**
 * Obergrenze (Stand Paket „einstieg“: 45 SQL-Abfragen, davon Prisma je Ebene verschachtelter Beziehungen eine; Paket
 * „einstieg2“: +2 feste Abfragen für eigene Anteile der Objekte und eingeschränkte Zugänge, unabhängig von der Zahl;
 * Paket „vertrag“: +5 feste Abfragen für den Stand der Unterschriften – Mietverhältnisse, erzeugte Verträge, deren
 * Exemplare, externe Verträge, freie Dokumente „Mietvertrag“ –, je Ebene eine).
 * Paket „schreiben2“: +1 feste Abfrage für die abweichenden Bankverbindungen (nur Administratoren).
 */
const HOECHSTENS = 58;

describe.skipIf(!hatTestDatenbank)("Paket „einstieg“: Abfragen der Seite „Einrichten“ (Datenbank)", () => {
  afterAll(async () => {
    await client.$disconnect();
    delete (globalThis as unknown as { prisma?: PrismaClient }).prisma;
  });

  async function bestand(einheiten: number) {
    const { db } = await import("@/server/db");
    expect(db).toBe(client);
    await db.$executeRawUnsafe(`TRUNCATE "Wohnobjekt", "Wohnung", "Mietverhaeltnis", "Mieter", "Buchung", "Zaehler", "Zaehlerstand", "Abschreibung", "Eigentumsanteil", "EinrichtungAusblendung" CASCADE`);
    for (let i = 0; i < einheiten / 5; i++) {
      const o = await db.wohnobjekt.create({ data: { name: `Objekt ${i}`, strasse: "Weg", plz: "12345", ort: "Berlin" } });
      for (let j = 0; j < 5; j++) {
        const w = await db.wohnung.create({ data: { wohnobjektId: o.id, bezeichnung: `WE ${j}` } });
        await db.mietverhaeltnis.create({ data: { wohnungId: w.id, beginn: new Date("2019-01-01"), kaltmieteCent: 500, mieter: { create: [{ name: `M ${i}-${j}` }] } } });
        await db.zaehler.create({ data: { wohnungId: w.id, art: "STROM", nummer: "1", einheit: "kWh" } });
        await db.buchung.create({ data: { wohnungId: w.id, art: "EINNAHME", kategorie: "MIETE", betragCent: 500, datum: new Date("2020-01-01"), steuerrelevant: true } });
      }
    }
  }

  async function zaehle(): Promise<{ anzahl: number; funde: number }> {
    const { holeEinrichtung } = await import("./einrichtung");
    const admin = { art: "sitzung" as const, nutzer: { id: "nutzer-admin", email: "admin@example.com", name: "Admin", rolle: "ADMIN" as const, eingeschraenkt: false } };
    abfragen = 0;
    const e = await holeEinrichtung(admin);
    return { anzahl: abfragen, funde: e.offen.length };
  }

  it("5 und 50 Einheiten: gleiche, kleine Zahl von Abfragen", async () => {
    await bestand(5);
    const klein = await zaehle();
    await bestand(50);
    const gross = await zaehle();
    expect(gross.funde).toBeGreaterThan(klein.funde);
    expect(gross.anzahl).toBe(klein.anzahl);
    expect(gross.anzahl).toBeLessThanOrEqual(HOECHSTENS);
    console.info(`Einrichten: ${gross.anzahl} Abfragen bei 50 Einheiten, ${klein.anzahl} bei 5`);
  });
});
