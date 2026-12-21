// Datenbank-Tests: Steuer-Report und Filter je Eigentümer (Paket „eigentuemer“).

import { describe, expect, it } from "vitest";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { listeBuchungen } from "./buchungen";
import { eigentuemerFilter, setzeEigentumsanteile } from "./eigentum";
import { legeEigentuemerAn } from "./eigentuemer";
import { legeBuchungAn } from "./buchungen";
import { ladeSteuerReport } from "./steuer-report";
import { admin, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

async function bestand() {
  const objekt = await legeWohnobjektAn(admin, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Ort" });
  const w1 = await legeWohnungAn(admin, objekt.id, { bezeichnung: "WE 1" });
  const w2 = await legeWohnungAn(admin, objekt.id, { bezeichnung: "WE 2" });
  const buche = (ort: Record<string, string>, art: string, kategorie: string, betrag: string) =>
    legeBuchungAn(admin, { ...ort, art, kategorie, betrag, datum: "2025-05-02", steuerrelevant: "ja" });
  await buche({ wohnungId: w1.id }, "EINNAHME", "MIETE", "1.000,01");
  await buche({ wohnungId: w1.id }, "AUSGABE", "INSTANDHALTUNG", "333,33");
  await buche({ wohnungId: w2.id }, "EINNAHME", "MIETE", "777,77");
  await buche({ wohnobjektId: objekt.id }, "AUSGABE", "VERWALTUNG", "100,01");
  return { objekt, w1, w2 };
}

describe.skipIf(!hatTestDatenbank)("Steuer-Report und Filter je Eigentümer (Datenbank)", () => {
  mitLeererDatenbank();

  for (const [titel, prozente] of [
    ["50/50", ["50", "50"]],
    ["33,33/33,33/33,34", ["33,33", "33,33", "33,34"]],
  ] as const) {
    it(`${titel}: Summe der Eigentümer-Reports = Gesamtreport, centgenau`, async () => {
      const { objekt } = await bestand();
      const ids: string[] = [];
      for (const [i] of prozente.entries()) ids.push((await legeEigentuemerAn(admin, { name: `E${i + 1}`, anschrift: "A" })).id);
      await setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, "", ids.map((id, i) => ({ eigentuemerId: id, anteil: prozente[i] })));
      const gesamt = await ladeSteuerReport(viewer, 2025);
      const teile = await Promise.all(ids.map((id) => ladeSteuerReport(viewer, 2025, id)));
      for (const k of ["einnahmenCent", "ausgabenCent", "ueberschussCent"] as const) {
        expect(teile.reduce((s, t) => s + t.gesamt[k], 0)).toBe(gesamt.gesamt[k]);
      }
      expect(teile[0].eigentuemer?.name).toBe("E1");
    });
  }

  it("Einheit mit eigenen Anteilen: Filter und Report trennen Vater und Paar", async () => {
    const { objekt, w1, w2 } = await bestand();
    const vater = await legeEigentuemerAn(admin, { name: "Vater", anschrift: "A" });
    const ich = await legeEigentuemerAn(admin, { name: "Ich", anschrift: "A" });
    const frau = await legeEigentuemerAn(admin, { name: "Frau", anschrift: "A" });
    await setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, "", [{ eigentuemerId: vater.id, anteil: "100" }]);
    await setzeEigentumsanteile(admin, { wohnungId: w2.id }, "", [
      { eigentuemerId: ich.id, anteil: "50" },
      { eigentuemerId: frau.id, anteil: "50" },
    ]);
    const f = await eigentuemerFilter(viewer, ich.id);
    expect([...(f?.wohnungIds ?? [])]).toEqual([w2.id]);
    const buchungenIch = await listeBuchungen(viewer, { eigentum: { wohnungIds: [...f!.wohnungIds], wohnobjektIds: [...f!.objektEintraegeIds] } });
    expect(buchungenIch.eintraege.map((b) => b.betragCent)).toEqual([77777]);
    const fv = await eigentuemerFilter(viewer, vater.id);
    const buchungenVater = await listeBuchungen(viewer, { eigentum: { wohnungIds: [...fv!.wohnungIds], wohnobjektIds: [...fv!.objektEintraegeIds] } });
    expect(buchungenVater.eintraege.map((b) => b.betragCent).sort((a, b) => a - b)).toEqual([10001, 33333, 100001]);
    expect(await eigentuemerFilter(viewer, "")).toBeNull();
    expect(await eigentuemerFilter(viewer, "gibt-es-nicht")).toBeNull();

    const r = await ladeSteuerReport(viewer, 2025, ich.id);
    expect(r.wohnungen.map((w) => w.id)).toEqual([w2.id]);
    expect(r.gesamt.einnahmenCent).toBe(38888); // 777,77 € × 50 %; der Restcent geht an „Frau“ (gleicher Anteil, Name zuerst)
    expect(r.buchungen[0].anteilBasispunkte).toBe(5000);
    expect((await ladeSteuerReport(viewer, 2025, frau.id)).gesamt.einnahmenCent).toBe(38889);
    expect(w1.id).not.toBe(w2.id);
    await expect(ladeSteuerReport(viewer, 2025, "gibt-es-nicht")).rejects.toThrow(NichtGefundenFehler);
  });
});
