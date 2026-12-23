// Jahresmappe je Eigentümer gegen DATABASE_URL_TEST (Paket „eigentuemer“): zwei Eigentümer 50/50 – Summe beider
// Mappen = Gesamtmappe, centgenau, in beiden Sichten; Objekt ohne Anteil fehlt; Export nennt den Eigentümer.

import { describe, expect, it } from "vitest";
import { SICHTEN } from "@/lib/belege/jahr";
import type { MappenSummen, MappenWahl } from "@/lib/belege/typen";
import { db } from "@/server/db";
import { bereiteBelegExportVor, ladeJahresmappe } from "@/server/dienste/belege";
import { setzeEigentumsanteile } from "@/server/dienste/eigentum";
import { legeEigentuemerAn } from "@/server/dienste/eigentuemer";
import { admin, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "@/server/dienste/test-hilfe";
import { leseZip, stromZuBytes } from "@/server/zip/test-hilfe";
import { belegBestand } from "./test-bestand";
import { belegZip } from "./zip";

const BETRAEGE = [
  "einnahmenCent",
  "ausgabenCent",
  "steuerrelevantEinnahmenCent",
  "steuerrelevantAusgabenCent",
  "p35aBetragCent",
  "p35aLohnanteilCent",
  "p35aAbrechnungBetragCent",
  "p35aAbrechnungLohnanteilCent",
] as const satisfies readonly (keyof MappenSummen)[];

describe.skipIf(!hatTestDatenbank)("Jahresmappe je Eigentümer (Datenbank)", () => {
  mitLeererDatenbank();

  async function bestand() {
    const b = await belegBestand(editor);
    const x = await legeEigentuemerAn(admin, { name: "Xaver Halb", anschrift: "A" });
    const y = await legeEigentuemerAn(admin, { name: "Yvonne Halb", anschrift: "B" });
    const solo = await legeEigentuemerAn(admin, { name: "Sven Solo", anschrift: "C" });
    await setzeEigentumsanteile(admin, { wohnobjektId: b.objekt.id }, "", [
      { eigentuemerId: x.id, anteil: "50" },
      { eigentuemerId: y.id, anteil: "50" },
    ]);
    await setzeEigentumsanteile(admin, { wohnobjektId: b.haus.id }, "", [{ eigentuemerId: solo.id, anteil: "100" }]);
    return { b, x, y, solo };
  }

  for (const sicht of SICHTEN) {
    it(`${sicht}: Summen beider 50/50-Eigentümer = Gesamtmappe des Objekts, centgenau`, async () => {
      const { b, x, y } = await bestand();
      const wahl: MappenWahl = { jahr: 2025, sicht, bereich: { art: "wohnobjekt", id: b.objekt.id }, steuer: "alle", art: null };
      const gesamt = await ladeJahresmappe(viewer, wahl);
      const mx = await ladeJahresmappe(viewer, { ...wahl, eigentuemer: x.id });
      const my = await ladeJahresmappe(viewer, { ...wahl, eigentuemer: y.id });
      for (const k of BETRAEGE) expect(mx.summen[k] + my.summen[k], k).toBe(gesamt.summen[k]);
      expect(gesamt.summen.ausgabenCent).toBeGreaterThan(0);
      expect(mx.eigentuemer).toEqual({ id: x.id, name: "Xaver Halb" });
      // Einträge mit vollem Betrag und Anteil
      const buchung = mx.gruppen.flatMap((g) => g.eintraege).find((e) => e.typ === "buchung");
      expect(buchung?.anteilBasispunkte).toBe(5000);
    });
  }

  it("gesamt: Objekt ohne Anteil des Eigentümers fehlt; Export nennt ihn in Dateiname, Übersicht und AuditLog", async () => {
    const { b, x, solo } = await bestand();
    const wahl: MappenWahl = { jahr: 2025, sicht: "steuerlich", bereich: { art: "gesamt" }, steuer: "alle", art: null };
    const mx = await ladeJahresmappe(viewer, { ...wahl, eigentuemer: x.id });
    const orte = new Set(mx.gruppen.flatMap((g) => g.eintraege).map((e) => e.ort.wohnobjektId));
    expect(orte.has(b.haus.id)).toBe(false);
    expect(orte.has(b.objekt.id)).toBe(true);
    const ms = await ladeJahresmappe(viewer, { ...wahl, eigentuemer: solo.id });
    expect([...new Set(ms.gruppen.flatMap((g) => g.eintraege).map((e) => e.ort.wohnobjektId))]).toEqual([b.haus.id]);

    const exp = await bereiteBelegExportVor(viewer, { ...wahl, eigentuemer: x.id }, "zip");
    expect(exp.dateiname).toBe("Jahresmappe_2025_steuerlich_gesamt_Xaver_Halb.zip");
    const csv = leseZip(await stromZuBytes(await belegZip(exp))).get("Uebersicht.csv")!.toString("utf8");
    expect(csv).toContain("Eigentümer: Xaver Halb");
    expect(csv).toContain("Anteil 50 %");
    const log = await db.auditLog.findFirstOrThrow({ where: { aktion: "exportieren", objektArt: "Belegmappe" }, orderBy: { zeitpunkt: "desc" } });
    expect(log.details).toMatchObject({ eigentuemerId: x.id, eigentuemer: "Xaver Halb" });
  });
});
