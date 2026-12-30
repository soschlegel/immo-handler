// Issue #4: In einer Transaktion läuft auf der Verbindung nie mehr als eine Abfrage, auch wenn Prisma Geschwister-Beziehungen selbst
// gleichzeitig lädt oder ein Aufrufer es versucht. Dazu: der Wächter der Datenbank-Tests erkennt Überschneidungen wirklich.

import { Client } from "pg";
import { describe, expect, it } from "vitest";
import { ladeZusammen } from "@/server/abfragen";
import { db } from "@/server/db";
import { istArbeiterDatenbank } from "@/server/testdatenbank/name";
import { nimmGleichzeitigeAbfragen } from "@/server/testdatenbank/waechter";

describe.skipIf(!istArbeiterDatenbank(process.env.DATABASE_URL_TEST))("Abfragen in einer Transaktion (Datenbank)", () => {
  it("Geschwister-Beziehungen und gleichzeitige Aufrufe über tx laufen nacheinander und liefern dasselbe", async () => {
    const o = await db.wohnobjekt.create({ data: { name: "Reihenhaus Probe", strasse: "Probeweg 1", plz: "12345", ort: "Probstadt", wohnungen: { create: [{ bezeichnung: "EG" }] } } });
    try {
      const lies = { where: { id: o.id }, select: { name: true, wohnungen: { select: { bezeichnung: true, mietverhaeltnisse: { select: { id: true } }, selbstnutzungen: { select: { id: true } } } }, buchungen: { select: { id: true } }, darlehen: { select: { id: true } }, energieausweis: { select: { id: true } } } } as const;
      const ohne = await db.wohnobjekt.findUnique(lies);
      expect(ohne?.wohnungen).toHaveLength(1);
      const mit = await db.$transaction(async (tx) => {
        const einzeln = await tx.wohnobjekt.findUnique(lies);
        expect(await Promise.all([1, 2, 3, 4].map((n) => tx.$queryRaw`SELECT ${n}::int AS n`))).toEqual([1, 2, 3, 4].map((n) => [{ n }]));
        return einzeln;
      });
      expect(mit).toEqual(ohne);
      expect(nimmGleichzeitigeAbfragen()).toEqual([]);
    } finally {
      await db.wohnung.deleteMany({ where: { wohnobjektId: o.id } });
      await db.wohnobjekt.delete({ where: { id: o.id } });
    }
  });

  it("eine gescheiterte Abfrage hält die folgenden nicht auf; die Transaktion wird zurückgerollt", async () => {
    const vorher = await db.wohnobjekt.count();
    await expect(
      db.$transaction(async (tx) => {
        await tx.wohnobjekt.create({ data: { name: "Bleibt nicht", strasse: "Probeweg 2", plz: "12345", ort: "Probstadt" } });
        await Promise.all([tx.$queryRaw`SELECT 1/0`, tx.$queryRaw`SELECT 1`]);
      }),
    ).rejects.toThrow(/division by zero/);
    expect(await db.wohnobjekt.count()).toBe(vorher);
  });

  it("ladeZusammen: mit db gleichzeitig, mit tx nacheinander", async () => {
    const lauf = async (client: Parameters<typeof ladeZusammen>[0]) => {
      let offen = 0;
      let hoechstens = 0;
      const frage = <T>(wert: T) => async () => {
        hoechstens = Math.max(hoechstens, ++offen);
        await client.$queryRaw`SELECT 1`;
        offen--;
        return wert;
      };
      const [a, b, c] = await ladeZusammen(client, [frage("a"), frage(2), frage(null)]);
      expect([a, b, c]).toEqual(["a", 2, null]);
      return hoechstens;
    };
    expect(await lauf(db)).toBe(3);
    expect(await db.$transaction((tx) => lauf(tx))).toBe(1);
  });

  it("der Wächter bemerkt schon zwei gleichzeitige Abfragen", async () => {
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try {
      await client.query("SELECT 1");
      expect(nimmGleichzeitigeAbfragen()).toEqual([]);
      await Promise.all([client.query("SELECT 11"), client.query("SELECT 12")]);
      const funde = nimmGleichzeitigeAbfragen();
      expect(funde).toHaveLength(1);
      expect(funde[0]).toContain("SELECT 12");
    } finally {
      await client.end();
    }
  });
});
