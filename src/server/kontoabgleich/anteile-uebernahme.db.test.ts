// Migration „abgleich“: Bestehende Verknüpfungen (Kontoumsatz.buchungIds) bekommen ihre Anteile. Der Test führt genau den
// Abschnitt „DATENUEBERNAHME“ der Migration auf Umsätzen im alten Format aus.

import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { legeBuchungAn } from "@/server/dienste/buchungen";
import { finanzBestand } from "@/server/dienste/finanz-test-hilfe";
import { editor, hatTestDatenbank, mitLeererDatenbank } from "@/server/dienste/test-hilfe";

const ordner = readdirSync("prisma/migrations").find((o) => o.endsWith("_abgleich"))!;
const sql = readFileSync(`prisma/migrations/${ordner}/migration.sql`, "utf8").split("-- DATENUEBERNAHME ANFANG")[1].split("-- DATENUEBERNAHME ENDE")[0].replace(/^.*\r?\n/, "");

describe.skipIf(!hatTestDatenbank)("Migration „abgleich“: Datenübernahme (Datenbank)", () => {
  mitLeererDatenbank();

  it("Buchung, Jahresbetrag, Darlehen, Aufteilung, gelöschte Buchung; zweimal ausführen ändert nichts", async () => {
    const b = await finanzBestand(editor);
    const buche = async (kategorie: string, betrag: string, art = "AUSGABE") => (await legeBuchungAn(editor, { wohnungId: b.wohnungA.id, art, kategorie, betrag, datum: "2025-06-01" })).id;
    const imp = await db.kontoimport.create({ data: { nutzerId: "n", dateiname: "alt.csv", dateiSha256: "0", zeilen: 1 } });
    let nr = 0;
    const umsatz = async (betragCent: number, status: "GEBUCHT" | "VERKNUEPFT" | "OFFEN" | "UEBERGANGEN", buchungIds: string[], vorschlag?: object) =>
      (await db.kontoumsatz.create({ data: { importId: imp.id, nutzerId: "n", fingerabdruck: `f${++nr}`, datum: new Date("2025-06-02"), betragCent, status, buchungIds, ...(vorschlag ? { vorschlag } : {}) } })).id;

    const [miete, voraus] = [await buche("MIETE", "430", "EINNAHME"), await buche("NEBENKOSTEN_VORAUSZAHLUNG", "180", "EINNAHME")];
    const gebucht = await umsatz(61_000, "GEBUCHT", [miete, voraus], { art: "MIETE", ziel: {} });
    // eine Rate mit einer Jahresbuchung verknüpft: nur der Betrag der Rate
    const jahr = await buche("HAUSGELD", "3720");
    const verknuepft = await umsatz(-31_000, "VERKNUEPFT", [jahr], { art: "HAUSGELD", ziel: {} });
    // Darlehensrate mit der Jahresbuchung der Zinsen: nur der Zins der Rate, nicht die ganze Rate
    const [zins, tilgung] = [await buche("DARLEHENSZINSEN", "2468,12"), await buche("TILGUNG", "6000")];
    const nurZins = await umsatz(-72_000, "VERKNUEPFT", [zins], { art: "DARLEHEN", ziel: { zinsCent: 20_140, tilgungCent: 51_860 } });
    const beide = await umsatz(-72_001, "VERKNUEPFT", [tilgung, "gelöscht"], { art: "DARLEHEN", ziel: {} });
    // Aufteilung: je Zeile, eine Zeile an einer Jahresbuchung
    const [neu, alt] = [await buche("GRUNDSTEUER", "18,23"), await buche("GRUNDSTEUER", "73")];
    const auf = await umsatz(-3_647, "GEBUCHT", [neu, alt], {
      art: "AUFTEILUNG",
      ziel: {},
      aufteilung: { kategorie: "GRUNDSTEUER", zeilen: [{ wohnungId: "a", betragCent: 1_823, buchungIds: [neu] }, { wohnungId: "b", betragCent: 1_824, buchungIds: [alt], verknuepft: true }] },
    });
    // offene, übergangene und Umsätze ohne Buchung („nur Restschuld nachgeführt“) bleiben ohne Anteil
    await umsatz(-1, "OFFEN", [], { art: "UNBEKANNT", ziel: {}, aufteilung: { zeilen: null } });
    await umsatz(-2, "UEBERGANGEN", []);
    await umsatz(-3, "VERKNUEPFT", [], { art: "DARLEHEN", ziel: {} });

    for (let i = 0; i < 2; i++) {
      await db.$executeRawUnsafe(sql);
      const je = async (umsatzId: string) => Object.fromEntries((await db.kontoumsatzAnteil.findMany({ where: { umsatzId } })).map((a) => [a.buchungId, a.betragCent]));
      expect(await je(gebucht)).toEqual({ [miete]: 43_000, [voraus]: 18_000 });
      expect(await je(verknuepft)).toEqual({ [jahr]: 31_000 });
      expect(await je(nurZins)).toEqual({ [zins]: 20_140 });
      expect(await je(beide)).toEqual({ [tilgung]: 72_001 });
      expect(await je(auf)).toEqual({ [neu]: 1_823, [alt]: 1_824 });
      expect(await db.kontoumsatzAnteil.count()).toBe(7);
    }
  });
});
